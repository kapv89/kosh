//! Schema diff between two definitions of one form, and the DDL that takes a table from one to
//! the other (build spec 5.3, 8.4).
//!
//! The DDL is a pure function of the two definitions, so the SQL stored in a migration file for
//! review can be regenerated at apply and compared: a mismatch aborts.

use kosh_proto::schema::v1::{
    schema_change::Change, FieldChange, FieldDefinition, FieldType, FormDefinition, SchemaChange,
    StatusNode,
};

use crate::{
    ddl::{column_def, index_statements, lit, q, table_name},
    values::{parse_literal, FieldValue},
};

#[derive(Debug, Clone, PartialEq)]
pub struct Diff {
    pub changes: Vec<SchemaChange>,
    /// True when applying the change destroys stored values (a dropped field).
    pub data_loss: bool,
}

impl Diff {
    pub fn is_empty(&self) -> bool {
        self.changes.is_empty()
    }
}

fn statuses(f: &FormDefinition) -> &[StatusNode] {
    f.status_graph
        .as_ref()
        .map(|g| g.statuses.as_slice())
        .unwrap_or(&[])
}

/// The field and status changes from `old` to `new`, in a stable order: fields in `new`'s order
/// (additions and alterations), then dropped fields in `old`'s order, then statuses likewise.
pub fn diff(old: &FormDefinition, new: &FormDefinition) -> Diff {
    let mut changes = Vec::new();
    let mut data_loss = false;
    for f in &new.fields {
        match old.fields.iter().find(|o| o.field_id == f.field_id) {
            None => changes.push(SchemaChange {
                change: Some(Change::AddField(f.clone())),
            }),
            Some(o) if o != f => changes.push(SchemaChange {
                change: Some(Change::AlterField(FieldChange {
                    field_id: f.field_id.clone(),
                    from: Some(o.clone()),
                    to: Some(f.clone()),
                })),
            }),
            Some(_) => {}
        }
    }
    for o in &old.fields {
        if !new.fields.iter().any(|f| f.field_id == o.field_id) {
            data_loss = true;
            changes.push(SchemaChange {
                change: Some(Change::DropField(o.field_id.clone())),
            });
        }
    }
    for s in statuses(new) {
        match statuses(old).iter().find(|o| o.status_id == s.status_id) {
            None => changes.push(SchemaChange {
                change: Some(Change::AddStatus(s.clone())),
            }),
            Some(o) if o != s => changes.push(SchemaChange {
                change: Some(Change::AlterStatus(s.clone())),
            }),
            Some(_) => {}
        }
    }
    for o in statuses(old) {
        if !statuses(new).iter().any(|s| s.status_id == o.status_id) {
            changes.push(SchemaChange {
                change: Some(Change::DropStatus(o.status_id.clone())),
            });
        }
    }
    Diff { changes, data_loss }
}

/// A canonical value as an SQL literal, for defaults written into DDL.
pub fn sql_literal(v: &FieldValue) -> String {
    match v {
        FieldValue::Null => "NULL".into(),
        FieldValue::Text(s) => lit(s),
        FieldValue::Integer(i) => i.to_string(),
        FieldValue::Bool(b) => u8::from(*b).to_string(),
        FieldValue::Bytes(b) => format!("X'{}'", hex::encode(b)),
    }
}

fn default_sql(f: &FieldDefinition) -> Option<String> {
    if f.default_value.is_empty() {
        None
    } else {
        parse_literal(f, &f.default_value)
            .ok()
            .map(|v| sql_literal(&v))
    }
}

/// Whether moving a column from `from` to `to` changes its SQL definition (type, NOT NULL, CHECK),
/// which SQLite can only do by rebuilding the table.
fn column_changes(from: &FieldDefinition, to: &FieldDefinition) -> bool {
    column_def(from) != column_def(to)
}

fn index_changes(from: &FieldDefinition, to: &FieldDefinition) -> bool {
    from.is_unique != to.is_unique || from.is_indexed != to.is_indexed
}

