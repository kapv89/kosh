# Kosh UI Spec — Knowledge Dump and Pratyaya Working Guide

**Audience:** Claude Code, working in the Kosh repository alongside Kapil.
**Purpose:** Everything you need in order to help define the Kosh default UI specification as Pratyaya-flavoured markdown under `spec/ui/`.
**Last assembled:** 21 September 2026. Pratyaya behaviour described here is that of version 2.1.x.

> **Placement warning.** This file must live *outside* every glob listed in `pratyaya.roots` (suggested home: `docs/knowledge/kosh-ui-spec-knowledge.md`). It is full of example references, and Pratyaya counts references inside fenced code blocks. If this file is ever matched by the spec root, every example name in it becomes a real concept in the spec's tree.

## Contents

- **Part 0** — How to use this document: your task, status tags, order of authority, known bad sources
- **Part 1** — Kosh in brief: what it is, the two tracks, who uses the UI, the reference scenario
- **Part 2** — Architecture facts the UI spec depends on: control plane, storage, git, schema, hooks, wasm, the frontend sandbox, nodes, replication, agents
- **Part 3** — The domain model the UI presents: entities, the 2D status-state matrix, what offline means
- **Part 4** — The frontend platform: shell versus default UI, bootstrapping, what the spec is for
- **Part 5** — Screen inventory: the canonical thirteen, the sample's pre-auth screens, per-screen briefings, homeless capabilities
- **Part 6** — Pratyaya: the complete reading rules
- **Part 7** — Working rules for Claude Code
- **Part 8** — Repository layout and setup
- **Part 9** — Namespaces, naming and seed vocabulary
- **Part 10** — How to write a screen
- **Part 11** — Review checklist
- **Part 12** — Open questions for Kapil
- **Appendix A** — `tools/pratyaya-check.mjs`
- **Appendix B** — Glossary
- **Appendix C** — Snippet for `CLAUDE.md`

---

## Part 0 — How to use this document

### 0.1 What you are being asked to do

Kapil is writing the UI specification for Kosh's **default ERP UI**: the set of screens that ships with the default Kosh distribution and that systems integrators then modify per deployment. The spec is written in markdown, using the Pratyaya VS Code extension to hold the spec's vocabulary still. Later, the same spec is what a coding agent (you, in a later session) will implement as sandboxed TSX.

Your job in this phase is **specification, not implementation**. You draft and extend spec files, keep the vocabulary consistent, write definitions for concepts, surface contradictions, and ask questions. You do not write TSX, Rust, or textproto in this phase unless explicitly asked.

### 0.2 You do not have the extension

Pratyaya is a VS Code extension. Kapil has completion, F2 rename, the Concepts sidebar, undefined-concept diagnostics and `$->dump`. You have none of that: you edit text. Therefore:

- You must follow Pratyaya's reading rules **by hand, exactly** (Part 6).
- You replace completion with `grep`/`rg` before coining any name (Part 7).
- You replace diagnostics and dump with `tools/pratyaya-check.mjs` (Appendix A), a small script that re-implements the reading rules. The extension is the authority; the script is an approximation.

### 0.3 Status tags used in this document

Every substantive claim carries one of these, explicitly or by the section it sits in:

| Tag | Meaning | What you may do with it |
| --- | --- | --- |
| **[settled]** | Kapil has decided this. | State it in the spec as fact. |
| **[sample]** | Appears in Kapil's own existing Pratyaya spec sample. | Treat names as the seed vocabulary. Do not rename without asking. |
| **[proposed]** | My suggestion, not yet confirmed by Kapil. | Use it as a default, but say so when you first apply it, and be ready to change it. |
| **[open]** | Unknown or undecided. | Never fill in silently. Leave an `$.agent.ask.*` marker (section 7.6) or ask in chat. |

### 0.4 Order of authority

When sources disagree, the higher one wins:

1. What Kapil says in the current session.
2. The spec files under `spec/ui/` as committed.
3. This document's **[settled]** and **[sample]** material.
4. The "Master Technical Specification & Architectural Blueprint" (Sept 2026), **except** the two places listed in section 0.5.
5. This document's **[proposed]** material.
6. Your own general knowledge of ERPs and UI design. Useful for extrapolating ordinary functionality, never for overriding the above.

### 0.5 Known bad sources

The master spec is a good architecture reference but is **not authoritative** on two points **[settled]**:

- **Its Section 17 screen list.** It regroups the UI into four "layers" and introduces a Kanban board, an executive dashboard, an "Interactive HITL Monaco Studio" and an "Audit Log & Offline Revert Hub" as core screens, while dropping the org scripts screens, the form hooks scripts screen and the record status change screen. Ignore it. The canonical list is in Part 5.
- **Its Section 2 wording that Track B syncs via "Peer-to-peer Write-Ahead Log (WAL)".** WAL page shipping was rejected. Replication is by sequenced mutating domain operations (section 2.9).

A third point is merely imprecise: the master spec says "100% pure Rust" and "zero C-compiler dependencies". That is true of the Boa interpreter. It is not true of the control plane as a whole, which links libgit2 (through the `git2` crate) and SQLite, both C. This does not affect the UI spec; do not repeat the claim in spec prose.

### 0.6 The one correction Kapil has had to repeat

**Kosh does not ship an empty React shell.** It ships a *default ERP UI* running on its React shell platform. The shell itself is a renderer with no hardcoded business screens; the default UI is a body of sandboxed TSX that lives in a git repository and is bundled with the default distribution. SIs update that default UI per deployment using the code editor built into Kosh. When you write or review spec prose, never describe the product as "a shell that SIs fill in".

---

## Part 1 — Kosh in brief

### 1.1 What Kosh is **[settled]**

Kosh is a headless, metadata-driven, agent-native ERP/CRM engine for organisations that cannot or will not put their system of record on a shared public cloud: public sector undertakings, regulated manufacturing, pharma cold chain, defence logistics, family offices. It decouples three things that incumbent ERPs fuse together: storage, execution logic, and interface rendering.

It is positioned against two failure modes:

- **Monolithic legacy ERP** (SAP, Oracle): proprietary languages, multi-quarter implementations, brittle migrations, per-core licensing.
- **Multi-tenant cloud SaaS**: shared tables separated by a `tenant_id` column, permanent dependence on internet connectivity, data residency problems.

### 1.2 The two tracks **[settled]**

| | Track A — commercial wedge | Track B — sovereign edge |
| --- | --- | --- |
| Customers | Mid-market systems integrators, boutique IT consultancies, regulated PSUs | Defence contractors, sovereign funds, air-gapped logistics, family offices |
| Shape | Default ERP UI on the React shell, Rust + SQLite host node | Mobile-primary topology, blind relays, peer-to-peer transports |
| Role | Revenue, and the proving ground for everything Track B relies on | The moat |

Track A is the testing environment for Track B, not a separate product line. The whole UX, not just the sync layer, is meant to be iterated and hardened through Track A. **The UI spec you are helping to write is a Track A deliverable that must not foreclose Track B.** In practice this means the spec must always be honest about offline operation, about which node owns a record, and about what happens when a device cannot reach its primary.

Track B changes the *transport*, not the *authority model*. Every organisation always has exactly one primary node. Kosh is never server-free.

### 1.3 Who uses the UI

These are the human and non-human actors the spec needs to keep in mind. The role names here are descriptive, not yet concepts in the tree **[proposed]**:

- **SI consultant / developer.** Customises the default UI, defines modules, forms, status graphs, hooks and org scripts. Writes TypeScript. Lives in the code editors.
- **Org superadmin / admin.** Owns the primary node. Enrols devices, manages users and ACLs, recalls downloaded records, approves migrations.
- **Operator.** The everyday user: fills forms, moves records through statuses, often on a phone or tablet, often offline.
- **Agent ("Silicon Employee").** An AI actor registered as a user, bound by the same ACLs as a human in the equivalent role. It can do anything its role allows through the same surfaces, and its authored changes land on isolated draft branches.

### 1.4 The reference scenario **[settled]**

When you need a concrete example in the spec, use the Mundra-to-Sanand pharma cold-chain scenario rather than inventing a new one:

1. **Port arrival.** A vessel manifest arrives. A record of form `Ocean_BoL_Mundra` exists on the primary with data state *uploaded* and business status `Arrived_Terminal`. A port inspector claims it; its data state becomes *downloaded* and it is locked against remote edits. A Boa hook validates the ICEGATE customs seal hash before gate-out.
2. **In transit.** A driver's tablet creates `Linehaul_Trip_GJ` records as *draft* while crossing 300+ km without coverage, logging checkpoints and reefer readings into local SQLite.
3. **Receipt and re-sync.** At the Sanand depot the device uploads its queued mutations; the records become *uploaded*. A wasmtime hook verifies that 10,000+ telemetry points never breached 8°C, a seal is emitted, and only then does billing fire.

This one story exercises every data state, offline authoring, hook failure, and status transitions, which is why it is the house example.

---

## Part 2 — Architecture facts the UI spec depends on

This part is deliberately selective. It contains what a UI spec writer must know in order not to specify something impossible. Everything here is **[settled]** unless tagged otherwise.

### 2.1 Control plane

The host node runs a Rust control plane. Requests flow through it in this order:

1. Inbound transport driver (local P2P, BLE, LAN tunnel, or public relay).
2. Framing (Kosh Framing Protocol) and a Noise handshake.
3. Unified access control and schema validation.
4. Execution in one of two sandboxes: `boa_engine` (TypeScript hooks and scripts) or `wasmtime` (heavy compute).
5. The transactional storage coordinator, over the tenant's SQLite file.
6. The embedded version control plane (`git2`), over the tenant's git repository.

Idle footprint is under 30 MB per tenant. The same binary targets Linux x86_64 and aarch64, macOS aarch64, and iOS/Android through Capacitor bindings.

### 2.2 Storage: one organisation, one file, one repo

Each organisation maps to **one physical SQLite file and one git repository**. Isolation is enforced by OS file descriptors, not by `WHERE tenant_id = ?`. Consequences for the UI:

- "Organisation" is a hard boundary. There is no cross-org query, no cross-org record, no shared ownership. If two orgs need the same fact, it is duplicated into each org's own forms, or moved by an integration hook or script.
- Backing up, migrating, or off-boarding an org is "move or delete one file and one repo". Any screen that offers export, backup or deletion of an org should be specified in those terms.
- The SQLite file holds metadata tables, the dynamic business data tables, and a compiled bytecode/script cache. It runs in WAL mode with a single writer.
- On primary devices data is encrypted at rest, keyed to the superadmin's passphrase-derived key. For client nodes, the primary acts as the key authority.

### 2.3 Everything authored is source in git

The tenant's git repository holds:

- **Schemas** as textproto files, for example `/repos/org_a/forms/ocean_manifest.textproto`.
- **UI** as `.tsx` source.
- **Hooks and scripts** as `.ts` source.
- **Vendored dependencies**, pre-bundled (section 2.7).
- **Node configuration** as a declarative textproto (identity, allowed transport modes, replication targets, lease policy).

There is no `git` binary on the host; the control plane drives the repository through the `git2` crate. Every authoring action in the UI is therefore, underneath, *a commit*. A failed compile or migration means a git revert plus a SQLite rollback; success means a merge to `main` and a live update of UI and logic. There is a single-step offline rollback to any previous verified commit.

**Implication for the spec:** any screen that edits schema, UI or logic should say what is committed, on which branch, and what the user sees on success and on failure. "Save" is never just "save".

