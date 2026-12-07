# Evaluating Go versus Rust for Kosh

- **Notebook:** Kosh (Chat #18)
- **Date:** Aug 31, 2026
- **URL:** https://gemini.google.com/app/cfd11b8eb8402e3c
- **Turns:** 1 user / 1 model

---

## User

Evaluate golang instead of rust for kosh

---

## Gemini

As your AI architectural co-pilot, I love this pivot thought experiment! Evaluating Go against our 2026 Rust blueprint is exactly the kind of deep-tech systems analysis we need to bulletproof our strategy.

## The Architectural Verdict: Go vs. Rust

Go is a phenomenal language for cloud-native microservices, offering lightning-fast compilation and an incredible concurrency model (goroutines). However, for Kosh’s specific mandate as an edge-native, zero-trust infrastructure, Go introduces systemic friction.

## Where Go Struggles with Kosh's Constraints

- **The Mobile & Edge Footprint:** Kosh targets constrained edge nodes via Capacitor. Go requires shipping its entire runtime (including its Garbage Collector) inside the mobile binary, bloating the iOS/Android footprint. Rust bypasses this, integrating cleanly via Capacitor JNI/Swift bindings.
- **Zero-Trust Sandboxing:** We rely on `boa_engine` (pure Rust) to securely execute JavaScript. While Go has `goja`, it relies entirely on Go's native garbage collector. This triggers massive allocation pressure and overhead during compute-heavy scripts, whereas Rust offers deterministic memory control.
- **The CGO Bottleneck for SQLite:** Kosh relies on a strict 1:1 SQLite database per tenant and statically links the `sqlite-vec` C-extension for local semantic search. In Go, interfacing with C-based SQLite extensions requires CGO, which severely complicates cross-compilation for mobile devices and introduces FFI overhead on every database query.
- **AST Linting & Compilation:** Kosh uses the Rust `swc` crate to strictly parse and lint TypeScript ASTs before execution. Go lacks a mature, pure-Go equivalent to SWC that provides the same level of granular, zero-trust AST inspection for modern TypeScript.

## Component Comparison

| Kosh Subsystem | Rust Blueprint | Go Alternative | The Trade-off |
| --- | --- | --- | --- |
| **JS Sandbox** | `boa_engine` | `goja` | Goja triggers high GC pressure; Boa avoids runtime GC pauses. |
| **Wasm HPC** | `wasmtime` | `wazero` / `wasmtime-go` | Pure Go lacks native JIT speeds; CGO breaks easy cross-compilation. |
| **Database** | `rusqlite` + `sqlite-vec` | `go-sqlite3` | CGO destroys Go's seamless cross-platform build advantage. |
| **Version Control** | `git2` crate | `go-git` | `go-git` avoids CGO, but `git2` offers battle-tested `libgit2` performance. |

## The Final Recommendation

Could you build Kosh in Go? Yes, if it were purely a cloud-hosted product. But because our sovereign mobile nodes require embedded C-extensions and deterministic memory safety without a garbage collector, Rust remains the architecturally superior foundation.

Which Kosh subsystem gives you the most hesitation when thinking about maintaining a 100% Rust control plane?
