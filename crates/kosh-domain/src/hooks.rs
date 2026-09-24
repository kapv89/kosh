//! Firing hook scripts inside the transaction of the action that triggered them (build spec 6.6,
//! Part 9), and serving their bridge calls against that same transaction.

use std::time::Duration;

use kosh_hooks::{
    compile::{compile, Compiled},
    runtime::{invoke, HookError, Host, HostError, Invocation, Limits},
    value::HValue,
};
use kosh_ids::Uuid7;
use kosh_proto::rpc::v1::{DataState, Op, OrderBy, Predicate, RecordFilter};
use kosh_proto::schema::v1::{FieldType, FormDefinition, HookEvent};
use kosh_schema::values::{to_proto, FieldValue};
use kosh_store::{records, StoredRecord, Tx};
use rusqlite::{params, OptionalExtension};

use crate::{record, record::Change, Actor, DomainError, Org};

/// The exported function a binding for `event` must provide (build spec 9.2).
pub fn function_for(event: HookEvent) -> Option<&'static str> {
    Some(match event {
        HookEvent::BeforeRecordCreate => "beforeRecordCreate",
        HookEvent::BeforeRecordUpdate => "beforeRecordUpdate",
        HookEvent::OnRecordCommit => "onRecordCommit",
        HookEvent::BeforeStatusChange => "beforeStatusChange",
        HookEvent::AfterStatusChange => "afterStatusChange",
        HookEvent::BeforeUpload => "beforeUpload",
        HookEvent::BeforeClaim => "beforeClaim",
        HookEvent::BeforeDiscard => "beforeDiscard",
        HookEvent::Unspecified => return None,
    })
}

/// Compiled JS for a script at the repo's current head, through `_script_cache` keyed by
/// (path, commit sha).
pub(crate) fn compiled(tx: &Tx<'_>, org: &Org, path: &str) -> Result<Compiled, DomainError> {
    let head = org.repo.head()?;
    let cached: Option<String> = tx
        .conn()
        .query_row(
            "SELECT compiled_js FROM _script_cache WHERE path = ?1 AND commit_sha = ?2",
            params![path, head],
            |r| r.get(0),
        )
        .optional()
        .map_err(kosh_store::StoreError::from)?;
    let source = String::from_utf8_lossy(
        &org.repo
            .read_file(Some(&head), path)
            .map_err(|_| DomainError::NotFound(format!("script {path}")))?,
    )
    .into_owned();
    if let Some(js) = cached {
        // Exports are cheap to recover and not worth a column.
        let exports = compile(path, &source)
            .map(|c| c.exports)
            .unwrap_or_default();
        return Ok(Compiled { js, exports });
    }
    let c = compile(path, &source).map_err(|d| DomainError::CompileFailed {
        path: path.to_owned(),
        diagnostics: d,
    })?;
    tx.conn()
        .execute("INSERT OR REPLACE INTO _script_cache (path, commit_sha, compiled_js, compiled_at) VALUES (?1, ?2, ?3, ?4)", params![path, head, c.js, crate::now_ms()])
        .map_err(kosh_store::StoreError::from)?;
    Ok(c)
}

// ---- values ------------------------------------------------------------------------------------

fn field_to_h(ty: FieldType, v: &FieldValue) -> HValue {
    match v {
        FieldValue::Null => HValue::Null,
        FieldValue::Text(s) => HValue::String(s.clone()),
        FieldValue::Integer(i) => HValue::Number(*i as f64),
        FieldValue::Bool(b) => HValue::Bool(*b),
        FieldValue::Bytes(b) if ty == FieldType::Reference => {
            Uuid7::from_bytes(b).map_or(HValue::Bytes(b.clone()), |u| HValue::String(u.to_string()))
        }
        FieldValue::Bytes(b) => HValue::Bytes(b.clone()),
    }
}

/// A record as hooks see it: system values under `_`-prefixed keys, fields by id.
pub fn record_to_h(form: &FormDefinition, r: &StoredRecord) -> HValue {
    let s = &r.sys;
    let mut kv = vec![
        ("_id".to_owned(), HValue::String(s.id.to_string())),
        ("_status".to_owned(), HValue::String(s.status.clone())),
        (
            "_data_state".to_owned(),
            HValue::String(s.data_state.as_str().to_owned()),
        ),
        ("_rev".to_owned(), HValue::Number(s.rev as f64)),
        (
            "_owner_node".to_owned(),
            HValue::String(s.owner_node.to_string()),
        ),
        (
            "_created_at".to_owned(),
            HValue::Number(s.created_at as f64),
        ),
        (
            "_updated_at".to_owned(),
            HValue::Number(s.updated_at as f64),
        ),
    ];
    for f in &form.fields {
        kv.push((
            f.field_id.clone(),
            field_to_h(
                f.field_type(),
                r.field(&f.field_id).unwrap_or(&FieldValue::Null),
            ),
        ));
    }
    HValue::Object(kv)
}

