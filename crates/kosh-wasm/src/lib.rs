//! Heavy compute in wasmtime (build spec 9.6): linear-memory isolated, fuel-metered, with a
//! wall-clock deadline, a memory cap, and no network or filesystem.
//!
//! Modules are committed under `wasm/<name>.wasm` in the tenant repo. Calling convention: the
//! module exports `memory`, `alloc(len: i32) -> i32` and the called function
//! `f(ptr: i32, len: i32) -> i64`, whose result packs the output as `(ptr << 32) | len`.
//!
//! Modules must be import-free, which is what makes "no network, no filesystem" true by
//! construction: there is nothing to call out to. The build spec describes the modules as
//! wasm32-wasi; the sample is built for wasm32-unknown-unknown instead, and a module that imports
//! WASI is refused with a clear message rather than handed an empty WASI context.

use std::{
    collections::HashMap,
    sync::{Mutex, OnceLock},
    time::Duration,
};

use wasmtime::{Config, Engine, Instance, Module, Store, StoreLimits, StoreLimitsBuilder, Trap};

/// Default fuel per call (org-configurable).
pub const DEFAULT_FUEL: u64 = 1_000_000_000;
/// Linear memory cap per instance.
pub const MEMORY_LIMIT_BYTES: usize = 64 * 1024 * 1024;
const EPOCH_TICK: Duration = Duration::from_millis(10);

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum WasmError {
    #[error("out of fuel")]
    OutOfFuel,
    #[error("wall-clock deadline exceeded")]
    Timeout,
    #[error("trap: {0}")]
    Trap(String),
    #[error("module does not follow the Kosh calling convention: {0}")]
    Abi(String),
    #[error("module does not compile: {0}")]
    Compile(String),
}

pub struct WasmRuntime {
    engine: Engine,
    cache: Mutex<HashMap<[u8; 32], Module>>,
}

static RUNTIME: OnceLock<WasmRuntime> = OnceLock::new();

/// The process-wide runtime. Its epoch advances every 10 ms on a background thread, which is how
/// a call's wall-clock deadline is enforced.
pub fn runtime() -> &'static WasmRuntime {
    RUNTIME.get_or_init(|| {
        let mut config = Config::new();
        config.consume_fuel(true).epoch_interruption(true);
        let engine = Engine::new(&config).expect("wasmtime engine");
        let ticker = engine.clone();
        std::thread::Builder::new()
            .name("kosh-wasm-epoch".into())
            .spawn(move || loop {
                std::thread::sleep(EPOCH_TICK);
                ticker.increment_epoch();
            })
            .expect("epoch thread");
        WasmRuntime {
            engine,
            cache: Mutex::new(HashMap::new()),
        }
    })
}

struct State {
    limits: StoreLimits,
}

impl WasmRuntime {
    fn module(&self, wasm: &[u8]) -> Result<Module, WasmError> {
        let key = kosh_ids::blake2s256(wasm);
        if let Some(m) = self.cache.lock().expect("cache").get(&key) {
            return Ok(m.clone());
        }
        let m = Module::new(&self.engine, wasm).map_err(|e| WasmError::Compile(e.to_string()))?;
        if let Some(i) = m.imports().next() {
            return Err(WasmError::Abi(format!(
                "modules must not import anything; this one imports {}::{}",
                i.module(),
                i.name()
            )));
        }
        self.cache.lock().expect("cache").insert(key, m.clone());
        Ok(m)
    }

