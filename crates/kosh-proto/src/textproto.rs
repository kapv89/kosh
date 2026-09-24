//! Textproto parse and print against the prost types, through prost-reflect.
//!
//! Textproto is the on-disk form of everything authored in a tenant repo: forms, modules, org
//! script definitions, migrations and node config (build spec 5.1, 8.1).
//!
//! KOSH-OPEN(#6): textproto implementation — prost-reflect's text format (applied) versus a
//! hand-rolled parser. The M1 property test (1,000 random forms, apply then dump, byte-for-byte)
//! is the acceptance check for this choice.

use prost_reflect::{text_format::FormatOptions, DynamicMessage, ReflectMessage};

#[derive(Debug, thiserror::Error)]
pub enum TextprotoError {
    #[error("textproto parse error: {0}")]
    Parse(String),
    #[error("textproto does not decode as {message}: {reason}")]
    Decode { message: String, reason: String },
}

/// Parses textproto into a prost message.
pub fn parse<T: ReflectMessage + Default>(text: &str) -> Result<T, TextprotoError> {
    let desc = T::default().descriptor();
    let dynamic = DynamicMessage::parse_text_format(desc.clone(), text)
        .map_err(|e| TextprotoError::Parse(e.to_string()))?;
    dynamic
        .transcode_to::<T>()
        .map_err(|e| TextprotoError::Decode {
            message: desc.full_name().to_owned(),
            reason: e.to_string(),
        })
}

/// Prints a message as canonical textproto: pretty, fields in declaration order, defaults
/// omitted, trailing newline. Canonical means `print(parse(print(m))) == print(m)`.
pub fn print<T: ReflectMessage>(message: &T) -> String {
    let options = FormatOptions::new()
        .pretty(true)
        .skip_default_fields(true)
        .print_message_fields_in_index_order(true);
    let mut out = message
        .transcode_to_dynamic()
        .to_text_format_with_options(&options);
    if !out.is_empty() && !out.ends_with('\n') {
        out.push('\n');
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::schema::v1::{FieldDefinition, FieldType, FormDefinition};

    #[test]
    fn parse_then_print_is_stable() {
        let text = r#"
            form_id: "ocean_manifest"
            name: "Ocean Inbound BoL"
            fields { field_id: "container_id" label: "Container ID" field_type: STRING is_required: true }
        "#;
        let form: FormDefinition = parse(text).unwrap();
        assert_eq!(form.fields[0].field_type(), FieldType::String);
        let printed = print(&form);
        assert_eq!(print(&parse::<FormDefinition>(&printed).unwrap()), printed);
    }

    #[test]
    fn unknown_field_is_an_error() {
        let err = parse::<FieldDefinition>("field_id: \"a\" no_such_field: 1").unwrap_err();
        assert!(matches!(err, TextprotoError::Parse(_)), "{err}");
    }
}