fn h_to_field(form: &FormDefinition, field_id: &str, v: &HValue) -> Result<Change, String> {
    let def = form
        .fields
        .iter()
        .find(|f| f.field_id == field_id)
        .ok_or_else(|| format!("form {} has no field {field_id}", form.form_id))?;
    let ty = def.field_type();
    Ok(Change::Set(match v {
        HValue::Null => return Ok(Change::Unset),
        HValue::String(s) => FieldValue::Text(s.clone()),
        HValue::Bool(b) => FieldValue::Bool(*b),
        HValue::Bytes(b) => FieldValue::Bytes(b.clone()),
        HValue::Number(n) if ty == FieldType::Integer => {
            if n.fract() != 0.0 || !n.is_finite() {
                return Err(format!("{field_id}: {n} is not an integer"));
            }
            FieldValue::Integer(*n as i64)
        }
        HValue::Number(n) => FieldValue::Text(n.to_string()),
        other if ty == FieldType::Json => FieldValue::Text(other.to_json().to_string()),
        _ => {
            return Err(format!(
                "{field_id}: arrays and objects only fit JSON fields"
            ))
        }
    }))
}

fn h_filter(form: &FormDefinition, v: &HValue) -> Result<RecordFilter, String> {
    let mut f = RecordFilter::default();
    if matches!(v, HValue::Null) {
        return Ok(f);
    }
    let strings = |x: Option<&HValue>| -> Vec<String> {
        match x {
            Some(HValue::Array(a)) => a
                .iter()
                .filter_map(|i| i.as_str().map(str::to_owned))
                .collect(),
            _ => vec![],
        }
    };
    f.status_in = strings(v.get("status_in"));
    for s in strings(v.get("data_state_in")) {
        f.data_state_in.push(match s.as_str() {
            "draft" => DataState::Draft,
            "uploaded" => DataState::Uploaded,
            "downloaded" => DataState::Downloaded,
            "discarded" => DataState::Discarded,
            other => return Err(format!("{other:?} is not a data state")),
        } as i32);
    }
    f.include_discarded = matches!(v.get("include_discarded"), Some(HValue::Bool(true)));
    if let Some(HValue::Array(preds)) = v.get("where") {
        for p in preds {
            let field = p
                .get("field")
                .and_then(HValue::as_str)
                .ok_or("where[].field is required")?
                .to_owned();
            let op = match p.get("op").and_then(HValue::as_str).unwrap_or("EQ") {
                "EQ" | "=" => Op::Eq,
                "NE" | "!=" => Op::Ne,
                "LT" | "<" => Op::Lt,
                "LTE" | "<=" => Op::Lte,
                "GT" | ">" => Op::Gt,
                "GTE" | ">=" => Op::Gte,
                "IN" => Op::In,
                "LIKE" => Op::Like,
                "IS_NULL" => Op::IsNull,
                "NOT_NULL" => Op::NotNull,
                other => return Err(format!("unknown operator {other}")),
            };
            let conv = |x: &HValue| -> Result<kosh_proto::rpc::v1::Value, String> {
                if field.starts_with('_') {
                    return Ok(to_proto(&match x {
                        HValue::String(s) => FieldValue::Text(s.clone()),
                        HValue::Number(n) => FieldValue::Integer(*n as i64),
                        _ => FieldValue::Null,
                    }));
                }
                match h_to_field(form, &field, x)? {
                    Change::Set(fv) => Ok(to_proto(&fv)),
                    Change::Unset => Ok(to_proto(&FieldValue::Null)),
                }
            };
            let value = p.get("value").map(conv).transpose()?;
            let values = match p.get("values") {
                Some(HValue::Array(a)) => a.iter().map(conv).collect::<Result<_, _>>()?,
                _ => vec![],
            };
            f.r#where.push(Predicate {
                field,
                op: op as i32,
                value,
                values,
            });
        }
    }
    if let Some(HValue::Array(order)) = v.get("order_by") {
        for o in order {
            let field = o
                .get("field")
                .and_then(HValue::as_str)
                .ok_or("order_by[].field is required")?
                .to_owned();
            f.order_by.push(OrderBy {
                field,
                descending: matches!(o.get("descending"), Some(HValue::Bool(true))),
            });
        }
    }
    Ok(f)
}

// ---- the host ------------------------------------------------------------------------------------

pub(crate) struct DomainHost<'a, 't> {
    pub tx: &'a Tx<'t>,
    pub org: &'a Org,
    pub actor: &'a Actor,
    pub logs: Vec<String>,
    pub context: String,
}

