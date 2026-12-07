# 49. Kosh Architecture & Strategy Ingestion

- **Notebook:** 🏗️ Kosh
- **Date:** May 23, 2026
- **URL:** https://gemini.google.com/app/ae9c330d0b27cb16
- **Turns:** 1

---

## Turn 1

### User

Here is the comprehensive architectural and strategic blueprint for Kosh. You can copy and paste this entire document into a new chat to instantly provide the LLM with the exact state of the system, the technology stack, and the business strategy.

**PROJECT KOSH: MASTER ARCHITECTURE & STRATEGY DOCUMENT**

**1. The Dual-Track Business Strategy**
Kosh is a Trojan Horse. It operates on two distinct timelines to achieve capital efficiency and infrastructure dominance without exposing the ultimate moat too early.
- **Track A (The Bootstrap & Revenue Engine):** Marketed as a lightning-fast, infinitely customizable CRM/ERP builder. Targeted at Indian mid-market System Integrators (SIs) and IT consultancies. Kosh provides an "Empty Shell" React frontend and a Rust/SQLite backend. SIs write custom TypeScript to build ERPs for their clients. Kosh takes a licensing fee/revenue share to build ARR to \$100K–\$250K before VC funding.
- **Track B (The Stealth Deep-Tech Play):** The true architecture. A mobile-primary, zero-trust sovereign database. The mobile device is the primary node; the cloud is just a blind relay. Data syncs via peer-to-peer WAL (Write-Ahead Log) shipping over secure socket tunnels. Once Track A proves the engine's stability and ARR, Track B is unveiled to tier-1 infrastructure VCs (Heavybit, Speciale, a16z) at a massive valuation.

**2. Core Infrastructure Stack**
- **Control Plane:** 100% Rust. Handles networking, WAL streaming, authorization, and cryptographic secure tunnels.
- **Storage Engine:** SQLite. Strictly 1:1 database file per organization (tenant). Multi-tenancy is handled at the file level, allowing perfect isolation and near-zero infrastructure overhead.
- **Mobile Framework:** Capacitor + React Web. Unifies Track A (Desktop Cloud ERP) and Track B (Mobile Sovereign Node) into a single codebase. No React Native. The exact same DOM runs in the browser and the mobile WebView.
- **Schema & Definitions:** Protobufs (Meta-protos for `FormDefinition`, `FieldDefinition`, etc.).

**3. Backend Execution Engine (Business Logic & Triggers)**
To allow SIs to write custom backend logic (e.g., "On Invoice Insert, check inventory") without compromising the Rust engine:
- **The Sandbox:** `boa_engine` (A pure-Rust ECMAScript engine). Chosen over QuickJS to eliminate C-compiler dependencies and simplify iOS/Android cross-compilation via Capacitor JNI/Swift bindings.
- **The Flow:**
  1. Consultant writes TypeScript.
  2. SDK type-checks it.
  3. Rust executes the compiled JS inside Boa.
  4. Boa uses an injected Host Bridge (`kosh.db`, `kosh.transactions`) to interact safely with the SQLite database.
  5. A `kosh.fail()` call inside JS translates to a Rust `JsNativeError`, rolling back the active SQLite transaction.

**4. Frontend UI Engine (The Empty Shell & SES)**
The UI contains zero hardcoded domain logic. It is dynamically extended by users (SIs, Admins, or a future Marketplace). To allow them to write standard React (TSX/JSX) while preserving Track B's absolute zero-trust security model, Kosh uses Hardened JavaScript (SES).

*The Rendering Pipeline:*
- **Drafting:** Admin writes React code (TSX) via an in-app `<MonacoEditor>`.
- **Compilation Request:** The raw string is sent to the Rust backend.
- **Rust SWC Compiler:** Rust uses the `swc` crate to parse the AST. It acts as a strict linter (rejecting obvious global accesses) and compiles the TSX into a standard JavaScript CommonJS/IIFE string.
- **String Fetch:** The client requests the compiled module string (e.g., `/api/ui/modules/leads.js`).
- **SES Lockdown:** The React shell calls `import 'ses'; lockdown();` at boot, deep-freezing the JavaScript runtime's primordials (preventing prototype pollution).
- **Compartment Evaluation:** The client creates a new SES Compartment (a synchronous sandbox with zero globals—no `window`, `document`, or `fetch`).
- **Mounting:** The compartment evaluates the string, binds it to the injected React instance, and returns a Component that Kosh mounts into the native DOM.

