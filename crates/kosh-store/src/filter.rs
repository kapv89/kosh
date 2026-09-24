//! `RecordFilter` compiled to parameterised SQL (build spec 11.2). No SQL ever comes from the
//! client: column names are validated against the form definition and the fixed set of queryable
//! system columns, and every value is a bound parameter.

use kosh_proto::rpc::v1::{DataState, Op, RecordFilter};
use kosh_proto::schema::v1::FormDefinition;
use kosh_schema::{
    ddl::q,
    values::{check_value, from_proto, FieldValue},
};

use crate::sql::to_sql;

/// System columns a filter may name (build spec 11.2).
pub const FILTERABLE_SYSTEM_COLUMNS: &[&str] = &[
    "_status",
    "_data_state",
    "_owner_node",
    "_created_at",
    "_updated_at",
    "_created_by",
];

#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum FilterError {
    #[error("unknown field {0:?}")]
    UnknownField(String),
    #[error("{field}: {reason}")]
    BadValue { field: String, reason: String },
}

pub struct CompiledFilter {
    /// `WHERE …` (empty string when there is nothing to filter on).
    pub where_sql: String,
    /// `ORDER BY …`, always present; defaults to the time-ordered primary key.
    pub order_sql: String,
    pub params: Vec<rusqlite::types::Value>,
}

pub fn data_state_name(ds: DataState) -> Option<&'static str> {
    match ds {
        DataState::Draft => Some("draft"),
        DataState::Uploaded => Some("uploaded"),
        DataState::Downloaded => Some("downloaded"),
        DataState::Discarded => Some("discarded"),
        DataState::Unspecified => None,
    }
}

pub fn compile(
    form: &FormDefinition,
    filter: &RecordFilter,
) -> Result<CompiledFilter, FilterError> {
    let mut clauses: Vec<String> = Vec::new();
    let mut params: Vec<rusqlite::types::Value> = Vec::new();

    let coerce = |field: &str, v: &kosh_proto::rpc::v1::Value| -> Result<FieldValue, FilterError> {
        let raw = from_proto(v);
        if let Some(def) = form.fields.iter().find(|f| f.field_id == field) {
            check_value(def, &raw).map_err(|reason| FilterError::BadValue {
                field: field.into(),
                reason,
            })
        } else {
            Ok(raw)
        }
    };
    let column = |field: &str| -> Result<String, FilterError> {
        if FILTERABLE_SYSTEM_COLUMNS.contains(&field)
            || form.fields.iter().any(|f| f.field_id == field)
        {
            Ok(q(field))
        } else {
            Err(FilterError::UnknownField(field.to_owned()))
        }
    };

    for p in &filter.r#where {
        let col = column(&p.field)?;
        let op = Op::try_from(p.op).unwrap_or(Op::Eq);
        let sql_op = match op {
            Op::Eq => "=",
            Op::Ne => "!=",
            Op::Lt => "<",
            Op::Lte => "<=",
            Op::Gt => ">",
            Op::Gte => ">=",
            Op::Like => "LIKE",
            Op::In => {
                if p.values.is_empty() {
                    clauses.push("0".into());
                    continue;
                }
                let mut marks = Vec::new();
                for v in &p.values {
                    params.push(to_sql(&coerce(&p.field, v)?));
                    marks.push("?".to_owned());
                }
                clauses.push(format!("{col} IN ({})", marks.join(",")));
                continue;
            }
            Op::IsNull => {
                clauses.push(format!("{col} IS NULL"));
                continue;
            }
            Op::NotNull => {
                clauses.push(format!("{col} IS NOT NULL"));
                continue;
            }
        };
        let value = p.value.as_ref().ok_or_else(|| FilterError::BadValue {
            field: p.field.clone(),
            reason: "a value is required".into(),
        })?;
        params.push(to_sql(&coerce(&p.field, value)?));
        clauses.push(format!("{col} {sql_op} ?"));
    }

    if !filter.status_in.is_empty() {
        let marks = vec!["?"; filter.status_in.len()].join(",");
        params.extend(
            filter
                .status_in
                .iter()
                .map(|s| rusqlite::types::Value::Text(s.clone())),
        );
        clauses.push(format!("\"_status\" IN ({marks})"));
    }

    let states: Vec<&str> = filter
        .data_state_in
        .iter()
        .filter_map(|d| DataState::try_from(*d).ok().and_then(data_state_name))
        .collect();
    if !states.is_empty() {
        let marks = vec!["?"; states.len()].join(",");
        params.extend(
            states
                .iter()
                .map(|s| rusqlite::types::Value::Text((*s).to_owned())),
        );
        clauses.push(format!("\"_data_state\" IN ({marks})"));
    } else if !filter.include_discarded {
        clauses.push("\"_data_state\" != 'discarded'".into());
    }

    let mut order = Vec::new();
    for o in &filter.order_by {
        order.push(format!(
            "{} {}",
            column(&o.field)?,
            if o.descending { "DESC" } else { "ASC" }
        ));
    }
    order.push("\"_id\" ASC".into());

    Ok(CompiledFilter {
        where_sql: if clauses.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", clauses.join(" AND "))
        },
        order_sql: format!("ORDER BY {}", order.join(", ")),
        params,
    })
}
