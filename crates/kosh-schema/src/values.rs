//! Typed field values and their canonical encodings (build spec 5.4).

use chrono::{DateTime, NaiveDate, SecondsFormat, Utc};
use kosh_ids::Uuid7;
use kosh_proto::schema::v1::{FieldDefinition, FieldType};
use rust_decimal::Decimal;
use std::str::FromStr;

/// A field value as it is stored in SQLite.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum FieldValue {
    Null,
    Text(String),
    Integer(i64),
    Bool(bool),
    Bytes(Vec<u8>),
}

impl FieldValue {
    pub fn is_null(&self) -> bool {
        matches!(self, FieldValue::Null)
    }

    /// The "string form of the value" that `validation_regex` is applied to (build spec 5.2).
    pub fn string_form(&self) -> Option<String> {
        match self {
            FieldValue::Null => None,
            FieldValue::Text(s) => Some(s.clone()),
            FieldValue::Integer(i) => Some(i.to_string()),
            FieldValue::Bool(b) => Some(b.to_string()),
            FieldValue::Bytes(b) => Some(hex::encode(b)),
        }
    }

    /// Canonical bytes, used for `_hash` and for replication payloads.
    pub fn canonical_bytes(&self) -> Vec<u8> {
        let mut out = Vec::new();
        match self {
            FieldValue::Null => out.push(0),
            FieldValue::Text(s) => {
                out.push(1);
                out.extend_from_slice(&(s.len() as u64).to_be_bytes());
                out.extend_from_slice(s.as_bytes());
            }
            FieldValue::Integer(i) => {
                out.push(2);
                out.extend_from_slice(&i.to_be_bytes());
            }
            FieldValue::Bool(b) => {
                out.push(3);
                out.push(u8::from(*b));
            }
            FieldValue::Bytes(b) => {
                out.push(4);
                out.extend_from_slice(&(b.len() as u64).to_be_bytes());
                out.extend_from_slice(b);
            }
        }
        out
    }
}

/// Parses a literal (CLI input, or a textproto `default_value`) into the field's type, in
/// canonical form. BLOB and SIGNATURE literals are hex. REFERENCE literals are UUID text.
pub fn parse_literal(field: &FieldDefinition, text: &str) -> Result<FieldValue, String> {
    use FieldType as T;
    let ty = field.field_type();
    Ok(match ty {
        T::String | T::Text => FieldValue::Text(text.to_owned()),
        T::Integer => FieldValue::Integer(
            text.trim()
                .parse()
                .map_err(|_| format!("{text:?} is not an integer"))?,
        ),
        T::Decimal => FieldValue::Text(canonical_decimal(text)?),
        T::Boolean => FieldValue::Bool(match text.trim() {
            "true" | "1" => true,
            "false" | "0" => false,
            _ => return Err(format!("{text:?} is not a boolean (true/false)")),
        }),
        T::Date => {
            let d = NaiveDate::parse_from_str(text.trim(), "%Y-%m-%d")
                .map_err(|_| format!("{text:?} is not an ISO-8601 date (YYYY-MM-DD)"))?;
            FieldValue::Text(d.format("%Y-%m-%d").to_string())
        }
        T::Datetime => {
            let dt = DateTime::parse_from_rfc3339(text.trim())
                .map_err(|_| format!("{text:?} is not an RFC-3339 datetime"))?;
            FieldValue::Text(
                dt.with_timezone(&Utc)
                    .to_rfc3339_opts(SecondsFormat::AutoSi, true),
            )
        }
        T::Enum => {
            let values = field
                .enum_spec
                .as_ref()
                .map(|e| e.values.as_slice())
                .unwrap_or(&[]);
            if !values.iter().any(|v| v == text) {
                return Err(format!("{text:?} is not one of {values:?}"));
            }
            FieldValue::Text(text.to_owned())
        }
        T::Reference => {
            let id =
                Uuid7::parse(text.trim()).ok_or_else(|| format!("{text:?} is not a record id"))?;
            FieldValue::Bytes(id.as_bytes().to_vec())
        }
        T::Blob | T::Signature => {
            FieldValue::Bytes(hex::decode(text.trim()).map_err(|_| format!("{text:?} is not hex"))?)
        }
        T::Json => {
            let v: serde_json::Value =
                serde_json::from_str(text).map_err(|e| format!("not JSON: {e}"))?;
            FieldValue::Text(v.to_string())
        }
        T::Unspecified => return Err("field has no type".into()),
    })
}