impl DomainHost<'_, '_> {
    fn form(&self, form_id: &str) -> Result<FormDefinition, HostError> {
        self.tx
            .form(form_id)
            .map_err(|e| HostError::new(e.to_string()))?
            .map(|a| a.form)
            .ok_or_else(|| HostError::new(format!("no form {form_id}")))
    }
}

impl Host for DomainHost<'_, '_> {
    fn query(
        &mut self,
        form_id: &str,
        filter: &HValue,
        max_rows: usize,
    ) -> Result<HValue, HostError> {
        let form = self.form(form_id)?;
        let f = h_filter(&form, filter).map_err(HostError::new)?;
        let rows = records::list(self.tx.conn(), &form, &f, (max_rows + 1) as u32, 0)
            .map_err(|e| HostError::new(e.to_string()))?;
        if rows.len() > max_rows {
            return Err(HostError {
                message: format!("query on {form_id} matched more than {max_rows} rows"),
                fatal: true,
            });
        }
        Ok(HValue::Array(
            rows.iter().map(|r| record_to_h(&form, r)).collect(),
        ))
    }

    fn get(&mut self, form_id: &str, id: &str) -> Result<HValue, HostError> {
        let form = self.form(form_id)?;
        let id =
            Uuid7::parse(id).ok_or_else(|| HostError::new(format!("{id:?} is not a record id")))?;
        let row =
            records::get(self.tx.conn(), &form, &id).map_err(|e| HostError::new(e.to_string()))?;
        Ok(row.map_or(HValue::Null, |r| record_to_h(&form, &r)))
    }

    /// Stages an insert (no `_id`) or update (with `_id`) in the current transaction, validated
    /// immediately. It does not fire the target form's hooks (open decision #4).
    fn mutate(&mut self, form_id: &str, rec: &HValue) -> Result<HValue, HostError> {
        let form = self.form(form_id)?;
        let HValue::Object(kv) = rec else {
            return Err(HostError::new("mutate needs a record object"));
        };
        let mut id = None;
        let mut changes = Vec::new();
        for (k, v) in kv {
            if k == "_id" {
                id = Some(
                    v.as_str()
                        .and_then(Uuid7::parse)
                        .ok_or_else(|| HostError::new("_id must be a record id"))?,
                );
            } else if k.starts_with('_') {
                return Err(HostError::new(format!("hooks cannot set system column {k}; business status changes go through transitions")));
            } else {
                changes.push((k.clone(), h_to_field(&form, k, v).map_err(HostError::new)?));
            }
        }
        let r = match id {
            Some(id) => record::update_in(
                self.tx,
                self.org,
                self.actor,
                form_id,
                &id,
                &changes,
                None,
                record::Hooks::Skip,
            ),
            None => record::create_in(
                self.tx,
                self.org,
                self.actor,
                form_id,
                &changes,
                record::Hooks::Skip,
            ),
        };
        r.map(|r| record_to_h(&form, &r))
            .map_err(|e| HostError::new(e.to_string()))
    }

    fn wasm_call(
        &mut self,
        module: &str,
        function: &str,
        input: &[u8],
        remaining: Duration,
    ) -> Result<Vec<u8>, HostError> {
        let wasm = self
            .org
            .repo
            .read_file(None, &format!("wasm/{module}.wasm"))
            .map_err(|_| HostError {
                message: format!("wasm module {module} not found"),
                fatal: true,
            })?;
        let fuel = self
            .org
            .config
            .hook_limits
            .as_ref()
            .map(|l| l.wasm_fuel)
            .filter(|f| *f > 0)
            .unwrap_or(kosh_wasm::DEFAULT_FUEL);
        kosh_wasm::runtime()
            .call(&wasm, function, input, fuel, remaining)
            .map_err(|e| HostError {
                message: format!("{module}.{function}: {e}"),
                fatal: true,
            })
    }

    fn log(&mut self, level: &str, message: &str, data: &HValue) {
        let line = if matches!(data, HValue::Null) {
            format!("{level}: {message}")
        } else {
            format!("{level}: {message} {}", data.to_json())
        };
        tracing::info!(target: "kosh::hooks", org = %self.org.id, context = %self.context, "{line}");
        self.logs.push(line);
    }
}

pub(crate) fn map_error(e: HookError) -> DomainError {
    match e {
        HookError::Failed(m) => DomainError::RejectedByHook(m),
        HookError::Exception(m) => DomainError::RejectedByHook(format!("hook error: {m}")),
        HookError::MissingExport(f) => {
            DomainError::RejectedByHook(format!("hook error: script does not export {f}()"))
        }
        HookError::Limit(which) => DomainError::HookLimitExceeded(which.to_owned()),
        HookError::Wasm(reason) => DomainError::WasmFailed(reason),
        HookError::Internal(m) => DomainError::Internal(format!("hook runtime: {m}")),
    }
}