### 2.4 Schema: a proto metaschema with textproto instances

The **metaschema is defined as protobuf messages**, fixed and owned by the Rust backend: `FormDefinition`, `FieldDefinition`, `StatusNode` (with permitted transitions), and relatives. **Concrete forms and pipelines are human-readable textproto instances of those messages.** No per-form `.proto` is compiled at runtime and there is no codegen step.

A form instance looks like this:

```protobuf
form_id: "ocean_manifest"
name: "Ocean Inbound BoL"
module_id: "freight_core"

fields {
  field_id: "container_id"
  label: "Container ID"
  field_type: STRING
  is_required: true
  is_unique: true
  validation_regex: "^[A-Z]{4}[0-9]{7}$"
}

status_graph {
  status_id: "manifest_drafted"
  label: "Manifest Drafted"
  permitted_transitions: ["customs_hold", "cleared_for_discharge"]
}
```

Known field types from the examples: `STRING`, `DECIMAL`, `BLOB`. The full enum is **[open]**; do not enumerate field types in the spec beyond these without asking.

The Rust schema sync coordinator diffs the new textproto against the live SQLite schema and issues `ALTER TABLE` statements inside one atomic transaction.

**How schemas get authored:**

- In org scripts there is a planned **Zod-like TypeScript interface** with bidirectional conversion between TypeScript and the metaschema proto messages. Persistence is to textproto files.
- **Migrations follow Drizzle's model:** migration files are *generated*, then *applied* in an explicit separate step.
- **Migration coordination:** new forms can be defined freely. Mutations to *existing* forms are gated on connectivity to peers and replicas. The primary is marked fully migrated only once acknowledgements are in. The rule is quorum-plus-eviction rather than strict unanimity, and what is acknowledged is *delivery* of the migration, not its application.
- **No version stamping:** operations are *not* stamped with the schema version they were authored under. Work arriving from a device that is on a superseded schema is refused, and the customer has to work around that. This cost was accepted knowingly. The UI must therefore be able to tell an operator "your work was refused because this device was behind", and tell an admin which devices are behind.

### 2.5 Backend logic: TypeScript hooks in Boa

Custom business logic is plain **synchronous TypeScript** (Effect-TS was considered and rejected) executed by `boa_engine`. The sandbox has no filesystem, no network, no process access and no `eval`. The only capabilities are those injected by the host bridge:

| Capability | Behaviour |
| --- | --- |
| `kosh.db.query(formId, filter)` | Parameterised read, scoped to the active tenant. |
| `kosh.db.mutate(formId, record)` | Staged write inside the current transaction. |
| `kosh.fail(message)` | Throws; the whole transaction rolls back. |

Known hook events: `before_status_change` and `on_record_commit`. The full event list is **[open]**.

**Every workflow step, status transition and hook runs inside a single ACID transaction.** An uncaught exception, a timeout, or `kosh.fail()` rolls back everything; the database is left untouched. For the UI this means a failed action is always *cleanly* failed: the spec never needs a "partially saved" state, but it always needs a "the hook said no, and here is its message" state. The `message` passed to `kosh.fail()` is user-facing text.

### 2.6 Heavy compute: wasmtime

Computation-heavy work (batch pricing, checksums, route matrices, telemetry verification) runs as `wasm32-wasi` modules in wasmtime: linear-memory isolated, fuel-metered, with no network. Running out of fuel halts the module and rolls back the enclosing transaction. From the UI's point of view this is another source of clean failure, with a different message.

### 2.7 Frontend pipeline: swc, SES, endowments

This is the section that most constrains what a screen may be specified to do.

1. UI source is `.tsx` in the tenant's git repository.
2. The host compiles and lints it with the Rust `swc` crate. The linter **rejects banned globals**: `window`, `document`, `localStorage`, raw `fetch`. Output is a CommonJS/IIFE string.
3. At boot the shell runs `lockdown()` from SES (Hardened JavaScript), deep-freezing the primordials.
4. The compiled string is evaluated in an SES **compartment** that has no globals except an explicit dictionary of **`koshEndowments`**.
5. The result is a React component tree, mounted behind a top-level React error boundary.

The endowments known so far:

| Endowment | What it is |
| --- | --- |
| `React` | The host's React instance. |
| `KoshUI` | The enterprise component library. Known members: `DataGrid`, `StatusBadge`, `KanbanBoard`, `FormRenderer`. |
| `KoshCharts` | Charting components. Members **[open]**. |
| `kosh.db` | Reactive frontend proxy to the backend over local RPC. Known members: `useLiveQuery`, `mutate`. |
| `kosh.network` | The only route to the outside. Arbitrary `fetch` is blocked; calls go through the backend, which strips client auth tokens and appends backend-held secrets. |

Other facts:

- **Capacitor + React Web, not React Native.** SES needs a standards-compliant JavaScript engine and breaks under Hermes. The identical DOM runtime runs in desktop browsers, Electron/Tauri wrappers and mobile WebViews. A strict Content Security Policy applies to the client WebView.
- **Supply chain.** Runtime `npm install` is blocked. An SI registers an external JS dependency through the admin UI; the host pulls it, bundles it with `swc`, commits it under `vendor/` in the tenant's repo, and exposes it as a frozen endowment.
- **Crash containment.** A fatal error in sandboxed UI code crashes only its compartment, behind the error boundary.

**Rules this imposes on the spec.** A screen may not be specified to: read or write browser storage, touch the DOM directly, open its own network connections, load scripts or styles from anywhere, or rely on any global. Persistence is through `kosh.db`. External calls are through `kosh.network`. Visual building blocks are `KoshUI` and `KoshCharts` members or compositions of them. If a screen seems to need a capability that is not in the table above, that is an **[open]** question about the endowment surface, not something to assume.

### 2.8 Nodes and transport

Three node roles exist:

- **Primary node.** Exactly one per org. Defined by *authority*, not by hosting: it can be a cloud instance, an on-prem host in an air-gapped intranet, or a mobile device acting as a hub for a field squad. A primary may simultaneously be a worker inside *another* org (a plant's primary feeding a holding company's primary).
- **Worker / client node.** A user's device. Holds drafts and downloaded records, works offline.
- **Replica node.** A standby that cannot do normal work. It exists only to receive the replication stream and to be the failover target. It is cryptographically locked to its primary and cannot serve another tenant.

Kapil's sample spec uses `$.nodes.ActorNode` and `$.nodes.replica-node` **[sample]**. From context, an actor node is a node that can do normal work, as opposed to a replica. Whether "actor node" covers both primaries and workers is **[open]**; ask before defining it.

Transport has four modes behind one trait, tried in strict privacy order: (1) local P2P over LAN or tether, discovered by mDNS with a directed UDP fallback; (2) application-level BLE over L2CAP channels, with a GATT fallback; (3) a local tunnel server inside an intranet; (4) a public blind relay that holds no keys. Admins choose which modes are permitted; mode 4 can be disabled or compiled out for hard air-gap deployments. Raw SMS is not a transport.

The UI rarely needs transport detail. It does need: *am I connected to my primary, by what mode, when did I last sync, and what is queued*.

**Device enrolment:** an admin creates a username on the primary; a key and QR code are generated; the user scans the QR code in Kosh on their device and the key exchange completes. Admins set auth TTL, revoke users and modify ACLs. A new primary can invalidate the old primary's keys. A lost device is wiped as soon as its Kosh tries to connect.

### 2.9 Replication

Replicas sync through a **sequenced stream of mutating domain operations** (for example `ExecuteStatusTransition`, `CommitFormRecord`, `RevokeWriteLease`), each signed, hash-chained to its predecessor, and tagged with an epoch and sequence number. The replica replays each op in its own SQLite transaction and returns a signed ACK carrying a state root hash. Once the ACK arrives the primary marks the op *quorum confirmed (read-safe)*. Failover promotes the replica with the highest contiguous acknowledged sequence and increments the epoch.

Write leases are signed, carry an explicit TTL, and are themselves replicated ops. Configuration supports failing closed on network loss.

The cloud offering is "multi-single tenant": one container or microVM per tenant primary, with its own volume, and a standby replica in another availability zone.

### 2.10 Agents

Agents are first-class users:

- Registered in the `users` table with cryptographic keys, bound by the same ACLs and row-level security as humans, unable to exceed an equivalent human role.
- Inference is pluggable: cloud models in Track A, a local intranet LLM server (for example Ollama) in air-gapped deployments.
- Agent-authored changes go to an isolated branch named `agent-draft/task-[id]`, are linted by `swc` and test-executed in Boa, and every mutation is stamped with the agent's ID in both git and the SQLite audit log.
- **Scoped bypass tokens** can let an agent auto-merge within one UI module while barring it from financial schemas or ledger hooks.
- Failure handling is a **tri-state recovery matrix**: retry once with compiler stderr fed back; then a bounded auto-retry loop (`MAX_RETRIES`); then an interactive human-in-the-loop split screen — left pane a live preview with error diagnostics, right pane a Monaco editor showing the failing diff and stack trace, plus a natural-language box whose text is injected into the agent's context.

The master spec presents the HITL split screen as a core numbered screen. In the canonical list it is not. Where HITL review surfaces in the default UI is **[open]**.

---

## Part 3 — The domain model the UI presents

### 3.1 The containment hierarchy **[settled]**

```
Org
 ├── Users (humans and agents), roles, ACLs
 ├── Org scripts            (ad hoc, cron, or any other trigger)
 └── Modules
      └── Forms
           ├── Fields
           ├── Status graph  (statuses + permitted transitions)
           ├── Hook scripts  (bound to form events)
           └── Records
                ├── field values
                ├── business status   (a node in the form's status graph)
                └── data state        (draft | uploaded | downloaded | discarded)
```

The canonical screens (Part 5) are, to a first approximation, this tree turned into navigation: a list screen and a detail/editor screen for each level.

Kosh is **domain-agnostic**. The default UI has no screen called "Invoices" or "Purchase Orders". It has *forms*, and an SI makes a form called Invoice. When you write the spec, never bake a business domain into a screen. Use the cold-chain scenario only as an illustration.

### 3.2 Entities

| Entity | What it is | Notes for the spec |
| --- | --- | --- |
| **Org** | A tenant. One SQLite file, one git repo, one primary node. | The hard isolation boundary. A user may belong to several orgs with different roles in each. Kapil's sample shows an org card displaying the org name and the user's roles in it **[sample]**. |
| **Module** | A named grouping of forms within an org. | Forms carry a `module_id`. |
| **Form** | A schema: fields plus a status graph. Backed by a SQLite table. | Authored as a textproto instance of the metaschema. |
| **Field** | A typed column of a form. | Known attributes: `field_id`, `label`, `field_type`, `is_required`, `is_unique`, `validation_regex`. |
| **Status** | A node in a form's status graph. | Has `status_id`, `label`, `permitted_transitions`. |
| **Status graph** | The directed graph of a form's statuses. | Transitions not in the graph are impossible, not merely forbidden. |
| **Record** | A row of a form. | Carries both a business status and a data state (section 3.3). |
| **Hook script** | TypeScript bound to a form event. | Runs in Boa inside the transaction of the action that fired it. |
| **Org script** | TypeScript at org level. | Triggered ad hoc, by cron, or by any other trigger. Also the planned home of the Zod-like schema-authoring interface. |
| **User** | A human or an agent. | Same table, same ACL machinery. |
| **Role / ACL** | Permissions, with granular schema permissions and row-level security. | The exact permission model (verbs, scopes, inheritance) is **[open]**. |
| **Node** | A device running Kosh. | Primary, worker/client, or replica. |
| **Write lease** | The primary's signed grant of exclusive edit rights on a record to one node, with a TTL. | The mechanism behind the *downloaded* data state. |
| **Migration** | A generated change to an existing form's schema, applied explicitly. | Gated on peer and replica connectivity. |

