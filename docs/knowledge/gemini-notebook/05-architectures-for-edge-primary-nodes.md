# Architectures for Edge Primary Nodes

- **Notebook:** Kosh (Chat #5)
- **Date:** Nov 25, 2026
- **URL:** https://gemini.google.com/app/1bee55787fdfde28
- **Turns:** 3 user / 3 model
- **Canvas Docs:** 0

---

## User

Explore architectures where a non-host node can act as a toned down primary node only for the records it has downloaded.

---

## Gemini

Allowing a non-host (Worker) node to act as a toned-down Primary exclusively for its `downloaded` records bridges a key operational gap in Kosh: enabling a disconnected field lead or local hub to coordinate nearby peer devices—or run local transactional logic—without promoting that device to a full organizational Primary Node or abandoning Kosh’s zero-CRDT, single-owner lease model.

Because Kosh already grants a Worker Node an **Exclusive Write Lease** with a Time-To-Live (TTL) when records enter the `downloaded` state, the node already holds temporary, uncontested authority over that exact slice of data. Extending that lease into a scoped, mini-primary role can be architected in four distinct ways, trading off offline capability against runtime complexity.

### 1. Hierarchical Sub-Lease Delegator (Nested 2D Ownership)

This model keeps Kosh’s 2D Status-State Matrix intact by making it recursive for a single level of delegation. The Worker Node holding the master `downloaded` lease acts as a **Field Hub** that can issue time-bounded **sub-leases** to nearby peer Workers over Mode 1 (Local P2P / mobile tethering) or Mode 2 (Application-Level BLE).

- **Local state projection:** Records that are `downloaded` relative to the Org Primary are treated as `uploaded` (multi-user actionable) within the Field Hub's local squad.
- **Sub-lease issuance:** A peer worker claims a record from the Field Hub, transitioning it to a local `downloaded` state on the peer's device while locking it on the Field Hub.
- **Roll-up synchronization:** When peers finish and upload changes back to the Field Hub, the Hub consolidates those mutations into its own append-only operation log. Once the Field Hub reconnects to the Org Primary, it flushes the consolidated log and transitions the records back to `uploaded`.
- **Trade-offs:** Preserves Kosh’s strict single-owner concurrency model with zero merge conflicts or CRDTs. However, it introduces **cascading lease expiry**—if the Field Hub's master TTL expires before a peer checks its sub-lease back in, both devices fail closed.

### 2. Compiled-Bundle Edge Runtime (Hook Execution Without Git)

In Kosh’s baseline topology, only the Host Node holds the embedded `.git` repository (`git2`) and executes `boa_engine` or `wasmtime` backend hooks, while Worker Nodes act as thin rendering shells. This architecture lets a Worker execute real backend validation and ACID transactions locally without ever cloning a Git repository.

- **Lease-attached execution snapshots:** When the Worker claims records into `downloaded`, the Primary bundles a read-only, cryptographically signed **Execution Snapshot** pinned to the current schema epoch. This bundle contains only the relevant textproto form definitions, pre-compiled Boa bytecode (already cached in SQLite on the Primary), or Wasm modules for those specific forms.
- **Stripped Rust control plane:** The Worker runs SQLite and the `boa_engine`/`wasmtime` sandboxes, but omits `git2` and the `swc` compiler. Because it cannot author or commit schema changes, it eliminates client-side Git merge conflicts entirely.
- **Two-tier hook classification:** Hooks are tagged at authoring time as either **local-pure** (safe to run offline against the downloaded record and bundled reference tables) or **global-authoritative** (deferred until the record returns to the Org Primary).
- **Trade-offs:** Delivers true primary-like transactional integrity offline while keeping the Host-Only Git invariant intact. The main risk is **deferred hook rejection**: a local-pure mutation might succeed offline, only to fail a global-authoritative hook (such as a cross-org budget check) once uploaded to the Primary.

### 3. Ephemeral Micro-Org (Extending the Dual-Role Invariant)

Kosh already supports the **Dual-Role Invariant**, where a single device can act as a Primary Node for one organization while simultaneously operating as a Worker Node in another. Rather than inventing a new node type, this architecture treats a downloaded batch of records as an auto-provisioned, short-lived **Sub-Org**.

- **Physical 1:1 slice isolation:** When a Worker downloads a coherent work package (for example, a vessel manifest or a remote site audit), the Org Primary exports those records into a dedicated physical SQLite file accompanied by a signed Lease Certificate authorizing the Worker as Primary for that ephemeral sub-org.
- **Full primary transport & agent support:** Because the Worker is running standard Primary Node primitives on that isolated file, it can natively host peer Workers over LAN/BLE and even run local "Silicon Employee" edge agents under unified ACLs.
- **Dissolution on sync:** When the field operation concludes, the Worker ships the sequenced stream of **Mutating Domain Operations** (the exact same protocol used for replica sync) back to the parent Org Primary. Once the parent Primary acknowledges the final sequence, the ephemeral SQLite file is cryptographically wiped.
- **Trade-offs:** Maximizes code reuse by leveraging Kosh's existing 1:1 file isolation and mutating-op protocol. However, spinning up an ephemeral sub-org carries too much setup overhead for single-record checkouts and is best reserved for coarse-grained missions.

### 4. Deterministic Op-Log Sequencer (Thin Collaborative Hub)

This is the lightest-weight toned-down primary, designed specifically for constrained mobile environments (such as iOS devices facing strict background execution and JIT limits). The Worker Node does not run backend hooks at all; it acts purely as a **local locking, schema-checking, and sequencing authority**.

- **Schema-only enforcement:** The Worker validates incoming peer Domain RPCs strictly against the fixed textproto metaschema (field types, required constraints, regexes, and permitted status graph transitions).
- **Single-writer serialization:** Peer Workers connect over Mode 1 or Mode 2 and submit mutations. The toned-down primary serializes them through its local SQLite WAL single-writer boundary and appends them to the cryptographically chained operation log.
- **Deferred business logic:** All Boa and Wasmtime hooks remain strictly on the Org Primary and execute retroactively when the toned-down primary uploads the sequenced op log.
- **Trade-offs:** Minimal memory and CPU footprint, zero risk of business-logic divergence between edge and host, and clean compatibility with mobile OS constraints. The cost is that peers receive structural validation immediately, but business-rule validation only after upstream sync.

### Core Invariants Every Architecture Must Solve

Regardless of which model you choose, four systemic edge cases must be enforced at the Rust control plane level to keep Kosh’s security guarantees intact:

- **Global Read Blindness:** A toned-down primary only possesses its `downloaded` slice. If a UI view or hook needs lookup data (e.g., approved vendor lists or customs codes), the Org Primary must attach **read-only reference snapshots** alongside the write lease, and the Rust `kosh.db` host bridge must deterministically fail any query attempting to read outside the leased slice.
- **Strict TTL Nesting (Fail-Closed):** Because Kosh relies on expiring Authorization TTLs to make lost or captured devices fail closed without network revocation, any sub-lease or peer session granted by a toned-down primary must enforce $\text{TTL}_{\text{peer}} \le \text{TTL}_{\text{master}} - \Delta_{\text{buffer}}$.
- **Co-Signed Audit Attribution:** If Worker B edits a record hosted on toned-down primary Worker A, the Org Primary must not attribute that mutation solely to Worker A. Every entry in the append-only op log must carry Worker B’s Ed25519 signature for the payload, co-signed by Worker A’s lease authority token.
- **Schema Epoch Barriers:** If an admin commits a schema change to the Org Primary’s Git repository while the toned-down primary is offline, the Org Primary’s `schema_epoch` advances. On reconnect, the Primary must either apply pure data-diff migrations against the incoming op log or quarantine/reject operations that violate a breaking epoch barrier.

For Kosh's current architecture, starting with **Architecture 4 (Deterministic Op-Log Sequencer)** layered with **Architecture 1 (Hierarchical Sub-Leases)** gives you collaborative offline field hubs with almost no new runtime surface area, while leaving a clean path to layer in **Architecture 2 (Compiled-Bundle Edge Runtime)** later for workflows that strictly require offline `boa_engine` hooks.

Want to design the exact lease-delegation protocol and co-signed op-log framing?

---

## User

So what I want is any node with downloaded records to automatically gain sub-primary functions:

1. Hooks and scripts on the forms with downloaded status
2. Another tier of auth can be enabled from this device for other worker nodes which will scope only to downloaded records.
3. Downloaded state recurses the 2d state status graph from the downloaded state of the sub-primary with their own statuses.
4. If a worker connected to a sub-primary further downloads the downloaded records of sub-primary, it can further act as a sub-primary within the nested status graph.
5. New screens can also be made using specifically only forms with downloaded records.

---

## Gemini

Making sub-primary capabilities an automatic property of holding `downloaded` records turns Kosh from a flat Primary–Worker star topology into a **fractal, lease-scoped hierarchy** ($L_0 \to L_1 \to L_2 \dots \to L_k$). Because every node already ships the Rust control plane inside its Capacitor/desktop shell, the shift is primarily about gating Primary primitives behind an active write lease and scoping every runtime boundary—storage, auth, hooks, status graphs, and UI—to the leased slice.

### 1. Automatic Activation & The Scoped Overlay Plane

When any node holds one or more records in the `downloaded` state, its Rust control plane automatically activates a **Sub-Primary Plane** for those records without touching or cloning the Org Primary's authoritative `.git` repository.

- **Lease-Bound SQLite Partition:** The node already stores `downloaded` records in its local SQLite database. Upon lease activation, the Rust control plane mounts a local sub-primary metadata schema alongside those tables to track downstream sub-leases, nested statuses, local ACLs, and local op logs.
- **Immutable Parent Schema + Local Overlay:** When granting a `downloaded` lease, the parent node bundles the cryptographically signed `textproto` form definitions for the leased records, pinned to the parent's `schema_epoch`. The sub-primary cannot alter those parent schemas; instead, it maintains a **local overlay workspace** (stored in local SQLite or a lightweight local `git2` overlay repo) for its own hooks, nested statuses, and custom TSX screens.
- **Automatic Dormancy & Persistence:** Once all `downloaded` records for a form are uploaded back to the parent, the sub-primary plane for that form goes dormant rather than deleting its local hooks, nested status graphs, and custom screens. The next time the node downloads records of that form, its field workspace reactivates immediately.

### 2. Recursive 2D Status-State Matrix (Requirements 3 & 4)

To support arbitrary nesting depth ($L_0 \to L_1 \to L_2 \dots$), every record carries a **State Stack** rather than a single flat `(status, state)` pair.

- **State Projection at Depth $k$:** A record sitting in `(ParentStatus, downloaded)` relative to Depth $k-1$ is projected into Depth $k$'s local plane as `(LocalEntryStatus, uploaded)`. From the perspective of workers connected to Depth $k$, that record behaves identically to a normal `uploaded` record on a Primary Node—multi-user actionable under Depth $k$'s local routing rules.
- **Nested Status Sub-Graphs:** Depth $k$ can define its own directed status graph scoped entirely inside the parent status it checked out. For example, if Depth 1 downloads a container manifest at `Customs_Inspection`, Depth 1 can expand `Customs_Inspection` into `[Seal_Check -> Temp_Audit -> Unload_Check -> Ready_For_Parent]`.
- **Depth $k+1$ Recursion:** If a worker connected to Depth 1 downloads that record while it is at `Temp_Audit`, Depth 1 issues a sub-lease, locking the record on Depth 1 and pushing a new frame onto the record's State Stack. Depth 2 automatically becomes a sub-primary for that record and can unfold `Temp_Audit` into its own internal status graph and sub-workers.
- **Strict Bottom-Up Collapse:** Depth $k$ is mathematically blocked from transitioning a record back to `uploaded` at Depth $k-1$ while any child sub-lease at Depth $k+1$ remains `downloaded`. All downstream sub-leases must first sync back (`uploaded` to Depth $k$), be `discarded`, or be force-revoked by Depth $k$.
- **Parent Graph Integrity on Sync:** When Depth $k$ uploads the completed record back to Depth $k-1$, the nested internal statuses collapse into a valid parent-level status transition on Depth $k-1$, while the full nested transition history is attached as an immutable, co-signed audit payload inside the Mutating Domain Operation frame.

### 3. Delegated Tiered Auth & Capability Chains (Requirement 2)

Because a sub-primary often operates completely offline from Depth 0, it must authenticate and authorize downstream workers locally without breaking Kosh's zero-trust guarantees.

- **Attenuated Delegation Certificates:** When Depth $k-1$ grants a `downloaded` lease to Node $A$, the signed lease payload includes an Ed25519 **Delegation Capability** specifying the exact leased record UUIDs (or form scope), `max_delegation_depth`, `can_sub_delegate`, and `ttl_expiry`.
- **Local Tier-$k$ ACL Engine:** Node $A$ exposes a local instance of Kosh's Unified ACL system over Mode 1 (Local P2P / Wi-Fi Tether) or Mode 2 (Application-Level BLE). Node $A$ can onboard local worker devices (or local "Silicon Employee" agents) and issue them **Sub-Tier Auth Tokens** signed by Node $A$'s Ed25519 key, chained back to the parent's lease certificate.
- **Monotonic Attenuation:** Every tier down can only narrow authority, never expand it:
  - **Data Scope:** $\text{Records}_{k} \subseteq \text{Records}_{k-1}$ (strictly records currently `downloaded` at tier $k$).
  - **Lease Lifetime:** $\text{TTL}_{k} \le \text{TTL}_{k-1} - \Delta_{\text{buffer}}$, ensuring child leases always expire before the parent lease so the tree fails closed cleanly.
- **Co-Signed Provenance:** Every mutation submitted by a Depth-2 worker to a Depth-1 sub-primary is signed by the Depth-2 worker's Ed25519 key and counter-signed by Depth 1's lease token. When the Mutating Domain Operation reaches Depth 0, the central audit log preserves the exact human or agent identity at every hop.

### 4. Scoped Hooks, Scripts & Dynamic Screens (Requirements 1 & 5)

Running hooks and building custom screens on a sub-primary reuses Kosh's exact execution and UI pipelines (`boa_engine`, `wasmtime`, `swc`, and SES Compartments), constrained by a **Downloaded-Form Manifest**.

- **Scoped Backend Hooks & Scripts:** The sub-primary executes local TypeScript hooks inside its embedded `boa_engine` sandbox wrapped in its local single-transaction SQLite boundary. Hooks bind to the sub-primary's nested status graph events (e.g., `before_local_status_change`, `on_local_record_commit`). The injected `kosh.db` host bridge hard-enforces that `query()` and `mutate()` calls can only target forms present in the active `downloaded` set; any call targeting an unleased form deterministically fails and rolls back the transaction.
- **Parent vs. Sub-Primary Hook Separation:** Global Org Primary hooks (which may depend on organization-wide ledgers or cross-form aggregations not present on the sub-primary) do not run on the sub-primary; they execute retroactively when the record is uploaded back to Depth 0. Sub-primary hooks execute locally and immediately for the field team.
- **Scoped Screen Authoring & Serving:** The sub-primary unlocks the split-screen UI Builder / Monaco Editor exclusively for forms that have `downloaded` records. The local Rust `swc` compiler transpiles the custom TSX into CommonJS/IIFE bundles and lints the AST to verify that `kosh.db` queries and `useLiveQuery` bindings reference only leased forms.
- **Downstream UI Distribution:** Just like a full Primary Node, the sub-primary serves those compiled CommonJS UI bundles over Mode 1 or Mode 2 transport to its connected Tier-$k$ workers, which evaluate them inside zero-trust SES Compartments—meaning downstream workers get the sub-primary's bespoke field screens with zero extra trust assumptions.

### 5. Hard Edge Cases to Solve Up Front

Implementing all five requirements cleanly requires addressing four structural edge cases in the Rust control plane:

- **Read-Only Reference Snapshots:** A downloaded record (e.g., `Pharma_Linehaul_Trip`) often contains foreign keys to master forms that are *not* downloaded (e.g., `Approved_Warehouses` or `Product_Catalog`). When granting a lease, the parent must attach **read-only reference snapshots** of linked records so the sub-primary's local hooks and custom screens can render labels and validate lookups without failing on missing joins.
- **Cascade Expiry & Quarantine Fallback:** If Depth 1's lease expires—or Depth 0 administratively revokes it—while Depth 2 is still offline, Depth 2's mutations cannot be merged into Depth 0's authoritative ledger. Instead of discarding field work silently, expired sub-primary mutations should automatically downgrade into local `draft` records on the device so an operator can manually reconcile or re-submit them.
- **Mobile Binary Footprint (`swc` + `boa_engine` Everywhere):** Because any worker can automatically become a sub-primary and compile TSX screens or run TS hooks offline, every worker binary must embed `boa_engine` and `swc` inside its compiled Rust static library (`.a` / `.so`) to remain compliant with iOS App Store and Google Play rules against post-install native binary downloads.
- **Nested Schema Epoch Barriers:** If Depth 0 pushes a breaking `textproto` schema change while a 3-level sub-primary tree is offline, the lease certificates must carry the original `schema_epoch`. On reconnect, Depth 0 either runs a deterministic data-diff migration against the incoming collapsed op log or quarantines the payload for human-in-the-loop resolution.

Would you like to design the exact data structures (the recursive State Stack `textproto`, the attenuated Ed25519 Delegation Certificate, and the `kosh.db` scope guard) so you can model this directly in your Rust control plane?

---

## User

List down 10 use cases that this enables.

---

## Gemini

1. **Multi-Tier Port & Cold-Chain Freight Handoffs:** A 3PL headquarters ($L_0$) leases an inbound `ColdChain_Ocean_BoL` manifest to a port supervisor's tablet ($L_1$) at `Customs_Inspection`. Over mobile Wi-Fi tethering or BLE, $L_1$ authenticates yard inspectors, expands `Customs_Inspection` into nested sub-statuses (`Seal_Check` $\to$ `Temp_Probe` $\to$ `Gate_Clearance`), and serves a custom high-contrast yard checklist screen. If a container fails temperature verification, a lead technician ($L_2$) further downloads that single record to coordinate a local reefer repair crew ($L_3$) with its own repair sub-graph.
2. **EPC & Infrastructure Subcontractor Delegation:** A public-sector or EPC prime contractor ($L_0$) leases specific Work Breakdown Structure (WBS) packages to a regional subcontractor ($L_1$) without granting them access to the master project ledger. $L_1$ onboards its own site engineers under Tier-1 auth, runs local `boa_engine` scripts to validate material-consumption ratios, and builds bespoke site-progress screens scoped strictly to those leased WBS forms before rolling completed milestones back up to $L_0$.
3. **Tactical & Defense Forward Logistics:** Central command ($L_0$) leases ordnance and ration manifests to a Forward Operating Base ($L_1$) operating completely air-gapped. The FOB acts as a local sub-primary over LAN/BLE, issuing short-TTL sub-leases and local auth tokens to convoy leads ($L_2$), who can in turn distribute item-level custody to squad members ($L_3$). If any downstream device is lost or captured, nested TTL expiration forces it to fail closed without requiring network revocation.
4. **Underground Mining & Offshore Rig Shift Operations:** Onshore headquarters ($L_0$) leases heavy-equipment maintenance work orders to a shift foreman's ruggedized tablet ($L_1$) before descent. Deep inside RF-shielded tunnels via L2CAP BLE, $L_1$ unfolds `Equipment_Overhaul` into lockout-tagout sub-statuses, runs local safety-interlock hooks that block sign-off until sensor readings pass, and delegates individual machinery checks to tunnel technicians ($L_2$).
5. **Zero-Infrastructure Disaster Relief & Field Triage:** A national relief agency ($L_0$) leases medical supply batches and evacuee manifests to a district relief hub ($L_1$) in a cell-dead disaster zone. $L_1$ authenticates volunteer medics out-of-band via QR code, builds a rapid-triage UI screen on the fly using only the leased patient forms, and lets mobile ambulance leads ($L_2$) download patient batches to run their own en-route stabilization workflows.
6. **Multi-Tier Elections, Census & Field Enumeration:** A state headquarters ($L_0$) leases constituency-level asset and survey rolls to District Officers ($L_1$), who further sub-lease booth-level records to Presiding Officers ($L_2$). Each tier runs its own local arithmetic reconciliation scripts and custom tallying dashboards while mathematically guaranteeing that no booth or district device can ever view or mutate records outside its leased boundary.
7. **External Customs Broker & Compliance Audits:** An importer ($L_0$) leases only a specific batch of shipment records to an external customs brokerage ($L_1$) rather than provisioning guest accounts on its core ERP. The brokerage authenticates its own clerks, runs its internal multi-step clearance workflow and custom brokerage screens, and pushes the final co-signed audit trail back to $L_0$ when the lease collapses.
8. **Remote Utility Grid & Substation Outage Restoration:** A power utility ($L_0$) leases regional outage tickets and transformer maintenance forms to a mobile substation command truck ($L_1$). Parked near a downed rural feeder, $L_1$ tethers nearby line technicians ($L_2$), delegates pole-level repair sub-leases, executes local voltage-clearance hooks before allowing a circuit to be marked `Ready_To_Energize`, and syncs the consolidated restoration log once back in coverage.
9. **Pop-Up Retail, Trade Shows & Field Sales Fleets:** Brand HQ ($L_0$) leases an allocated stock batch to a venue manager's tablet ($L_1$) for a weekend expo or rural distribution van. $L_1$ authenticates temporary booth staff phones as Tier-1 workers, serves a custom stripped-down mobile POS screen built exclusively on the leased inventory forms, and runs local stock-decrement and discount-cap hooks completely offline.
10. **Compartmentalized M&A Due Diligence & Family Office Audits:** A family office or private equity firm ($L_0$) leases a strictly bounded subset of portfolio asset records to an external lead auditor ($L_1$). $L_1$ builds custom audit-review screens and automated anomaly-flagging scripts locally, and sub-leases specific asset classes to specialist analysts ($L_2$), ensuring zero exposure of the wider portfolio and automatic access expiry once the audit window closes.
