//! M1 exit criteria (build spec Part 3), against real SQLite files and a real git repo.

use kosh_domain::{actor::DEV_USER_ID, form, record, record::Change, Actor, DomainError, Org};
use kosh_ids::Uuid7;
use kosh_proto::rpc::v1::RecordFilter;
use kosh_schema::values::FieldValue;
use rusqlite::Connection;

/// One `_audit` row: action, user id, node id, record id.
type AuditRow = (String, Vec<u8>, Vec<u8>, Option<Vec<u8>>);

const OCEAN: &str = include_str!("../../../tests/fixtures/forms/ocean_manifest.textproto");

fn set(k: &str, v: &str) -> (String, Change) {
    (k.to_owned(), Change::Set(FieldValue::Text(v.to_owned())))
}

fn org() -> (tempfile::TempDir, Org) {
    let dir = tempfile::tempdir().unwrap();
    let org = Org::create(dir.path(), "acme", &Actor::dev()).unwrap();
    (dir, org)
}

fn valid() -> Vec<(String, Change)> {
    vec![
        set("container_id", "MSCU1234567"),
        set("vessel_name", "MSC Aurora"),
    ]
}

#[test]
fn org_create_makes_one_file_and_one_bare_repo_with_node_config() {
    let (dir, _org) = org();
    let org_dir = dir.path().join("acme");
    assert!(org_dir.join("acme.sqlite").is_file());
    assert!(org_dir.join("blobs").is_dir());
    let repo = git2::Repository::open_bare(org_dir.join("repo")).expect("bare repo");
    let head = repo.head().unwrap();
    assert_eq!(head.shorthand_bytes(), b"main");
    let commit = head.peel_to_commit().unwrap();
    assert_eq!(commit.parent_count(), 0, "exactly one initial commit");
    let tree = commit.tree().unwrap();
    assert_eq!(tree.len(), 1);
    let entry = tree
        .get_name("kosh.textproto")
        .expect("kosh.textproto in initial commit");
    let text = String::from_utf8(repo.find_blob(entry.id()).unwrap().content().to_vec()).unwrap();
    assert!(text.contains("org_id: \"acme\""), "{text}");
    assert!(text.contains("role: PRIMARY"), "{text}");

    assert!(matches!(
        Org::create(dir.path(), "acme", &Actor::dev()),
        Err(DomainError::AlreadyExists(_))
    ));
    assert!(Org::create(dir.path(), "Bad-Id", &Actor::dev()).is_err());
    assert!(
        !dir.path().join("Bad-Id").exists(),
        "a refused org leaves nothing behind"
    );
}

#[test]
fn form_apply_creates_the_table_with_system_columns_and_type_mapping() {
    let (_dir, org) = org();
    let form::Applied::Created { table, .. } = form::apply(&org, &Actor::dev(), OCEAN).unwrap()
    else {
        panic!("expected a new form")
    };
    assert_eq!(table, "f_ocean_manifest");

    let conn = Connection::open(org.store.path()).unwrap();
    let mut stmt = conn.prepare("SELECT name, type, \"notnull\" FROM pragma_table_info('f_ocean_manifest') ORDER BY cid").unwrap();
    let cols: Vec<(String, String, bool)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .unwrap()
        .map(Result::unwrap)
        .collect();
    let names: Vec<&str> = cols.iter().map(|c| c.0.as_str()).collect();
    assert_eq!(
        names,
        [
            "_id",
            "_status",
            "_data_state",
            "_owner_node",
            "_lease_id",
            "_origin_node",
            "_created_by",
            "_updated_by",
            "_created_at",
            "_updated_at",
            "_uploaded_at",
            "_discarded_at",
            "_ttl_expires_at",
            "_rev",
            "_schema_commit",
            "_hash",
            "container_id",
            "vessel_name",
            "gross_weight_kg",
            "reefer",
            "icegate_seal_hash",
            "arrived_on",
            "priority",
        ]
    );
    let ty = |n: &str| cols.iter().find(|c| c.0 == n).unwrap();
    assert_eq!(ty("container_id").1, "TEXT");
    assert!(ty("container_id").2, "is_required → NOT NULL");
    assert_eq!(ty("gross_weight_kg").1, "TEXT", "DECIMAL is canonical TEXT");
    assert_eq!(ty("reefer").1, "INTEGER", "BOOLEAN is INTEGER 0/1");
    assert_eq!(ty("_id").1, "BLOB");
    assert_eq!(ty("_status").1, "TEXT");
    assert_eq!(ty("_data_state").1, "TEXT");

    let unique_sql: String = conn
        .query_row(
            "SELECT sql FROM sqlite_master WHERE name = 'ux_f_ocean_manifest_container_id'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    assert!(
        unique_sql.contains("WHERE \"_data_state\" IN ('uploaded','downloaded')"),
        "{unique_sql}"
    );

    assert!(
        matches!(form::apply(&org, &Actor::dev(), OCEAN), Err(DomainError::Conflict(m)) if m.contains("unchanged")),
        "re-applying an unchanged definition is refused; a changed one becomes a migration (M2)"
    );
}

