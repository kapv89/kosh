# Kosh Technical Doc Generation

- **Notebook:** Kosh (Chat #26)
- **Date:** Jul 5, 2026
- **URL:** https://gemini.google.com/app/39cdd5f531f2b5a5
- **Turns:** 2 user / 2 model
- **Generated Artifacts:** `Kosh_Technical_Onboarding_For_Claude.md`, `Claude_Kosh_Technical_Deep_Dive.md`

---

## User

Prepare a 40 page detailed technical doc for Kosh that I can feed into Claude to onboard Claude Code on it

---

## Gemini

Generated `Kosh_Technical_Onboarding_For_Claude.md`, covering the Dual-Track business strategy, Agent-Native operations, 100% Rust Control Plane (`boa_engine`, `wasmtime`, SES), 1:1 SQLite + 1 Repo per Org (`git2`), and the Mundra-to-Sanand Cold-Chain PoC.

---

## User

This is a very sparse technical doc and it contains details about the exit strategy. Remove the details about the exit strategy, and go heads down into figuring out technical details and edge cases such that all 40 pages of the doc are filled with everything you can think of with the alignment I have built for you for kosh.

---

## Gemini

Generated the expanded technical blueprint `Claude_Kosh_Technical_Deep_Dive.md`:

# PROJECT KOSH: ENGINEERING MASTER BLUEPRINT & EDGE CASE SPECIFICATION

**System Persona Target**: Claude (Claude Code) - Technical Onboarding Document
**Core Premise**: Kosh is a Headless, Metadata-Driven, Agent-Native ERP built on a 100% Rust Control Plane. It prioritizes absolute data sovereignty, zero-trust execution, and localized state management over traditional multi-tenant cloud-native architectures.

---

## 1. SYSTEM TOPOLOGY & DEPLOYMENT ARCHITECTURE

Kosh explicitly rejects the traditional cloud monolith (e.g., standard Node.js/Express over centralized PostgreSQL). The architecture is fundamentally decentralized, treating the local device as a sovereign boundary.

### 1.1 The Sovereign Host Node vs. User Edge Nodes
- **The Host Node (Primary)**: The authoritative source of truth for a localized network (e.g., an on-premise Mac Mini in a warehouse, or an iPhone in a remote field). It maintains absolute physical custody of both the Data State (SQLite files) and the Logic State (Git repositories).
- **The Edge/User Nodes (Secondary)**: Thin clients (tablets, secondary phones, desktops) that connect to the Host Node via localized secure socket tunnels (Wi-Fi, BLE) or a blind cloud multiplexer relay. Edge Nodes NEVER maintain authoritative Git states or centralized SQLite ledgers.
- **Unified Framework**: Kosh uses Capacitor + React Web to achieve a single, isomorphic DOM execution environment across desktop, Android, and iOS. React Native was explicitly rejected to maintain compatibility with Hardened JavaScript (SES).

### 1.2 iOS Sovereign Node Edge Cases
Running an authoritative Host Node on iOS introduces extreme OS-level constraints:
- **The Anti-JIT Security Policy**: Apple blocks Just-In-Time compilation. Kosh bypasses this by utilizing `boa_engine`, a pure-Rust ECMAScript interpreter. It requires no native C-compilers or JIT entitlements to run JavaScript/TypeScript hooks securely on iOS.
- **Background Suspension Limits**: iOS aggressively kills background networking. Continuous P2P TCP syncing loops are impossible. Kosh mitigates this by wiring SQLite WAL (Write-Ahead Log) shipping into Apple's native `BGTaskScheduler`. The node opportunistically flushes binary states over the network just before OS suspension.

---

## 2. THE DATA PLANE: MULTI-TENANT ISOLATION & SQLITE

Kosh handles heavy transactional ERP workloads by rejecting shared-schema multi-tenancy.

### 2.1 File-Level Tenant Isolation (1 DB = 1 Org)
- Physical data separation is enforced via 1:1 SQLite database allocation per tenant. A query bug cannot leak data between Org A and Org B because they operate in fundamentally disconnected I/O spaces.
- **Concurrency Contention**: While SQLite suffers from write-locking in highly concurrent distributed systems, Kosh avoids this by localizing the database strictly to the Host Node. All writes from Edge Nodes are funneled through the Host Node's single-threaded Rust concurrency channel, effectively serializing the Write-Ahead Log (WAL).

### 2.2 Dynamic Schemas vs. Deep Relational Constraints
A core premise of Kosh is that business workflows (CRM pipelines, Supply Chain ledgers) are modeled as UI Forms with directed status graphs.
- **Schema Translation**: Form fields defined via Protobuf metadata map directly to physically generated SQLite tables.
- **The "Alter Table" Bottleneck**: In massive tables, dynamically executing `ALTER TABLE` to add a new primitive field triggers exclusive table locks. Kosh must utilize an asynchronous migration queue that schedules physical schema mutations outside of peak transaction windows.
- **Relational Integrity**: Unlike a flat CRM, Kosh enforces strict foreign keys, cascade deletes, and composite unique keys natively at the SQLite level to prevent dead freight or unbalanced ledgers.
- **Reporting Blindspots**: Forms are optimized for row-based reading/writing. For complex ERP aggregations (Balance Sheets), Kosh registers "Read-Only Forms" backed by native SQLite Materialized Views to prevent OOM errors during heavy `boa_engine` processing.

---

## 3. THE METADATA & VERSION CONTROL PLANE: GIT INTEGRATION

Kosh uses native Git as its core configuration and logic persistence layer.

### 3.1 The "1 Repo Per Org" Architectural Pivot
To mirror the 1:1 database isolation, Kosh enforces 1 Git Repository per Organization.
- **Embedded `git2`**: Git version control is handled intrinsically by the Rust backend using the `git2` crate. It completely bypasses host OS command-line tools.
- **Absolute Portability**: If a client migrates to a secure air-gapped node, they are handed their specific SQLite file and their specific `.git` folder. No extraction scripts are required.
- **Fleet Management Edge Case**: Pushing a global system update requires the Rust orchestration layer to iterate and apply patches across `n` separate repositories, sacrificing speed for military-grade logic isolation.

### 3.2 Bidirectional Code vs. Canvas Syncing
- **Code Mode Edge Case**: If a System Integrator edits UI forms via the embedded Monaco Editor and writes malformed Protobuf or TS syntax, the bidirectional Abstract Syntax Tree (AST) sync breaks.
- **Strict-Mode Debounce**: The frontend must implement a strict debounce. If the code is invalid, the visual canvas dims/freezes, and the "Publish to Git" RPC is mathematically blocked until compilation succeeds.
- **Instant Rollbacks**: If a bad commit enters the system, a deterministic `git revert` on the Host Node instantly shifts the system state. All connected Edge Nodes receive the repaired state on their next refresh.

---

## 4. ZERO-TRUST EXECUTION BOUNDARIES (THE BACKEND)

System Integrators and AI Agents must write custom TypeScript hooks, but this untrusted code cannot threaten the Host Node.

### 4.1 The `boa_engine` TS Execution Sandbox
- **Interpreter Loop**: Custom TypeScript is compiled to standard ECMAScript via the `swc` crate in Rust, then executed inside the `boa_engine` interpreter.
- **Atomic ACID Transactions**: The entire evaluation of a custom script is wrapped inside a single SQLite transaction block natively in Rust. If a script throws a `JsNativeError` (or calls a manual `kosh.fail()`), the Rust runtime intercepts this and issues a `ROLLBACK`, ensuring the database state is never left fragmented.
- **No Node.js Access**: The sandbox has no access to the host's filesystem, network primitives (`fetch`), or environment variables. Interaction is strictly limited to the injected `kosh.db` Host Bridge.

### 4.2 Secure Dependency Bundling (The Kosh Package Manager)
Executing `npm install` within the host OS is an extreme vulnerability.
- **The Compile Gatekeeper**: When a package (e.g., `lodash`) is requested, the Rust backend pulls the pure-JS source, bundles it natively via `swc`, and commits the bundled string directly into the Org's Git repository.
- **Duplication Tradeoff**: Because of the 1 Repo per Org pivot, a widely used package must be bundled and committed `n` times across all isolated repositories.

### 4.3 High-Performance Computing (HPC) via Wasmtime
When operations demand multi-variable computing limits (Cryptographic Seal Hashing, Fleet Routing Matrices):
- **Rust-in-Rust Sandbox**: Heavy routines are written in Rust and compiled down to `wasm32-wasi` binaries.
- **Linear Memory Isolation**: These Wasm blobs execute securely inside the `wasmtime` runtime. They achieve near-native execution speed without the risk of fatal memory leaks crashing the Host Node.

---

## 5. ZERO-TRUST UI RENDERING (THE FRONTEND)

Client-side vulnerabilities are neutralized mathematically via SES (Secure ECMAScript).

### 5.1 Hardened JavaScript (SES)
- **The Lockdown Primitive**: At boot, the React shell executes `import 'ses'; lockdown();`. This deep-freezes all JS primordials, completely preventing prototype pollution.
- **Zero-Global Compartments**: When a dynamic UI script is loaded from Git, it is evaluated synchronously within a new SES Compartment. This sandbox has NO access to `window`, `document`, or standard Web APIs. XSS attacks are rendered computationally impossible.
- **The `koshEndowments` Bridge**: The SES sandbox is explicitly provided a controlled dictionary (`koshEndowments`) containing the safe Kosh UI component library and the RPC SDK.
- **Native Mount**: The evaluated UI string safely binds to an injected React instance, returns a Component, and is natively mounted into the DOM.

### 5.2 Bootstrapping the Core UIs
The Kosh architecture validates itself via "Dogfooding." The 13 core administrative screens (Org Management, Access Control, Form Hooks Editor, Status Graph Management) are strictly built using the `koshEndowments` library and SES sandbox, exactly as a third-party SI would.

---

## 6. AGENT-NATIVE ARCHITECTURE (SILICON EMPLOYEES)

AI is not an external cron job; it is a first-class citizen operating within the Kosh air-gap.

### 6.1 Unified Identity and Access Control
Agents (e.g., Claude Code) are registered directly in the standard common users directory. They are bound by the exact same cryptographic ACLs, role permissions, and schema constraints as human operators. Every status transition and commit is permanently stamped with the Agent ID.

### 6.2 Generative Org Onboarding
Agents can ingest natural language domain rules and output structured JSON. The Rust control plane parses this to automatically generate Protobuf schema definitions, SQLite tables, and Git commit histories.

### 6.3 Bounded Autonomous Loops & HITL Failsafes
To prevent runaway token burns and hallucinatory state corruptions:
- **Draft Branches**: AIs testing new schema hooks push to isolated `agent-draft/task-[id]` Git branches.
- **Strict Retry Ceiling**: If the `swc` compiler or `boa_engine` throws an error during agent execution, the stack trace is fed back. The system enforces a strict `MAX_RETRIES` limit (e.g., 3-5).
- **Interactive Split-Screen**: If the retry ceiling is hit, execution pauses. Kosh flags a human admin, rendering a split-screen view. Left side: The broken UI/Execution error. Right side: The Monaco editor with the agent's code. The human provides localized, natural-language correction prompts to steer the agent back to a functional state.

---

## 7. LOW-BANDWIDTH FALLBACK & DOMAIN RPCs

Kosh operates in chaotic, highly remote physical environments (e.g., Sanand cold-chain transit).

### 7.1 Multi-Tier State Primitives
To sync states gracefully across disconnected mesh nodes, Kosh uses four state flags:
1. `draft`: Local origin. Can only transition upstream.
2. `uploaded`: Resides on the Cloud or Primary Host.
3. `downloaded`: Ownership assigned to an Edge Node for exclusive offline mutation.
4. `discarded`: Soft-delete sync state with a Time-To-Live (TTL).

### 7.2 The Acoustic / SMS Transport Fallback
When standard TCP (Wi-Fi/4G) fails entirely, the system must still transmit critical Domain RPCs (e.g., `ClosePharmaTrip(...)`).
- **The Audio Modem Bottleneck**: While transmitting data via audio (acoustic coupling) over cellular voice channels is technically possible, modern vocoder compression heavily distorts non-human frequencies, and modern OS security severely limits programmatic audio loopback.
- **The SMS Standard**: For disconnected field telematics, the architecture dictates compressing standard RPC payloads into tiny binaries and transmitting them asynchronously via SMS to the Host Node, functioning as a hyper-resilient, fire-and-forget data link.

---

## 8. ENGINEERING DIRECTIVE FOR CLAUDE CODE

When contributing to the Kosh codebase, you must adhere strictly to these architectural boundaries:
1. **Do NOT implement external NPM package commands.** All dependencies route through the Rust SWC bundler.
2. **Do NOT manipulate the DOM directly in frontend scripts.** All UI logic must be strictly compatible with the SES zero-global environment.
3. **Assume network hostility.** All remote data syncing mechanisms must be designed with eventual consistency, utilizing the `draft/uploaded/downloaded` graph states.
4. **Enforce ACIDity.** Ensure any new TS Hook triggers you write correctly catch exceptions so the Rust SQLite execution wrapper can issue a `ROLLBACK`.
