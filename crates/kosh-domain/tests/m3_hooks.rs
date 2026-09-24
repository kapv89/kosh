//! M3 exit criteria (build spec Part 3): hooks in Boa inside the triggering transaction, and wasm.

use std::time::{Duration, Instant};

use kosh_domain::{
    form,
    record::{self, Change},
    repo, scripts, Actor, DomainError, Org,
};
use kosh_ids::Uuid7;
use kosh_schema::values::FieldValue;
use rusqlite::Connection;

const FIX: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../tests/fixtures");

fn fixture(path: &str) -> Vec<u8> {
    std::fs::read(format!("{FIX}/{path}")).unwrap_or_else(|e| panic!("{path}: {e}"))
}

fn text(v: &str) -> Change {
    Change::Set(FieldValue::Text(v.into()))
}

struct Scene {
    _dir: tempfile::TempDir,
    org: Org,
    inventory: Uuid7,
}

/// The reference scenario's yard and trip forms, with the settled gate-out hook and the wasm
/// telemetry hook committed and bound.
fn scene() -> Scene {
    let dir = tempfile::tempdir().unwrap();
    let org = Org::create(dir.path(), "acme", &Actor::dev()).unwrap();
    let dev = Actor::dev();
    for (path, file) in [
        ("hooks/validate_gate_out.ts", "hooks/validate_gate_out.ts"),
        ("hooks/verify_telemetry.ts", "hooks/verify_telemetry.ts"),
        (
            "wasm/telemetry_envelope.wasm",
            "wasm/telemetry_envelope.wasm",
        ),
        ("scripts/yard_summary.ts", "scripts/yard_summary.ts"),
        (
            "scripts/yard_summary.textproto",
            "scripts/yard_summary.textproto",
        ),
    ] {
        repo::write(&org, &dev, path, &fixture(file), &format!("add {path}")).unwrap();
    }
    for f in [
        "forms/port_yard_inventory.textproto",
        "forms/linehaul_trip_gj.textproto",
    ] {
        form::apply(&org, &dev, &String::from_utf8(fixture(f)).unwrap()).unwrap();
    }
    let inv = record::create(
        &org,
        &dev,
        "port_yard_inventory",
        &[("container_id".into(), text("MSCU1234567"))],
    )
    .unwrap();
    Scene {
        _dir: dir,
        org,
        inventory: inv.sys.id,
    }
}

fn trip(s: &Scene, e_way_bill: Option<&str>, telemetry: &str) -> Uuid7 {
    let mut v = vec![
        ("trip_ref".into(), text(&format!("GJ-{}", Uuid7::new()))),
        ("linked_inventory_id".into(), text(&s.inventory.to_string())),
        (
            "reefer_telemetry".into(),
            Change::Set(FieldValue::Bytes(fixture(telemetry))),
        ),
    ];
    if let Some(b) = e_way_bill {
        v.push(("e_way_bill_id".into(), text(b)));
    }
    record::create(&s.org, &Actor::dev(), "linehaul_trip_gj", &v)
        .unwrap()
        .sys
        .id
}

fn yard_status(s: &Scene) -> FieldValue {
    record::get(&s.org, "port_yard_inventory", &s.inventory)
        .unwrap()
        .field("status")
        .cloned()
        .unwrap()
}

fn checksums(s: &Scene) -> ([u8; 32], [u8; 32]) {
    (
        s.org.store.table_checksum("f_linehaul_trip_gj").unwrap(),
        s.org.store.table_checksum("f_port_yard_inventory").unwrap(),
    )
}

/// A small form with one transition and one hook bound to `script`.
fn probe(s: &Scene, script: &str, source: &str) {
    repo::write(
        &s.org,
        &Actor::dev(),
        script,
        source.as_bytes(),
        "probe hook",
    )
    .unwrap();
    let text = format!(
        r#"form_id: "probe" module_id: "tests"
           fields {{ field_id: "note" field_type: STRING }}
           status_graph {{ initial_status_id: "st_a" statuses {{ status_id: "st_a" permitted_transitions: "st_b" }} statuses {{ status_id: "st_b" }} }}
           hooks {{ event: BEFORE_STATUS_CHANGE script_path: "{script}" order: 1 enabled: true }}"#
    );
    form::apply(&s.org, &Actor::dev(), &text).unwrap();
}