#[test]
fn transition_outside_permitted_transitions_is_refused_and_leaves_the_table_unchanged() {
    let (_dir, org) = org();
    form::apply(&org, &Actor::dev(), OCEAN).unwrap();
    let r = record::create(&org, &Actor::dev(), "ocean_manifest", &valid()).unwrap();
    assert_eq!(r.sys.status, "manifest_drafted");

    let before = org.store.table_checksum("f_ocean_manifest").unwrap();
    let err = record::transition(
        &org,
        &Actor::dev(),
        "ocean_manifest",
        &r.sys.id,
        "gated_out",
        None,
    )
    .unwrap_err();
    match &err {
        DomainError::TransitionNotPermitted {
            from,
            to,
            permitted,
        } => {
            assert_eq!(from, "manifest_drafted");
            assert_eq!(to, "gated_out");
            assert_eq!(permitted, &["arrived_terminal", "customs_hold"]);
        }
        other => panic!("expected TransitionNotPermitted, got {other:?}"),
    }
    assert!(err.to_string().starts_with("TransitionNotPermitted"));
    assert_eq!(
        org.store.table_checksum("f_ocean_manifest").unwrap(),
        before,
        "row unchanged"
    );

    let moved = record::transition(
        &org,
        &Actor::dev(),
        "ocean_manifest",
        &r.sys.id,
        "arrived_terminal",
        Some(1),
    )
    .unwrap();
    assert_eq!(moved.sys.status, "arrived_terminal");
    assert_eq!(moved.sys.rev, 2);
    assert_ne!(moved.sys.hash, r.sys.hash, "_hash covers _status");
}

#[test]
fn required_fields_of_the_target_status_guard_entry() {
    let (_dir, org) = org();
    form::apply(&org, &Actor::dev(), OCEAN).unwrap();
    let r = record::create(&org, &Actor::dev(), "ocean_manifest", &valid()).unwrap();
    record::transition(
        &org,
        &Actor::dev(),
        "ocean_manifest",
        &r.sys.id,
        "customs_hold",
        None,
    )
    .unwrap();
    let before = org.store.table_checksum("f_ocean_manifest").unwrap();
    let err = record::transition(
        &org,
        &Actor::dev(),
        "ocean_manifest",
        &r.sys.id,
        "cleared_for_discharge",
        None,
    )
    .unwrap_err();
    assert!(
        matches!(&err, DomainError::InvalidInput(e) if e[0].field_id == "icegate_seal_hash"),
        "{err}"
    );
    assert_eq!(
        org.store.table_checksum("f_ocean_manifest").unwrap(),
        before
    );
}

#[test]
fn required_unique_and_regex_are_enforced_at_insert_and_update() {
    let (_dir, org) = org();
    let dev = Actor::dev();
    form::apply(&org, &dev, OCEAN).unwrap();
    let f = "ocean_manifest";

    // Insert.
    let e = record::create(&org, &dev, f, &[set("container_id", "MSCU1234567")]).unwrap_err();
    assert!(
        matches!(&e, DomainError::InvalidInput(v) if v.iter().any(|x| x.field_id == "vessel_name" && x.reason == "is required")),
        "{e}"
    );
    let e = record::create(
        &org,
        &dev,
        f,
        &[set("container_id", "bad-id"), set("vessel_name", "V")],
    )
    .unwrap_err();
    assert!(
        matches!(&e, DomainError::InvalidInput(v) if v[0].field_id == "container_id" && v[0].reason.contains("does not match")),
        "{e}"
    );
    let first = record::create(&org, &dev, f, &valid()).unwrap();
    let e = record::create(&org, &dev, f, &valid()).unwrap_err();
    assert!(
        matches!(&e, DomainError::InvalidInput(v) if v[0].field_id == "container_id" && v[0].reason.contains("unique")),
        "{e}"
    );
    let second = record::create(
        &org,
        &dev,
        f,
        &[
            set("container_id", "MAEU7654321"),
            set("vessel_name", "Maersk Kolkata"),
        ],
    )
    .unwrap();

    // Update.
    let before = org.store.table_checksum("f_ocean_manifest").unwrap();
    let e = record::update(
        &org,
        &dev,
        f,
        &second.sys.id,
        &[set("container_id", "MSCU1234567")],
        None,
    )
    .unwrap_err();
    assert!(
        matches!(&e, DomainError::InvalidInput(v) if v[0].reason.contains("unique")),
        "{e}"
    );
    let e = record::update(
        &org,
        &dev,
        f,
        &second.sys.id,
        &[(String::from("vessel_name"), Change::Unset)],
        None,
    )
    .unwrap_err();
    assert!(
        matches!(&e, DomainError::InvalidInput(v) if v[0].reason == "is required"),
        "{e}"
    );
    let e = record::update(
        &org,
        &dev,
        f,
        &second.sys.id,
        &[set("icegate_seal_hash", "not-a-hash")],
        None,
    )
    .unwrap_err();
    assert!(
        matches!(&e, DomainError::InvalidInput(v) if v[0].field_id == "icegate_seal_hash"),
        "{e}"
    );
    let e = record::update(
        &org,
        &dev,
        f,
        &second.sys.id,
        &[set("no_such_field", "x")],
        None,
    )
    .unwrap_err();
    assert!(matches!(&e, DomainError::InvalidInput(_)), "{e}");
    assert_eq!(
        org.store.table_checksum("f_ocean_manifest").unwrap(),
        before,
        "refused updates change nothing"
    );

    let ok = record::update(
        &org,
        &dev,
        f,
        &first.sys.id,
        &[set("gross_weight_kg", "24000.50")],
        Some(1),
    )
    .unwrap();
    assert_eq!(
        ok.field("gross_weight_kg"),
        Some(&FieldValue::Text("24000.5".into())),
        "decimal stored canonical"
    );
    assert!(
        matches!(
            record::update(&org, &dev, f, &first.sys.id, &[], Some(1)),
            Err(DomainError::Conflict(_))
        ),
        "stale rev"
    );
}