fn seed(parts: &[&[u8]]) -> u32 {
    let mut all = Vec::new();
    for p in parts {
        all.extend_from_slice(p);
    }
    let h = kosh_ids::blake2s256(&all);
    u32::from_le_bytes([h[0], h[1], h[2], h[3]])
}

/// What a firing is about.
pub(crate) struct Firing<'r> {
    pub event: HookEvent,
    pub record: &'r StoredRecord,
    pub previous: Option<&'r StoredRecord>,
    pub from_status: Option<&'r str>,
    pub to_status: Option<&'r str>,
}

/// Runs every enabled binding for the event, in `order` then path order. The first refusal
/// aborts: the caller returns the error and the whole transaction rolls back.
pub(crate) fn fire(
    tx: &Tx<'_>,
    org: &Org,
    actor: &Actor,
    form: &FormDefinition,
    f: Firing<'_>,
) -> Result<(), DomainError> {
    let mut bindings: Vec<_> = form
        .hooks
        .iter()
        .filter(|h| h.enabled && h.event == f.event as i32)
        .collect();
    if bindings.is_empty() {
        return Ok(());
    }
    bindings.sort_by(|a, b| (a.order, &a.script_path).cmp(&(b.order, &b.script_path)));
    let function = function_for(f.event).expect("bound events are specified");
    let now = crate::now_ms();
    let str_or_null = |s: Option<&str>| s.map_or(HValue::Null, |s| HValue::String(s.to_owned()));
    let event = HValue::Object(vec![
        ("form_id".into(), HValue::String(form.form_id.clone())),
        (
            "event".into(),
            HValue::String(f.event.as_str_name().to_owned()),
        ),
        ("record".into(), record_to_h(form, f.record)),
        (
            "previous".into(),
            f.previous.map_or(HValue::Null, |p| record_to_h(form, p)),
        ),
        ("from_status".into(), str_or_null(f.from_status)),
        ("to_status".into(), str_or_null(f.to_status)),
        (
            "actor".into(),
            HValue::Object(vec![
                ("user_id".into(), HValue::String(actor.user_id.to_string())),
                ("node_id".into(), HValue::String(actor.node_id.to_string())),
                (
                    "agent_id".into(),
                    actor
                        .agent_id
                        .map_or(HValue::Null, |a| HValue::String(a.to_string())),
                ),
            ]),
        ),
        ("now".into(), HValue::Number(now as f64)),
    ]);
    let limits = org
        .config
        .hook_limits
        .as_ref()
        .filter(|l| l.wall_clock_ms > 0)
        .map(|l| Limits {
            wall_clock: Duration::from_millis(u64::from(l.wall_clock_ms.min(30_000))),
            ..Limits::HOOK
        })
        .unwrap_or(Limits::HOOK);
    for b in bindings {
        let c = compiled(tx, org, &b.script_path)?;
        let mut host = DomainHost {
            tx,
            org,
            actor,
            logs: Vec::new(),
            context: format!("{}:{}", b.script_path, function),
        };
        let inv = Invocation {
            js: c.js,
            function: function.to_owned(),
            arg: event.clone(),
            event: event.clone(),
            now_ms: now,
            seed: seed(&[
                f.record.sys.id.as_bytes(),
                &f.record.sys.rev.to_le_bytes(),
                function.as_bytes(),
            ]),
            role: "primary",
            limits,
        };
        invoke(inv, &mut host).map_err(map_error)?;
    }
    Ok(())
}

/// Checks at form apply that every binding's script exists, compiles, and exports the function
/// its event needs (build spec 9.2).
pub(crate) fn check_bindings(org: &Org, form: &FormDefinition) -> Result<(), DomainError> {
    for (i, b) in form.hooks.iter().enumerate() {
        let event = HookEvent::try_from(b.event).unwrap_or(HookEvent::Unspecified);
        let Some(function) = function_for(event) else {
            continue;
        };
        let source = org
            .repo
            .read_file(None, &b.script_path)
            .map_err(|_| DomainError::NotFound(format!("script {}", b.script_path)))?;
        let c = compile(&b.script_path, &String::from_utf8_lossy(&source)).map_err(|d| {
            DomainError::CompileFailed {
                path: b.script_path.clone(),
                diagnostics: d,
            }
        })?;
        if !c.exports.iter().any(|e| e == function) {
            return Err(DomainError::InvalidSchema(vec![kosh_schema::SchemaError {
                path: format!("hooks[{i}]"),
                message: format!(
                    "{} is bound to {} but does not export {function}()",
                    b.script_path,
                    event.as_str_name()
                ),
            }]));
        }
    }
    Ok(())
}