#[test]
fn the_fixture_hook_blocks_gate_out_without_an_e_way_bill_and_leaves_everything_untouched() {
    let s = scene();
    let t = trip(&s, None, "telemetry/clean.bin");
    let before = checksums(&s);
    let e = record::transition(
        &s.org,
        &Actor::dev(),
        "linehaul_trip_gj",
        &t,
        "gated_out",
        None,
    )
    .unwrap_err();
    assert!(
        matches!(&e, DomainError::RejectedByHook(m) if m == "E-Way Bill ID is required prior to Gate-Out transition."),
        "{e}"
    );
    assert_eq!(e.code(), kosh_proto::rpc::v1::ErrorCode::RejectedByHook);
    assert_eq!(checksums(&s), before);
    assert_eq!(yard_status(&s), FieldValue::Text("IN_YARD".into()));
}

#[test]
fn with_an_e_way_bill_gate_out_discharges_the_yard_in_the_same_transaction() {
    let s = scene();
    let t = trip(&s, Some("EWB-2400118832"), "telemetry/clean.bin");
    let r = record::transition(
        &s.org,
        &Actor::dev(),
        "linehaul_trip_gj",
        &t,
        "gated_out",
        None,
    )
    .unwrap();
    assert_eq!(r.sys.status, "gated_out");
    assert_eq!(
        yard_status(&s),
        FieldValue::Text("DISCHARGED".into()),
        "the hook's kosh.db.mutate committed with the transition"
    );
}