#[test]
fn discard_is_soft_and_keeps_business_status() {
    let (_dir, org) = org();
    let dev = Actor::dev();
    form::apply(&org, &dev, OCEAN).unwrap();
    let r = record::create(&org, &dev, "ocean_manifest", &valid()).unwrap();
    let d = record::discard(&org, &dev, "ocean_manifest", &r.sys.id).unwrap();
    assert_eq!(d.sys.data_state, kosh_store::DataStateName::Discarded);
    assert_eq!(
        d.sys.status, "manifest_drafted",
        "business status untouched"
    );
    assert!(d.sys.ttl_expires_at.unwrap() > d.sys.discarded_at.unwrap());

    let visible = record::list(&org, "ocean_manifest", &RecordFilter::default(), 100, 0).unwrap();
    assert!(visible.is_empty(), "discarded rows are hidden by default");
    let all = record::list(
        &org,
        "ocean_manifest",
        &RecordFilter {
            include_discarded: true,
            ..Default::default()
        },
        100,
        0,
    )
    .unwrap();
    assert_eq!(all.len(), 1);
    assert!(
        matches!(
            record::update(&org, &dev, "ocean_manifest", &r.sys.id, &[], None),
            Err(DomainError::Conflict(_))
        ),
        "read-only once discarded"
    );

    let n: i64 = Connection::open(org.store.path())
        .unwrap()
        .query_row("SELECT count(*) FROM _trash", [], |r| r.get(0))
        .unwrap();
    assert_eq!(n, 1);
}

#[test]
fn every_record_operation_is_attributed_to_the_dev_user() {
    let (_dir, org) = org();
    let dev = Actor::dev();
    form::apply(&org, &dev, OCEAN).unwrap();
    let r = record::create(&org, &dev, "ocean_manifest", &valid()).unwrap();
    record::update(
        &org,
        &dev,
        "ocean_manifest",
        &r.sys.id,
        &[set("vessel_name", "MSC Aurora II")],
        None,
    )
    .unwrap();
    record::transition(
        &org,
        &dev,
        "ocean_manifest",
        &r.sys.id,
        "arrived_terminal",
        None,
    )
    .unwrap();
    record::discard(&org, &dev, "ocean_manifest", &r.sys.id).unwrap();

    let got = record::get(&org, "ocean_manifest", &r.sys.id).unwrap();
    assert_eq!(got.sys.created_by, DEV_USER_ID);
    assert_eq!(got.sys.updated_by, DEV_USER_ID);
    assert_eq!(got.sys.origin_node, dev.node_id);

    let conn = Connection::open(org.store.path()).unwrap();
    let mut stmt = conn
        .prepare("SELECT action, user_id, node_id, record_id FROM _audit ORDER BY id")
        .unwrap();
    let rows: Vec<AuditRow> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
        .unwrap()
        .map(Result::unwrap)
        .collect();
    let actions: Vec<&str> = rows.iter().map(|r| r.0.as_str()).collect();
    assert_eq!(
        actions,
        [
            "org.create",
            "form.apply",
            "record.create",
            "record.update",
            "record.transition",
            "record.discard"
        ]
    );
    for (action, user, node, rec) in &rows {
        assert_eq!(user.as_slice(), DEV_USER_ID.as_bytes(), "{action}");
        assert_eq!(node.as_slice(), dev.node_id.as_bytes(), "{action}");
        if action.starts_with("record.") {
            assert_eq!(rec.as_deref(), Some(r.sys.id.as_bytes().as_slice()));
        }
    }
}

#[test]
fn unknown_records_and_forms_are_not_found() {
    let (_dir, org) = org();
    form::apply(&org, &Actor::dev(), OCEAN).unwrap();
    assert!(matches!(
        record::get(&org, "ocean_manifest", &Uuid7::new()),
        Err(DomainError::NotFound(_))
    ));
    assert!(matches!(
        record::get(&org, "nope", &Uuid7::new()),
        Err(DomainError::NotFound(_))
    ));
}