### 3.3 The 2D status-state matrix **[settled]**

This is the single most important idea for the record-facing screens. Every record has **two independent coordinates**:

- **Business status** — where the record is in its *domain workflow*. Defined per form by the status graph. Example: Drafted → In_Transit → Customs_Inspection → Cleared → Delivered.
- **Data state** — where the record *lives* and *who has authority over it*. Fixed by the platform. Exactly four values.

Conflating the two is the classic mistake, and it is especially tempting because one data state is called `draft` and many forms will have a business status called something like "Drafted". They are unrelated. A record can be business-status "Cleared" and data-state `draft` (created offline already in that status), or business-status "Drafted" and data-state `uploaded`.

The four data states:

| Data state | Meaning | Owner | Visible to the rest of the org? |
| --- | --- | --- | --- |
| `draft` | Created on an edge device and not yet sent. Exists only in that device's local SQLite. | The drafting node, scoped to its primary's org. | No. The only network transition available is *upload*. |
| `uploaded` | Received and verified by the primary. Subject to global rules, triggers and multi-user work. | The primary node. | Yes. |
| `downloaded` | Claimed by one edge worker under a write lease. Fully usable offline, including signature capture. Locked against remote overwrite. | The node it was downloaded to, scoped to the org it came from. | Visible, but locked. Returns to `uploaded` when the worker uploads. |
| `discarded` | Soft-deleted, stamped with a TTL. Propagates to the primary's trash on next connection. | The primary node. | In the trash. |

Rules that the UI must make visible:

1. **Claims are serialised at the primary.** A device *asks* to download a record; the primary grants or refuses. Two devices can never both hold the same record. This is why Kosh needs no CRDTs and has no merge-conflict screens. **Never specify a merge or conflict-resolution UI.** Specify a "claim refused: already held by X" outcome instead.
2. **Recall.** Org admins can recall a downloaded record. The primary marks the download invalid. If the device resurfaces later with edits, its upload is *refused*, not merged. The spec needs both sides of this: the admin's recall action, and the operator's "this record was recalled while you held it" outcome.
3. **Lease expiry** is handled through the same recall mechanism.
4. **Discard needs no reconciliation.** It synchronises on the next connection.
5. **Drafts are private to the device.** A list screen on a worker node shows a union of what the primary has told it about and what exists only locally. The spec should always say which.
6. **Superseded devices.** Work authored under an old schema is refused after a migration (section 2.4).

### 3.4 What "offline" means for a screen **[settled in principle, details open]**

Every record-facing screen exists in at least these conditions, and a complete screen spec addresses each:

- On the **primary node** itself (always authoritative, never "offline" with respect to itself).
- On a **worker node, connected** to its primary.
- On a **worker node, disconnected**: drafts can be created and edited, downloaded records can be edited, uploaded records that were not claimed are read-only at best and possibly stale or absent.
- On a **replica node**: no normal work at all. What a replica shows to someone who opens Kosh on it is **[open]**.

Authoring screens (form editor, status graph, hooks, scripts, ACLs) raise a different question: which of them work on a worker node at all, and which only on the primary. That is **[open]** screen by screen. Ask rather than assume.

---

## Part 4 — The frontend platform and how the default UI comes to exist

### 4.1 Shell versus default UI **[settled]**

- The **React shell** is the platform: it boots SES, asks the host to compile TSX, evaluates the result in a compartment with the endowments, and mounts it. It has no business screens of its own.
- The **default UI** is the body of sandboxed TSX that implements the screens in Part 5. It lives in the *default-distribution repository*.
- Writing to the default-distribution repository requires a **`root` privilege that exists only in development builds**. It grants write access to that repository and nothing else. It does not relax the runtime sandbox: default-UI code is exactly as constrained as SI-authored code.
- In a deployment, the SI modifies the tenant's copy of the UI through the built-in code editor.

### 4.2 Bootstrapping **[settled]**

Build order: backend first, then the frontend shell and SDK, then the default UI is bootstrapped *through Kosh itself*.

| Phase | What happens |
| --- | --- |
| **1. Genesis** | Two bare-minimum screens are hardcoded into the React shell: the **Org List Screen** and the **Org Script Code Editor**. These are the only screens that are not sandboxed TSX. |
| **2. Authoring** | The remaining eleven screens are written as `.tsx`, saved into the host node's git repository through `git2`, and compiled to CommonJS by `swc` on request. |
| **3. Live-edit loop** | A bidirectional split pane: the left pane renders the live UI through swc + SES; the right pane runs Monaco loaded with `global.d.ts` so that autocomplete works against `koshEndowments`. Compilation is continuous into a throwaway SES compartment, so a fatal script crashes only that compartment, behind the error boundary. |

**Decision:** the form-editing UI is built in the sandbox only. It is *not* a genesis screen.

**Why this matters to the spec.** For each screen, the spec should record whether it is *genesis* or *sandbox-authored*, because that decides where the implementation lives, what it may assume, and how crude it is allowed to be. The genesis versions are explicitly "bare minimum": their spec should be short and ruthless. Whether the two genesis screens are later *replaced* by sandboxed versions, or remain hardcoded forever, is **[open]**.

### 4.3 What the spec will be used for

The spec is the input to implementation by a coding agent inside the live-edit loop. A good screen spec therefore:

- Names every entity, state, action and component through a Pratyaya reference, so that the implementing agent builds one `OrgCard`, not three.
- States what data the screen reads (as live queries) and what mutations it issues.
- States every outcome of every action, including clean failure by hook, by ACL, by lease refusal, by recall, by schema supersession, and by being offline.
- Stays within the endowment surface (section 2.7).

---

## Part 5 — Screen inventory

### 5.1 The canonical thirteen **[settled]**

This numbering is authoritative. A previous generated document regrouped it and caused real confusion; do not renumber, regroup into "layers", merge, or split these without Kapil saying so. The functions listed per screen are **not exhaustive**: they extrapolate to what a domain-agnostic ERP would offer at that level.

| # | Screen | Known content | Genesis? |
| --- | --- | --- | --- |
| 1 | **Org list** | The orgs this user can enter. | **Yes** (bare minimum, hardcoded) |
| 2 | **Org screen** | The list of the org's modules. | No |
| 3 | **Org access control management** | Users (human and agent), roles, ACLs for the org. | No |
| 4 | **Module screen** | The list of the module's forms. | No |
| 5 | **Form dashboard** | Record list, status list, selector. | No |
| 6 | **Status graph management** | The form's statuses and permitted transitions. | No |
| 7 | **Edit form screen** | Form editing, *including form fields management*. | No (decided: sandbox only) |
| 8 | **Form hooks scripts screen** | The list of hook scripts bound to the form. | No |
| 9 | **Form hooks script code editor** | Edit one hook script. | No |
| 10 | **Record screen** | One record. Editable or not depending on access. Status can also be changed from here. | No |
| 11 | **Record status change screen** | Move a record along its status graph. | No |
| 12 | **Org scripts screen** | The list of the org's scripts. | No |
| 13 | **Org script code editor** | Edit one org script. | **Yes** (bare minimum, hardcoded) |

Why those two are the genesis screens: with an org list you can enter an org, and with an org script editor you can author anything else, including schemas (through the Zod-like interface) and the TSX of the other eleven screens. They are the minimum bootstrap.

### 5.2 Screens in Kapil's existing sample **[sample]**

Kapil's first Pratyaya spec sample (in the Pratyaya repository as `model-prompt.md`) already specifies a pre-authentication flow. These screens are *in addition to* the thirteen:

| Reference | What the sample says |
| --- | --- |
| `$.screens.splash` | Shown when the mobile app launches from a cold state, when the web app of an actor node finds no web auth token, or when the desktop app finds an empty session auth cache. Checks authentication by the existence of the device private key, then redirects to login or to the master dashboard. |
| `$.screens.login-screen` | Shows a brand banner and a login button; the button leads to the new-username screen. |
| `$.screens.new-username` | An input for an alphanumeric username without spaces; on submit goes to the new-private-key screen. |
| `$.screens.new-private-key` | Generates the device private key, optionally using the device or browser key vault. Carries an agent TODO to fill in details. On success redirects to the master dashboard. |
| `$.screens.master-dashboard` | Either shows a no-org component with a create-org button (when the org cache is empty), or one org card per org showing the org name and the user's roles in it. |

`$.screens.master-dashboard` looks like it *is* canonical screen 1, the org list. That identification is **[open]**: confirm with Kapil whether screen 1 keeps the name `master-dashboard`, and whether "create org" belongs on it. Until confirmed, use `$.screens.master-dashboard` for screen 1 and do not coin `$.screens.org-list`.

Also **[open]**: how this self-service "new username, new private key" flow relates to the *enrolment* flow in section 2.8 (admin creates a username on the primary, user scans a QR code). A plausible reading is that the sample's flow creates a fresh identity on a device that will become or create a primary, while QR enrolment joins an existing org as a worker. Do not write that reading into the spec; ask.

### 5.3 Per-screen briefing

For each screen: what is known, what it must handle given Parts 2–4, and what to ask. "Must handle" items are consequences of settled architecture, so they are safe to specify. Everything under "Ask" is **[open]**.

#### Screen 1 — Org list (genesis)

- **Known.** Lists orgs available to the user. In the sample: empty state with a create-org affordance; otherwise one card per org with org name and the user's roles.
- **Must handle.** A user with roles in several orgs. Entering an org sets the tenant context for everything below. Being hardcoded, it cannot use sandbox-authored components.
- **Ask.** On a worker device, are "orgs" the primaries this device is enrolled with? Where does enrolment (QR scan) start from: here or a separate screen? Can a device's own primary org and orgs where it is merely a worker be distinguished here?

#### Screen 2 — Org screen

- **Known.** The list of the org's modules.
- **Must handle.** Navigation onward to modules, to org access control (3) and to org scripts (12). Creating a module is a schema-authoring act and therefore a commit.
- **Ask.** Does this screen carry org-level health and sync information (connection to primary, replica status, devices behind on migration), or is that elsewhere? Is there an org settings surface (transport modes, lease policy, auth TTL), and is it part of this screen?

#### Screen 3 — Org access control management

- **Known.** Roles for humans and agents, managed in one place with one model.
- **Must handle.** Creating a user produces a key and a QR code for enrolment. Revoking a user. Setting auth TTL. Agents appear as users. Scoped bypass tokens for agents. Recall of downloaded records is an admin power that needs a home; it may or may not be here.
- **Ask.** The permission model itself: verbs, scopes (org, module, form, status, field, row), inheritance. Where lost-device wipe and key invalidation live.

#### Screen 4 — Module screen

- **Known.** The list of the module's forms.
- **Must handle.** Navigation to each form's dashboard (5). Creating a new form is free of the connectivity gate; it is still a commit.
- **Ask.** Whether module-level metadata (name, description, packaging for reuse across orgs) is edited here.

#### Screen 5 — Form dashboard