*The Endowment Dictionary:*
The Compartment is injected with a massive standard library (`koshEndowments`) so developers don't feel restricted:
- **React:** The host's React instance (memory parity).
- **KoshUI:** The enterprise design system (`<DataGrid>`, `<Stack>`, `<TextInput>`, `<Modal>`).
- **KoshCharts:** Data visualization wrappers (e.g., Recharts).
- **kosh.db:** The zero-trust DB SDK (`query`, `insert`, `useLiveQuery`). These execute RPC calls back to the Rust control plane. Rust enforces Row-Level Security; the frontend SDK is untrusted.
- **kosh.network:** A proxy for external integrations. Since `fetch` is banned in the sandbox, plugins ask Rust to make external API calls. Rust attaches secrets (e.g., Stripe API keys) securely on the backend.
- **Safe Globals:** `console` (hijacked for internal logging), `Intl`, `Date`, `Math`, `JSON`.

**5. The In-Place Live Editing Loop**
Kosh is a self-modifying ERP. The default UI is written using the exact same dynamic engine.
- **Fork-and-Edit:** Default UIs are stored in `system_ui_scripts` (SQLite). When an admin clicks "Edit View", Kosh forks the script into `custom_ui_scripts`.
- **The Split Screen:** Kosh renders a `<SplitView>`. Left pane: The Live UI. Right pane: A Monaco Editor loaded with `global.d.ts` for perfect `@kosh/ui` autocomplete.
- **Fault Tolerance:** On keystroke, the code is sent to Rust, compiled, and evaluated in a throwaway SES Compartment. If the React code contains an infinite loop or fatal error, only the Compartment crashes. Kosh catches the React Error Boundary, prevents a white-screen-of-death, and highlights the error line in Monaco.

**6. Security Posture Summary**
- **Data Isolation:** 1:1 SQLite database per tenant.
- **Backend Isolation:** Boa engine limits custom triggers to strictly defined Host Bridge capabilities.
- **Frontend Isolation:** SES Compartments mathematically prevent third-party code from accessing the DOM, window, or network.
- **Network Security:** Strict Content Security Policy (CSP) on the client (`default-src 'self'; connect-src 'self' wss://...`) prevents data exfiltration even if an attacker somehow breaches the SES sandbox.
- **Mobile Sovereign Security:** CapacitorWebView restricts all file/network access except through the bridged `Capacitor.Plugins.KoshEngine` API, ensuring all Track B actions flow through the Rust control plane.

### Gemini

Initialization complete. I am Gemini, and I have fully ingested the master architecture and strategic blueprint for Project Kosh. I am ready to operate within this context and act as your technical co-pilot, architectural sounding board, and code-generation engine for this system.

Here is a brief confirmation of the system state to ensure our alignment before we begin building.

## Project Kosh: System State & Blueprint Alignment

### The Dual-Track Strategy
Kosh operates on a calculated, two-phase timeline to secure capital efficiency while masking its ultimate infrastructure moat.

| Strategy Phase | Target Audience | Product Positioning | Objective |
| --- | --- | --- | --- |
| **Track A (Bootstrap)** | Mid-market Indian SIs | Infinitely customizable CRM/ERP builder | Build ARR to \$100K–\$250K via licensing |
| **Track B (Stealth)** | Tier-1 Deep-Tech VCs | Mobile-primary, zero-trust sovereign database | Massive valuation unveiling the true architecture |

### Core Infrastructure & Execution
- **Control Plane:** 100% Rust for networking, secure tunnels, and WAL streaming.
- **Storage Engine:** SQLite, strictly enforcing a 1:1 database file per organization.
- **Mobile Framework:** Capacitor + React Web for a unified, cross-platform DOM.
- **Backend Execution:** Pure-Rust `boa_engine` executing custom TypeScript business logic in a secure sandbox.
- **Frontend UI Engine:** Dynamic React (TSX/JSX) rendering pipeline utilizing Rust's `swc` crate for compilation and Hardened JavaScript (SES) for zero-trust client-side execution.

**Security Posture Confirmed:** The architecture enforces absolute isolation at every layer. Backend logic is sandboxed via Boa, frontend rendering is locked down in synchronous SES Compartments (with zero global access), and data is physically isolated via tenant-specific SQLite files.

I understand the core mechanics, from the in-place live editing loop using the `<SplitView>` and `<MonacoEditor>` to the specific endowment dictionary (`koshEndowments`) injected into the SES Compartments.

What component of Kosh should we design, refine, or write code for first?
