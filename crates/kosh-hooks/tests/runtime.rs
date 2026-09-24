//! The hook runtime against a fake host: the sandbox surface, limits, and determinism.

use std::time::{Duration, Instant};

use kosh_hooks::{
    compile::compile,
    runtime::{invoke, HookError, Host, HostError, Invocation, Limits},
    value::HValue,
};

#[derive(Default)]
struct Fake {
    mutations: Vec<(String, HValue)>,
    logs: Vec<String>,
    wasm_fatal: bool,
}

impl Host for Fake {
    fn query(
        &mut self,
        form_id: &str,
        _filter: &HValue,
        _max_rows: usize,
    ) -> Result<HValue, HostError> {
        Ok(HValue::Array(vec![HValue::Object(vec![(
            "form".into(),
            HValue::String(form_id.into()),
        )])]))
    }
    fn get(&mut self, _form_id: &str, id: &str) -> Result<HValue, HostError> {
        if id == "missing" {
            Ok(HValue::Null)
        } else {
            Err(HostError::new(format!("bad id {id}")))
        }
    }
    fn mutate(&mut self, form_id: &str, record: &HValue) -> Result<HValue, HostError> {
        self.mutations.push((form_id.into(), record.clone()));
        Ok(HValue::Null)
    }
    fn wasm_call(
        &mut self,
        _m: &str,
        _f: &str,
        input: &[u8],
        _r: Duration,
    ) -> Result<Vec<u8>, HostError> {
        if self.wasm_fatal {
            return Err(HostError {
                message: "out of fuel".into(),
                fatal: true,
            });
        }
        Ok(input.iter().rev().copied().collect())
    }
    fn log(&mut self, level: &str, message: &str, _data: &HValue) {
        self.logs.push(format!("{level}: {message}"));
    }
}

fn run_with(src: &str, limits: Limits, host: &mut Fake) -> Result<HValue, HookError> {
    let c = compile("hooks/t.ts", src).unwrap_or_else(|d| panic!("{d:?}"));
    invoke(
        Invocation {
            js: c.js,
            function: "run".into(),
            arg: HValue::Object(vec![("n".into(), HValue::Number(2.0))]),
            event: HValue::Object(vec![(
                "to_status".into(),
                HValue::String("gated_out".into()),
            )]),
            now_ms: 1_758_000_000_000,
            seed: 42,
            role: "primary",
            limits,
        },
        host,
    )
}

fn run(src: &str) -> Result<HValue, HookError> {
    run_with(
        src,
        Limits {
            wall_clock: Duration::from_millis(300),
            ..Limits::HOOK
        },
        &mut Fake::default(),
    )
}

fn exception(src: &str) -> String {
    match run(src) {
        Err(HookError::Exception(m)) => m,
        other => panic!("expected an exception, got {other:?}"),
    }
}

#[test]
fn a_script_sees_its_argument_the_event_and_the_bridge() {
    let mut host = Fake::default();
    let out = run_with(
        r#"export function run(input: { n: number }): unknown {
             kosh.log("info", "hello");
             kosh.db.mutate("inventory", { _id: "x", status: "DISCHARGED" });
             const rows = kosh.db.query("inventory", { status_in: ["a"] });
             return { doubled: input.n * 2, to: kosh.event.to_status, rows: rows.length, role: kosh.env.role,
                      bytes: kosh.wasm.call("m", "f", new Uint8Array([1, 2, 3])), missing: kosh.db.get("f", "missing") };
           }"#,
        Limits::HOOK,
        &mut host,
    )
    .unwrap();
    assert_eq!(out.get("doubled"), Some(&HValue::Number(4.0)));
    assert_eq!(out.get("to"), Some(&HValue::String("gated_out".into())));
    assert_eq!(out.get("rows"), Some(&HValue::Number(1.0)));
    assert_eq!(out.get("role"), Some(&HValue::String("primary".into())));
    assert_eq!(out.get("bytes"), Some(&HValue::Bytes(vec![3, 2, 1])));
    assert_eq!(out.get("missing"), Some(&HValue::Null));
    assert_eq!(host.mutations.len(), 1);
    assert_eq!(host.logs, ["info: hello"]);
}

#[test]
fn the_bridge_surface_is_exactly_this() {
    // Snapshot of what a script can see. Changing it is a deliberate act (non-negotiable #3).
    let out = run(
        r#"export function run(): unknown {
             const g = Object.getOwnPropertyNames(globalThis).filter(n => {
               try { void (globalThis as any)[n]; return true; } catch { return false; }
             }).sort();
             return { kosh: Object.keys(kosh).sort().join(","), db: Object.keys(kosh.db).sort().join(","),
                      wasm: Object.keys(kosh.wasm).join(","), env: Object.keys(kosh.env).join(","),
                      frozen: Object.isFrozen(globalThis) && Object.isFrozen(kosh.db),
                      hasConsole: g.includes("console"), hasFetch: g.includes("fetch"), hasEval: g.includes("eval") };
           }"#,
    )
    .unwrap();
    assert_eq!(
        out.get("kosh"),
        Some(&HValue::String("db,env,event,fail,log,now,wasm".into()))
    );
    assert_eq!(
        out.get("db"),
        Some(&HValue::String("get,mutate,query".into()))
    );
    assert_eq!(out.get("wasm"), Some(&HValue::String("call".into())));
    assert_eq!(out.get("env"), Some(&HValue::String("role".into())));
    assert_eq!(out.get("frozen"), Some(&HValue::Bool(true)));
    for k in ["hasConsole", "hasFetch", "hasEval"] {
        assert_eq!(out.get(k), Some(&HValue::Bool(false)), "{k}");
    }
}

