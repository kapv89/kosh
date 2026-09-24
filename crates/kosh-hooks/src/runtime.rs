//! Running a compiled hook or org script in Boa (build spec 9.1–9.4).
//!
//! Each invocation gets a fresh Boa context on its own thread. The bridge calls (`kosh.db.*`,
//! `kosh.wasm.call`, `kosh.log`) are synchronous requests over a channel to the calling thread,
//! which owns the open SQLite transaction and serves them against it — so a hook reads and writes
//! inside the transaction of the action that fired it, and nothing it does survives a rollback.
//!
//! What the script can reach is exactly the bridge. There is no filesystem, network, process,
//! timer, `eval`, `Function` or `console`: those names are getters that throw `ReferenceError`,
//! compiling strings is refused by the host hooks, and `globalThis` is frozen. `Date` and
//! `Math.random` are pinned to the transaction, so a run is deterministic.
//!
//! Limits (build spec 9.4): wall clock through the compiler-injected tick; recursion and stack
//! through Boa's runtime limits; query and mutation counts and query size here. Crossing a limit,
//! `kosh.fail`, and a wasm failure all raise uncatchable engine errors: a script cannot catch its
//! way past them.

use std::{
    cell::RefCell,
    rc::Rc,
    sync::mpsc::{self, Receiver, RecvTimeoutError, Sender},
    time::{Duration, Instant},
};

use boa_engine::{
    context::HostHooks, error::PanicError, js_string, object::FunctionObjectBuilder, realm::Realm,
    vm::RuntimeLimits, Context, JsNativeError, JsObject, JsResult, JsString, JsValue,
    NativeFunction, Source,
};

use crate::value::{from_js, to_js, HValue};

/// Per-invocation limits (build spec 9.4).
#[derive(Debug, Clone, Copy)]
pub struct Limits {
    pub wall_clock: Duration,
    pub recursion: usize,
    pub max_queries: u32,
    pub max_mutations: u32,
    pub max_rows: usize,
}

impl Limits {
    /// Hooks: 2 s, recursion 512, 100 queries, 1,000 mutations, 10,000 rows per query.
    pub const HOOK: Limits = Limits {
        wall_clock: Duration::from_secs(2),
        recursion: 512,
        max_queries: 100,
        max_mutations: 1_000,
        max_rows: 10_000,
    };
    /// Org scripts run ad hoc: 60 s.
    pub const SCRIPT: Limits = Limits {
        wall_clock: Duration::from_secs(60),
        ..Limits::HOOK
    };
}

/// One call into a compiled script.
#[derive(Debug, Clone)]
pub struct Invocation {
    /// Output of `compile::compile`: an expression evaluating to the exports object.
    pub js: String,
    /// The exported function to call.
    pub function: String,
    /// Its single argument: the event for hooks, the input for org scripts.
    pub arg: HValue,
    /// `kosh.event`: the frozen event for hooks, null for org scripts.
    pub event: HValue,
    /// Transaction start time; `kosh.now()` and `Date.now()` return it.
    pub now_ms: i64,
    /// Seeds `Math.random`, from the transaction id.
    pub seed: u32,
    /// `kosh.env.role`.
    pub role: &'static str,
    pub limits: Limits,
}

/// An error from the host side of a bridge call, surfaced to the script as a catchable `Error`
/// unless `fatal`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HostError {
    pub message: String,
    /// Aborts the invocation and the transaction regardless of `try/catch` (wasm failures).
    pub fatal: bool,
}

impl HostError {
    pub fn new(message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
            fatal: false,
        }
    }
}

