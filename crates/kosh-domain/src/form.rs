//! Applying and reading form definitions (build spec Parts 5, 6.3).

use kosh_proto::{schema::v1::FormDefinition, textproto};
use kosh_schema::{ddl, validate, validate_against_repo};

use crate::{audit, now_ms, Actor, DomainError, Org};

/// The result of `apply`.
#[derive(Debug)]
pub struct Applied {
    pub form: FormDefinition,
    pub table: String,
}

/// Parses, validates and applies a new form: creates its table and records it as applied, in one
/// transaction. M1 applies new forms only; changing an existing one is a migration (M2).
pub fn apply(org: &Org, actor: &Actor, text: &str) -> Result<Applied, DomainError> {
    let form: FormDefinition = textproto::parse(text)?;
    validate(&form).map_err(DomainError::InvalidSchema)?;
    let schema_commit = org.repo.head()?;

    org.store.write(|tx| {
        if tx.form(&form.form_id)?.is_some() {
            return Err(DomainError::MigrationRequired(form.form_id.clone()));
        }
        validate_against_repo(
            &form,
            |other| tx.form(other).ok().flatten().is_some(),
            |path| org.repo.file_exists(None, path),
        )
        .map_err(DomainError::InvalidSchema)?;
        tx.exec_ddl(&ddl::create_table(&form))?;
        tx.put_form(&form, &schema_commit, now_ms())?;
        audit(
            tx,
            actor,
            "form.apply",
            Some(&form.form_id),
            None,
            &format!("{{\"table\":\"{}\"}}", ddl::table_name(&form.form_id)),
        )?;
        Ok(())
    })?;
    Ok(Applied {
        table: ddl::table_name(&form.form_id),
        form,
    })
}

/// The applied definition, as canonical textproto.
pub fn dump(org: &Org, form_id: &str) -> Result<String, DomainError> {
    let applied = org
        .store
        .form(form_id)?
        .ok_or_else(|| DomainError::NotFound(format!("form {form_id}")))?;
    Ok(textproto::print(&applied.form))
}

pub fn list(org: &Org) -> Result<Vec<FormDefinition>, DomainError> {
    Ok(org.store.forms()?.into_iter().map(|a| a.form).collect())
}