/// Checks that an already-typed value is admissible for the field (type shape, canonical form,
/// enum membership). Used for values arriving over RPC rather than as literals.
pub fn check_value(field: &FieldDefinition, value: &FieldValue) -> Result<FieldValue, String> {
    use FieldType as T;
    match (field.field_type(), value) {
        (_, FieldValue::Null) => Ok(FieldValue::Null),
        (T::Integer, FieldValue::Integer(_)) | (T::Boolean, FieldValue::Bool(_)) => {
            Ok(value.clone())
        }
        (T::Blob | T::Signature, FieldValue::Bytes(_)) => Ok(value.clone()),
        (T::Reference, FieldValue::Bytes(b)) if b.len() == 16 => Ok(value.clone()),
        (_, FieldValue::Text(s)) => parse_literal(field, s),
        (ty, v) => Err(format!(
            "a {v:?} cannot be stored in a {} field",
            ty.as_str_name()
        )),
    }
}

/// Canonical decimal: no exponent, no trailing zeros after the point.
pub fn canonical_decimal(text: &str) -> Result<String, String> {
    let t = text.trim();
    if t.contains(['e', 'E']) {
        return Err(format!("{text:?}: decimals may not use exponent notation"));
    }
    let d = Decimal::from_str(t).map_err(|_| format!("{text:?} is not a decimal"))?;
    Ok(d.normalize().to_string())
}

/// Converts an RPC `Value` into a `FieldValue`, without type-checking against a field.
pub fn from_proto(value: &kosh_proto::rpc::v1::Value) -> FieldValue {
    use kosh_proto::rpc::v1::value::Kind;
    match &value.kind {
        None | Some(Kind::NullValue(_)) => FieldValue::Null,
        Some(Kind::StringValue(s)) => FieldValue::Text(s.clone()),
        Some(Kind::IntValue(i)) => FieldValue::Integer(*i),
        Some(Kind::BoolValue(b)) => FieldValue::Bool(*b),
        Some(Kind::BytesValue(b)) | Some(Kind::BlobRef(b)) => FieldValue::Bytes(b.to_vec()),
    }
}

/// Converts a `FieldValue` into an RPC `Value`.
pub fn to_proto(value: &FieldValue) -> kosh_proto::rpc::v1::Value {
    use kosh_proto::rpc::v1::value::Kind;
    let kind = match value {
        FieldValue::Null => Kind::NullValue(true),
        FieldValue::Text(s) => Kind::StringValue(s.clone()),
        FieldValue::Integer(i) => Kind::IntValue(*i),
        FieldValue::Bool(b) => Kind::BoolValue(*b),
        FieldValue::Bytes(b) => Kind::BytesValue(b.clone().into()),
    };
    kosh_proto::rpc::v1::Value { kind: Some(kind) }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn field(ty: FieldType) -> FieldDefinition {
        FieldDefinition {
            field_id: "f".into(),
            field_type: ty as i32,
            ..Default::default()
        }
    }

    #[test]
    fn decimal_is_canonical() {
        assert_eq!(canonical_decimal("12.500").unwrap(), "12.5");
        assert_eq!(canonical_decimal("7.0").unwrap(), "7");
        assert!(canonical_decimal("1e3").is_err());
    }

    #[test]
    fn datetime_normalises_to_utc() {
        let v = parse_literal(&field(FieldType::Datetime), "2026-09-25T10:00:00+05:30").unwrap();
        assert_eq!(v, FieldValue::Text("2026-09-25T04:30:00Z".into()));
    }

    #[test]
    fn enum_membership() {
        let mut f = field(FieldType::Enum);
        f.enum_spec = Some(kosh_proto::schema::v1::EnumSpec {
            values: vec!["a".into(), "b".into()],
        });
        assert!(parse_literal(&f, "a").is_ok());
        assert!(parse_literal(&f, "c").is_err());
    }
}