- **Known.** Record list, status list, selector.
- **Must handle.** This is the main working screen for operators. The record list is a live query. The status list and selector filter the record list by business status. The data-state dimension must also be visible and filterable: which records are drafts on this device, which are downloaded to this device, which are held by someone else, which are discarded. It is the natural entry point to screens 6, 7 and 8 for those with authoring rights, and to creating a new record.
- **Ask.** What "selector" selects (a status? a saved view? columns?). Whether Kanban and chart views are alternative presentations of this dashboard (the components exist in `KoshUI` and `KoshCharts`) or are left for SIs to add. Bulk actions.

#### Screen 6 — Status graph management

- **Known.** Edit statuses and permitted transitions for a form.
- **Must handle.** This mutates an existing form, so the connectivity gate and the generate-then-apply migration model apply. Removing a status that live records currently occupy is a case the spec must address.
- **Ask.** Graphical editor, list editor, or both. Whether transitions carry their own permissions and their own hooks.

#### Screen 7 — Edit form screen

- **Known.** Edits a form, including its fields. Built in the sandbox only.
- **Must handle.** Field attributes from the metaschema. Every change to an existing form is a migration: generated, reviewed, applied explicitly, and gated on peer and replica connectivity with quorum-plus-eviction. The screen must show *pending acknowledgement* and *which devices have not acknowledged*, and must explain eviction. On failure: git revert plus SQLite rollback, and the user sees why.
- **Ask.** How this screen relates to the Zod-like schema interface in org scripts: does it write textproto directly, generate script code, or both with round-tripping? The master spec mentions "visual drag-and-drop and code-mode"; whether that is wanted is unconfirmed.

#### Screens 8 and 9 — Form hooks scripts, and the hook script code editor

- **Known.** A list of a form's hook scripts, and an editor for one.
- **Must handle.** Binding a script to an event (`before_status_change`, `on_record_commit`, others unknown). The editor is Monaco with typings for the *backend* bridge (`kosh.db.query`, `kosh.db.mutate`, `kosh.fail`), not the frontend endowments. Save is a commit; compile or lint failure is shown and nothing goes live. Agent-authored drafts arrive on `agent-draft/task-[id]` branches.
- **Ask.** Enable/disable, ordering of multiple hooks on one event, test execution from the editor, version history and rollback from within the editor.

#### Screen 10 — Record screen

- **Known.** Shows one record. Editable or read-only depending on access. Status can also be changed here.
- **Must handle.** Read-only for any of several distinct reasons, each deserving its own explanation: no ACL permission; held (downloaded) by another node; discarded; device offline and record not held locally. The actions that move the record between data states: upload a draft, download (claim) an uploaded record, upload a downloaded record back, discard. Claim refused. Recalled while held. Refused because the device is on a superseded schema. Save rejected by a hook, showing the `kosh.fail` message. Field-level validation from the metaschema (`is_required`, `is_unique`, `validation_regex`); note that uniqueness cannot be fully checked offline.
- **Ask.** Whether layout is derived from field order or is customisable per form. Record history and audit trail. Attachments and `BLOB` fields. Signature capture, which the architecture mentions for downloaded records.

#### Screen 11 — Record status change screen

- **Known.** A dedicated screen for changing a record's business status.
- **Must handle.** Only `permitted_transitions` from the current status are offered. `before_status_change` hooks can veto with a message; the whole transition rolls back cleanly. The record must be editable by this node (same data-state conditions as screen 10).
- **Ask.** Why a separate screen as well as the control on screen 10: is this where a transition collects extra input (a comment, required fields for the target status, a signature)?

#### Screens 12 and 13 — Org scripts, and the org script code editor (13 is genesis)

- **Known.** A list of org scripts, and an editor for one. Scripts run ad hoc, by cron, or by any other trigger. The editor is one of the two hardcoded genesis screens.
- **Must handle.** Trigger configuration. Running a script ad hoc and showing its result or failure. Schema authoring through the Zod-like interface happens in these scripts, so generated migrations and their explicit apply step surface here too. As a genesis screen, 13 is bare minimum and cannot depend on sandboxed components.
- **Ask.** Run history and logs. What "any other trigger" includes. Whether screen 13 and screen 9 are the same editor with different typings.

### 5.4 Things that have no screen yet **[open]**

The architecture implies these capabilities. None has a confirmed home in the UI. Do not invent screens for them; raise them.

- Human-in-the-loop review of agent drafts (the split-screen view).
- Audit log and git history inspection, and the single-step offline rollback.
- Device enrolment, device list, lost-device wipe, key invalidation.
- Sync and connection status; the queue of unsent mutations on a worker.
- Migration acknowledgement status and eviction of devices.
- Recall of downloaded records.
- The discarded-records trash, TTLs, restore.
- Vendored dependency management (registering an npm package as an endowment).
- Replica status and failover.
- Node configuration (permitted transport modes, replication targets, lease policy).

---

## Part 6 — Pratyaya: the complete reading rules

Pratyaya ("Monumentally Scale Your Prompts", VS Code marketplace ID `kapv89.pratyaya`, source at `github.com/kapv89/pratyaya`) is Kapil's own extension. It exists because a long spec's nouns drift: the same idea appears as `LoginButton`, `login-button` and "the login CTA", and the coding agent builds three of them. Pratyaya makes every concept something that is *referenced* rather than retyped.

The central design fact: **the concept tree is derived from the text and never stored.** Nothing is written to disk except the markdown. Write a new path and the tree grows; delete the last mention of a concept and it leaves the tree. There is no sidecar file to keep in sync, and nothing for you to update other than the markdown itself.

This Part describes version 2.x. Version 1.x used bare, un-backticked references; those are now ignored entirely.

### 6.1 The three expressions

| Typed in the editor | Name | Effect |
| --- | --- | --- |
| `` `$.screens.splash` `` | Reference | Refers to a concept. All references together build one tree. |
| `` `$->define. `` | Define | An editor walk that turns the line into a definition heading. **You never type this.** You write the resulting heading directly (section 6.4). |
| `` `$->dump `` | Dump | An editor action that replaces itself with the whole tree as JSON. **You never type this either.** Use the checker's `--dump` (Appendix A). |

`$.` reaches **root**, the concept tree: pure data. `$->` reaches **functions**: `define` and `dump`. The two namespaces are separate, so a concept may be called `dump` without colliding.

### 6.2 References: the exact form

A reference is an inline code span that contains **exactly** a `$` followed by one or more dot-separated names, each name made only of `[A-Za-z0-9_-]`.

Valid:

```
`$.screens.splash`
`$.auth.private-key`
`$.v2.api_token`
```

Not references (each of these is silently *nothing*; no error, no tree entry):

| Written | Why it fails |
| --- | --- |
| `$.screens.splash` with no backticks | Bare form is v1 syntax; v2 ignores it. |
| `` `see $.screens.splash` `` | The code span contains other text. The span must be the reference and nothing else. |
| `` `$.screens.splash ` `` or `` ` $.screens.splash` `` | Whitespace inside the span. |
| `` `$.screens.splash()` ``, `` `$.screens/splash` ``, `` `$.screens.splash's` `` | Characters outside `[A-Za-z0-9_-]`. |
| `` `$.screens.` ``, `` `$..splash` `` | Empty name segment. |
| `` `$screens.splash` `` | No accessor after the `$`. |
| Double-backtick spans such as ``` `` `$.a.b` `` ``` | Avoid entirely in spec files. Used only in documentation *about* Pratyaya, like this file. |

Rules:

- **Referencing a path creates every level of it.** `` `$.screens.splash` `` creates `screens` and `screens.splash`. Parents need no mention of their own, but they *are* concepts and will be reported as undefined until defined.
- **Every occurrence counts, everywhere:** prose, list items, tables, headings, *and fenced code blocks*.
- **Names are case-sensitive and punctuation-sensitive.** `` `$.screens.splash` ``, `` `$.screens.Splash` `` and `` `$.screens.splash_` `` are three concepts. Pratyaya does not warn about near-duplicates. The checker does.
- **Children order** in the tree is first-appearance order, across files in path order.
- Punctuation goes *outside* the span: write `` `$.screens.splash`, `` not `` `$.screens.splash,` ``. Possessives and plurals likewise: `` the `$.ui.OrgCard`'s title ``, `` several `$.entities.org` objects ``.

### 6.3 What a reference is, semantically

A reference is a *noun with an address*. Read `` `$.screens.splash` `` as "the concept named splash, of kind screens". The namespace is not decoration; it is the concept's kind. Some guidance that follows from how the tree works:

- A parent is a concept too. `$.screens` should have a definition that says what a screen *is* in Kosh. Kapil's sample does this.
- Nesting expresses "is a part/kind/state of", for example `$.auth.state.authenticated`. Do not nest merely to express "is used on". A button used on three screens belongs under `$.ui`, not under one screen.
- Depth costs typing and readability. Prefer two or three levels. Go deeper only when the intermediate level is itself a concept worth defining.

### 6.4 Definitions

A definition attaches explanatory text to a concept. It is written as a heading line followed by a body.

**The heading line must be exactly:** four `#`, one space, one reference in single backticks, and nothing else, with no indentation, outside any fenced code block.

```
#### `$.auth.private-key`

This is the private key of the device.

---
```

Lines that look similar but do **not** start a definition (they remain ordinary references):

| Written | Problem |
| --- | --- |
| `` ### `$.auth.private-key` `` | Wrong level. Only `####` works. |
| `` #### `$.auth.private-key` (v2) `` | Extra text on the line. |
| `` #### The `$.auth.private-key` `` | Extra text on the line. |
| an indented `####` line | Indentation. |
| the same line inside a code fence | Fenced. |

**The body** is everything after the heading until the first of:

- a line beginning with `---`;
- a line beginning with one to four `#` — that is, any heading of level 1 to 4, *including the next definition heading*;
- the end of the file.

These terminators are ignored inside fenced code blocks, so a `# comment` in a shell snippet or a `---` in YAML inside a definition is safe. A fence opens with three or more backticks or tildes (indented or not) and closes on a line of the same character at least as long.

Consequences you must respect:

- **Inside a definition, use only `#####` and `######` for sub-headings.** A `##`, `###` or `####` heading ends the definition, silently, and everything after it is no longer part of it.
- **Inside a definition, never start a line with `---`** unless you mean to end it. That rules out decorative horizontal rules. It also means tables inside definitions must be written with leading pipes (`| --- | --- |`): the pipe-less table style has a separator row that starts with `---` and would end the definition mid-table.
- One blank line after the heading and one trailing blank line are trimmed. Everything else is kept verbatim, including markdown and further references.
- **End every definition with a `---` line.** It is not strictly required when another heading follows, but Kapil's sample does it, the editor's quick-fix follows the document's existing habit, and it makes the boundary visible to a reader who does not know the rules.
- **A heading is itself a reference**, so a definition heading *declares* its concept. You may define a concept before it is first used.
- **If a concept is defined twice, the last definition wins** (within a file by position, across files by path order). The earlier one is silently shadowed. Never leave two. The checker warns.
- An *empty* definition counts as defined. It silences the undefined-concept report while explaining nothing. Do not write empty definitions.

### 6.5 Undefined concepts

Every concept starts undefined. The extension reports each undefined concept once, at its first reference, in VS Code's Problems panel; the list of reports is the list of "things this spec names but never explains". A parent is reported separately from its children: defining `$.auth.token` does not define `$.auth`.

This is the core working loop of a Pratyaya spec: **reference freely while drafting, then drive the undefined list to zero.** The checker's default output is the same list.

### 6.6 Several files, one tree

By default each markdown file has its own tree. The workspace setting `pratyaya.roots` lists globs; **each glob pattern is one root**, and all files matched by one pattern share a single tree.