#[test]
fn anything_outside_the_bridge_is_a_reference_error() {
    for (src, needle) in [
        (
            "fetch('http://x')",
            "ReferenceError: fetch is not available",
        ),
        (
            "(globalThis as any).fetch('http://x')",
            "ReferenceError: fetch is not available",
        ),
        ("require('fs')", "ReferenceError: require is not available"),
        ("eval('1')", "ReferenceError: eval is not available"),
        (
            "new Function('return 1')",
            "ReferenceError: Function is not available",
        ),
        ("console.log(1)", "ReferenceError: console is not available"),
        (
            "setTimeout(() => 1, 0)",
            "ReferenceError: setTimeout is not available",
        ),
        (
            "(kosh as any).network.call('x')",
            "ReferenceError: kosh.network is not part of the Kosh host bridge",
        ),
        (
            "(kosh.db as any).exec('DROP TABLE x')",
            "ReferenceError: kosh.db.exec is not part of the Kosh host bridge",
        ),
        ("(function () {}).constructor('return 1')()", "EvalError"),
    ] {
        let m = exception(&format!(
            "export function run(): unknown {{ return {src}; }}"
        ));
        assert!(m.contains(needle), "{src}: {m}");
    }
    let m = exception("export function run(): unknown { (kosh as any).db = null; return 1; }");
    assert!(m.contains("TypeError"), "{m}");
}

#[test]
fn time_and_randomness_are_pinned_to_the_transaction() {
    let src = r#"export function run(): unknown {
                   return { now: Date.now(), k: kosh.now(), d: new Date().getTime(), r: [Math.random(), Math.random()] };
                 }"#;
    let a = run(src).unwrap();
    assert_eq!(a.get("now"), Some(&HValue::Number(1_758_000_000_000.0)));
    assert_eq!(a.get("k"), a.get("now"));
    assert_eq!(a.get("d"), a.get("now"));
    assert_eq!(run(src).unwrap(), a, "same inputs, same outputs");
}

#[test]
fn kosh_fail_rolls_back_even_when_the_script_catches_it() {
    assert_eq!(
        run(r#"export function run(): void { kosh.fail("E-Way Bill ID is required"); }"#),
        Err(HookError::Failed("E-Way Bill ID is required".into()))
    );
    assert_eq!(
        run(
            r#"export function run(): unknown { try { kosh.fail("no"); } catch (e) { return "swallowed"; } return "after"; }"#
        ),
        Err(HookError::Failed("no".into()))
    );
}

#[test]
fn a_runaway_hook_is_stopped_at_the_deadline_even_through_try_catch() {
    for body in [
        "while (true) {}",
        "for (;;) { try { while (true) {} } catch (e) {} }",
        "const spin = (): void => { for (;;) {} }; try { spin(); } catch (e) {} while (true) { try { spin(); } catch {} }",
    ] {
        let t = Instant::now();
        let r = run(&format!("export function run(): void {{ {body} }}"));
        assert_eq!(r, Err(HookError::Limit("wall_clock")), "{body}");
        assert!(t.elapsed() < Duration::from_secs(2), "{body} took {:?}", t.elapsed());
    }
}

#[test]
fn recursion_and_call_counts_are_limited() {
    assert_eq!(run("function f(n: number): number { return f(n + 1); }\nexport function run(): number { return f(0); }"), Err(HookError::Limit("recursion")));
    assert_eq!(
        run(
            "export function run(): void { for (let i = 0; i < 101; i++) kosh.db.query('f', {}); }"
        ),
        Err(HookError::Limit("queries"))
    );
    assert_eq!(run("export function run(): void { for (let i = 0; i < 1001; i++) kosh.db.mutate('f', {}); }"), Err(HookError::Limit("mutations")));
}

#[test]
fn host_errors_are_catchable_but_wasm_failures_are_not() {
    let m = exception("export function run(): unknown { return kosh.db.get('f', 'nope'); }");
    assert!(m.contains("bad id nope"), "{m}");
    assert_eq!(run("export function run(): unknown { try { return kosh.db.get('f', 'nope'); } catch (e) { return 'handled'; } }"), Ok(HValue::String("handled".into())));
    let mut host = Fake {
        wasm_fatal: true,
        ..Fake::default()
    };
    let r = run_with(
        "export function run(): unknown { try { return kosh.wasm.call('m', 'f', new Uint8Array([1])); } catch (e) { return 'swallowed'; } }",
        Limits::HOOK,
        &mut host,
    );
    assert_eq!(r, Err(HookError::Wasm("out of fuel".into())));
}

#[test]
fn a_missing_export_is_reported() {
    let c = compile("hooks/t.ts", "export function other(): void {}").unwrap();
    let r = invoke(
        Invocation {
            js: c.js,
            function: "run".into(),
            arg: HValue::Null,
            event: HValue::Null,
            now_ms: 0,
            seed: 1,
            role: "primary",
            limits: Limits::HOOK,
        },
        &mut Fake::default(),
    );
    assert_eq!(r, Err(HookError::MissingExport("run".into())));
}