/// The calling side of the bridge, implemented by kosh-domain over the open transaction.
pub trait Host {
    fn query(
        &mut self,
        form_id: &str,
        filter: &HValue,
        max_rows: usize,
    ) -> Result<HValue, HostError>;
    fn get(&mut self, form_id: &str, id: &str) -> Result<HValue, HostError>;
    fn mutate(&mut self, form_id: &str, record: &HValue) -> Result<HValue, HostError>;
    fn wasm_call(
        &mut self,
        module: &str,
        function: &str,
        input: &[u8],
        remaining: Duration,
    ) -> Result<Vec<u8>, HostError>;
    fn log(&mut self, level: &str, message: &str, data: &HValue);
}

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum HookError {
    /// `kosh.fail(message)`. The message is user-facing.
    #[error("{0}")]
    Failed(String),
    /// An uncaught exception, including `ReferenceError` for anything outside the bridge.
    #[error("{0}")]
    Exception(String),
    /// A limit of build spec 9.4: `wall_clock`, `recursion`, `stack`, `queries`, `mutations`, `rows`.
    #[error("hook limit exceeded: {0}")]
    Limit(&'static str),
    /// A wasm module ran out of fuel or trapped.
    #[error("wasm failed: {0}")]
    Wasm(String),
    /// The script does not export the function its binding names.
    #[error("script does not export {0}()")]
    MissingExport(String),
    #[error("internal: {0}")]
    Internal(String),
}

enum Req {
    Query {
        form_id: String,
        filter: HValue,
    },
    Get {
        form_id: String,
        id: String,
    },
    Mutate {
        form_id: String,
        record: HValue,
    },
    Wasm {
        module: String,
        function: String,
        input: Vec<u8>,
        remaining: Duration,
    },
    Log {
        level: String,
        message: String,
        data: HValue,
    },
    Done(Result<HValue, HookError>),
}

struct Link {
    req: Sender<Req>,
    resp: Receiver<Result<HValue, HostError>>,
    deadline: Instant,
    limits: Limits,
    queries: u32,
    mutations: u32,
    /// The first reason the run must end; sticky, so every later tick ends it too.
    abort: Option<HookError>,
}

thread_local! {
    static LINK: RefCell<Option<Link>> = const { RefCell::new(None) };
}

const ABORT: &str = "kosh: invocation aborted";

fn abort(e: HookError) -> boa_engine::JsError {
    LINK.with(|l| {
        if let Some(link) = l.borrow_mut().as_mut() {
            link.abort.get_or_insert(e);
        }
    });
    PanicError::new(ABORT).into()
}

fn call_host(req: Req) -> JsResult<HValue> {
    LINK.with(|l| {
        let l = l.borrow();
        let link = l.as_ref().expect("link installed");
        link.req
            .send(req)
            .map_err(|_| JsNativeError::error().with_message("host went away"))?;
        match link.resp.recv() {
            Ok(Ok(v)) => Ok(v),
            Ok(Err(e)) if e.fatal => Err(PanicError::new(e.message).into()),
            Ok(Err(e)) => Err(JsNativeError::error().with_message(e.message).into()),
            Err(_) => Err(JsNativeError::error().with_message("host went away").into()),
        }
    })
    .map_err(|e: boa_engine::JsError| {
        // A fatal host error ends the invocation as a wasm failure.
        if let Some(p) = e.as_engine() {
            let msg = p.to_string();
            if !msg.contains(ABORT) {
                return abort(HookError::Wasm(
                    msg.trim_start_matches("EnginePanic: ").to_owned(),
                ));
            }
        }
        e
    })
}

fn arg_string(args: &[JsValue], i: usize, what: &str) -> JsResult<String> {
    args.get(i)
        .and_then(|v| v.as_string())
        .map(|s| s.to_std_string_escaped())
        .ok_or_else(|| {
            JsNativeError::typ()
                .with_message(format!("{what} must be a string"))
                .into()
        })
}

fn native_tick(_: &JsValue, _: &[JsValue], _: &mut Context) -> JsResult<JsValue> {
    let expired = LINK.with(|l| {
        let l = l.borrow();
        let link = l.as_ref().expect("link installed");
        link.abort.is_some() || Instant::now() >= link.deadline
    });
    if expired {
        return Err(abort(HookError::Limit("wall_clock")));
    }
    Ok(JsValue::undefined())
}

fn native_fail(_: &JsValue, args: &[JsValue], ctx: &mut Context) -> JsResult<JsValue> {
    let message = match args.first() {
        Some(v) if !v.is_undefined() => v.to_string(ctx)?.to_std_string_escaped(),
        _ => "rejected by hook".to_owned(),
    };
    Err(abort(HookError::Failed(message)))
}

fn native_query(_: &JsValue, args: &[JsValue], ctx: &mut Context) -> JsResult<JsValue> {
    let form_id = arg_string(args, 0, "formId")?;
    let filter = match args.get(1) {
        Some(v) => from_js(v, ctx)?,
        None => HValue::Null,
    };
    let over = LINK.with(|l| {
        let mut l = l.borrow_mut();
        let link = l.as_mut().expect("link installed");
        link.queries += 1;
        link.queries > link.limits.max_queries
    });
    if over {
        return Err(abort(HookError::Limit("queries")));
    }
    let rows = call_host(Req::Query { form_id, filter })?;
    to_js(&rows, ctx)
}

fn native_get(_: &JsValue, args: &[JsValue], ctx: &mut Context) -> JsResult<JsValue> {
    let form_id = arg_string(args, 0, "formId")?;
    let id = arg_string(args, 1, "id")?;
    let row = call_host(Req::Get { form_id, id })?;
    to_js(&row, ctx)
}

fn native_mutate(_: &JsValue, args: &[JsValue], ctx: &mut Context) -> JsResult<JsValue> {
    let form_id = arg_string(args, 0, "formId")?;
    let record = match args.get(1) {
        Some(v) => from_js(v, ctx)?,
        None => {
            return Err(JsNativeError::typ()
                .with_message("mutate needs a record")
                .into())
        }
    };
    let over = LINK.with(|l| {
        let mut l = l.borrow_mut();
        let link = l.as_mut().expect("link installed");
        link.mutations += 1;
        link.mutations > link.limits.max_mutations
    });
    if over {
        return Err(abort(HookError::Limit("mutations")));
    }
    call_host(Req::Mutate { form_id, record })?;
    Ok(JsValue::undefined())
}

fn native_wasm(_: &JsValue, args: &[JsValue], ctx: &mut Context) -> JsResult<JsValue> {
    let module = arg_string(args, 0, "module")?;
    let function = arg_string(args, 1, "fn")?;
    let input = match args.get(2).map(|v| from_js(v, ctx)).transpose()? {
        Some(HValue::Bytes(b)) => b,
        _ => {
            return Err(JsNativeError::typ()
                .with_message("wasm input must be a Uint8Array")
                .into())
        }
    };
    let remaining = LINK.with(|l| {
        l.borrow()
            .as_ref()
            .expect("link installed")
            .deadline
            .saturating_duration_since(Instant::now())
    });
    let out = call_host(Req::Wasm {
        module,
        function,
        input,
        remaining,
    })?;
    to_js(&out, ctx)
}

fn native_log(_: &JsValue, args: &[JsValue], ctx: &mut Context) -> JsResult<JsValue> {
    let level = args
        .first()
        .map(|v| v.to_string(ctx).map(|s| s.to_std_string_escaped()))
        .transpose()?
        .unwrap_or_else(|| "info".into());
    let message = args
        .get(1)
        .map(|v| v.to_string(ctx).map(|s| s.to_std_string_escaped()))
        .transpose()?
        .unwrap_or_default();
    let data = args
        .get(2)
        .map(|v| from_js(v, ctx))
        .transpose()?
        .unwrap_or(HValue::Null);
    call_host(Req::Log {
        level,
        message,
        data,
    })?;
    Ok(JsValue::undefined())
}

/// Refuses every attempt to compile a string: `eval`, `new Function`, and the same reached
/// through `(function () {}).constructor`.
struct NoStringCompilation;

impl HostHooks for NoStringCompilation {
    fn ensure_can_compile_strings(
        &self,
        _realm: Realm,
        _parameters: &[JsString],
        _body: &JsString,
        _direct: bool,
        _context: &mut Context,
    ) -> JsResult<()> {
        Err(JsNativeError::eval()
            .with_message("compiling strings is not available to hooks and scripts")
            .into())
    }
}

/// Names that exist in other JavaScript environments and must not here. Each becomes a getter on
/// the frozen global object that throws `ReferenceError`, so both `fetch()` and
/// `globalThis.fetch` fail loudly rather than quietly yielding `undefined`.
pub const BANNED_GLOBALS: &[&str] = &[
    "eval",
    "Function",
    "fetch",
    "XMLHttpRequest",
    "WebSocket",
    "EventSource",
    "require",
    "module",
    "exports",
    "process",
    "console",
    "setTimeout",
    "setInterval",
    "setImmediate",
    "clearTimeout",
    "clearInterval",
    "queueMicrotask",
    "importScripts",
    "window",
    "self",
    "global",
    "Deno",
    "Bun",
    "WebAssembly",
    "SharedArrayBuffer",
    "Atomics",
];

/// Builds the bridge from the natives, pins time and randomness, bans globals, and freezes the
/// global object. Runs once per context, before the script.
const SETUP: &str = r#"
(function (n, banned) {
  "use strict";
  const freeze = (o) => {
    Object.freeze(o);
    for (const k of Object.getOwnPropertyNames(o)) {
      const v = o[k];
      // Typed arrays with elements cannot be frozen; they are copies, so mutating one changes
      // nothing on the host side.
      if (v !== null && typeof v === "object" && ArrayBuffer.isView(v)) continue;
      if (v !== null && (typeof v === "object" || typeof v === "function") && !Object.isFrozen(v)) freeze(v);
    }
    return o;
  };
  const strict = (target, path) => new Proxy(freeze(target), {
    get(t, p, r) {
      if (typeof p === "string" && !(p in t)) throw new ReferenceError(path + "." + p + " is not part of the Kosh host bridge");
      return Reflect.get(t, p, r);
    },
    set() { throw new TypeError(path + " is read-only"); },
    defineProperty() { throw new TypeError(path + " is read-only"); },
    deleteProperty() { throw new TypeError(path + " is read-only"); },
  });
  const now = n.now;
  const kosh = strict({
    db: strict({ query: n.query, get: n.get, mutate: n.mutate }, "kosh.db"),
    fail: n.fail,
    event: n.event === null ? null : freeze(n.event),
    log: n.log,
    wasm: strict({ call: n.wasm }, "kosh.wasm"),
    now: () => now,
    env: strict({ role: n.role }, "kosh.env"),
  }, "kosh");

  const RealDate = Date;
  function KoshDate(...a) {
    if (!new.target) return new RealDate(now).toString();
    return a.length ? new RealDate(...a) : new RealDate(now);
  }
  KoshDate.prototype = RealDate.prototype;
  KoshDate.now = () => now;
  KoshDate.UTC = RealDate.UTC;
  KoshDate.parse = RealDate.parse;
  Object.defineProperty(globalThis, "Date", { value: KoshDate, writable: false, configurable: false });

  let s = (n.seed >>> 0) || 0x9e3779b9;
  Math.random = function () {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
  Object.freeze(Math);

  for (const name of banned) {
    Object.defineProperty(globalThis, name, {
      get() { throw new ReferenceError(name + " is not available to hooks and scripts"); },
      configurable: false,
    });
  }
  Object.defineProperty(globalThis, "kosh", { value: kosh, writable: false, configurable: false, enumerable: true });
  Object.freeze(globalThis);
})
"#;

fn native(
    ctx: &mut Context,
    f: fn(&JsValue, &[JsValue], &mut Context) -> JsResult<JsValue>,
    name: &str,
    len: usize,
) -> JsValue {
    FunctionObjectBuilder::new(ctx.realm(), NativeFunction::from_fn_ptr(f))
        .name(JsString::from(name))
        .length(len)
        .constructor(false)
        .build()
        .into()
}

fn describe(e: &boa_engine::JsError, ctx: &mut Context) -> HookError {
    if let Some(eng) = e.as_engine() {
        let msg = eng.to_string();
        if msg.contains("recursive calls") {
            return HookError::Limit("recursion");
        }
        if msg.contains("stack size") {
            return HookError::Limit("stack");
        }
        if msg.contains("iteration loops") {
            return HookError::Limit("wall_clock");
        }
        return HookError::Internal(msg);
    }
    match e.try_native(ctx) {
        Ok(native) => HookError::Exception(native.to_string()),
        Err(_) => HookError::Exception(e.to_string()),
    }
}

fn run(inv: Invocation, link: Link) -> Result<HValue, HookError> {
    LINK.with(|l| *l.borrow_mut() = Some(link));
    let result = (|| {
        let mut ctx = Context::builder()
            .host_hooks(Rc::new(NoStringCompilation))
            .build()
            .map_err(|e| HookError::Internal(e.to_string()))?;
        let mut limits = RuntimeLimits::default();
        limits.set_recursion_limit(inv.limits.recursion);
        ctx.set_runtime_limits(limits);
        let tick = native(&mut ctx, native_tick, crate::compile::TICK, 0);
        ctx.register_global_property(
            JsString::from(crate::compile::TICK),
            tick,
            boa_engine::property::Attribute::empty(),
        )
        .map_err(|e| HookError::Internal(e.to_string()))?;

        let setup = (|| -> JsResult<()> {
            let n = JsObject::with_object_proto(ctx.intrinsics());
            for (name, f, len) in [
                (
                    "query",
                    native_query as fn(&JsValue, &[JsValue], &mut Context) -> JsResult<JsValue>,
                    2,
                ),
                ("get", native_get, 2),
                ("mutate", native_mutate, 2),
                ("fail", native_fail, 1),
                ("log", native_log, 3),
                ("wasm", native_wasm, 3),
            ] {
                let v = native(&mut ctx, f, name, len);
                n.create_data_property_or_throw(JsString::from(name), v, &mut ctx)?;
            }
            let event = to_js(&inv.event, &mut ctx)?;
            n.create_data_property_or_throw(js_string!("event"), event, &mut ctx)?;
            n.create_data_property_or_throw(
                js_string!("now"),
                JsValue::from(inv.now_ms as f64),
                &mut ctx,
            )?;
            n.create_data_property_or_throw(js_string!("seed"), JsValue::from(inv.seed), &mut ctx)?;
            n.create_data_property_or_throw(
                js_string!("role"),
                JsValue::from(JsString::from(inv.role)),
                &mut ctx,
            )?;
            let banned = to_js(
                &HValue::Array(
                    BANNED_GLOBALS
                        .iter()
                        .map(|s| HValue::String((*s).to_owned()))
                        .collect(),
                ),
                &mut ctx,
            )?;
            let f = ctx.eval(Source::from_bytes(SETUP))?;
            let f = f
                .as_callable()
                .ok_or_else(|| JsNativeError::typ().with_message("setup is not callable"))?;
            f.call(&JsValue::undefined(), &[n.into(), banned], &mut ctx)?;
            Ok(())
        })();
        setup.map_err(|e| HookError::Internal(format!("bridge setup: {e}")))?;

        let exports = ctx
            .eval(Source::from_bytes(inv.js.as_bytes()))
            .map_err(|e| describe(&e, &mut ctx))?;
        let exports = exports
            .as_object()
            .ok_or_else(|| HookError::Internal("script did not evaluate to its exports".into()))?;
        let f = exports
            .get(JsString::from(inv.function.as_str()), &mut ctx)
            .map_err(|e| describe(&e, &mut ctx))?;
        let f = f
            .as_callable()
            .ok_or_else(|| HookError::MissingExport(inv.function.clone()))?;
        let arg = to_js(&inv.arg, &mut ctx).map_err(|e| HookError::Internal(e.to_string()))?;
        let out = f
            .call(&JsValue::undefined(), &[arg], &mut ctx)
            .map_err(|e| describe(&e, &mut ctx))?;
        from_js(&out, &mut ctx).map_err(|e| describe(&e, &mut ctx))
    })();
    let abort = LINK.with(|l| l.borrow_mut().take().and_then(|link| link.abort));
    // A sticky abort (fail, limit, wasm) wins over whatever the engine reported on the way out.
    match abort {
        Some(e) => Err(e),
        None => result,
    }
}

/// Runs one invocation to completion, serving its bridge calls from `host` on this thread.
pub fn invoke(inv: Invocation, host: &mut dyn Host) -> Result<HValue, HookError> {
    let deadline = Instant::now() + inv.limits.wall_clock;
    let max_rows = inv.limits.max_rows;
    let (req_tx, req_rx) = mpsc::channel::<Req>();
    let (resp_tx, resp_rx) = mpsc::channel::<Result<HValue, HostError>>();
    let done_tx = req_tx.clone();
    let limits = inv.limits;
    std::thread::Builder::new()
        .name("kosh-hook".into())
        .stack_size(16 * 1024 * 1024)
        .spawn(move || {
            let link = Link {
                req: req_tx,
                resp: resp_rx,
                deadline,
                limits,
                queries: 0,
                mutations: 0,
                abort: None,
            };
            let r = run(inv, link);
            let _ = done_tx.send(Req::Done(r));
        })
        .map_err(|e| HookError::Internal(format!("spawn: {e}")))?;

    // Grace beyond the deadline for a script stuck inside one long builtin call, which the tick
    // cannot interrupt. Past it the transaction is abandoned; the thread ends at its next tick.
    let give_up = deadline + Duration::from_secs(3);
    loop {
        let wait = give_up.saturating_duration_since(Instant::now());
        let req = match req_rx.recv_timeout(wait) {
            Ok(r) => r,
            Err(RecvTimeoutError::Timeout) => return Err(HookError::Limit("wall_clock")),
            Err(RecvTimeoutError::Disconnected) => {
                return Err(HookError::Internal(
                    "hook thread ended without a result".into(),
                ))
            }
        };
        let reply = match req {
            Req::Done(r) => return r,
            Req::Query { form_id, filter } => host.query(&form_id, &filter, max_rows),
            Req::Get { form_id, id } => host.get(&form_id, &id),
            Req::Mutate { form_id, record } => host.mutate(&form_id, &record),
            Req::Wasm {
                module,
                function,
                input,
                remaining,
            } => host
                .wasm_call(&module, &function, &input, remaining)
                .map(HValue::Bytes),
            Req::Log {
                level,
                message,
                data,
            } => {
                host.log(&level, &message, &data);
                Ok(HValue::Null)
            }
        };
        if resp_tx.send(reply).is_err() {
            return Err(HookError::Internal("hook thread went away".into()));
        }
    }
}