```json
{
  "pratyaya.roots": ["spec/ui/**/*.md"]
}
```

- This belongs in the repository's `.vscode/settings.json`, committed, so everyone gets the same root.
- To combine several globs into *one* root, use brace syntax in a single pattern: `"{spec/ui/**/*.md,spec/shared/glossary.md}"`. Two separate patterns are two separate trees. A file matched by two patterns joins the first.
- Within a root: a definition in any file defines the concept for all files; a concept is reported undefined only if *no* file defines it; rename moves every mention in every file; dump writes the whole root.
- **Files are merged in path order.** This fixes the order of concepts in the tree, and decides which definition wins when two files define the same concept (the later path).
- A file with no references contributes nothing. `node_modules` is never scanned.

### 6.7 Rename

In the editor, F2 on any name segment renames that concept everywhere in the root, moving children and keeping definitions attached, in one undoable edit. Renaming onto an existing sibling merges the two after confirmation.

You do not have F2. Section 7.5 gives the manual procedure. For any rename touching more than a handful of references, prefer to ask Kapil to do it with F2: it is exact, and one keystroke for him.

### 6.8 Dump

A dump is the whole tree as JSON. Every node carries its own name under the key `($)`, optionally its definition under `($->def)`, and every other key is a child concept whose value is always an object:

```json
{
  "auth": {
    "($)": "auth",
    "token": {
      "($)": "token",
      "($->def)": "The key a signed-in device holds.\n"
    }
  }
}
```

- There is no subtree dump; it is always the whole root.
- A dump written into a document is a **snapshot**. It does not update.
- **Stale-dump hazard.** A dump is a fenced `json` block, and its `($->def)` strings contain the text of definitions, which contain references, and references in fenced blocks count. A stale dump therefore keeps deleted concepts alive in the tree and can resurrect old names after a rename. **Rule: never commit a dump inside any file matched by `pratyaya.roots`.** If a dump is needed for a prompt, generate it on demand with the checker.

### 6.9 Settings worth knowing

| Setting | Default | Recommendation for this repo **[proposed]** |
| --- | --- | --- |
| `pratyaya.roots` | `[]` | `["spec/ui/**/*.md"]` |
| `pratyaya.undefinedConcepts` | `"information"` | `"warning"` once the first pass is drafted, so the status bar shows a count. |
| `pratyaya.dumpAsCodeBlock` | `true` | Leave. |
| `pratyaya.enabledLanguages` | `["markdown"]` | Leave. |

### 6.10 Gotchas, collected

1. Fenced code blocks contribute references. An example of a *bad* name inside a fence creates that bad name. In spec files, write about rejected names in prose without backtick-dollar form, or not at all.
2. Headings of level 1–4 end definitions. A friendly `#### Notes` sub-heading inside a definition silently truncates it.
3. Only `####` defines. If a spec file uses `####` for ordinary section headings, nothing breaks, but those headings end any open definition, and the file becomes hard to scan. **Reserve `####` for definitions only.**
4. A leading `---` line ends a definition. Do not use horizontal rules as decoration inside definitions.
5. Case and hyphen/underscore variants are different concepts, silently.
6. The span must be the reference exactly. No spaces, no trailing punctuation, no surrounding words inside the backticks.
7. Two definitions: last wins, silently.
8. Stale dumps resurrect dead concepts.
9. Any markdown file matched by the root glob contributes, including a README, a changelog, or a scratch file. Keep the glob tight and keep non-spec files out of `spec/ui/`.
10. Code samples containing `$.` for other reasons (JSONPath, jQuery, shell) are harmless *unless* a code span is exactly of the reference form. `` `$.data.items` `` as a JSONPath example inside the spec root would become a concept.

---

## Part 7 — Working rules for Claude Code

### 7.1 Before you write anything in a session

1. Read `spec/ui/00-conventions.md` if it exists, then this document's Parts 5, 6, 7 and 9.
2. Run `node tools/pratyaya-check.mjs spec/ui --list` and read the whole concept list. **That list is your autocomplete.** Hold it in mind for the session; re-run it after substantial edits.
3. Run `node tools/pratyaya-check.mjs spec/ui --todos` to see open agent markers.
4. Read the files you are about to touch in full, not in excerpts.

### 7.2 The vocabulary discipline

**Never retype a concept as prose when a reference exists. Never coin a reference when one exists.**

Before introducing any new name:

1. Search for the *idea*, not only the name: `rg -i "org.?card|org tile|organisation card" spec/ui`.
2. Search the namespace: `node tools/pratyaya-check.mjs spec/ui --list | rg '^\$\.ui\.'`.
3. If something close exists, use it. If it is close but wrong, propose a rename to Kapil; do not create a sibling.
4. If nothing exists, coin the name following Part 9, use it, and **define it in the same change**.

When prose mentions a thing that has a concept, use the reference, even when it reads slightly stiffly. "The user taps the `$.ui.create-org-button`" is correct. "The user taps the create org button" is a vocabulary leak: invisible to the tree, to rename, and to the implementing agent's glossary.

The exception is ordinary English that is not a Kosh concept. Do not reference-ify "the user", "the screen", "a list", "an error". A concept earns a reference when the implementing agent would otherwise have to *decide* what it is.

### 7.3 Definitions

- **Define in the same change that introduces.** Do not leave new undefined concepts behind unless they are genuinely awaiting Kapil's input, in which case say so (section 7.6).
- **One definition per concept, in its owning file** (Part 8). Before writing a definition, make sure none exists:

  ```sh
  rg -n -F '#### `$.auth.private-key`' spec/ui
  ```
- **A good definition** says what the thing *is*, what distinguishes it from its siblings, and what invariants hold. Two to six sentences is typical. It uses references for every other concept it mentions. It does not narrate behaviour on a particular screen; that belongs in the screen's own section.
- **Define parents.** `$.screens`, `$.ui`, `$.entities` and so on each get a definition saying what that *kind* of thing is.
- **Do not pad.** "The org list screen is the screen that lists orgs" is an empty definition with extra steps. If you cannot say more than the name says, you do not yet understand the concept: ask.
- Put definitions in a block at the **foot** of the file, each terminated with `---`, as Kapil's sample does. The editor's "Define" quick-fix appends to that block, so keeping to the convention keeps his tooling and your edits in agreement.

### 7.4 What you must never do

- Never invent product decisions. Kosh has many deliberate, unusual decisions (no CRDTs, no merge UI, no version stamping, sandbox-only form editor). Generic ERP instincts are frequently wrong here. If Parts 1–5 do not settle it, it is open.
- Never renumber, regroup or rename the canonical thirteen screens.
- Never specify behaviour outside the endowment surface (section 2.7).
- Never specify a merge or conflict-resolution interface.
- Never bake a business domain into a default screen.
- Never write a dump into a file under `spec/ui/`.
- Never write bare `$.` references, and never put anything but the reference inside the backticks.
- Never use `#`–`####` headings inside a definition body.
- Never "fix" casing or naming inconsistencies in existing names by yourself. Report them.
- Never delete a `$.agent.todo.*` marker without having done what it asks.

### 7.5 Renaming by hand

Only when Kapil has approved the rename, and preferably only for small ones.

A concept's path can appear as a whole reference or as the prefix of a child's reference. To rename `$.screens.splash` to `$.screens.launch` without touching `$.screens.splash-v2` or `$.other.splash`:

```sh
# 1. See exactly what will change. The lookahead accepts only "." (a child) or "`" (end of span).
rg -n --pcre2 '`\$\.screens\.splash(?=[.`])' spec/ui

# 2. Apply.
rg -l --pcre2 '`\$\.screens\.splash(?=[.`])' spec/ui \
  | xargs perl -pi -e 's/`\$\.screens\.splash(?=[.`])/`\$.screens.launch/g'

# 3. Verify: the old name is gone, the checker is clean, no near-duplicates appeared.
node tools/pratyaya-check.mjs spec/ui --list | rg 'screens\.(splash|launch)'
node tools/pratyaya-check.mjs spec/ui
```

Renaming a *middle* segment (say `screens` itself) works the same way with the pattern anchored at that segment. Afterwards, read the diff: prose around a renamed concept often needs a matching edit ("the splash screen" in a sentence), and only a human-style read finds those.

### 7.6 Markers: work for you, and questions for Kapil

Kapil's sample uses a concept namespace as an inline TODO addressed to the agent **[sample]**:

```
3. `$.agent.todo.auth`: Fill in the details.
```

Because it is a reference, it shows in the Concepts view, and `--todos` lists every one with file and line. Conventions:

- **`$.agent.todo.<slug>`** — written by Kapil, addressed to you. It is an instruction. Do the work, then delete the marker line; the concept leaves the tree by itself. If doing the work requires a product decision you cannot make, convert it to an ask (below) rather than guessing.
- **`$.agent.ask.<slug>`** **[proposed]** — written by you, addressed to Kapil. Use it where the spec has a hole only he can fill. Follow it with a colon and a precise question, offering options where you can:

```
4. `$.agent.ask.claim-refused-copy`: When a claim is refused because another node holds the record,
   may the screen name the holder, or only say that it is held? (Naming requires the primary to
   disclose who holds a lease to any user who can see the record.)
```

- Slugs are kebab-case, unique, and descriptive enough to be understood in a list.
- The checker does not report `$.agent.*` concepts as undefined. Never define them.
- Keep asks *in place*, at the point in the spec where the answer will go, not in a separate questions file. When Kapil answers, replace the marker with the specified behaviour.

### 7.7 Working rhythm

- **Small, reviewable changes.** One screen, or one namespace's definitions, per change. Kapil reads every line.
- **Run the checker before you report back.** Zero errors is mandatory. Report the undefined count and the list of asks you added.
- **Summarise vocabulary changes explicitly** at the end of each change: concepts added (with one-line meanings), concepts you wanted to add but found existing equivalents for, and naming issues noticed.
- **Prefer asking to guessing, and batch your questions.** Five precise questions at the end of a change are better than one interruption per paragraph, and much better than five silent guesses.
- When Kapil's instruction conflicts with this document, follow Kapil and tell him this document is now stale at that point.

---

## Part 8 — Repository layout and setup **[proposed]**

### 8.1 Layout

```
.vscode/settings.json            pratyaya.roots lives here, committed
CLAUDE.md                        short pointer to this document and the rules (Appendix C)
docs/knowledge/
  kosh-ui-spec-knowledge.md      this file — OUTSIDE the root
tools/
  pratyaya-check.mjs             the checker (Appendix A)
spec/ui/                         the root: everything in here shares one concept tree
  00-conventions.md              how this spec is written; defines the top-level namespaces
  01-entities.md                 $.entities.* and $.data-state.*
  02-nodes-and-apps.md           $.nodes.*, $.apps.*, $.storage.*
  03-auth.md                     $.auth.*, $.actions.authentication
  04-platform.md                 $.platform.* — shell, sandbox, endowments, genesis
  05-outcomes.md                 $.outcomes.* — the shared catalogue of action results
  06-ui-components.md            $.ui.* shared across screens
  screens/
    00-preauth.md                splash, login-screen, new-username, new-private-key
    01-master-dashboard.md       canonical screen 1
    02-org.md                    canonical screen 2
    …
    13-org-script-editor.md      canonical screen 13
