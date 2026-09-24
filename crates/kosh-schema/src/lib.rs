//! Metaschema validation, textproto to SQL DDL, and migration files (build spec Parts 5 and 8).

pub mod ddl;
pub mod diff;
pub mod validate;
pub mod values;

pub use validate::{validate, validate_against_repo, SchemaError};

/// Migration ack-gating defaults (build spec 7.7).
///
/// KOSH-OPEN(#16): 100 % of active workers seen within 7 days, plus all replicas. Proposed, not
/// confirmed.
pub mod migration_defaults {
    pub const QUORUM_FRACTION: f64 = 1.0;
    pub const EVICTION_WINDOW_SECONDS: u32 = 7 * 24 * 60 * 60;
}

#[cfg(test)]
mod tests {
    use super::*;
    use kosh_proto::{schema::v1::FormDefinition, textproto};

    const OCEAN: &str = r#"
        form_id: "ocean_manifest"
        name: "Ocean Inbound BoL"
        module_id: "freight_core"
        fields { field_id: "container_id" label: "Container ID" field_type: STRING is_required: true is_unique: true validation_regex: "^[A-Z]{4}[0-9]{7}$" }
        fields { field_id: "weight_kg" label: "Weight" field_type: DECIMAL }
        status_graph {
          initial_status_id: "manifest_drafted"
          statuses { status_id: "manifest_drafted" label: "Manifest Drafted" permitted_transitions: ["customs_hold", "cleared_for_discharge"] }
          statuses { status_id: "customs_hold" label: "Customs Hold" permitted_transitions: ["cleared_for_discharge"] }
          statuses { status_id: "cleared_for_discharge" label: "Cleared" is_terminal: true }
        }
    "#;

    #[test]
    fn defaults_are_the_spec_values() {
        assert_eq!(migration_defaults::QUORUM_FRACTION, 1.0);
        assert_eq!(migration_defaults::EVICTION_WINDOW_SECONDS, 604_800);
    }

    #[test]
    fn the_reference_form_validates() {
        let form: FormDefinition = textproto::parse(OCEAN).unwrap();
        validate(&form).unwrap();
        let ddl = ddl::create_table(&form);
        assert!(
            ddl[0].contains("\"container_id\" TEXT NOT NULL"),
            "{}",
            ddl[0]
        );
        assert!(ddl.iter().any(|s| s.contains("CREATE UNIQUE INDEX")
            && s.contains("WHERE \"_data_state\" IN ('uploaded','downloaded')")));
    }

    #[test]
    fn bad_forms_report_every_problem() {
        let text = r#"
            form_id: "Bad"
            module_id: "m1"
            fields { field_id: "a" field_type: BLOB is_unique: true }
            fields { field_id: "a" field_type: STRING validation_regex: "(" }
            status_graph { initial_status_id: "nope" statuses { status_id: "s1" permitted_transitions: "ghost" } }
        "#;
        let form: FormDefinition = textproto::parse(text).unwrap();
        let errors = validate(&form).unwrap_err();
        let paths: Vec<_> = errors.iter().map(|e| e.path.as_str()).collect();
        for want in [
            "form_id",
            "fields[a]",
            "fields[a].is_unique",
            "fields[a].validation_regex",
            "status_graph.initial_status_id",
            "status_graph.statuses[s1].permitted_transitions",
        ] {
            assert!(paths.contains(&want), "missing {want} in {paths:?}");
        }
    }
}
