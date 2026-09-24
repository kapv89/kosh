//! M1 exit criterion: for 1,000 random form textprotos generated from the metaschema, `apply` then
//! `dump` round-trips byte-for-byte. This is also the acceptance check for open decision #6
//! (prost-reflect's text format).
//!
//! Hooks are not generated: a hook binding must name a script that exists in the repo, and hook
//! scripts arrive in M3.

use std::cell::Cell;

use kosh_domain::{form, Actor, Org};
use kosh_proto::schema::v1::{
    EnumSpec, FieldDefinition, FieldType, FormDefinition, FormOptions, ReferenceTarget,
    StatusGraph, StatusNode,
};
use kosh_proto::textproto;
use proptest::prelude::*;
use proptest::test_runner::{Config, TestRunner};

const TYPES: &[FieldType] = &[
    FieldType::String,
    FieldType::Text,
    FieldType::Integer,
    FieldType::Decimal,
    FieldType::Boolean,
    FieldType::Date,
    FieldType::Datetime,
    FieldType::Enum,
    FieldType::Reference,
    FieldType::Blob,
    FieldType::Json,
    FieldType::Signature,
];
// Includes quotes and backslashes so string escaping is exercised.
const REGEXES: &[&str] = &[
    "",
    "^[A-Z]{4}[0-9]{7}$",
    "^.+$",
    "\\d+",
    "^(a|b)*$",
    "[\"'\\\\]",
];

fn text() -> impl Strategy<Value = String> {
    "[a-zA-Z0-9 _\"'\\\\éह€-]{0,16}"
}
fn ident() -> impl Strategy<Value = String> {
    "[a-z][a-z0-9_]{1,10}"
}

#[derive(Debug, Clone)]
struct FieldSpec {
    ty: usize,
    label: String,
    description: String,
    required: bool,
    unique: bool,
    indexed: bool,
    immutable: bool,
    regex: usize,
    with_default: bool,
    int: i64,
    free: String,
    enum_values: Vec<String>,
}

fn field_spec() -> impl Strategy<Value = FieldSpec> {
    (
        (
            0..TYPES.len(),
            text(),
            text(),
            any::<bool>(),
            any::<bool>(),
            any::<bool>(),
            any::<bool>(),
        ),
        (
            0..REGEXES.len(),
            any::<bool>(),
            any::<i64>(),
            text(),
            prop::collection::btree_set(ident(), 1..4),
        ),
    )
        .prop_map(
            |(
                (ty, label, description, required, unique, indexed, immutable),
                (regex, with_default, int, free, enums),
            )| FieldSpec {
                ty,
                label,
                description,
                required,
                unique,
                indexed,
                immutable,
                regex,
                with_default,
                int,
                free,
                enum_values: enums.into_iter().collect(),
            },
        )
}

#[derive(Debug, Clone)]
struct StatusSpec {
    label: String,
    transitions: u8,
    terminal: bool,
    required: u16,
}

fn status_spec() -> impl Strategy<Value = StatusSpec> {
    (text(), any::<u8>(), any::<bool>(), any::<u16>()).prop_map(
        |(label, transitions, terminal, required)| StatusSpec {
            label,
            transitions,
            terminal,
            required,
        },
    )
}

#[derive(Debug, Clone)]
struct Spec {
    base: String,
    name: String,
    description: String,
    module: String,
    fields: Vec<FieldSpec>,
    statuses: Vec<StatusSpec>,
    initial: usize,
    options: Option<(bool, u32, bool)>,
}

fn spec() -> impl Strategy<Value = Spec> {
    (
        ident(),
        text(),
        text(),
        ident(),
        prop::collection::vec(field_spec(), 0..8),
        prop::collection::vec(status_spec(), 1..6),
        any::<usize>(),
        prop::option::of((any::<bool>(), any::<u32>(), any::<bool>())),
    )
        .prop_map(
            |(base, name, description, module, fields, statuses, initial, options)| Spec {
                base,
                name,
                description,
                module,
                fields,
                statuses,
                initial,
                options,
            },
        )
}