```

Why this shape:

- **Numeric prefixes fix path order**, and path order fixes the order of concepts in the tree and which definition wins on a clash. Foundations first, screens after, so the tree reads foundations-first too.
- **One file per canonical screen**, numbered by its canonical number. The number in the filename is the screen's identity; this makes accidental renumbering visible in a diff.
- **Namespace files own definitions.** Every concept is defined in exactly one place, decided by its top-level namespace (table in section 9.1). A screen file defines only its own `$.screens.<name>` concept and that screen's children.
- Nothing else goes in `spec/ui/`: no README, no notes, no scratch files, no dumps.

Kapil's existing sample is a single file with the screens as one nested numbered list. The multi-file layout above is a proposal for when the spec grows; the sample's content moves into `screens/00-preauth.md` and `screens/01-master-dashboard.md` with its names unchanged. If Kapil prefers to stay single-file for now, everything in Parts 6, 7, 9 and 10 still applies.

### 8.2 Settings

`.vscode/settings.json`:

```json
{
  "pratyaya.roots": ["spec/ui/**/*.md"],
  "pratyaya.undefinedConcepts": "warning",
  "[markdown]": {
    "editor.quickSuggestions": { "other": "on" }
  }
}
```

The `quickSuggestions` entry makes the completion widget open while typing a concept name, not only on the trigger characters. It is for Kapil's benefit and harmless to you.

### 8.3 The checker

Install Appendix A as `tools/pratyaya-check.mjs`. It needs Node 18+ and no dependencies.

```sh
node tools/pratyaya-check.mjs spec/ui            # lint; exit code 1 on errors
node tools/pratyaya-check.mjs spec/ui --list     # every concept, in tree order; "(undefined)" marked
node tools/pratyaya-check.mjs spec/ui --todos    # every $.agent.* marker with file:line
node tools/pratyaya-check.mjs spec/ui --dump     # the tree as JSON, in Pratyaya's dump shape
node tools/pratyaya-check.mjs spec/ui --strict   # undefined concepts become errors
```

What it reports:

| Level | Condition |
| --- | --- |
| error | A bare `$.path` outside backticks (ignored by Pratyaya 2.x). |
| error | A code span that mentions a path but is not exactly a reference. |
| error | Near-duplicate siblings: names differing only by case, `-` or `_`. |
| warn | A `####` line that looks like a definition heading but has extra text. |
| warn | A concept defined more than once. |
| warn | An empty definition. |
| warn | An unclosed code fence. |
| info | A concept referenced but never defined (`$.agent.*` exempt). |

It is an approximation of the extension written from its documentation. If Kapil's editor and the checker disagree, the editor is right; tell Kapil, and fix the checker.

---

## Part 9 — Namespaces, naming and seed vocabulary

### 9.1 Top-level namespaces

The "Source" column says which namespaces come from Kapil's sample **[sample]** and which are **[proposed]**.

| Namespace | Holds | Owning file | Source |
| --- | --- | --- | --- |
| `$.screens` | Screens: full-viewport destinations the user navigates between. | `screens/*.md` | sample |
| `$.ui` | Visual components reused across screens. | `06-ui-components.md` | sample |
| `$.entities` | Domain entities: org, module, form, field, status, record, hook, script, user, role. | `01-entities.md` | sample |
| `$.nodes` | Node roles. "Nodes represent the devices which are running Kosh." | `02-nodes-and-apps.md` | sample |
| `$.apps` | The client applications: mobile, web, desktop. | `02-nodes-and-apps.md` | sample |
| `$.auth` | Keys, tokens, authentication state. | `03-auth.md` | sample |
| `$.storage` | Client-side caches and stores as the *spec* names them (implemented through `kosh.db`, never browser storage). | `02-nodes-and-apps.md` | sample |
| `$.actions` | Named procedures with a success/failure result, such as authentication. | beside the namespace they act on | sample |
| `$.agent` | Markers: `todo` (for the agent), `ask` (for Kapil). Never defined. | — | sample / proposed |
| `$.data-state` | The four data states and the transitions between them. | `01-entities.md` | proposed |
| `$.platform` | Shell, sandbox, endowments, genesis versus sandbox-authored, live-edit loop. | `04-platform.md` | proposed |
| `$.outcomes` | The shared catalogue of results an action can have (section 9.4). | `05-outcomes.md` | proposed |

Do not add a top-level namespace without asking. A new top-level name is a new *kind of thing* in the spec, and that is Kapil's call.

### 9.2 Seed vocabulary from Kapil's sample **[sample]**

These names exist. Use them exactly as written.

```
`$.screens.splash`               `$.apps.mobile-app`              `$.auth.auth-token.web`
`$.screens.login-screen`         `$.apps.web-app`                 `$.auth.private-key`
`$.screens.new-username`         `$.apps.desktop-app`             `$.auth.state.authenticated`
`$.screens.new-private-key`      `$.nodes.ActorNode`              `$.auth.state.unauthenticated`
`$.screens.master-dashboard`     `$.nodes.replica-node`           `$.auth.user`
`$.ui.login-brand-banner`        `$.storage.auth-cache.session`   `$.actions.authentication`
`$.ui.LoginButton`               `$.storage.org-cache`            `$.entities.org`
`$.ui.no-org-component`          `$.ui.OrgCard`                   `$.agent.todo.auth`
`$.ui.create-org-button`
```

Definitions already written in the sample:

| Concept | Definition |
| --- | --- |
| `$.auth.auth-token.web` | "This is the webapp's auth token for it's host `$.nodes.ActorNode`" |
| `$.auth.private-key` | "This is the private key of the device." |
| `$.nodes` | "Nodes represent the devices which are running Kosh" |
| `$.screens` | "Screens are the screens that kosh as a software will have" |

Things the sample establishes about Kosh that are not elsewhere in this document: there are three client apps (mobile, web, desktop); the web app is served by, and authenticates to, a host actor node; mobile and desktop apps behave as an actor node by default and can be switched to a replica node after login; authentication is decided by the existence of the device private key.

### 9.3 Naming convention

The sample is mostly **kebab-case** (`login-screen`, `org-cache`, `create-org-button`) with three **PascalCase** exceptions (`ActorNode`, `LoginButton`, `OrgCard`), and it is inconsistent within a namespace: `$.ui.LoginButton` beside `$.ui.create-org-button`, `$.nodes.ActorNode` beside `$.nodes.replica-node`.

Until Kapil rules on it **[open]**:

- **New names are kebab-case**, lowercase, ASCII, no underscores.
- **Existing names stay as they are.** Do not "harmonise" them.
- Raise the inconsistency once, with a concrete proposal: either rename the three PascalCase names to kebab-case (three F2 renames for Kapil), or adopt a rule such as "PascalCase only for `$.ui` concepts that map one-to-one to an exported TSX component" and rename the kebab-case components instead. Either is defensible; having no rule is what causes duplicates.

Further rules **[proposed]**:

