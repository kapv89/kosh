# Learning Rust for Kosh Development

- **Notebook:** Kosh (Chat #30)
- **Date:** Jun 29, 2026
- **URL:** https://gemini.google.com/app/e7c59b617f93a36c
- **Turns:** 1 user / 1 model

---

## User

Best 2026 Rust book for me (internet username kapv89) to learn enough Rust to build Kosh?

---

## Gemini

Hello kapv89! Building a system as complex as Kosh is a massive undertaking.

To learn enough Rust to build it, you have to understand that Kosh isn't just a standard web application. Its architecture relies on deep, systems-level engineering, including:
- A **100% Rust Control Plane** for networking and authorization.
- Embedding the pure-Rust `boa_engine` to securely execute JavaScript/TypeScript business logic.
- Utilizing the `wasmtime` runtime for high-performance WebAssembly computing.
- Native Git integration using the `git2` crate.

Because of this complexity, no single book will take you from zero to building Kosh in 2026. Instead, you need a specific progression of the best Rust resources available today:

1. **The Foundation: *The Rust Programming Language* (The Book)**
   Start with the official book (free online). The **Brown University Interactive version** is highly recommended, with integrated quizzes and visualizations to master Rust's ownership model.
2. **The Backend Blueprint: *Zero To Production In Rust* by Luca Palmieri**
   The gold standard for learning how to architect robust, production-ready backend systems and REST APIs in Rust.
3. **The Deep-Tech Systems Knowledge: *Rust for Rustaceans* by Jon Gjengset**
   Covers advanced patterns, memory management, concurrency, and `unsafe` Rust needed to safely embed `boa_engine` and `wasmtime` without crashing the Host Node.

*(Note: For an encyclopedic desk reference, **Programming Rust** (O'Reilly) by Jim Blandy et al. remains an excellent companion.)*