fn default_literal(ty: FieldType, s: &FieldSpec) -> String {
    match ty {
        FieldType::String | FieldType::Text => s.free.clone(),
        FieldType::Integer => s.int.to_string(),
        FieldType::Decimal => format!("{}.{:03}", s.int / 1000, (s.int % 1000).unsigned_abs()),
        FieldType::Boolean => (s.int % 2 == 0).to_string(),
        FieldType::Date => "2026-09-25".into(),
        FieldType::Datetime => "2026-09-25T10:00:00+05:30".into(),
        FieldType::Enum => s.enum_values[0].clone(),
        FieldType::Reference => "0192e2a4-0000-7000-8000-000000000001".into(),
        FieldType::Blob | FieldType::Signature => format!("{:016x}", s.int),
        FieldType::Json => format!("{{\"n\":{}}}", s.int),
        FieldType::Unspecified => unreachable!(),
    }
}

/// Builds a valid form from the random spec. Validity is by construction; `apply` validating it is
/// part of what is under test.
fn build(spec: &Spec, form_id: &str) -> FormDefinition {
    let fields: Vec<FieldDefinition> = spec
        .fields
        .iter()
        .enumerate()
        .map(|(i, s)| {
            let ty = TYPES[s.ty];
            FieldDefinition {
                field_id: format!("{}_{i}", spec.base),
                label: s.label.clone(),
                field_type: ty as i32,
                is_required: s.required,
                is_unique: s.unique
                    && !matches!(
                        ty,
                        FieldType::Blob | FieldType::Text | FieldType::Json | FieldType::Signature
                    ),
                validation_regex: REGEXES[s.regex].into(),
                default_value: if s.with_default {
                    default_literal(ty, s)
                } else {
                    String::new()
                },
                reference: (ty == FieldType::Reference).then(|| ReferenceTarget {
                    form_id: form_id.into(),
                    cascade_discard: s.required,
                }),
                enum_spec: (ty == FieldType::Enum).then(|| EnumSpec {
                    values: s.enum_values.clone(),
                }),
                description: s.description.clone(),
                is_indexed: s.indexed,
                is_immutable: s.immutable,
            }
        })
        .collect();
    let ids: Vec<String> = (0..spec.statuses.len())
        .map(|i| format!("s{i}_{}", spec.base))
        .collect();
    let statuses = spec
        .statuses
        .iter()
        .enumerate()
        .map(|(i, s)| StatusNode {
            status_id: ids[i].clone(),
            label: s.label.clone(),
            permitted_transitions: if s.terminal {
                vec![]
            } else {
                ids.iter()
                    .enumerate()
                    .filter(|(j, _)| s.transitions & (1 << j) != 0)
                    .map(|(_, id)| id.clone())
                    .collect()
            },
            is_terminal: s.terminal,
            required_fields: fields
                .iter()
                .enumerate()
                .filter(|(j, _)| s.required & (1 << j) != 0)
                .map(|(_, f)| f.field_id.clone())
                .collect(),
        })
        .collect();
    FormDefinition {
        form_id: form_id.into(),
        name: spec.name.clone(),
        module_id: spec.module.clone(),
        description: spec.description.clone(),
        fields,
        status_graph: Some(StatusGraph {
            initial_status_id: ids[spec.initial % ids.len()].clone(),
            statuses,
        }),
        hooks: vec![],
        options: spec.options.map(|(a, b, c)| FormOptions {
            allow_offline_create: a,
            lease_ttl_seconds: b,
            require_signature_on_upload: c,
        }),
    }
}

#[test]
fn apply_then_dump_round_trips_byte_for_byte_for_1000_random_forms() {
    let dir = tempfile::tempdir().unwrap();
    let org = Org::create(dir.path(), "roundtrip", &Actor::dev()).unwrap();
    let counter = Cell::new(0u32);
    let mut runner = TestRunner::new(Config {
        cases: 1000,
        failure_persistence: None,
        ..Config::default()
    });
    runner
        .run(&spec(), |spec| {
            let n = counter.get();
            counter.set(n + 1);
            // Every case gets its own form in the one org, so the file ends up with 1,000+ tables.
            let form_id = format!("{}_{n}", spec.base);
            let text = textproto::print(&build(&spec, &form_id));
            form::apply(&org, &Actor::dev(), &text)
                .map_err(|e| TestCaseError::fail(format!("apply failed: {e}\n{text}")))?;
            let dumped =
                form::dump(&org, &form_id).map_err(|e| TestCaseError::fail(e.to_string()))?;
            prop_assert_eq!(dumped, text);
            Ok(())
        })
        .unwrap();
    assert!(counter.get() >= 1000, "ran {} cases", counter.get());
}
