//! M2 exit criteria (build spec Part 3): the git plane and schema migrations, on real repos and
//! real SQLite files.

use kosh_domain::{
    form, migration,
    migration::SingleNodePolicy,
    record::{self, Change},
    repo, Actor, DomainError, Org,
};
use kosh_schema::values::FieldValue;
use rusqlite::Connection;

const OCEAN: &str = include_str!("../../../tests/fixtures/forms/ocean_manifest.textproto");

fn org() -> (tempfile::TempDir, Org) {
    let dir = tempfile::tempdir().unwrap();
    let org = Org::create(dir.path(), "acme", &Actor::dev()).unwrap();
    (dir, org)
}

fn set(k: &str, v: &str) -> (String, Change) {
    (k.to_owned(), Change::Set(FieldValue::Text(v.to_owned())))
}

fn columns(org: &Org, table: &str) -> Vec<String> {
    let conn = Connection::open(org.store.path()).unwrap();
    let mut stmt = conn
        .prepare(&format!(
            "SELECT name FROM pragma_table_info('{table}') ORDER BY cid"
        ))
        .unwrap();
    stmt.query_map([], |r| r.get(0))
        .unwrap()
        .map(Result::unwrap)
        .collect()
}

/// The fixture with one extra field appended.
fn with_field(extra: &str) -> String {
    OCEAN.replacen(
        "\nstatus_graph {",
        &format!("\n{extra}\n\nstatus_graph {{"),
        1,
    )
}

fn generate(org: &Org, text: &str) -> migration::Generated {
    match form::apply(org, &Actor::dev(), text).unwrap() {
        form::Applied::MigrationGenerated(g) => g,
        form::Applied::Created { .. } => panic!("expected a migration"),
    }
}