    /// Calls `function` with `input` and returns its output bytes.
    pub fn call(
        &self,
        wasm: &[u8],
        function: &str,
        input: &[u8],
        fuel: u64,
        remaining: Duration,
    ) -> Result<Vec<u8>, WasmError> {
        let module = self.module(wasm)?;
        let mut store = Store::new(
            &self.engine,
            State {
                limits: StoreLimitsBuilder::new()
                    .memory_size(MEMORY_LIMIT_BYTES)
                    .instances(1)
                    .build(),
            },
        );
        store.limiter(|s| &mut s.limits);
        store
            .set_fuel(fuel)
            .map_err(|e| WasmError::Trap(e.to_string()))?;
        let ticks = (remaining.as_millis() / EPOCH_TICK.as_millis()).max(1) as u64;
        store.set_epoch_deadline(ticks);

        let instance = Instance::new(&mut store, &module, &[]).map_err(classify)?;
        let memory = instance
            .get_memory(&mut store, "memory")
            .ok_or_else(|| WasmError::Abi("no exported memory".into()))?;
        let alloc = instance
            .get_typed_func::<i32, i32>(&mut store, "alloc")
            .map_err(|e| WasmError::Abi(format!("alloc: {e}")))?;
        let f = instance
            .get_typed_func::<(i32, i32), i64>(&mut store, function)
            .map_err(|e| WasmError::Abi(format!("{function}: {e}")))?;

        let len =
            i32::try_from(input.len()).map_err(|_| WasmError::Abi("input too large".into()))?;
        let ptr = alloc.call(&mut store, len).map_err(classify)?;
        memory
            .write(&mut store, ptr as usize, input)
            .map_err(|e| WasmError::Abi(format!("writing input: {e}")))?;
        let packed = f.call(&mut store, (ptr, len)).map_err(classify)?;
        let (out_ptr, out_len) = (
            (packed >> 32) as u32 as usize,
            (packed & 0xffff_ffff) as u32 as usize,
        );
        let mut out = vec![0; out_len];
        memory
            .read(&store, out_ptr, &mut out)
            .map_err(|e| WasmError::Abi(format!("reading output: {e}")))?;
        Ok(out)
    }
}

fn classify(e: wasmtime::Error) -> WasmError {
    match e.downcast_ref::<Trap>() {
        Some(Trap::OutOfFuel) => WasmError::OutOfFuel,
        Some(Trap::Interrupt) => WasmError::Timeout,
        Some(t) => WasmError::Trap(t.to_string()),
        None => WasmError::Trap(e.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const TELEMETRY: &[u8] = include_bytes!("../../../tests/fixtures/wasm/telemetry_envelope.wasm");
    const CLEAN: &[u8] = include_bytes!("../../../tests/fixtures/telemetry/clean.bin");
    const BREACHED: &[u8] = include_bytes!("../../../tests/fixtures/telemetry/breached.bin");

    fn envelope(blob: &[u8]) -> (bool, u32, i32, Vec<u8>) {
        let mut input = 800i32.to_le_bytes().to_vec();
        input.extend_from_slice(blob);
        let out = runtime()
            .call(
                TELEMETRY,
                "check",
                &input,
                DEFAULT_FUEL,
                Duration::from_secs(2),
            )
            .unwrap();
        assert_eq!(out.len(), 41);
        assert_eq!(
            &out[9..],
            kosh_ids::blake2s256(&input),
            "seal is BLAKE2s-256 over the input"
        );
        (
            out[0] == 1,
            u32::from_le_bytes(out[1..5].try_into().unwrap()),
            i32::from_le_bytes(out[5..9].try_into().unwrap()),
            out[9..].to_vec(),
        )
    }

    #[test]
    fn default_fuel() {
        assert_eq!(DEFAULT_FUEL, 1_000_000_000);
    }

    #[test]
    fn telemetry_check_passes_clean_and_fails_breached() {
        let (ok, breaches, max, _) = envelope(CLEAN);
        assert!(ok);
        assert_eq!(breaches, 0);
        assert!(max <= 800);
        let (ok, breaches, max, _) = envelope(BREACHED);
        assert!(!ok);
        assert_eq!(breaches, 1);
        assert_eq!(max, 900);
    }

    #[test]
    fn an_infinite_loop_runs_out_of_fuel() {
        let spin = r#"(module (memory (export "memory") 1)
            (func (export "alloc") (param i32) (result i32) i32.const 0)
            (func (export "spin") (param i32 i32) (result i64) (loop br 0) i64.const 0))"#;
        let wasm = wat::parse_str(spin).unwrap();
        assert_eq!(
            runtime().call(&wasm, "spin", &[], 1_000_000, Duration::from_secs(30)),
            Err(WasmError::OutOfFuel)
        );
        assert_eq!(
            runtime().call(&wasm, "spin", &[], u64::MAX, Duration::from_millis(50)),
            Err(WasmError::Timeout),
            "the deadline stops it when fuel would not"
        );
    }

    #[test]
    fn imports_are_refused() {
        let wasm = wat::parse_str(r#"(module (import "wasi_snapshot_preview1" "fd_write" (func (param i32 i32 i32 i32) (result i32))))"#).unwrap();
        assert!(
            matches!(runtime().call(&wasm, "f", &[], 1, Duration::from_secs(1)), Err(WasmError::Abi(m)) if m.contains("fd_write"))
        );
    }
}
