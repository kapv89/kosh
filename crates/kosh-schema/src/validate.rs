//! Metaschema validation (build spec 5.5).
//!
//! `validate` covers everything checkable from the form alone. Checks that need the rest of the
//! repo — that a reference target form exists, that a hook's script exists — are
//! `validate_against_repo`, run at apply.

use std::collections::HashSet;

use kosh_proto::schema::v1::{FieldType, FormDefinition};

use crate::values::parse_literal;

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("{path}: {message}")]
pub struct SchemaError {
    /// Where in the form, e.g. `fields[container_id].validation_regex`.
    pub path: String,
    pub message: String,
}

fn err(path: impl Into<String>, message: impl Into<String>) -> SchemaError {
    SchemaError {
        path: path.into(),
        message: message.into(),
    }
}

pub fn validate(form: &FormDefinition) -> Result<(), Vec<SchemaError>> {
    let mut errors = Vec::new();

    if let Err(e) = kosh_ids::validate_form_id(&form.form_id) {
        errors.push(err("form_id", e.to_string()));
    }
    if let Err(e) = kosh_ids::validate_module_id(&form.module_id) {
        errors.push(err("module_id", e.to_string()));
    }

    let mut field_ids = HashSet::new();
    for field in &form.fields {
        let at = format!("fields[{}]", field.field_id);
        if let Err(e) = kosh_ids::validate_field_id(&field.field_id) {
            errors.push(err(&at, e.to_string()));
        }
        if !field_ids.insert(field.field_id.as_str()) {
            errors.push(err(&at, "duplicate field id"));
        }
        let ty = FieldType::try_from(field.field_type).unwrap_or(FieldType::Unspecified);
        if ty == FieldType::Unspecified {
            errors.push(err(format!("{at}.field_type"), "field type is required"));
        }
        if field.is_unique
            && matches!(
                ty,
                FieldType::Blob | FieldType::Text | FieldType::Json | FieldType::Signature
            )
        {
            errors.push(err(
                format!("{at}.is_unique"),
                format!("{} fields cannot be unique", ty.as_str_name()),
            ));
        }
        if !field.validation_regex.is_empty() {
            if let Err(e) = regex::Regex::new(&field.validation_regex) {
                errors.push(err(
                    format!("{at}.validation_regex"),
                    format!("does not compile: {e}"),
                ));
            }
        }
        match ty {
            FieldType::Enum if field.enum_spec.as_ref().is_none_or(|e| e.values.is_empty()) => {
                errors.push(err(
                    format!("{at}.enum_spec"),
                    "ENUM fields need at least one value",
                ));
            }
            FieldType::Reference
                if field
                    .reference
                    .as_ref()
                    .is_none_or(|r| r.form_id.is_empty()) =>
            {
                errors.push(err(
                    format!("{at}.reference"),
                    "REFERENCE fields need a target form_id",
                ));
            }
            _ => {}
        }
        if ty != FieldType::Enum && field.enum_spec.is_some() {
            errors.push(err(
                format!("{at}.enum_spec"),
                "only ENUM fields take enum_spec",
            ));
        }
        if ty != FieldType::Reference && field.reference.is_some() {
            errors.push(err(
                format!("{at}.reference"),
                "only REFERENCE fields take reference",
            ));
        }
        if !field.default_value.is_empty() && ty != FieldType::Unspecified {
            if let Err(e) = parse_literal(field, &field.default_value) {
                errors.push(err(format!("{at}.default_value"), e));
            }
        }
    }

    match &form.status_graph {
        None => errors.push(err("status_graph", "a form needs a status graph")),
        Some(graph) => {
            let mut status_ids = HashSet::new();
            for status in &graph.statuses {
                let at = format!("status_graph.statuses[{}]", status.status_id);
                if let Err(e) = kosh_ids::validate_status_id(&status.status_id) {
                    errors.push(err(&at, e.to_string()));
                }
                if !status_ids.insert(status.status_id.as_str()) {
                    errors.push(err(&at, "duplicate status id"));
                }
            }
            if graph.statuses.is_empty() {
                errors.push(err(
                    "status_graph.statuses",
                    "a status graph needs at least one status",
                ));
            }
            if !status_ids.contains(graph.initial_status_id.as_str()) {
                errors.push(err(
                    "status_graph.initial_status_id",
                    format!(
                        "{:?} is not a status in this graph",
                        graph.initial_status_id
                    ),
                ));
            }
            for status in &graph.statuses {
                let at = format!("status_graph.statuses[{}]", status.status_id);
                for target in &status.permitted_transitions {
                    if !status_ids.contains(target.as_str()) {
                        errors.push(err(
                            format!("{at}.permitted_transitions"),
                            format!("{target:?} is not a status in this graph"),
                        ));
                    }
                }
                if status.is_terminal && !status.permitted_transitions.is_empty() {
                    errors.push(err(
                        &at,
                        "a terminal status cannot have permitted transitions",
                    ));
                }
                for required in &status.required_fields {
                    if !field_ids.contains(required.as_str()) {
                        errors.push(err(
                            format!("{at}.required_fields"),
                            format!("{required:?} is not a field of this form"),
                        ));
                    }
                }
            }
        }
    }

    for (i, hook) in form.hooks.iter().enumerate() {
        if hook.event == 0 {
            errors.push(err(format!("hooks[{i}].event"), "hook event is required"));
        }
        if hook.script_path.is_empty() {
            errors.push(err(
                format!("hooks[{i}].script_path"),
                "hook script path is required",
            ));
        }
    }

    if errors.is_empty() {
        Ok(())
    } else {
        Err(errors)
    }
}

/// The checks that need the rest of the repo, run at apply: reference targets name forms that
/// exist in the same org, and hook scripts exist.
pub fn validate_against_repo(
    form: &FormDefinition,
    form_exists: impl Fn(&str) -> bool,
    script_exists: impl Fn(&str) -> bool,
) -> Result<(), Vec<SchemaError>> {
    let mut errors = Vec::new();
    for field in &form.fields {
        if let Some(target) = &field.reference {
            if target.form_id != form.form_id && !form_exists(&target.form_id) {
                errors.push(err(
                    format!("fields[{}].reference.form_id", field.field_id),
                    format!("form {:?} does not exist in this org", target.form_id),
                ));
            }
        }
    }
    for (i, hook) in form.hooks.iter().enumerate() {
        if !hook.script_path.is_empty() && !script_exists(&hook.script_path) {
            errors.push(err(
                format!("hooks[{i}].script_path"),
                format!("{:?} does not exist in the repo", hook.script_path),
            ));
        }
    }
    if errors.is_empty() {
        Ok(())
    } else {
        Err(errors)
    }
}