#[test]
fn every_apply_is_a_commit_authored_by_the_acting_user_naming_form_and_change() {
    let (_dir, org) = org();
    form::apply(&org, &Actor::dev(), OCEAN).unwrap();
    generate(
        &org,
        &with_field(r#"fields { field_id: "berth" label: "Berth" field_type: STRING }"#),
    );
    let log = repo::log(&org, None, 10).unwrap();
    let messages: Vec<&str> = log.iter().map(|c| c.message.as_str()).collect();
    assert_eq!(
        messages,
        [
            "form ocean_manifest: migration 0001 (add field berth)",
            "form ocean_manifest: create",
            "Create org acme"
        ]
    );
    let author = Actor::dev().git_author().name;
    assert!(log.iter().all(|c| c.author == author), "{log:?}");
    assert_eq!(
        log[0].paths,
        [
            "forms/ocean_manifest.textproto",
            "migrations/0001_ocean_manifest_add_field_berth.textproto"
        ]
    );
    assert_eq!(
        repo::log(&org, Some("forms/ocean_manifest.textproto"), 10)
            .unwrap()
            .len(),
        2
    );
}

#[test]
fn adding_a_field_generates_then_applies_and_preserves_data() {
    let (_dir, org) = org();
    let dev = Actor::dev();
    form::apply(&org, &dev, OCEAN).unwrap();
    let r = record::create(
        &org,
        &dev,
        "ocean_manifest",
        &[
            set("container_id", "MSCU1234567"),
            set("vessel_name", "MSC Aurora"),
            set("gross_weight_kg", "21000"),
        ],
    )
    .unwrap();

    let g = generate(
        &org,
        &with_field(r#"fields { field_id: "berth" label: "Berth" field_type: STRING }"#),
    );
    assert_eq!(g.migration.seq, 1);
    assert!(!g.migration.data_loss);
    assert!(
        g.migration
            .generated_sql
            .contains("ALTER TABLE \"f_ocean_manifest\" ADD COLUMN \"berth\" TEXT"),
        "{}",
        g.migration.generated_sql
    );
    assert!(
        org.repo.file_exists(None, &g.path),
        "migration file committed"
    );
    assert!(
        !columns(&org, "f_ocean_manifest").contains(&"berth".into()),
        "generate does not touch the schema"
    );
    let pending = migration::list(&org).unwrap();
    assert_eq!(pending[0].applied_at, None);

    // Nothing else can be generated for the form while this one is pending.
    let again = form::apply(
        &org,
        &dev,
        &with_field(r#"fields { field_id: "quay" label: "Quay" field_type: STRING }"#),
    )
    .unwrap_err();
    assert!(
        matches!(&again, DomainError::Conflict(m) if m.contains("pending")),
        "{again}"
    );

    let applied = migration::apply(&org, &dev, 1, false, &SingleNodePolicy).unwrap();
    assert!(applied.acks.satisfied);
    assert_eq!(applied.acks.acked, [org.primary_node().unwrap()]);
    assert!(columns(&org, "f_ocean_manifest").contains(&"berth".into()));

    let got = record::get(&org, "ocean_manifest", &r.sys.id).unwrap();
    assert_eq!(
        got.field("container_id"),
        Some(&FieldValue::Text("MSCU1234567".into())),
        "data preserved"
    );
    assert_eq!(
        got.field("gross_weight_kg"),
        Some(&FieldValue::Text("21000".into()))
    );
    assert_eq!(got.field("berth"), Some(&FieldValue::Null));
    assert_eq!(
        got.sys.hash,
        got.compute_hash(),
        "_hash brought up to date for the new column"
    );
    record::update(
        &org,
        &dev,
        "ocean_manifest",
        &r.sys.id,
        &[set("berth", "CT-3")],
        None,
    )
    .unwrap();

    let conn = Connection::open(org.store.path()).unwrap();
    let (applied_at, acks): (Option<i64>, String) = conn
        .query_row(
            "SELECT applied_at, ack_policy_result FROM _migrations WHERE seq = 1",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .unwrap();
    assert!(applied_at.is_some());
    assert!(acks.contains("\"policy\":\"single_node\""), "{acks}");
    let n: i64 = conn
        .query_row(
            "SELECT count(*) FROM _migration_acks WHERE seq = 1",
            [],
            |r| r.get(0),
        )
        .unwrap();
    assert_eq!(n, 1);
    assert!(
        matches!(
            migration::apply(&org, &dev, 1, false, &SingleNodePolicy),
            Err(DomainError::Conflict(_))
        ),
        "applied once"
    );
}

#[test]
fn a_required_field_with_a_default_fills_existing_rows() {
    let (_dir, org) = org();
    let dev = Actor::dev();
    form::apply(&org, &dev, OCEAN).unwrap();
    let r = record::create(
        &org,
        &dev,
        "ocean_manifest",
        &[set("container_id", "MSCU1234567"), set("vessel_name", "V")],
    )
    .unwrap();
    generate(
        &org,
        &with_field(
            r#"fields { field_id: "terminal" label: "Terminal" field_type: STRING is_required: true default_value: "CT-1" }"#,
        ),
    );
    migration::apply(&org, &dev, 1, false, &SingleNodePolicy).unwrap();
    assert_eq!(
        record::get(&org, "ocean_manifest", &r.sys.id)
            .unwrap()
            .field("terminal"),
        Some(&FieldValue::Text("CT-1".into()))
    );

    // Without a default, the same change is refused while rows exist.
    let e = form::apply(&org, &dev, &with_field(r#"fields { field_id: "terminal" label: "Terminal" field_type: STRING is_required: true default_value: "CT-1" }
fields { field_id: "pilot" label: "Pilot" field_type: STRING is_required: true }"#))
    .unwrap_err();
    assert!(
        matches!(&e, DomainError::Refused { record_ids, .. } if record_ids == &[r.sys.id]),
        "{e}"
    );
}

#[test]
fn removing_a_field_needs_allow_data_loss_and_then_rebuilds_the_table() {
    let (_dir, org) = org();
    let dev = Actor::dev();
    form::apply(&org, &dev, OCEAN).unwrap();
    let r = record::create(
        &org,
        &dev,
        "ocean_manifest",
        &[
            set("container_id", "MSCU1234567"),
            set("vessel_name", "V"),
            set("gross_weight_kg", "5"),
        ],
    )
    .unwrap();

    let without_weight = OCEAN.replace(
        "fields {\n  field_id: \"gross_weight_kg\"\n  label: \"Gross weight (kg)\"\n  field_type: DECIMAL\n}\n",
        "",
    );
    assert_ne!(without_weight, OCEAN);
    let g = generate(&org, &without_weight);
    assert!(g.migration.data_loss);
    assert!(
        g.migration
            .generated_sql
            .contains("CREATE TABLE \"f_ocean_manifest__new\""),
        "table rebuild: {}",
        g.migration.generated_sql
    );

    let e = migration::apply(&org, &dev, 1, false, &SingleNodePolicy).unwrap_err();
    assert!(
        matches!(&e, DomainError::Refused { reason, .. } if reason.contains("--allow-data-loss") && reason.contains("gross_weight_kg")),
        "{e}"
    );
    assert!(
        columns(&org, "f_ocean_manifest").contains(&"gross_weight_kg".into()),
        "refusal changed nothing"
    );

    migration::apply(&org, &dev, 1, true, &SingleNodePolicy).unwrap();
    let cols = columns(&org, "f_ocean_manifest");
    assert!(!cols.contains(&"gross_weight_kg".into()));
    let got = record::get(&org, "ocean_manifest", &r.sys.id).unwrap();
    assert_eq!(
        got.field("container_id"),
        Some(&FieldValue::Text("MSCU1234567".into())),
        "surviving data copied"
    );
    assert_eq!(got.sys.rev, r.sys.rev);

    // The rebuilt table kept its constraints and indexes.
    let e = record::create(
        &org,
        &dev,
        "ocean_manifest",
        &[set("container_id", "MSCU1234567"), set("vessel_name", "W")],
    )
    .unwrap_err();
    assert!(
        matches!(e, DomainError::InvalidInput(_)),
        "uniqueness still enforced"
    );
    let conn = Connection::open(org.store.path()).unwrap();
    let idx: i64 = conn.query_row("SELECT count(*) FROM sqlite_master WHERE type = 'index' AND tbl_name = 'f_ocean_manifest' AND name LIKE 'ux_%'", [], |r| r.get(0)).unwrap();
    assert_eq!(idx, 1);
}

#[test]
fn removing_an_occupied_status_is_refused_with_the_record_ids() {
    let (_dir, org) = org();
    let dev = Actor::dev();
    form::apply(&org, &dev, OCEAN).unwrap();
    let a = record::create(
        &org,
        &dev,
        "ocean_manifest",
        &[set("container_id", "MSCU1234567"), set("vessel_name", "V")],
    )
    .unwrap();
    let b = record::create(
        &org,
        &dev,
        "ocean_manifest",
        &[set("container_id", "MAEU7654321"), set("vessel_name", "W")],
    )
    .unwrap();
    record::transition(
        &org,
        &dev,
        "ocean_manifest",
        &a.sys.id,
        "customs_hold",
        None,
    )
    .unwrap();
    record::transition(
        &org,
        &dev,
        "ocean_manifest",
        &b.sys.id,
        "customs_hold",
        None,
    )
    .unwrap();

    let no_hold = OCEAN
        .replace("permitted_transitions: [\"arrived_terminal\", \"customs_hold\"]", "permitted_transitions: [\"arrived_terminal\"]")
        .replace("permitted_transitions: [\"customs_hold\", \"cleared_for_discharge\"]", "permitted_transitions: [\"cleared_for_discharge\"]")
        .replace("  statuses {\n    status_id: \"customs_hold\"\n    label: \"Customs Hold\"\n    permitted_transitions: [\"cleared_for_discharge\"]\n  }\n", "");
    assert!(!no_hold.contains("status_id: \"customs_hold\""));
    let head = org.repo.head().unwrap();
    let e = form::apply(&org, &dev, &no_hold).unwrap_err();
    match &e {
        DomainError::Refused { reason, record_ids } => {
            assert!(reason.contains("customs_hold"), "{reason}");
            let mut want = vec![a.sys.id, b.sys.id];
            want.sort();
            assert_eq!(record_ids, &want);
        }
        other => panic!("expected Refused, got {other:?}"),
    }
    assert_eq!(org.repo.head().unwrap(), head, "nothing committed");
    assert!(migration::list(&org).unwrap().is_empty());
}

#[test]
fn rollback_reverts_git_and_sqlite_together_or_refuses() {
    let (_dir, org) = org();
    let dev = Actor::dev();
    let form::Applied::Created {
        commit: created, ..
    } = form::apply(&org, &dev, OCEAN).unwrap()
    else {
        panic!()
    };
    generate(
        &org,
        &with_field(r#"fields { field_id: "berth" label: "Berth" field_type: STRING }"#),
    );
    migration::apply(&org, &dev, 1, false, &SingleNodePolicy).unwrap();
    let r = record::create(
        &org,
        &dev,
        "ocean_manifest",
        &[
            set("container_id", "MSCU1234567"),
            set("vessel_name", "V"),
            set("berth", "CT-3"),
        ],
    )
    .unwrap();

    // The berth column now holds a value: rolling back to before it is refused.
    let head = org.repo.head().unwrap();
    let e = repo::rollback(&org, &dev, &created, false).unwrap_err();
    assert!(
        matches!(&e, DomainError::Refused { reason, .. } if reason.contains("berth") && reason.contains("--allow-data-loss")),
        "{e}"
    );
    assert_eq!(org.repo.head().unwrap(), head, "refusal left git untouched");
    assert!(
        columns(&org, "f_ocean_manifest").contains(&"berth".into()),
        "and SQLite untouched"
    );

    // Cleared, it rolls back without the flag: both halves move together.
    record::update(
        &org,
        &dev,
        "ocean_manifest",
        &r.sys.id,
        &[("berth".into(), Change::Unset)],
        None,
    )
    .unwrap();
    let done = repo::rollback(&org, &dev, &created, false).unwrap();
    assert_eq!(done.migrated, ["ocean_manifest"]);
    assert!(!columns(&org, "f_ocean_manifest").contains(&"berth".into()));
    assert_eq!(org.repo.head().unwrap(), done.commit);
    assert!(!org
        .repo
        .read_file(None, "forms/ocean_manifest.textproto")
        .map(|b| String::from_utf8(b).unwrap().contains("berth"))
        .unwrap());
    assert!(!org.repo.file_exists(
        None,
        "migrations/0001_ocean_manifest_add_field_berth.textproto"
    ));
    assert_eq!(
        record::get(&org, "ocean_manifest", &r.sys.id)
            .unwrap()
            .field("container_id"),
        Some(&FieldValue::Text("MSCU1234567".into()))
    );
    let log = repo::log(&org, None, 10).unwrap();
    assert!(
        log[0].message.starts_with("rollback to "),
        "history kept: {:?}",
        log[0]
    );
    assert_eq!(
        log.len(),
        4,
        "org, create, migration, rollback; the refused attempt committed nothing"
    );
    let rows = migration::list(&org).unwrap();
    assert_eq!(
        rows.last().unwrap().rollback_of.as_deref(),
        Some(created.as_str())
    );

    // Rolling back to before the form existed drops its table; it holds a record, so that needs
    // the flag.
    let first = log.last().unwrap().sha.clone();
    assert!(matches!(
        repo::rollback(&org, &dev, &first, false),
        Err(DomainError::Refused { .. })
    ));
    let gone = repo::rollback(&org, &dev, &first, true).unwrap();
    assert_eq!(gone.dropped, ["ocean_manifest"]);
    assert!(org.store.form("ocean_manifest").unwrap().is_none());
    assert!(!org.repo.file_exists(None, "forms/ocean_manifest.textproto"));
}

#[test]
fn a_tampered_migration_file_is_refused_at_apply() {
    let (_dir, org) = org();
    let dev = Actor::dev();
    form::apply(&org, &dev, OCEAN).unwrap();
    let g = generate(
        &org,
        &with_field(r#"fields { field_id: "berth" label: "Berth" field_type: STRING }"#),
    );
    let tampered = kosh_proto::textproto::print(&kosh_proto::schema::v1::Migration {
        generated_sql: "DROP TABLE \"_audit\"".into(),
        ..g.migration.clone()
    });
    let sha = org
        .repo
        .commit(
            &dev.git_author(),
            "tamper",
            &[(&g.path, tampered.as_bytes())],
        )
        .unwrap();
    Connection::open(org.store.path())
        .unwrap()
        .execute(
            "UPDATE _migrations SET to_commit = ?1 WHERE seq = 1",
            [&sha],
        )
        .unwrap();
    let e = migration::apply(&org, &dev, 1, false, &SingleNodePolicy).unwrap_err();
    assert!(
        matches!(&e, DomainError::Internal(m) if m.contains("regenerated SQL differs")),
        "{e}"
    );
}

#[test]
fn any_repo_change_invalidates_the_script_cache() {
    let (_dir, org) = org();
    let dev = Actor::dev();
    let seed = |org: &Org| {
        Connection::open(org.store.path())
            .unwrap()
            .execute("INSERT INTO _script_cache (path, commit_sha, compiled_js, compiled_at) VALUES ('hooks/x.ts', 'abc', 'x', 0)", [])
            .unwrap();
    };
    let count = |org: &Org| -> i64 {
        Connection::open(org.store.path())
            .unwrap()
            .query_row("SELECT count(*) FROM _script_cache", [], |r| r.get(0))
            .unwrap()
    };

    seed(&org);
    form::apply(&org, &dev, OCEAN).unwrap();
    assert_eq!(count(&org), 0, "form apply");
    seed(&org);
    generate(
        &org,
        &with_field(r#"fields { field_id: "berth" label: "Berth" field_type: STRING }"#),
    );
    assert_eq!(count(&org), 0, "migration generate");
    seed(&org);
    migration::apply(&org, &dev, 1, false, &SingleNodePolicy).unwrap();
    assert_eq!(count(&org), 0, "migration apply");
    seed(&org);
    let first = repo::log(&org, None, 10)
        .unwrap()
        .last()
        .unwrap()
        .sha
        .clone();
    repo::rollback(&org, &dev, &first, true).unwrap();
    assert_eq!(count(&org), 0, "rollback");
}

#[test]
fn if_the_database_half_fails_the_commit_is_undone() {
    let (_dir, org) = org();
    let dev = Actor::dev();
    let head = org.repo.head().unwrap();
    // Make the step after the git commit fail.
    Connection::open(org.store.path())
        .unwrap()
        .execute_batch("CREATE TRIGGER boom BEFORE INSERT ON _forms BEGIN SELECT RAISE(ABORT, 'injected failure'); END;")
        .unwrap();
    let e = form::apply(&org, &dev, OCEAN).unwrap_err();
    assert!(e.to_string().contains("injected failure"), "{e}");
    assert_eq!(org.repo.head().unwrap(), head, "main restored");
    assert!(
        !columns(&org, "f_ocean_manifest").contains(&"_id".into()),
        "table creation rolled back"
    );
}