/// The DDL taking `f_<form_id>` from `old` to `new`.
///
/// Adding a column is `ALTER TABLE ADD COLUMN` — with `NOT NULL DEFAULT <default>` when the field
/// is required and has a default, so existing rows take the default. Everything else that changes
/// a column (dropping it, changing its type, NOT NULL or CHECK, or adding a required field with no
/// default) rebuilds the table: create `f_x__new`, copy the surviving columns, drop `f_x`, rename,
/// recreate every index. Index-only changes drop and recreate that field's index. Status graph
/// changes need no DDL.
pub fn migration_ddl(old: &FormDefinition, new: &FormDefinition) -> Vec<String> {
    let t = table_name(&new.form_id);
    let dropped = old
        .fields
        .iter()
        .any(|o| !new.fields.iter().any(|f| f.field_id == o.field_id));
    let altered_column = new.fields.iter().any(|f| {
        old.fields
            .iter()
            .any(|o| o.field_id == f.field_id && column_changes(o, f))
    });
    let added_required_without_default = new.fields.iter().any(|f| {
        f.is_required
            && default_sql(f).is_none()
            && !old.fields.iter().any(|o| o.field_id == f.field_id)
    });

    if dropped || altered_column || added_required_without_default {
        return rebuild(old, new);
    }

    let mut out = Vec::new();
    for f in &new.fields {
        match old.fields.iter().find(|o| o.field_id == f.field_id) {
            None => {
                let mut def = column_def(f);
                if f.is_required {
                    // Required with a default (the no-default case rebuilt above).
                    let d = default_sql(f).unwrap_or_else(|| "NULL".into());
                    def = def.replacen(" NOT NULL", &format!(" NOT NULL DEFAULT {d}"), 1);
                }
                out.push(format!("ALTER TABLE {} ADD COLUMN {def}", q(&t)));
                out.extend(field_index(&t, f));
            }
            Some(o) if index_changes(o, f) => {
                out.push(format!(
                    "DROP INDEX IF EXISTS {}",
                    q(&format!("ux_{t}_{}", f.field_id))
                ));
                out.push(format!(
                    "DROP INDEX IF EXISTS {}",
                    q(&format!("ix_{t}_{}", f.field_id))
                ));
                out.extend(field_index(&t, f));
            }
            Some(_) => {}
        }
    }
    out
}

fn field_index(t: &str, f: &FieldDefinition) -> Option<String> {
    if f.is_unique {
        Some(format!(
            "CREATE UNIQUE INDEX {} ON {} ({}) WHERE \"_data_state\" IN ('uploaded','downloaded')",
            q(&format!("ux_{t}_{}", f.field_id)),
            q(t),
            q(&f.field_id)
        ))
    } else if f.is_indexed {
        Some(format!(
            "CREATE INDEX {} ON {} ({})",
            q(&format!("ix_{t}_{}", f.field_id)),
            q(t),
            q(&f.field_id)
        ))
    } else {
        None
    }
}

fn rebuild(old: &FormDefinition, new: &FormDefinition) -> Vec<String> {
    let t = table_name(&new.form_id);
    let tmp = format!("{t}__new");
    let mut create = crate::ddl::create_table(new);
    let create_table = create.remove(0).replacen(&q(&t), &q(&tmp), 1);

    let mut cols: Vec<String> = crate::ddl::SYSTEM_COLUMNS
        .iter()
        .map(|(n, _)| q(n))
        .collect();
    let mut exprs = cols.clone();
    for f in &new.fields {
        if old.fields.iter().any(|o| o.field_id == f.field_id) {
            cols.push(q(&f.field_id));
            exprs.push(q(&f.field_id));
        } else if let Some(d) = default_sql(f) {
            cols.push(q(&f.field_id));
            exprs.push(d);
        }
    }
    let mut out = vec![
        create_table,
        format!(
            "INSERT INTO {} ({}) SELECT {} FROM {}",
            q(&tmp),
            cols.join(", "),
            exprs.join(", "),
            q(&t)
        ),
        format!("DROP TABLE {}", q(&t)),
        format!("ALTER TABLE {} RENAME TO {}", q(&tmp), q(&t)),
    ];
    out.extend(index_statements(new));
    out
}

/// Field-type changes are refused in M2.
///
/// KOSH-OPEN: what happens to stored values when a field's type changes — convert, null, or
/// refuse. Applied default: refuse; add a new field instead.
pub fn type_changes(old: &FormDefinition, new: &FormDefinition) -> Vec<String> {
    new.fields
        .iter()
        .filter(|f| {
            old.fields
                .iter()
                .any(|o| o.field_id == f.field_id && o.field_type != f.field_type)
        })
        .map(|f| f.field_id.clone())
        .collect()
}

/// Human summary used in commit messages and migration slugs.
pub fn summary(d: &Diff) -> String {
    let parts: Vec<String> = d
        .changes
        .iter()
        .filter_map(|c| c.change.as_ref())
        .map(|c| match c {
            Change::AddField(f) => format!("add field {}", f.field_id),
            Change::DropField(f) => format!("drop field {f}"),
            Change::AlterField(f) => format!("alter field {}", f.field_id),
            Change::AddStatus(s) => format!("add status {}", s.status_id),
            Change::DropStatus(s) => format!("drop status {s}"),
            Change::AlterStatus(s) => format!("alter status {}", s.status_id),
        })
        .collect();
    if parts.is_empty() {
        "definition change".into()
    } else {
        parts.join(", ")
    }
}

pub fn is_text_type(ty: FieldType) -> bool {
    matches!(
        ty,
        FieldType::String
            | FieldType::Text
            | FieldType::Date
            | FieldType::Datetime
            | FieldType::Enum
            | FieldType::Decimal
            | FieldType::Json
    )
}