#[test]
fn a_mutation_staged_before_a_later_hook_fails_is_rolled_back() {
    let s = scene();
    // Bind a third BEFORE_STATUS_CHANGE hook that refuses after validate_gate_out has staged its
    // write to the yard inventory.
    repo::write(&s.org, &Actor::dev(), "hooks/require_seal.ts", br#"export function beforeStatusChange(e: any): void { if (e.to_status === "gated_out") kosh.fail("Customs seal hash missing."); }"#, "seal hook").unwrap();
    let with_third = String::from_utf8(fixture("forms/linehaul_trip_gj.textproto")).unwrap()
        + "hooks { event: BEFORE_STATUS_CHANGE script_path: \"hooks/require_seal.ts\" order: 3 enabled: true }\n";
    let form::Applied::MigrationGenerated(g) =
        form::apply(&s.org, &Actor::dev(), &with_third).unwrap()
    else {
        panic!("expected a migration")
    };
    kosh_domain::migration::apply(
        &s.org,
        &Actor::dev(),
        g.migration.seq,
        false,
        &kosh_domain::migration::SingleNodePolicy,
    )
    .unwrap();

    let t = trip(&s, Some("EWB-2400118832"), "telemetry/clean.bin");
    let before = checksums(&s);
    let e = record::transition(
        &s.org,
        &Actor::dev(),
        "linehaul_trip_gj",
        &t,
        "gated_out",
        None,
    )
    .unwrap_err();
    assert!(
        matches!(&e, DomainError::RejectedByHook(m) if m == "Customs seal hash missing."),
        "{e}"
    );
    assert_eq!(
        yard_status(&s),
        FieldValue::Text("IN_YARD".into()),
        "kosh.db.mutate issued before kosh.fail did not persist"
    );
    assert_eq!(checksums(&s), before);
}

#[test]
fn the_wasm_telemetry_check_passes_clean_and_fails_breached() {
    let s = scene();
    let clean = trip(&s, Some("EWB-1"), "telemetry/clean.bin");
    record::transition(
        &s.org,
        &Actor::dev(),
        "linehaul_trip_gj",
        &clean,
        "gated_out",
        None,
    )
    .unwrap();
    let r = record::transition(
        &s.org,
        &Actor::dev(),
        "linehaul_trip_gj",
        &clean,
        "delivered",
        None,
    )
    .unwrap();
    assert_eq!(r.sys.status, "delivered");

    // The yard record is already discharged; a second trip against it still gates out.
    let breached = trip(&s, Some("EWB-2"), "telemetry/breached.bin");
    record::transition(
        &s.org,
        &Actor::dev(),
        "linehaul_trip_gj",
        &breached,
        "gated_out",
        None,
    )
    .unwrap();
    let before = checksums(&s);
    let e = record::transition(
        &s.org,
        &Actor::dev(),
        "linehaul_trip_gj",
        &breached,
        "delivered",
        None,
    )
    .unwrap_err();
    assert!(
        matches!(&e, DomainError::RejectedByHook(m) if m == "Cold chain breached: 1 reading(s) above 8 °C, peak 9.0 °C."),
        "{e}"
    );
    assert_eq!(checksums(&s), before);
}

#[test]
fn a_wasm_module_that_loops_forever_exhausts_fuel_and_rolls_back() {
    let mut s = scene();
    let spin = wat::parse_str(
        r#"(module (memory (export "memory") 1)
             (func (export "alloc") (param i32) (result i32) i32.const 0)
             (func (export "spin") (param i32 i32) (result i64) (loop br 0) i64.const 0))"#,
    )
    .unwrap();
    repo::write(&s.org, &Actor::dev(), "wasm/spin.wasm", &spin, "spin").unwrap();
    probe(&s, "hooks/spin.ts", r#"export function beforeStatusChange(e: any): void { kosh.db.mutate("port_yard_inventory", { _id: "__ID__", status: "DISCHARGED" }); kosh.wasm.call("spin", "spin", new Uint8Array(0)); }"#.replace("__ID__", &s.inventory.to_string()).as_str());
    s.org.config.hook_limits.as_mut().unwrap().wasm_fuel = 50_000_000;
    let r = record::create(&s.org, &Actor::dev(), "probe", &[]).unwrap();
    let e =
        record::transition(&s.org, &Actor::dev(), "probe", &r.sys.id, "st_b", None).unwrap_err();
    assert!(
        matches!(&e, DomainError::WasmFailed(m) if m.contains("out of fuel")),
        "{e}"
    );
    assert_eq!(e.code(), kosh_proto::rpc::v1::ErrorCode::WasmFailed);
    assert_eq!(
        yard_status(&s),
        FieldValue::Text("IN_YARD".into()),
        "rolled back"
    );
    assert_eq!(
        record::get(&s.org, "probe", &r.sys.id).unwrap().sys.status,
        "st_a"
    );
}

#[test]
fn a_hook_that_loops_forever_is_killed_at_the_default_two_seconds() {
    let s = scene();
    probe(&s, "hooks/forever.ts", r#"export function beforeStatusChange(e: any): void { kosh.db.mutate("port_yard_inventory", { _id: "__ID__", status: "DISCHARGED" }); while (true) {} }"#.replace("__ID__", &s.inventory.to_string()).as_str());
    let r = record::create(&s.org, &Actor::dev(), "probe", &[]).unwrap();
    let t = Instant::now();
    let e =
        record::transition(&s.org, &Actor::dev(), "probe", &r.sys.id, "st_b", None).unwrap_err();
    let took = t.elapsed();
    assert!(
        matches!(&e, DomainError::HookLimitExceeded(w) if w == "wall_clock"),
        "{e}"
    );
    assert!(
        took >= Duration::from_secs(2) && took < Duration::from_millis(3500),
        "took {took:?}"
    );
    assert_eq!(
        yard_status(&s),
        FieldValue::Text("IN_YARD".into()),
        "the transaction rolled back"
    );
}

#[test]
fn a_hook_reaching_outside_the_bridge_is_refused() {
    let s = scene();
    probe(
        &s,
        "hooks/escape.ts",
        r#"export function beforeStatusChange(e: any): void { fetch("https://example.com"); }"#,
    );
    let r = record::create(&s.org, &Actor::dev(), "probe", &[]).unwrap();
    let e =
        record::transition(&s.org, &Actor::dev(), "probe", &r.sys.id, "st_b", None).unwrap_err();
    assert!(
        matches!(&e, DomainError::RejectedByHook(m) if m.contains("ReferenceError") && m.contains("fetch")),
        "{e}"
    );
}

#[test]
fn bindings_and_sources_are_checked_before_anything_is_committed() {
    let s = scene();
    let head = s.org.repo.head().unwrap();
    let e = repo::write(
        &s.org,
        &Actor::dev(),
        "hooks/broken.ts",
        b"export function beforeStatusChange(e: any): void {\n  let = ;\n}\n",
        "broken",
    )
    .unwrap_err();
    assert!(
        matches!(&e, DomainError::CompileFailed { diagnostics, .. } if diagnostics[0].line == 2),
        "{e}"
    );
    let e = repo::write(
        &s.org,
        &Actor::dev(),
        "hooks/imports.ts",
        b"import fs from 'fs';\nexport function beforeStatusChange(): void {}\n",
        "imports",
    )
    .unwrap_err();
    assert!(
        matches!(&e, DomainError::CompileFailed { diagnostics, .. } if diagnostics[0].rule == "no-import"),
        "{e}"
    );
    assert_eq!(s.org.repo.head().unwrap(), head, "nothing committed");

    repo::write(
        &s.org,
        &Actor::dev(),
        "hooks/wrong.ts",
        b"export function onRecordCommit(): void {}\n",
        "wrong",
    )
    .unwrap();
    let e = form::apply(
        &s.org,
        &Actor::dev(),
        r#"form_id: "probe2" module_id: "tests" status_graph { initial_status_id: "st_a" statuses { status_id: "st_a" } }
           hooks { event: BEFORE_STATUS_CHANGE script_path: "hooks/wrong.ts" order: 1 enabled: true }"#,
    )
    .unwrap_err();
    assert!(
        matches!(&e, DomainError::InvalidSchema(v) if v[0].message.contains("does not export beforeStatusChange()")),
        "{e}"
    );
}

#[test]
fn compiled_scripts_are_cached_by_path_and_commit() {
    let s = scene();
    let t = trip(&s, Some("EWB-1"), "telemetry/clean.bin");
    record::transition(
        &s.org,
        &Actor::dev(),
        "linehaul_trip_gj",
        &t,
        "gated_out",
        None,
    )
    .unwrap();
    let head = s.org.repo.head().unwrap();
    let conn = Connection::open(s.org.store.path()).unwrap();
    let mut stmt = conn
        .prepare("SELECT path, commit_sha FROM _script_cache ORDER BY path")
        .unwrap();
    let rows: Vec<(String, String)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
        .unwrap()
        .map(Result::unwrap)
        .collect();
    assert_eq!(
        rows,
        [
            ("hooks/validate_gate_out.ts".to_owned(), head.clone()),
            ("hooks/verify_telemetry.ts".to_owned(), head)
        ]
    );
}

#[test]
fn an_org_script_runs_ad_hoc_and_deterministically() {
    let s = scene();
    for c in ["MAEU7654321", "CMAU1111111", "HLXU2222222"] {
        record::create(
            &s.org,
            &Actor::dev(),
            "port_yard_inventory",
            &[("container_id".into(), text(c))],
        )
        .unwrap();
    }
    let input = serde_json::json!({ "sample": 5 });
    let a = scripts::run(&s.org, &Actor::dev(), "yard_summary", &input).unwrap();
    let b = scripts::run(&s.org, &Actor::dev(), "yard_summary", &input).unwrap();
    assert_eq!(a.output["total"], 4);
    assert_eq!(a.output["discharged"], 0);
    assert_eq!(a.output["picks"].as_array().unwrap().len(), 5);
    assert_eq!(
        a.output, b.output,
        "same inputs, same commit sha → same outputs"
    );
    assert_eq!(a.logs, b.logs);
    assert_eq!(a.logs, [r#"info: summarised {"total":4}"#]);
    assert!(matches!(
        scripts::run(&s.org, &Actor::dev(), "nope", &input),
        Err(DomainError::NotFound(_))
    ));
}
