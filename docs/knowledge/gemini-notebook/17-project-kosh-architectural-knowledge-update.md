# Project Kosh Architectural Knowledge Update

- **Notebook:** Kosh (Chat #17)
- **Date:** Sep 6, 2026
- **URL:** https://gemini.google.com/app/a795dc3dba5cc413
- **Turns:** 1 user / 1 model
- **Attached File Referenced:** `Kosh_Knowledge_Dump.md`

---

## User

*(Attached: `Kosh_Knowledge_Dump.md`)*

So I had several discussions with Claude about kosh. Update your knowledge of kosh to incorporate the additional grounds covered

---

## Gemini

Knowledge updated. The consolidated knowledge dump has superseded prior ambiguities and outdated assumptions.

Here is the updated architectural, strategic, and operational baseline for Project Kosh:

### 1. Critical Architectural Corrections Incorporated

- **Default ERP, Not an Empty Shell:** Kosh delivers a **fully functional default ERP/CRM interface** running on the Kosh React shell platform. The shell itself is a dynamic renderer, but customers and SIs receive a working system they can demo on day one.
- **`root` Privilege Semantics:** `root` is strictly a **build-time write scope** for authoring the default-distribution repository in development builds. It provides **no runtime sandbox bypass**; the default UI runs inside the exact same frozen SES compartment and endowment limits as integrator code. Production deployments carry no `root` capability.
- **Track B Authority Model:** Track B alters the **transport layer, not the authority topology**. Every organization retains exactly one primary node (which can be a customer-owned field tablet, workstation, or mobile squad hub over P2P/encrypted tunnels). Ownership, leases, and reconciliation rules remain 100% identical between Track A and Track B.
- **Textproto Instances over `.proto` Compilation:** The Rust control plane owns a fixed **metaschema**. Form definitions are **textproto instances** persisted in Git, completely eliminating protobuf compilation steps or runtime codegen. Migrations are pure data diffs.
- **Immutable State-Lifecycle Boundaries:** The `draft` state strictly represents records that have **never existed on a primary node**. There is **no `uploaded → draft` or `downloaded → draft` transition**. Unsynced edits on claimed (`downloaded`) records are tracked via an append-only operation log and a `sync_pending` flag, never a state regression.

### 2. Core Operational & Storage Architecture

- **Single-Owner Lease Model:** Concurrency and merge conflicts are eliminated by design. A device claiming an `uploaded` record must be granted an exclusive write lease (`downloaded`) by the primary. Partitioned devices cannot claim the same record; CRDTs and complex merge trees are completely avoided.
- **Fail-Closed Security & Authorisation TTLs:** Revocation does not depend on network delivery. Expiring TTLs cause disconnected or captured edge devices to fail closed by default. Recalled records or superseded devices that connect past migration barriers are refused and issued an organizational wipe rather than being re-merged.
- **Out-of-Band Enrolment:** Uses direct QR-code scanning and local key exchange between primary and client nodes, operating entirely without public CAs or external internet access.
- **Physical Isolation & Embedded VCS:** 1:1 SQLite database file and 1:1 embedded Git tree (`git2` crate) per tenant, enforcing isolation at the OS file-descriptor layer.

### 3. Execution Engine & Zero-Trust UI

- **Execution Boundary:** 100% safe-Rust control plane. `boa_engine` evaluates TypeScript business triggers inside single atomic SQLite transactions (via capabilities like `kosh.db.query`, `kosh.db.mutate`, and `kosh.fail`), while `wasmtime` provides linear-memory isolation for high-performance compute.
- **Rendering & CSP Realities:** UI is transpiled via Rust's `swc` crate and mounted in Secure ECMAScript (SES) compartments with frozen primordials and the `koshEndowments` dictionary. SES fundamentally requires `'unsafe-eval'` in CSP; security is maintained via strict capability denial (no unendowed network/DOM globals), native Capacitor egress controls, and strict destination allowlists.
- **Authoritative 13 Screens & 2-Screen Genesis:**
  - Bootstrapping builds strictly through a minimal Phase 1: **Screen 1 (Org list)** and **Screen 13 (Org script code editor)** hardcoded into the initial shell.
  - **Screen 7 (Form Editor)** is built strictly inside the sandbox (never hardcoded) to prevent logic drift.
  - Schema migrations during genesis are seeded via org scripts writing textproto instances.

### 4. Commercial Strategy & Timeline

- **Execution Runway:** Full-time execution targeted from **January 2027**, prioritizing commercial sensitive-manufacturing revenue ahead of defense certifications, alongside Indian non-dilutive deep-tech grants (iDEX, TDF).
- **Explicitly Rejected Architectural Patterns (Will not re-propose):**
  - CRDTs / merge trees for record sync.
  - Version-stamping mutations with authoring schema versions.
  - Effect-TS as the platform hook interface.
  - React Native / Hermes (breaks SES).
  - Node.js, V8, or QuickJS runtimes.
  - Strict unanimity for migration barriers (replaced with active-peer quorum + administrative eviction).
  - Logical multi-tenancy (`WHERE tenant_id`).
  - Runtime `npm install`.
  - Hardcoding the form editor at genesis.

### 5. Active Open Frontiers

- Primary promotion semantics across generation boundaries (handling orphaned leases and WAL splits).
- Inclusion of per-device migration ack state within replicated WAL segments.
- Client-side warnings for lapsed authorizations prior to sync-time wipes.
- Sequencing Screen 5 (Form Dashboard) ahead of Screen 7 in Phase 2.
- Separation of schema-mutation privileges into a dedicated endowment outside `kosh.db`.
- Data retention semantics for reversible schema drop operations.

All working memory is aligned with this specification. Which specific component or open design question are we tackling next?
