# 50. Rust Boa vs. Go Goja Performance

- **Notebook:** 🏗️ Kosh
- **Date:** May 19, 2026
- **URL:** https://gemini.google.com/app/f6b7c0744476e929
- **Turns:** 1

---

## Turn 1

### User

rust boa vs go goja performance benchmarks

### Gemini

While there isn't a widely publicized, direct head-to-head benchmark suite exclusively pitting **Boa** (Rust) against **Goja** (Go), we can evaluate their performance by looking at their architectures, how they handle memory, and their performance against baseline JS engines.

Both engines share a critical similarity: **neither has a Just-In-Time (JIT) compiler**. They are strictly interpreters/bytecode VMs. Therefore, if you are looking for V8 or SpiderMonkey levels of performance, neither of these engines will provide it.

Here is how Boa and Goja stack up in terms of performance, architecture, and use cases.

### 1. Architectural Performance & Execution Speed
Because neither engine uses JIT compilation, their speed is entirely dictated by the efficiency of their bytecode generation, their virtual machine loop, and the host language's memory semantics.
- **Boa (Rust):** Boa compiles JavaScript into an Abstract Syntax Tree (AST) and then into its own bytecode to execute. Because it is written in Rust, it benefits from zero-cost abstractions and aggressive compiler optimizations (LLVM). In raw instruction throughput, Boa generally outperforms Goja because it avoids the runtime overhead inherent to Go.
- **Goja (Go):** Goja also compiles JavaScript into a custom bytecode and runs it in a Go-based virtual machine. It is a pure Go implementation (requiring no CGO). However, because the Go runtime must constantly map dynamic JavaScript types to Go interfaces and structs, it introduces significantly more overhead in raw CPU-bound processing compared to Rust.

### 2. Memory Management & Garbage Collection (GC)
Memory management is the biggest differentiator in the performance profiles of these two engines.
- **Goja's GC Bottleneck:** Goja entirely piggybacks on Go's native garbage collector. While Go's GC is fantastic for low-latency web servers, JavaScript execution inherently creates thousands of tiny, short-lived object allocations. In generic embedded-language benchmarks (like the Scriggo benchmark suite), Goja is noted to trigger massive amounts of allocations per operation. This creates high GC pressure and overhead, leading to slower execution times in compute-heavy scripts.
- **Boa's Custom GC:** Rust does not have a native garbage collector, so the Boa team had to write a custom tracing GC for the engine. While Boa's GC avoids the heavy "stop-the-world" pauses of Go's runtime, the Boa team has openly acknowledged that their current GC implementation is a performance bottleneck. Historically, Boa heavily prioritized standard compliance over speed, though their roadmap has recently shifted to optimizing this GC and improving runtime performance.

### 3. Specification Conformance
Performance often trades blows with specification compliance. The more accurately an engine implements the ECMAScript standard (which is full of edge cases), the more complex the VM becomes.

| Feature | Boa (Rust) | Goja (Go) |
| --- | --- | --- |
| **ECMAScript Support** | ES202X (Bleeding edge) | ES5.1 (Full) + Partial ES6/Newer |
| **Test262 Pass Rate** | ~94% (Highly compliant) | High for ES5.1, lower for modern JS |
| **Focus** | Strict ECMAScript adherence. | Stability and pure-Go interoperability. |
| **Typing Integration** | Uses Rust's strict types, manual mapping. | Excellent integration with Go `structs` and `interfaces`. |

### The Verdict: How to Choose
When deciding between the two, **performance should actually be your secondary metric**. The primary deciding factor is the host ecosystem and your tolerance for CGO.
- **Choose Goja** if you are building a backend in Go and need to execute user-provided JavaScript safely. Embedding V8 (via `rogchap/v8go`) requires CGO, which bloats compilation times, complicates cross-compilation, and can introduce memory leaks. Goja provides a highly stable, pure-Go alternative with acceptable performance for configuration parsing or lightweight logic.
- **Choose Boa** if you are working within the Rust ecosystem, or if you are compiling a project to WebAssembly (Wasm). Because Boa can compile cleanly to Wasm, it is an excellent choice for bringing a full, modern JavaScript engine into edge computing environments or browser-based sandboxes where memory footprint and security are critical.