- **Singular nouns** for entities and components: `$.entities.record`, not `records`. Namespaces themselves are plural, following the sample (`screens`, `entities`, `nodes`, `apps`).
- **No redundant suffix that repeats the namespace**, for new names: `$.screens.record`, not `$.screens.record-screen`. (The sample's `$.screens.login-screen` predates this rule and stays.)
- **Suffix UI components by their kind** where it disambiguates: `-button`, `-list`, `-card`, `-banner`, `-dialog`, `-editor`.
- **States nest under `state`**: `$.auth.state.authenticated`, following the sample.
- **Identifiers from the platform keep their platform spelling inside code, not inside references.** The data state is written `draft` in code and `$.data-state.draft` as a concept. Backend API names such as `kosh.db.query` are written as ordinary inline code; they are not concepts unless Kapil wants an `$.platform.bridge.*` vocabulary.

### 9.4 Proposed names for the canonical screens **[proposed]**

| # | Reference |
| --- | --- |
| 1 | `$.screens.master-dashboard` (from the sample; identification with screen 1 to be confirmed) |
| 2 | `$.screens.org` |
| 3 | `$.screens.org-access-control` |
| 4 | `$.screens.module` |
| 5 | `$.screens.form-dashboard` |
| 6 | `$.screens.status-graph` |
| 7 | `$.screens.form-edit` |
| 8 | `$.screens.form-hooks` |
| 9 | `$.screens.form-hook-editor` |
| 10 | `$.screens.record` |
| 11 | `$.screens.record-status-change` |
| 12 | `$.screens.org-scripts` |
| 13 | `$.screens.org-script-editor` |

Get these confirmed in one go before writing thirteen files around them.

### 9.5 Proposed starter vocabulary for foundations **[proposed]**

Offered so that the first screen files have something to reference. Confirm with Kapil, then define each in its owning file.

- **Entities:** `$.entities.org` (exists), `$.entities.module`, `$.entities.form`, `$.entities.field`, `$.entities.status`, `$.entities.status-graph`, `$.entities.transition`, `$.entities.record`, `$.entities.hook-script`, `$.entities.org-script`, `$.entities.user`, `$.entities.agent-user`, `$.entities.role`, `$.entities.write-lease`, `$.entities.migration`.
- **Data states:** `$.data-state.draft`, `$.data-state.uploaded`, `$.data-state.downloaded`, `$.data-state.discarded`; and the transitions as actions: `$.actions.upload`, `$.actions.claim`, `$.actions.recall`, `$.actions.discard`.
- **Nodes:** `$.nodes.ActorNode` and `$.nodes.replica-node` exist. Whether `primary` and `worker` become `$.nodes.primary-node` and `$.nodes.worker-node`, or children of the actor node, depends on the answer to the open question in section 2.8.
- **Platform:** `$.platform.shell`, `$.platform.sandbox`, `$.platform.endowments`, `$.platform.genesis-screen`, `$.platform.sandboxed-screen`, `$.platform.live-edit-loop`, `$.platform.commit`.
- **Outcomes.** Almost every action on every screen can end in one of a small, fixed set of ways. Naming them once keeps thirteen screens consistent and makes "did this screen handle every outcome?" checkable:
  - `$.outcomes.ok`
  - `$.outcomes.denied-by-acl`
  - `$.outcomes.rejected-by-hook` (carries the `kosh.fail` message)
  - `$.outcomes.invalid-input` (metaschema validation)
  - `$.outcomes.claim-refused` (record held by another node)
  - `$.outcomes.recalled` (record recalled while held)
  - `$.outcomes.schema-superseded` (device behind on migrations; work refused)
  - `$.outcomes.offline-unavailable` (action needs the primary and it is unreachable)
  - `$.outcomes.compile-failed` (swc lint or compile; nothing goes live)
  - `$.outcomes.migration-pending` (awaiting acknowledgements)
  - `$.outcomes.out-of-fuel` (wasmtime limit hit; transaction rolled back)

---

## Part 10 — How to write a screen

### 10.1 House style **[sample]**

Kapil's sample writes behaviour as a **nested numbered list**, in plain declarative sentences, with references inline, and definitions gathered at the foot of the file, each closed by `---`. Follow it. Do not convert the spec to tables, user stories, Gherkin, or prose essays.

Characteristics worth copying:

- The top-level item is the screen reference.
- Conditions are spelled out as sub-lists ("Launched when:", then one item per condition).
- Branches are explicit and paired ("If it exists … / If it doesn't exist …").
- Navigation is stated as "redirects to" or "goes to" another screen reference.
- States of a screen are enumerated ("can be in one of the following states:").

### 10.2 Skeleton for a screen file **[proposed]**

````
# Screen 10 — `$.screens.record`

Canonical screen 10. `$.platform.sandboxed-screen`.

## Behaviour

1. `$.screens.record`
   1. Reached from:
      1. …
   2. Shows:
      1. …
   3. Can be in one of the following states:
      1. …
   4. Actions:
      1. …
         1. On `$.outcomes.ok`: …
         2. On `$.outcomes.rejected-by-hook`: …
   5. Leaves to:
      1. …

## Definitions

#### `$.screens.record`

…

---
````

Notes on the skeleton:

- The `#` and `##` headings are safe because they come *before* the definitions block. Nothing of level 1–4 may appear *inside* the definitions block except the definition headings themselves.
- The file's title contains a reference. That is fine: it is a reference, not a definition.
- List indentation: the sample uses two spaces per level. Many markdown renderers need three or four for nested ordered lists to render as nested. Match whatever the existing files use; consistency within the repo matters more than the number.

### 10.3 What a complete screen spec covers

1. **Identity.** Canonical number, reference, genesis or sandboxed.
2. **Entry.** Every way of arriving, and what context arrives with it (which org, module, form, record).
3. **Access.** Which roles see it at all; what differs for read-only users; how an agent user experiences the same surface.
4. **Node context.** Behaviour on the primary, on a connected worker, on a disconnected worker. Whether it is reachable on a replica.
5. **Data read.** What it live-queries. For record lists: which data states are included and how they are distinguished.
6. **States.** Empty, loading, populated, read-only (with each reason), error.
7. **Actions.** For each: preconditions, what is mutated or committed, and **every applicable outcome** from the `$.outcomes` catalogue.
8. **Exit.** Every navigation out.
9. **Components.** Which `$.ui` concepts compose it. New components are defined in `06-ui-components.md`, not in the screen file.
10. **Asks.** `$.agent.ask.*` markers where Kapil's input is needed.

### 10.4 A worked fragment

This is an *illustration of form*, showing how known facts from Part 3 become spec text. Its content beyond those facts is not decided; note how it asks rather than invents.

````
## Behaviour

1. `$.screens.record`
   1. Shows one `$.entities.record` of one `$.entities.form`.
   2. Shows the record's `$.entities.status` and its data state as two separate indicators.
      They are never combined into a single badge.
   3. Can be in one of the following states:
      1. Editable. All of the following hold:
         1. The `$.auth.user` has a `$.entities.role` permitting edits to this `$.entities.form`.
         2. The record is `$.data-state.draft` on this node, or `$.data-state.downloaded` to this node,
            or this node is the org's primary and the record is `$.data-state.uploaded`.
      2. Read-only, held elsewhere. The record is `$.data-state.downloaded` to another node.
         1. `$.agent.ask.show-lease-holder`: May the screen name the node or user holding the
            `$.entities.write-lease`, or only state that the record is held?
      3. Read-only, not permitted. The `$.auth.user`'s roles do not permit edits.
      4. Read-only, discarded. The record is `$.data-state.discarded`.
   4. Actions:
      1. `$.actions.claim`, offered when the record is `$.data-state.uploaded` and this node is not the primary.
         1. The node asks the primary for a `$.entities.write-lease`.
         2. On `$.outcomes.ok`: the record becomes `$.data-state.downloaded` to this node and the screen becomes editable.
         3. On `$.outcomes.claim-refused`: the screen stays read-only and says the record is held elsewhere.
         4. On `$.outcomes.offline-unavailable`: the action is shown disabled with the reason. A claim cannot be queued.
      2. Save, offered when editable.
         1. On `$.outcomes.rejected-by-hook`: nothing is saved; the hook's message is shown verbatim.
         2. On `$.outcomes.invalid-input`: the offending `$.entities.field` inputs are marked.
````

What to notice:

- Every Kosh noun is a reference. Ordinary English ("the screen", "the action") is not.
- The two-axis rule from section 3.3 is stated as a requirement.
- "A claim cannot be queued" follows from claims being serialised at the primary. It is a consequence of settled architecture, so it may be stated.
- Whether the lease holder may be named is a product and privacy decision. It is asked, in place.

---

## Part 11 — Review checklist

Run through this before handing any change back.

**Mechanics**

- [ ] `node tools/pratyaya-check.mjs spec/ui` reports zero errors.
- [ ] No new warnings. No concept defined twice. No empty definitions.
- [ ] Every new concept is defined, or is deliberately left for Kapil with an adjacent `$.agent.ask.*`.
- [ ] Every definition heading is exactly `####`, space, one reference, nothing else.
- [ ] Every definition ends with `---`. No heading of level 1–4 and no leading `---` inside any definition body. Tables inside definitions use leading pipes.
- [ ] `####` is used for nothing but definitions.
- [ ] No dumps, no scratch files and no non-spec markdown under `spec/ui/`.
- [ ] No reference-shaped code spans that are not meant as concepts (JSONPath, shell, jQuery).

**Vocabulary**

- [ ] `--list` was read before writing. No new name duplicates an existing idea.
- [ ] New names follow section 9.3. No existing name was changed without approval.
- [ ] Kosh nouns in prose are references, not retyped words.
- [ ] Definitions say what the thing is, distinguish it from siblings, and reference the concepts they rely on.

**Substance**

- [ ] Nothing contradicts Parts 1–5. The thirteen screens keep their numbers and identities.
- [ ] Nothing requires a capability outside the endowment surface.
- [ ] Business status and data state are kept separate everywhere.
- [ ] No merge or conflict-resolution UI. Refusal outcomes are specified instead.
- [ ] Authoring actions say what is committed and what happens on compile or migration failure.
- [ ] Each action lists every applicable outcome from the catalogue.
- [ ] Worker-offline behaviour is stated for every record-facing screen.
- [ ] No business domain is baked into a default screen.
- [ ] Every gap is an explicit ask, not a silent guess.

**Hand-back**

- [ ] Summary lists: concepts added, existing concepts reused where a new one was tempting, naming issues noticed, asks added, undefined count before and after.

---

## Part 12 — Open questions for Kapil

Collected from the parts above, roughly in the order they block work. Ask them early and in batches.

**Vocabulary and structure**

1. Casing: all kebab-case, or PascalCase for a defined subset? What happens to `ActorNode`, `LoginButton`, `OrgCard`?
2. Are the screen names in section 9.4 acceptable? Is `$.screens.master-dashboard` canonical screen 1?
3. Single file or the multi-file layout in section 8.1?
4. Are `$.data-state`, `$.platform`, `$.outcomes` and `$.agent.ask` acceptable additions?

**Model**

5. What exactly is an actor node: primary and worker both, or something else? How should primary and worker be named in the tree?
6. How does the sample's new-username / new-private-key flow relate to QR-code enrolment by an admin?
7. The permission model: verbs, scopes, inheritance, row-level rules, and how scoped bypass tokens for agents are expressed.
8. The full list of field types, and the full list of hook events.
9. What a replica node shows when someone opens Kosh on it.

**Screens**

10. Which authoring screens are usable on a worker node, and which only on the primary?
11. What the "selector" on the form dashboard selects. Are Kanban and chart views part of the default form dashboard?
12. Why the record status change screen exists separately from the control on the record screen; what it collects.
13. How the edit form screen relates to the Zod-like schema interface in org scripts.
14. Whether screens 9 and 13 are one editor with different typings.
15. Whether the two genesis screens are later superseded by sandboxed versions.

**Homeless capabilities** (section 5.4)

16. Where each of these lives: HITL review of agent drafts; audit log, git history and rollback; device enrolment, device list and wipe; sync status and the outbound queue; migration acknowledgements and eviction; recall; trash; vendored dependencies; replica status and failover; node configuration.

**Platform surface**

17. The member list of `KoshUI` and `KoshCharts` beyond the four known components.
18. The full `kosh.db` frontend proxy surface beyond `useLiveQuery` and `mutate`.
19. Navigation: is there a router endowment, and how do sandboxed screens link to one another and to the genesis screens?

---

## Appendix A — `tools/pratyaya-check.mjs`

Save as `tools/pratyaya-check.mjs`. Node 18 or later, no dependencies. Written from Pratyaya's documentation, not from its source; the extension is the authority.

````js
#!/usr/bin/env node
// pratyaya-check.mjs — a zero-dependency approximation of Pratyaya 2.x's reading rules,
// for use by agents and CI that cannot run the VS Code extension.
//
// The extension (github.com/kapv89/pratyaya, src/concepts.ts) is the authority.
// If this script and the extension ever disagree, the extension is right and this
// script has a bug.
//
// Usage:
//   node tools/pratyaya-check.mjs spec/ui            # lint: exit 1 on errors
//   node tools/pratyaya-check.mjs spec/ui --dump     # print the concept tree as JSON
//   node tools/pratyaya-check.mjs spec/ui --list     # print every concept path, one per line
//   node tools/pratyaya-check.mjs spec/ui --todos    # print every `$.agent.*` marker with file:line
//   node tools/pratyaya-check.mjs spec/ui --strict   # undefined concepts become errors

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const targets = args.filter((a) => !a.startsWith("--"));
if (targets.length === 0) {
  console.error("usage: pratyaya-check.mjs <dir-or-file>... [--dump|--list|--todos] [--strict]");
  process.exit(2);
}

// ---------- file discovery (merged in path order, as the extension does) ----------
function walk(p, out) {
  const st = statSync(p);
  if (st.isDirectory()) {
    for (const name of readdirSync(p).sort()) {
      if (name === "node_modules" || name.startsWith(".")) continue;
      walk(join(p, name), out);
    }
  } else if (p.endsWith(".md")) out.push(p);
  return out;
}
const files = targets.flatMap((t) => walk(t, [])).sort();

// ---------- reading rules ----------
const NAME = "[A-Za-z0-9_-]+";
const REF_RE = new RegExp("(?<!`)`\\$((?:\\." + NAME + ")+)`(?!`)", "g");
const DEF_HEADING_RE = new RegExp("^#### `\\$((?:\\." + NAME + ")+)`$");
const NEAR_DEF_HEADING_RE = new RegExp("^\\s*#{1,6}\\s+.*`\\$(?:\\." + NAME + ")+`");
const FENCE_OPEN_RE = /^\s*(`{3,}|~{3,})/;
const ENDS_DEFINITION_RE = /^(---|#{1,4}(?!#))/;
const INLINE_CODE_RE = /`[^`\n]*`/g;
const BARE_REF_RE = new RegExp("\\$(?:\\." + NAME + ")+|\\$->[a-z]+", "g");

const root = {}; // path string -> { path, segs, first: {file,line}, defs: [{file,line,text}] }
const order = []; // concept paths in first-seen order
const problems = []; // { level: "error"|"warn"|"info", file, line, msg }

function touch(segs, file, line) {
  for (let i = 1; i <= segs.length; i++) {
    const key = segs.slice(0, i).join(".");
    if (!root[key]) {
      root[key] = { path: key, segs: segs.slice(0, i), first: { file, line }, defs: [] };
      order.push(key);
    }
  }
  return root[segs.join(".")];
}

for (const file of files) {
  const rel = relative(process.cwd(), file);
  const lines = readFileSync(file, "utf8").replace(/\r\n/g, "\n").split("\n");
  let fence = null; // { ch, len }
  let openDef = null; // { node, line, body: [] }

  const closeDef = () => {
    if (!openDef) return;
    const body = openDef.body.slice();
    if (body.length && body[0].trim() === "") body.shift();
    if (body.length && body[body.length - 1].trim() === "") body.pop();
    openDef.node.defs.push({ file: rel, line: openDef.line, text: body.length ? body.join("\n") + "\n" : "" });
    openDef = null;
  };

  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    const line = raw.replace(/\s+$/, "");

    // fences
    const fm = line.match(FENCE_OPEN_RE);
    if (fence) {
      if (fm && fm[1][0] === fence.ch && fm[1].length >= fence.len && line.trim() === fm[1]) fence = null;
    } else if (fm) {
      fence = { ch: fm[1][0], len: fm[1].length };
    }
    const inFence = fence !== null;
    const isFenceLine = !!fm;

    // definition boundaries (markdown lines only)
    if (!inFence && !isFenceLine) {
      const dm = line.match(DEF_HEADING_RE);
      if (dm) {
        closeDef();
        const segs = dm[1].slice(1).split(".");
        openDef = { node: touch(segs, rel, lineNo), line: lineNo, body: [] };
        return; // heading line itself is a reference, already touched
      }
      if (openDef && ENDS_DEFINITION_RE.test(line)) closeDef();
      else if (NEAR_DEF_HEADING_RE.test(line) && /^\s*#{1,6}\s/.test(line)) {
        const hashes = line.trim().match(/^#+/)[0].length;
        const exact = /^#{1,6} `\$[^`]+`$/.test(line);
        if (hashes === 4 && !exact)
          problems.push({ level: "warn", file: rel, line: lineNo, msg: "looks like a definition heading but has extra text or indentation; it will NOT start a definition" });
      }
    }
    if (openDef) openDef.body.push(raw);

    // references (every occurrence counts, fenced code included)
    for (const m of line.matchAll(REF_RE)) touch(m[1].slice(1).split("."), rel, lineNo);

    // malformed candidates, prose only
    if (!inFence && !isFenceLine) {
      for (const span of line.match(INLINE_CODE_RE) ?? []) {
        if (span.includes("$.") && !new RegExp("^`\\$(?:\\." + NAME + ")+`$").test(span))
          problems.push({ level: "error", file: rel, line: lineNo, msg: `code span ${span} mentions a path but is not a reference (the span must be exactly \`$.a.b\`)` });
      }
      const stripped = line.replace(INLINE_CODE_RE, "");
      for (const m of stripped.matchAll(BARE_REF_RE))
        problems.push({ level: "error", file: rel, line: lineNo, msg: `bare ${m[0]} outside backticks is ignored by Pratyaya 2.x` });
    }
  });
  if (fence) problems.push({ level: "warn", file: rel, line: lines.length, msg: "unclosed code fence runs to end of file" });
  closeDef();
}

// ---------- analysis ----------
const nodes = order.map((k) => root[k]);
for (const n of nodes) {
  if (n.defs.length > 1)
    problems.push({ level: "warn", file: n.defs.at(-1).file, line: n.defs.at(-1).line, msg: `\`$.${n.path}\` is defined ${n.defs.length} times; the last one wins (${n.defs.map((d) => d.file + ":" + d.line).join(", ")})` });
  if (n.defs.length === 0 && n.segs[0] !== "agent")
    problems.push({ level: flags.has("--strict") ? "error" : "info", file: n.first.file, line: n.first.line, msg: `\`$.${n.path}\` is referenced but never defined` });
  if (n.defs.some((d) => d.text.trim() === ""))
    problems.push({ level: "warn", file: n.defs[0].file, line: n.defs[0].line, msg: `\`$.${n.path}\` has an empty definition` });
}
// near-duplicate siblings: case, '-' and '_' differences make separate concepts silently
const bySibling = new Map();
for (const n of nodes) {
  const parent = n.segs.slice(0, -1).join(".");
  const norm = parent + "|" + n.segs.at(-1).toLowerCase().replace(/[-_]/g, "");
  if (!bySibling.has(norm)) bySibling.set(norm, []);
  bySibling.get(norm).push(n);
}
for (const group of bySibling.values())
  if (group.length > 1)
    problems.push({ level: "error", file: group[1].first.file, line: group[1].first.line, msg: `near-duplicate concepts: ${group.map((g) => "`$." + g.path + "`").join(" vs ")}` });

// ---------- output ----------
function toTree() {
  const tree = {};
  for (const n of nodes) {
    let cur = tree;
    for (const s of n.segs) cur = cur[s] ??= { "($)": s };
    if (n.defs.length) {
      const { "($)": name, ...children } = cur;
      for (const k of Object.keys(cur)) delete cur[k];
      Object.assign(cur, { "($)": name, "($->def)": n.defs.at(-1).text }, children);
    }
  }
  return tree;
}

if (flags.has("--dump")) {
  console.log(JSON.stringify(toTree(), null, 2));
} else if (flags.has("--list")) {
  for (const n of nodes) console.log(`$.${n.path}${n.defs.length ? "" : "   (undefined)"}`);
} else if (flags.has("--todos")) {
  for (const n of nodes) if (n.segs[0] === "agent" && n.segs.length > 2) console.log(`${n.first.file}:${n.first.line}  $.${n.path}`);
} else {
  const rank = { error: 0, warn: 1, info: 2 };
  problems.sort((a, b) => rank[a.level] - rank[b.level] || a.file.localeCompare(b.file) || a.line - b.line);
  for (const p of problems) console.log(`${p.level.toUpperCase().padEnd(5)} ${p.file}:${p.line}  ${p.msg}`);
  const count = (l) => problems.filter((p) => p.level === l).length;
  console.log(`\n${files.length} files, ${nodes.length} concepts, ${nodes.filter((n) => n.defs.length).length} defined — ${count("error")} errors, ${count("warn")} warnings, ${count("info")} undefined`);
  process.exit(count("error") ? 1 : 0);
}
````

---

## Appendix B — Glossary

Plain-language meanings of terms used in this document. These are explanations for you, not spec definitions; spec definitions live under `spec/ui/` and are Kapil's to approve.

| Term | Meaning |
| --- | --- |
| **ACL** | Access control list. One model for humans and agents, with schema-level permissions and row-level security. |
| **Actor node** | From Kapil's sample: a node that does normal work, as opposed to a replica. Exact scope open. |
| **Agent / Silicon Employee** | An AI actor registered as a user, with keys, bound by the same ACLs as a human. |
| **Agent draft branch** | `agent-draft/task-[id]`: the isolated git branch on which an agent's authored changes are validated before merge. |
| **Blind relay** | A public tunnel server that forwards encrypted traffic and holds no keys. |
| **Boa** | `boa_engine`, the Rust ECMAScript interpreter that runs TypeScript hooks and scripts on the host. |
| **Business status** | A record's position in its form's status graph. One of the two axes of the 2D matrix. |
| **Capacitor** | The wrapper that runs the same React Web UI on iOS and Android. |
| **Claim** | A worker's request to download a record under a write lease. Granted or refused by the primary. |
| **Compartment** | An SES evaluation context with no globals except those explicitly endowed. |
| **Data state** | Where a record lives and who has authority: `draft`, `uploaded`, `downloaded`, `discarded`. The other axis. |
| **Default distribution** | The Kosh build that ships with the default ERP UI. Its repository is writable only with the development-only `root` privilege. |
| **Endowments** | `koshEndowments`: the dictionary of capabilities injected into sandboxed UI code. |
| **Epoch** | Counter incremented on failover so that messages from a deposed primary are rejected. |
| **Eviction** | Dropping a device from the set whose acknowledgement a migration waits for. |
| **Form** | A schema plus status graph; a textproto instance of the metaschema; one SQLite table. |
| **Genesis screen** | One of the two screens hardcoded into the shell: org list and org script code editor. |
| **HITL** | Human in the loop: the split-screen review that an agent escalates to after bounded retries. |
| **Hook** | TypeScript bound to a form event, run in Boa inside the triggering transaction. |
| **KFP** | Kosh Framing Protocol, the wire framing beneath all transports. |
| **Live-edit loop** | Split pane of live SES-rendered UI and Monaco, compiling continuously into a throwaway compartment. |
| **Metaschema** | The fixed protobuf messages, owned by the Rust backend, of which every form is a textproto instance. |
| **Migration** | A generated, explicitly applied change to an existing form, gated on peer and replica connectivity. |
| **Module** | A named group of forms in an org. |
| **Mutating domain operation** | The unit of replication: a signed, sequenced, hash-chained business-level operation. |
| **Org** | A tenant: one SQLite file, one git repository, one primary node. |
| **Org script** | Org-level TypeScript, run ad hoc, by cron, or by another trigger. |
| **Pratyaya** | Kapil's VS Code extension for holding a spec's vocabulary still. |
| **Primary node** | The single authoritative node of an org. Defined by authority, not hosting. |
| **Recall** | An admin's invalidation of a download, so that a late upload from that device is refused. |
| **Replica node** | A standby that only receives the replication stream; cannot do normal work. |
| **Root (Pratyaya)** | A set of files, matched by one glob pattern, that share one concept tree. Also the name of the tree object itself. |
| **`root` privilege (Kosh)** | Development-build-only right to write to the default-distribution repository. Unrelated to the Pratyaya term. |
| **SES** | Secure ECMAScript / Hardened JavaScript: `lockdown()` plus compartments. |
| **Shell** | The React platform that compiles, sandboxes and mounts UI code. Has no business screens. |
| **SI** | Systems integrator: the partner who deploys and customises Kosh for an end customer. |
| **Status graph** | A form's statuses and the permitted transitions between them. |
| **swc** | The Rust TypeScript/JavaScript compiler used by the host to lint, compile and bundle. |
| **Textproto** | The human-readable text format of protobuf messages; how forms are stored in git. |
| **Tri-state recovery** | Retry once, then bounded auto-retry, then HITL. |
| **Wasmtime** | The WebAssembly runtime used for heavy, fuel-metered computation. |
| **Worker node** | A user's device: holds drafts and downloaded records, works offline. |
| **Write lease** | The primary's signed, TTL-bound grant of exclusive edit rights on a record to one node. |

---

## Appendix C — Snippet for `CLAUDE.md`

Keep `CLAUDE.md` short and let it point here.

````markdown
## UI spec work (spec/ui/)

The UI spec is Pratyaya-flavoured markdown. Before touching anything under `spec/ui/`, read
`docs/knowledge/kosh-ui-spec-knowledge.md` — at minimum Parts 0, 5, 6, 7 and 9.

Non-negotiables:

- A concept reference is an inline code span containing exactly `$.` + dot-separated names
  of `[A-Za-z0-9_-]`. Nothing else inside the backticks. Never bare.
- A definition is a line that is exactly `#### ` + one reference, then a body, then `---`.
  Inside a body: only `#####`/`######` headings, no line starting with `---`, tables with leading pipes.
  `####` is used for definitions and nothing else.
- Before coining a name: `node tools/pratyaya-check.mjs spec/ui --list` and search for the idea.
  Reuse over invent. New names are kebab-case. Never rename existing names without approval.
- Define every concept you introduce, in the file that owns its namespace, in the same change.
- Never commit a dump or any non-spec markdown under `spec/ui/`.
- The 13 canonical screens keep their numbers and identities. The master technical spec's
  Section 17 screen list is wrong; ignore it.
- Business status and data state are separate axes. No merge/conflict UI exists in Kosh.
- UI may use only the endowments: React, KoshUI, KoshCharts, kosh.db, kosh.network.
- Unknown product behaviour is never guessed. Leave `$.agent.ask.<slug>: question` in place.
  `$.agent.todo.<slug>` markers are instructions from Kapil to you.
- Before handing back: `node tools/pratyaya-check.mjs spec/ui` must show zero errors. Report
  concepts added, asks added, and the undefined count.
````
