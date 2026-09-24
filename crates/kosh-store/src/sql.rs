//! FieldValue ⇄ SQLite value conversion.

use kosh_schema::values::FieldValue;
use rusqlite::types::{Value, ValueRef};

pub fn to_sql(v: &FieldValue) -> Value {
    match v {
        FieldValue::Null => Value::Null,
        FieldValue::Text(s) => Value::Text(s.clone()),
        FieldValue::Integer(i) => Value::Integer(*i),
        FieldValue::Bool(b) => Value::Integer(i64::from(*b)),
        FieldValue::Bytes(b) => Value::Blob(b.clone()),
    }
}

/// Reads a column back as a FieldValue. BOOLEAN columns come back as Integer; callers that know
/// the field type use `from_sql_typed`.
pub fn from_sql(v: ValueRef<'_>) -> FieldValue {
    match v {
        ValueRef::Null => FieldValue::Null,
        ValueRef::Integer(i) => FieldValue::Integer(i),
        ValueRef::Real(r) => FieldValue::Text(r.to_string()),
        ValueRef::Text(t) => FieldValue::Text(String::from_utf8_lossy(t).into_owned()),
        ValueRef::Blob(b) => FieldValue::Bytes(b.to_vec()),
    }
}

pub fn from_sql_typed(v: ValueRef<'_>, ty: kosh_proto::schema::v1::FieldType) -> FieldValue {
    match (from_sql(v), ty) {
        (FieldValue::Integer(i), kosh_proto::schema::v1::FieldType::Boolean) => {
            FieldValue::Bool(i != 0)
        }
        (other, _) => other,
    }
}
