//! SQLite DDL for form tables (build spec 5.4, 6.3).

use kosh_proto::schema::v1::{FieldDefinition, FieldType, FormDefinition};

/// The table backing a form.
pub fn table_name(form_id: &str) -> String {
    format!("f_{form_id}")
}

/// Quotes an identifier. Ids are pattern-validated before they get here; quoting is belt and
/// braces, not the defence.
pub fn q(ident: &str) -> String {
    format!("\"{}\"", ident.replace('"', "\"\""))
}

/// Single-quoted SQL string literal.
pub fn lit(s: &str) -> String {
    format!("'{}'", s.replace('\'', "''"))
}

/// The system columns, in order (build spec 6.3). Business status and data state are separate
/// columns and are never derived from one another (non-negotiable #6).
pub const SYSTEM_COLUMNS: &[(&str, &str)] = &[
    ("_id", "BLOB PRIMARY KEY"),
    ("_status", "TEXT NOT NULL"),
    (
        "_data_state",
        "TEXT NOT NULL CHECK (\"_data_state\" IN ('draft','uploaded','downloaded','discarded'))",
    ),
    ("_owner_node", "BLOB NOT NULL"),
    ("_lease_id", "BLOB"),
    ("_origin_node", "BLOB NOT NULL"),
    ("_created_by", "BLOB NOT NULL"),
    ("_updated_by", "BLOB NOT NULL"),
    ("_created_at", "INTEGER NOT NULL"),
    ("_updated_at", "INTEGER NOT NULL"),
    ("_uploaded_at", "INTEGER"),
    ("_discarded_at", "INTEGER"),
    ("_ttl_expires_at", "INTEGER"),
    ("_rev", "INTEGER NOT NULL DEFAULT 1"),
    ("_schema_commit", "TEXT NOT NULL"),
    ("_hash", "BLOB NOT NULL"),
];

/// SQLite declared type for a field type (build spec 5.4).
pub fn sql_type(ty: FieldType) -> &'static str {
    use FieldType as T;
    match ty {
        T::String | T::Text | T::Date | T::Datetime | T::Enum | T::Decimal | T::Json => "TEXT",
        T::Integer | T::Boolean => "INTEGER",
        T::Reference | T::Blob | T::Signature => "BLOB",
        T::Unspecified => "BLOB",
    }
}

/// The column definition for one field: type, NOT NULL for `is_required`, and CHECK constraints
/// for BOOLEAN and ENUM. `validation_regex` is enforced in kosh-domain, not in SQL.
pub fn column_def(field: &FieldDefinition) -> String {
    let ty = field.field_type();
    let col = q(&field.field_id);
    let mut def = format!("{col} {}", sql_type(ty));
    if field.is_required {
        def.push_str(" NOT NULL");
    }
    match ty {
        FieldType::Boolean => def.push_str(&format!(" CHECK ({col} IN (0,1))")),
        FieldType::Enum => {
            let values = field
                .enum_spec
                .as_ref()
                .map(|e| e.values.as_slice())
                .unwrap_or(&[]);
            let list = values.iter().map(|v| lit(v)).collect::<Vec<_>>().join(",");
            def.push_str(&format!(" CHECK ({col} IN ({list}))"));
        }
        _ => {}
    }
    def
}

/// Index statements for a form table: the three system indexes, a partial UNIQUE index per
/// `is_unique` field scoped to uploaded/downloaded rows (drafts on different nodes cannot be
/// checked against each other), and a plain index per `is_indexed` field.
pub fn index_statements(form: &FormDefinition) -> Vec<String> {
    let t = table_name(&form.form_id);
    let mut out = vec![
        format!(
            "CREATE INDEX {} ON {} (\"_status\")",
            q(&format!("ix_{t}__status")),
            q(&t)
        ),
        format!(
            "CREATE INDEX {} ON {} (\"_data_state\", \"_owner_node\")",
            q(&format!("ix_{t}__data_state")),
            q(&t)
        ),
        format!(
            "CREATE INDEX {} ON {} (\"_updated_at\")",
            q(&format!("ix_{t}__updated_at")),
            q(&t)
        ),
    ];
    for f in &form.fields {
        if f.is_unique {
            out.push(format!(
                "CREATE UNIQUE INDEX {} ON {} ({}) WHERE \"_data_state\" IN ('uploaded','downloaded')",
                q(&format!("ux_{t}_{}", f.field_id)),
                q(&t),
                q(&f.field_id)
            ));
        } else if f.is_indexed {
            out.push(format!(
                "CREATE INDEX {} ON {} ({})",
                q(&format!("ix_{t}_{}", f.field_id)),
                q(&t),
                q(&f.field_id)
            ));
        }
    }
    out
}

/// `CREATE TABLE` plus indexes for a new form.
pub fn create_table(form: &FormDefinition) -> Vec<String> {
    let t = table_name(&form.form_id);
    let mut cols: Vec<String> = SYSTEM_COLUMNS
        .iter()
        .map(|(n, d)| format!("{} {d}", q(n)))
        .collect();
    cols.extend(form.fields.iter().map(column_def));
    let mut out = vec![format!(
        "CREATE TABLE {} (\n  {}\n) STRICT",
        q(&t),
        cols.join(",\n  ")
    )];
    out.extend(index_statements(form));
    out
}
