# Kosh Fractal Topology

- **Notebook:** Kosh (Chat #3)
- **Date:** Dec 2, 2026
- **URL:** https://gemini.google.com/app/c381008bc4ce12a9
- **Turns:** 2 user / 2 model
- **Canvas Docs:** 1

---

## User

Prepare a 2 pager markdown knowledge dump to feed to Claude to update it about Kosh's fractal topology

---

## Gemini

I will now generate a concise, high-density 2-page Markdown knowledge dump designed to update Claude on Kosh's Fractal Lease-Scoped Topology, including its recursive state mechanics, cryptographic invariants, Depth-0 authoring constraint, and compliance guardrails.

I have generated the 2-page Markdown knowledge dump in `kosh_fractal_topology_claude_update.md`. It consolidates the Fractal Lease-Scoped Topology, the Depth-0-only authoring invariant, the recursive Custody Stack, cryptographic attenuation rules, and the `FractalLeasePolicy` compliance envelope so you can paste it directly into Claude.

---

## User

Give me the raw markdown in a codeblock I can copy

---

## Gemini

````markdown
# Kosh Architecture Update: Fractal Lease-Scoped Topology

**Purpose:** Knowledge update for Claude on Kosh’s transition from a flat Primary–Worker star topology to a **Fractal Lease-Scoped Topology** ($L_0 \to L_1 \to L_2 \dots \to L_k$), including its recursive 2D state mechanics, cryptographic attenuation, runtime scoping, failure semantics, and legal/compliance guardrails.

---

## 1. Core Architectural Shift
In baseline Kosh, `downloaded` is a passive, single-owner offline write lease held by a Worker Node. Under the **Fractal Lease-Scoped Topology**, holding one or more records in the `downloaded` state automatically activates a **Sub-Primary Plane** inside the node's Rust control plane—elevating the leased batch into a self-contained, cryptographically bounded **Lease Compartment** stored in an isolated local SQLite file.

* **Zero CRDTs Preserved:** Concurrency remains strictly single-owner at every tier. No merge trees or CRDTs are introduced.
* **Automatic Activation & Dormancy:** The Sub-Primary Plane mounts a local metadata schema alongside the leased tables without cloning Depth 0’s authoritative `.git` repository. When all leased records for a form are uploaded back to the parent, the plane either goes dormant (retaining local workspace configs) or can be physically wiped per-org upon full acknowledgment.
* **Immutable Parent Schema + Local Overlay:** The parent bundles cryptographically signed `textproto` form definitions pinned to its `schema_epoch`. Sub-primaries cannot alter parent schemas; any local hooks, nested status graphs, or custom screens live in a local overlay workspace.

---

## 2. Recursive 2D Status-State Matrix (The Custody Stack)
To support arbitrary nesting depth without breaking single-owner semantics, each record replaces its flat `(status, state)` pair with a **Custody Stack** (depth-indexed state stack):

* **Local State Projection:** A record sitting in `(ParentStatus, downloaded)` relative to Depth $k-1$ is projected into Depth $k$'s Lease Compartment as `(LocalEntryStatus, uploaded)`. To workers connected to Depth $k$, the record behaves identically to a normal `uploaded` record on a Primary Node.
* **Nested Sub-Status Graphs:** Entering `downloaded` at Depth $k$ activates a nested directed status graph scoped inside the checked-out parent status (e.g., `Customs_Inspection` expanding into `Seal_Check -> Temp_Audit -> Bay_Cleared`).
* **Depth $k+1$ Recursion:** If a worker connected to Depth $k$ claims that record, Depth $k$ issues a sub-lease, locking the record on Depth $k$ and pushing a new frame onto the Custody Stack. Depth $k+1$ automatically gains Sub-Primary capabilities within that nested status graph.
* **Strict Bottom-Up Roll-Up Invariant:** Depth $k$ is mathematically blocked from transitioning a record back to `uploaded` at Depth $k-1$ while any Depth $k+1$ child holds an active `downloaded` sub-lease (unless Depth $k$ explicitly revokes the child lease). On upload, the nested sub-status trail collapses into a cryptographically signed audit attachment inside the Mutating Domain Operation frame.
* **Scoped `discarded` Propagation:** Marking a record `discarded` at Depth 2 moves it to Depth 1’s local trash bin on sync rather than immediately trashing Depth 0’s master record, giving intermediate leads a review gate.

---

## 3. Delegated Tiered Auth & Cryptographic Attenuation
Sub-primaries frequently operate offline from Depth 0 and must authenticate downstream workers locally without breaking zero-trust invariants.

* **Attenuated Delegation Certificates:** Depth $k-1$'s signed lease payload includes an Ed25519 **Delegation Capability** specifying exact leased record UUIDs (or form scope), `max_delegation_depth`, `can_sub_delegate`, and `ttl_expiry`.
* **Local Tier-$k$ ACL Engine:** Depth $k$ exposes a local instance of Kosh’s Unified ACL system over **Mode 1 (Local P2P / Wi-Fi Tether)** or **Mode 2 (Application-Level BLE)** to onboard local workers or local "Silicon Employee" agents, issuing Sub-Tier Auth Tokens chained back to the parent’s lease certificate.
* **Monotonic Attenuation (Never Expand Authority):**
  * **Data Scope:** $\text{Records}_k \subseteq \text{Records}_{k-1}$ (strictly records currently `downloaded` at tier $k$).
  * **Fail-Closed TTL Nesting:** $\text{TTL}_k \le \text{TTL}_{k-1} - \Delta_{\text{buffer}}$, ensuring child leases always expire before the parent lease.
* **Co-Signed Provenance:** Every mutation submitted by a Depth $k+1$ worker is signed by the worker’s Ed25519 key and counter-signed by Depth $k$'s lease token, preserving full human/agent attribution at every hop when rolled up to Depth 0.

---

## 4. Lease-Scoped Runtime: Hooks, Screens & Global Read Blindness
* **Global Read Blindness:** A Sub-Primary only possesses its leased slice. If hooks or UI views require lookup data (e.g., vendor lists, customs codes), Depth 0 attaches **read-only reference snapshots** alongside the write lease. The Rust `kosh.db` host bridge deterministically fails any query attempting to read outside the leased slice.
* **Form-Scoped Custom Screens (Sub-Primary SES Studio):**
  * The Sub-Primary's Rust control plane generates `global.d.ts` exclusively from `FormDefinition` ASTs of forms currently in `downloaded` state (including active nested sub-statuses). All other org forms are invisible.
  * **Dual-Layer Gating:** The embedded Rust `swc` compiler lints the TSX AST to reject references to non-leased forms, and the runtime `kosh.db` endowment enforces the same boundary inside downstream workers' SES Compartments.
  * Compiled CommonJS bundles are served directly over Mode 1/2 transport. Local screens are ephemeral to the lease by default, with an optional **"Propose to Primary"** action that submits the `.tsx` file as a draft Git branch on Depth 0 for HITL review.

---

## 5. Failure Semantics & Reconciliation Edge Cases
* **Global Hook Reconciliation:** Local hooks validate local rules, but Depth 0’s authoritative hooks (e.g., cross-org ledger/inventory invariants) still execute on roll-up. If Depth 0 rejects a roll-up, it returns a structured rejection trace, placing the record into a `sync_rejected` review state on Depth 1 rather than silently dropping nested work.
* **Cascading Lease Expiry & Salvage:** If Depth 0 revokes or expires a master lease before Depth 1 reconnects, Depth 1 transitions the expired Lease Compartment into a **Quarantined Draft Archive**—allowing operators to inspect or re-submit work as fresh `draft` records rather than blindly wiping local edits.
* **Schema Epoch Barriers:** If Depth 0 advances its `schema_epoch` via a Git commit while a Sub-Primary is offline, Depth 0 either applies deterministic data-diff migrations on reconnect or quarantines payloads that cross a breaking migration barrier.

---

## 6. Legal & Compliance Guardrails (Depth-0 Policy Envelope)
Unconstrained fractal recursion creates severe statutory exposure across Indian and global regimes:
* **DPDP Act 2023 / Rules 2025:** Unvetted Depth-2 sub-processors, consent-withdrawal/erasure drift on offline nodes, and breach intimation blind spots.
* **Companies Act 2013 (Rule 3(1), 3(5), 11(g)):** Mandatory non-disableable 8-year edit logs and daily backups in India.
* **CERT-In & IT Act Section 69:** 6-hour incident reporting, NTP clock-sync/drift issues, and decryption key custody under lawful orders.
* **PSU Governance (DoP / STQC) & Global Track B (SCOMET):** Bypassing Delegation of Powers / change control in PSUs, and dual-use encryption / military end-use export controls under India's SCOMET / FTP 2023.

**Mandatory Architectural Guardrails (Enforced via Depth-0 Lease Policy):**
1. **Policy-Gated Recursion (`max_delegation_depth`):** Defaults to `0` (off) for regulated tenants. Enabled only on explicitly whitelisted *operational* forms (e.g., field inspections, logistics handoffs) and **hard-blocked** on any form touching statutory "books of account" or the immutable Rust double-entry ledger.
2. **Regulated vs. Open Fractal Modes:** In **Regulated Mode** (PSUs, pharma, finance), Depth $\ge 1$ nodes are forbidden from authoring ad-hoc local hooks or custom screens; they may only instantiate **Org-Primary-signed** sub-status templates, hooks, and UI screens, and Depth-2 auth is restricted to pre-approved organizational identity roots.
3. **Unconditional Audit Roll-Up:** Depth-1 nodes are forbidden from permanently purging Depth-2 `discarded` records locally. Every intermediate mutation and discard remains in the co-signed append-only op-log and rolls up to Depth 0's immutable 8-year archive with monotonic sequence counters and drift-bounded timestamps.
4. **Tenant-Escrowed Compartment Keys:** Every Depth-1/Depth-2 Lease Compartment key is wrapped with Depth 0’s master public key. Kosh (vendor) remains zero-knowledge, while the customer (legal Data Fiduciary / "person in charge") retains full decryption and audit authority for Section 69 and DPDP compliance.
````

---

### Canvas: KOSH ARCHITECTURE DELTA: FRACTAL LEASE-SCOPED TOPOLOGY

# KOSH ARCHITECTURE DELTA: FRACTAL LEASE-SCOPED TOPOLOGY

**Target Audience:** Claude (LLM Context Update)

**Scope:** Supersedes flat Primary–Worker assumptions by introducing recursive, lease-scoped sub-primaries while preserving Kosh's core zero-CRDT, 100% pure-Rust, and Host-Only Git invariants.

## 1. Core Architectural Shift: Automatic Lease Compartments

In Kosh's baseline architecture, `downloaded` is an exclusive single-owner write lease held by a Worker Node. Under the **Fractal Lease-Scoped Topology**, any node holding `downloaded` records automatically gains **Sub-Primary** capabilities strictly scoped to those leased records.

Instead of treating `downloaded` as a passive offline row lock, the Rust control plane elevates a downloaded batch into a self-contained, cryptographically bounded **Lease Compartment** backed by an isolated local SQLite file.

### The Five Sub-Primary Capabilities

1. **Scoped Hooks & Scripts:** Executes `boa_engine` / `wasmtime` hooks locally on forms with `downloaded` records.
2. **Delegated Tiered Auth:** Exposes a local Unified ACL tier to authenticate and authorize downstream worker nodes (or local "Silicon Employee" agents) over Mode 1 (Local P2P / Wi-Fi Tether) or Mode 2 (App-Level BLE), scoped *strictly* to the leased records.
3. **Recursive 2D Status-State Matrix:** Projects parent `downloaded` records into a local `uploaded` state, unlocking nested sub-status graphs.
4. **Arbitrary $n$-Depth Recursion ($L_0 \to L_1 \to L_2 \dots$):** If a worker connected to a Depth-1 sub-primary further downloads a leased record, it becomes a Depth-2 sub-primary within that nested status graph.
5. **Scoped Custom Screens:** Renders custom SES-sandboxed TSX UI screens built specifically for forms in the `downloaded` state.

### Hard Invariant: Depth-0-Only Authoring

**Sub-primaries never author code, schemas, or UIs.** All $n$-depth sub-status graphs, TypeScript/Wasm hooks, and custom TSX screens are authored, type-checked (`swc`), compiled, and cryptographically signed **strictly at Depth 0 (Org Primary)** inside its embedded `.git` repository (`git2`).

- **Runtime Footprint:** Sub-primaries omit `git2` and `swc`. They receive read-only, epoch-pinned **Execution Snapshots** (textproto form definitions, pre-compiled Boa bytecode / Wasm modules, and SES UI bundles) attached to their Lease Certificate.
- **Effect:** Turns $n$-depth sub-primaries from *autonomous shadow administrators* into *deterministic, pre-approved field executors*, eliminating local overlay drift and preserving PSU/STQC/CAG change-control auditability.

## 2. Recursive 2D Status-State Matrix (The Custody Stack)

To support arbitrary nesting without introducing CRDTs or merge trees, every record replaces its flat `(status, state)` pair with a depth-indexed **Custody Stack**:

```
Depth 0 (Org Primary)      : (Customs_Inspection, downloaded [holder: Node A])
                                      │  Lease Compartment Projection
                                      ▼
Depth 1 (Sub-Primary A)    : (Seal_Check ──► Temp_Audit, downloaded [holder: Node B])
                                      │  Sub-Lease Compartment Projection
                                      ▼
Depth 2 (Sub-Primary B)    : (Sensor_Read ──► Signed_Off, uploaded [local authority])
```

- **Local State Reset (Projection):** A record in `(ParentStatus, downloaded)` at Depth $k-1$ is projected inside Depth $k$'s Lease Compartment as `(LocalEntryStatus, uploaded)`. To workers connected to Depth $k$, it behaves identically to a normal `uploaded` record on a Primary Node.
- **Strict Bottom-Up Collapse (Roll-Up Invariant):** Depth $k$ is mathematically blocked from transitioning a record back to `uploaded` at Depth $k-1$ while any Depth $k+1$ child holds an active `downloaded` sub-lease (unless Depth $k$ explicitly revokes the child lease).
- **Parent Graph Integrity:** On upload from Depth $k \to k-1$, the nested sub-status trail collapses into a valid parent status transition, with the full nested history attached as an immutable, co-signed audit payload inside the **Mutating Domain Operation** frame.
- **Scoped `discarded` Propagation:** Marking a record `discarded` at Depth 2 moves it to Depth 1's local trash bin on sync (acting as an intermediate review gate) rather than immediately trashing Depth 0's master record. **Constraint:** Depth 1 must *never* permanently purge a Depth-2 `discarded` record locally; all intermediate mutations and discards must roll up to Depth 0's immutable archive.

## 3. Delegated Auth, Cryptography & Runtime Invariants

Because sub-primaries operate offline from Depth 0, the Rust control plane enforces five non-negotiable invariants:

1. **Attenuated Delegation Certificates:** Depth $k-1$ signs an Ed25519 Lease Certificate specifying exact leased record UUIDs/form scope, `max_delegation_depth`, `can_sub_delegate`, and `ttl_expiry`. Depth $k$ issues sub-tier auth tokens chained back to this certificate.
2. **Monotonic Attenuation (Fail-Closed):** Authority can only narrow down the tree, never expand:
   - **Data Scope:** $\text{Records}_k \subseteq \text{Records}_{k-1}$
   - **Strict TTL Nesting:** $\text{TTL}_k \le \text{TTL}_{k-1} - \Delta_{\text{buffer}}$ (child leases always expire before parent leases so disconnected/captured devices fail closed automatically).
3. **Co-Signed Audit Provenance:** Every mutation from a Depth-2 worker to a Depth-1 sub-primary is signed by the Depth-2 worker's Ed25519 key and counter-signed by Depth 1's lease authority token. Depth 0 preserves exact human/agent attribution at every hop.
4. **Global Read Blindness:** A sub-primary only possesses its leased slice. Depth 0 attaches **read-only reference snapshots** (e.g., vendor/customs lookup tables) alongside the lease; the `kosh.db` host bridge deterministically fails any query outside the leased slice.
5. **Two-Tier Hooks & Epoch Barriers:** Hooks are tagged as `local-pure` (executed offline inside the Lease Compartment) or `global-authoritative` (deferred until upload to Depth 0). If Depth 0's `schema_epoch` advances while a branch is offline, Depth 0 applies pure data-diff migrations on reconnect or quarantines/rejects ops violating a breaking epoch barrier.

## 4. Legal & Compliance Guardrails (`FractalLeasePolicy` Envelope)

Centralizing authoring at Depth 0 eliminates governance and software-liability flags from the lease policy. To remain compliant with Indian statutory regimes (DPDP Act 2023/Rules 2025, Companies Act 2013, IT Act Sec 69, CERT-In, Telecom Act 2023) and global dual-use export controls (SCOMET), Depth 0 attaches a cryptographic **`FractalLeasePolicy`** envelope to every Lease Certificate enforcing four boundaries:

| Compliance Boundary | Policy Fields | Architectural Enforcement |
| --- | --- | --- |
| **Accounting (Companies Act Rules 3(1) & 3(5))** | `is_books_of_account_form` `max_ttl_seconds <= 86400` | Hard-forces `max_delegation_depth = 0` on forms touching statutory books of account or the Rust double-entry ledger; prevents offline drift past mandatory 24h daily Indian backups. |
| **Privacy (DPDP Act 2023 / Rules 2025)** | `identity_trust_mode: ORG_ROOT_ONLY` `pii_fields_delegable` | Restricts Depth-k auth to pre-approved org identity roots (blocking unauthorized sub-processing chains) and controls PII delegation to bound erasure/breach blind spots. |
| **Forensics & Lawful Access (IT Act Sec 69 / CERT-In)** | `require_parent_key_escrow: true` `require_unconditional_audit_rollup: true` `max_clock_drift_seconds` | Wraps every Lease Compartment key with Depth 0's master public key (Kosh stays zero-knowledge; Org Primary retains full decryption custody). Forces full op-log roll-up and bounds offline clock drift. |
| **Transport & Export (Telecom Act / SCOMET)** | `allowed_sub_primary_transports: [MODE_LOCAL_P2P, MODE_APP_BLE]` | Keeps fractal sub-primary meshes off Mode 4 blind cloud relays to avoid telecom interception reclassification. *(Note: Global Track B defense deployments still require DGFT/IMWG SCOMET export clearance).* |

## 5. Explicit Constraints for Claude (Do Not Re-Propose)

- **Do NOT** propose CRDTs, operational transforms, or multi-master merge trees for fractal sync; the Custody Stack + Single-Owner Lease model prevents write conflicts by construction.
- **Do NOT** propose local Git repositories, `swc` compilation, or ad-hoc hook/UI authoring on sub-primary nodes; authoring is strictly Depth-0-only.
- **Do NOT** allow `uploaded -> draft` or `downloaded -> draft` state regressions; `downloaded` projects as `uploaded` inside the child compartment, and offline edits are tracked via the co-signed append-only op-log.
- **Do NOT** allow sub-primaries to permanently purge `discarded` records locally or route fractal sub-meshes over Mode 4 public blind relays in regulated deployments.
