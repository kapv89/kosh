# Kosh Technical Specification

- **Notebook:** Kosh (Chat #1)
- **Date:** Dec 7, 2026
- **URL:** https://gemini.google.com/app/827c0d96971e25b3
- **Turns:** 1 user / 1 model
- **Canvas Docs:** 1

---

## User

Prepare a 50 page detailed markdown technical doc of Kosh so that I may use it to make Figma understand Kosh and then generate a UX

---

## Gemini

I will now generate a comprehensive, deeply detailed technical and UX specification document for Project Kosh, structured specifically to help Figma (and UX designers) understand Kosh's mental model, zero-trust architecture, 2D Distributed Ownership Matrix, design system (`KoshUI`), and all 13 core screens.

I have created `kosh_figma_ux_spec.md`, a comprehensive technical and UX specification covering Kosh's mental model, user and AI agent personas, the 2D Distributed Ownership Matrix, modular transport modes, the `KoshUI` design system, all 13 core screens, and Figma handoff guidelines.

If you'd like, we can next generate **individual, copy-pasteable Figma AI prompts** for each of the 13 screens so you can build out the prototype screen by screen without hitting prompt length limits.

---

### Canvas: PROJECT KOSH: MASTER TECHNICAL & UX SPECIFICATION

# PROJECT KOSH: MASTER TECHNICAL & UX SPECIFICATION

**Document Purpose:** Complete Architectural, Functional, and User Experience (UX) Specification for Figma AI & Product Design

**Target Platform:** Unified Capacitor + React Web Shell (Desktop, Web, Mobile) backed by a 100% Pure-Rust Control Plane

**System Class:** Sovereign, Edge-Native, Zero-Trust, Agent-Native Metadata-Driven ERP/CRM Engine

## TABLE OF CONTENTS

1. Part 1: Executive Overview & Product Mental Model for UX
2. Part 2: User Personas, Roles & Symmetrical Identity (Humans & Silicon Employees)
3. Part 3: Core Architectural Primitives That Dictate UX
4. Part 4: The 2D Distributed Ownership Matrix (Critical UX Concept)
5. Part 5: Network Topology, Modular Transport & Recursive Sub-Primaries
6. Part 6: Design System Foundation (`KoshUI` & `KoshCharts`)
7. Part 7: Global Application Shell & Navigation Architecture
8. Part 8: Exhaustive Screen-by-Screen UX Specification (All 13 Core Screens)
9. Part 9: Specialized UX Flows & Interaction Patterns
10. Part 10: Reference Domain UX Blueprints for Figma Prototyping
11. Part 11: Figma Handoff Guidelines, Component Architecture & Auto-Layout Rules

## PART 1: EXECUTIVE OVERVIEW & PRODUCT MENTAL MODEL FOR UX

### 1.1 What is Project Kosh?

**Project Kosh** is a headless, metadata-driven, zero-trust, agent-native Enterprise Resource Planning (ERP) and Customer Relationship Management (CRM) engine. It bridges the gap between two broken paradigms:

1. **Rigid Legacy Monoliths (e.g., SAP, Oracle):** Slow to customize, requiring proprietary languages (ABAP) and multi-quarter implementation cycles.
2. **Public Multi-Tenant Cloud SaaS (e.g., Salesforce, Zoho):** Fast to iterate, but forces organizations to surrender data sovereignty to shared cloud databases (`WHERE tenant_id = ...`), violating strict air-gapped, public sector, and high-security mandates.

Kosh resolves this by delivering a **fully functional default ERP/CRM interface** running inside a dynamic, zero-trust React shell, powered by a **100% pure-Rust control plane**. Every organization's data lives in a physically isolated **1:1 SQLite database file**, and its structure, UI, and business logic live in a **1:1 embedded Git repository**.

### 1.2 Core UX Philosophy: "Sovereign Industrial Precision"

When generating UX in Figma for Kosh, the interface must **never** feel like a generic, playful consumer SaaS app or a cluttered 1990s legacy ERP. It must embody **Sovereign Industrial Precision**:

- **High Information Density with Crisp Hierarchy:** Enterprise operators, dispatchers, and System Integrators (SIs) need to see records, statuses, ownership leases, and transport health at a glance without visual noise.
- **Explicit Custody & Security Visibility:** Unlike cloud apps where "everything is magically synced," Kosh users operate across air-gapped intranets, local Wi-Fi, Bluetooth Low Energy (BLE), and offline field tablets. The UX must make **who owns a record**, **where it lives**, and **how the device is connected** unmistakably clear.
- **Self-Modifying & Live-Editable:** Kosh is a self-hosting ERP. Any screen in the default ERP can be forked and edited in-place via a split-screen live editor. The UX must seamlessly transition between **Operational Mode** (using the ERP) and **Studio/Authoring Mode** (modifying the ERP).
- **Symmetrical Human + AI Collaboration:** Autonomous AI agents ("Silicon Employees") are not hidden in a floating chat bubble. They are first-class organizational actors with user avatars, ACL roles, Git branches, and Human-in-the-Loop (HITL) escalation queues.

### 1.3 What Kosh Is NOT (UX Anti-Patterns to Avoid)

- **No CRDT "Collaborative Google Docs" Cursors:** Kosh explicitly rejects Conflict-Free Replicated Data Types (CRDTs) and complex merge trees. Concurrency is solved via **Exclusive Single-Owner Write Leases**. If a record is leased (`downloaded`) by another worker, it is visually locked—never concurrently editable.
- **No Cloud-Only Assumptions:** Never design flows that assume permanent internet access, external CDNs, or public Certificate Authorities. Device onboarding happens via **Out-of-Band QR Code scanning**; rollbacks happen **offline via embedded Git**.
- **No Hidden Magic:** Every schema change, custom script, or UI override is a **Git commit**. The UX should embrace commit messages, version hashes, and instant revert buttons.

## PART 2: USER PERSONAS, ROLES & SYMMETRICAL IDENTITY (HUMANS & SILICON EMPLOYEES)

Figma designs must accommodate six distinct actor archetypes, all governed by Kosh's **Unified Access Control List (ACL)**:

### 2.1 Human Personas

1. **Organization Administrator (Org Admin):**
  - **Goal:** Manage tenant security, enroll edge devices via QR codes, configure allowed transport modes (P2P, BLE, Intranet, Cloud), manage human & AI agent ACLs, and trigger offline Git rollbacks if a script fails.
  - **Primary Screens:** Org Screen (2), Access Control (3), Audit/Git Rollback, Transport Settings.
2. **System Integrator (SI) / ERP Developer:**
  - **Goal:** Rapidly model business processes using Forms, Status Graphs, TypeScript/Wasm backend hooks, and custom React (TSX) dashboards.
  - **Primary Screens:** Edit Form (7), Status Graph (6), Form Hooks (8, 9), Org Scripts (12, 13), In-Place Live Editor.
3. **Central Dispatcher / Back-Office Operator:**
  - **Goal:** Monitor live operational pipelines (Kanban boards, Data Grids), approve multi-tier workflows, assign records to field workers, and resolve AI Agent HITL escalations.
  - **Primary Screens:** Form Dashboard (5), Record Screen (10), Status Change (11), HITL Escalation Studio.
4. **Field Edge Worker (Mobile/Tablet):**
  - **Goal:** Claim (`download`) assigned records, execute field work completely offline (e.g., port container inspection, cold-chain delivery), create offline `draft` records, and sync back when in range of a Primary Node or Sub-Primary.
  - **Primary Screens:** Mobile Form Dashboard (5), Mobile Record Screen (10), Mobile Status Change (11).
5. **Sub-Primary Field Supervisor (Recursive Edge Lead):**
  - **Goal:** Check out a batch of records from the HQ Primary, act as a local Primary Node for a team of 5–10 tethered/BLE field tablets in a dead zone, optionally spin up a scoped field screen, and roll up the sequenced operations to HQ.
  - **Primary Screens:** Sub-Primary Custody Dashboard, Local Peer List, Scoped SES Studio.

### 2.2 Autonomous Persona: "Silicon Employee" (AI Agent)

- **Identity Parity:** Every AI agent has a standard UUID, display name, badge (`[AGENT]`), and role in the Unified ACL.
- **Zero-Trust Bounds:** Agents cannot bypass permissions or touch unleased databases. They execute against pluggable LLMs (Cloud APIs in commercial Track A; local air-gapped Ollama/intranet LLMs in sovereign Track B).
- **Workflow:** Agents commit proposed code or data mutations to isolated Git branches (`agent-draft/task-[id]`). If they hit a compilation or business-rule error, they follow the **Tri-State Recovery Matrix** (Retry Once → Bounded Auto-Retry → Interactive HITL Split-Screen).

## PART 3: CORE ARCHITECTURAL PRIMITIVES THAT DICTATE UX

To design accurate interfaces, Figma must reflect the underlying engineering realities of Kosh:

### 3.1 Physical 1:1 Tenant Isolation (SQLite + Embedded Git)

- **1:1 SQLite Database (`rusqlite` + `sqlite-vec`):** Every organization is a single physical `.sqlite` file on disk. Switching organizations in Screen 1 (Org List) is a complete context switch to a different physical database and file descriptor.
- **1:1 Embedded Git Repository (`git2` crate):** Every organization has its own local `.git` repository managed natively by the Rust binary (zero external Git CLI or GitHub required). All Form schemas (`textproto`), UI screens (`.tsx`), and backend hooks (`.ts` / `.wasm`) are version-controlled files.
- **UX Implication:** Saving structural changes (forms, status graphs, scripts, UIs) is a **Git Commit** with an audit message, author attribution (Human or Agent), and cryptographic SHA hash, enabling 1-click offline rollbacks.

### 3.2 Textproto Metaschema (No Runtime `.proto` Compilation)

- The Rust control plane owns a fixed metaschema.
- Individual Form Definitions, Field Definitions, and Status Graphs are stored as human-readable **`textproto` instances** in Git.
- **UX Implication:** In Screen 7 (Edit Form), "Code Mode" displays clean, human-readable `textproto` (or structured schema representation) synchronized bidirectionally with the visual drag-and-drop canvas via an in-memory AST.

### 3.3 Unified Capacitor + React Web Shell & Hardened JS (SES)

- Kosh rejects React Native / Hermes in favor of a single **Capacitor + React Web** codebase. The exact same DOM runs on Desktop (Tauri/Browser) and Mobile (iOS/Android WebView).
- **Zero-Trust Rendering:** At boot, the shell runs `import 'ses'; lockdown();`. Every UI screen—including Kosh's own default 13 screens—evaluates inside a **Secure ECMAScript (SES) Compartment** with zero access to `window`, `document`, or raw `fetch`.
- **No Runtime `root` Bypass:** `root` is strictly a build-time write scope during development. In production, the default ERP UI runs with the exact same sandbox restrictions as third-party SI code.
- **UX Implication:** Because custom UI code can crash without taking down the host, every dynamic view is wrapped in a **React Error Boundary**. If a script fails during live editing, the UI degrades gracefully to an inline diagnostic card with a "Jump to Error Line" button rather than a white screen of death.

### 3.4 Dual Backend Sandboxes (`boa_engine` & `wasmtime`) & Atomic ACID Transactions

- **Standard Business Hooks (TypeScript):** Transpiled by Rust's `swc` crate and executed inside the pure-Rust `boa_engine` sandbox. Scripts only access the database via the `kosh.db` Host Bridge.
- **High-Performance Compute (Rust-to-Wasm):** Heavy workloads (cryptographic sealing, route matrices, batch telemetry) compile to `wasm32-wasi` and execute inside `wasmtime` linear-memory sandboxes.
- **Single-Transaction Atomicity:** Every multi-step hook or status transition runs inside one atomic SQLite ACID transaction. If `kosh.fail("Reason")` is triggered, the entire mutation rolls back cleanly.
- **UX Implication:** Status transitions and record saves must display clear, structured validation error banners returned directly from `kosh.fail()`, reassuring the user that **no partial data was written**.

## PART 4: THE 2D DISTRIBUTED OWNERSHIP MATRIX (CRITICAL UX CONCEPT)

This is the single most important conceptual model for Figma to visualize correctly. Kosh decouples **Business Status** (what is happening in the real world, e.g., *Draft Invoice*→*Approved*→*Paid*) from **Data State** (where the record physically resides and who holds the exclusive write lease).

### 4.1 The Four Immutable Data State Primitives

1. **`draft` (Local Origin):**
  - **Definition:** Created offline on an Edge/Worker node. Has **never** existed on a Primary Node.
  - **Permissions:** Editable only on the originating device.
  - **Permitted Transitions:** `draft` → `uploaded` (when synced to Primary) or `draft` → `discarded`.
  - **Strict Invariant:** There is **NO** `uploaded` → `draft` or `downloaded` → `draft` transition. Once a record reaches a Primary, it can never regress to `draft`.
2. **`uploaded` (Primary Authoritative):**
  - **Definition:** Committed to the Primary Node's SQLite database. Visible to central dispatchers and subject to global business hooks.
  - **Permissions:** Actionable by authorized users on the Primary (or available to be claimed by an Edge Worker).
  - **Permitted Transitions:** `uploaded` → `downloaded` (exclusive lease granted) or `uploaded` → `discarded`.
3. **`downloaded` (Exclusive Edge Lease):**
  - **Definition:** Claimed by a specific Edge Worker (or Sub-Primary). The Primary Node grants an **exclusive single-owner write lease** with a strict **Authorization TTL (Time-To-Live)**.
  - **Permissions:** Editable *only* by the lease-holding device. On the Primary Node and all other Worker Nodes, the record is **read-only / locked** with an indicator showing *who* holds the lease and *when* it expires.
  - **Offline Edits:** Unsynced edits made while `downloaded` are tracked via an append-only operation log and a **`sync_pending`** badge—never by reverting to `draft`.
  - **Permitted Transitions:** `downloaded` → `uploaded` (lease returned & ops committed) or `downloaded` → `discarded`.
4. **`discarded` (Synchronized Soft-Delete):**
  - **Definition:** Soft-deleted with a TTL. If marked `discarded` offline on a `downloaded` record, it syncs to the Primary's trash bin upon reconnection without merge conflicts.

### 4.2 Visual Language for the 2D Matrix in Figma

Every record row in a Data Grid, card in a Kanban board, and header in a Record Screen must display **two distinct visual indicators** side-by-side:

1. **Business Status Pill** (Solid/Tinted Pill, customizable per form's Status Graph, e.g., `In Transit`, `Pending Customs`, `Approved`).
2. **Data State Chip** (Fixed system iconography + semantic color):
  - `draft`: **Slate Grey (`#64748B`)** — Icon: `FileEdit` (Dashed border) — Tooltip: *"Local Draft (Not yet on Primary)"*
  - `uploaded`: **Amber / Indigo (`#4F46E5` or `#D97706`)** — Icon: `CloudCheck` / `Server` — Tooltip: *"Authoritative on Primary Node"*
  - `downloaded` (Owned by Me): **Emerald Green (`#10B981`)** — Icon: `LockOpen` / `Smartphone` + TTL Timer — Tooltip: *"Leased to this device (Offline Editable)"*
  - `downloaded` (Owned by Another): **Muted Amber (`#F59E0B`)** — Icon: `Lock` + Assignee Avatar — Tooltip: *"Locked: Leased by [User] until [TTL]"*
  - `sync_pending` (Modifier Dot): **Pulsing Cyan Dot (`#06B6D4`)** — Attached to `downloaded` chip when local op-log has unpushed mutations.
  - `discarded`: **Crimson Muted (`#EF4444`)** — Icon: `Trash2` + Strikethrough text.

## PART 5: NETWORK TOPOLOGY, MODULAR TRANSPORT & RECURSIVE SUB-PRIMARIES

### 5.1 Node Archetypes & The Dual-Role Invariant

The global shell must clearly indicate the current device's role for the active organization:

- **Primary Node:** Authoritative master (Cloud Pod, On-Premise Server, Desktop, or Mobile Squad Hub). Holds the master SQLite DB and `.git` repo.
- **Worker Node:** Edge terminal (Browser, Desktop, Mobile). Holds ephemeral local SQLite caches and streams binary Domain RPCs.
- **Replica Node:** Strictly bounded high-availability standby synced via **Mutating Domain Operation ACKs** (not WAL page shipping). Cannot become a Worker or accept direct client mutations.
- **Dual-Role Invariant:** A device can be a **Primary Node** for Org A while simultaneously acting as a **Worker Node** for Org B. The Org Switcher (Screen 1) must display the device's role badge per organization.

### 5.2 The 4 Privacy-Ordered Transport Modes

Kosh's `KoshTransportDriver` automatically selects the highest-privacy available transport mode configured by the Org Admin (at least 1 required):

1. **Mode 1: Local P2P Subnet / Tethering (Highest Privacy)** — mDNS (`_kosh._tcp.local.`) / Directed UDP broadcast. Direct local socket.
2. **Mode 2: Application-Level BLE (Zero-IP)** — Raw binary L2CAP Connection-Oriented Channels (CoC) for dead zones (mines, ship holds, shielded warehouses).
3. **Mode 3: Local Intranet Tunnel Relay** — Corporate LAN multiplexer.
4. **Mode 4: Public Cloud Blind Relay (Broadest Reach)** — End-to-end encrypted (`Noise_IK_25519_ChaChaPoly_BLAKE2s`) relay where the cloud cannot read payloads.

**UX Requirement:** The Global Top Bar includes a compact **Transport Status Pill** showing the active mode icon (Wi-Fi P2P, Bluetooth BLE, Intranet, Cloud Relay, or Offline), latency, and encryption lock. Clicking it opens a popover showing peer discovery status and manual sync triggers.

### 5.3 Recursive Sub-Primaries & Failure States

When a Worker downloads a batch of records with delegation rights, it can act as a **Sub-Primary** for downstream Tier-k workers over Mode 1 (Wi-Fi/Tether) or Mode 2 (BLE):

- **Custody Stack:** Nested sub-statuses execute locally; global Org Primary hooks execute when rolled up to Depth 0.
- **Failure UX States:**
  - **`sync_rejected`:** If Depth 0's global hook rejects a rolled-up mutation, the record enters a highlighted `sync_rejected` state with a structured trace so the operator can fix and resubmit.
  - **Quarantined Draft Archive:** If a master lease expires or is revoked while a Sub-Primary is offline, local work is never silently deleted—it moves to a **Quarantined Draft Archive** banner where the user can inspect or re-submit as fresh `draft` records.

## PART 6: DESIGN SYSTEM FOUNDATION (`KoshUI` & `KoshCharts`)

Because all Kosh screens (both default and custom) are built using the injected `koshEndowments` standard library, Figma's component library should map 1:1 to `KoshUI`.

### 6.1 Color Tokens (Light & Dark Mode)

Kosh defaults to a crisp **Neutral Slate / Zinc** palette to ensure data density remains readable, reserving saturated hues strictly for **Status**, **Data State**, **Security**, and **Agentic** signals.

| Token Name | Light Mode Hex | Dark Mode Hex | Usage |
| --- | --- | --- | --- |
| `bg-canvas` | `#F8FAFC` | `#09090B` | Main application background |
| `bg-surface` | `#FFFFFF` | `#18181B` | Cards, modals, DataGrid rows, sidebars |
| `bg-subtle` | `#F1F5F9` | `#27272A` | Table headers, secondary panels, code gutters |
| `border-default` | `#E2E8F0` | `#27272A` | 1px hairline structural dividers |
| `border-strong` | `#CBD5E1` | `#3F3F46` | Input borders, active focus rings |
| `text-primary` | `#0F172A` | `#F8FAFC` | Headings, primary cell values |
| `text-secondary` | `#475569` | `#A1A1AA` | Metadata, field labels, timestamps |
| `accent-brand` | `#2563EB` | `#3B82F6` | Primary CTAs, active nav items |
| `accent-agent` | `#7C3AED` | `#8B5CF6` | Silicon Employee badges, AI HITL highlights |
| `state-draft` | `#64748B` | `#94A3B8` | Local draft records |
| `state-uploaded` | `#4F46E5` | `#6366F1` | Primary authoritative records |
| `state-downloaded` | `#059669` | `#10B981` | Exclusively leased (local editable) records |
| `state-locked` | `#D97706` | `#F59E0B` | Leased by another node / TTL warning |
| `state-discarded` | `#DC2626` | `#EF4444` | Soft-deleted / Rollback / Error |

### 6.2 Typography

- **UI Sans:** `Inter` (Clean, legible at 12px–14px for dense enterprise tables).
- **Code / Data Mono:** `JetBrains Mono` (Used for Git SHA hashes, Record UUIDs, `textproto` schemas, Monaco Editor, SQLite/RPC logs, and numeric ledger columns with `tabular-nums`).

### 6.3 Core `KoshUI` Component Inventory (For Figma Library)

1. **`<DataGrid>`:** Virtualized enterprise table with pinned columns, inline Business Status + Data State chips, bulk lease/claim checkboxes, column visibility toggles, and compact/comfortable density modes.
2. **`<KanbanBoard>`:** Columns mapped directly to a Form's Status Graph nodes. Cards show record title, key fields, Data State chip, and assignee (Human or Agent). Dragging a card between columns triggers Screen 11 (Status Change) if hooks or required fields exist.
3. **`<SplitView>`:** Resizable dual-pane layout used for Live UI Editing (Left: Live SES Preview; Right: Monaco Editor) and HITL Agent Escalation.
4. **`<MonacoEditor>`:** Embedded code editor chrome with file tab bar, TypeScript/`textproto` syntax highlighting, inline `swc` AST lint squiggles, and a bottom diagnostic drawer.
5. **`<StatusBadge>` & `<StateChip>`:** The paired 2D Matrix indicators.
6. **`<TransportPill>`:** Compact status indicator for Mode 1 (P2P), Mode 2 (BLE), Mode 3 (LAN), Mode 4 (Cloud), or Offline.
7. **`<TTLCountdown>`:** Visual progress bar or pill showing remaining Authorization Lease time (turns Amber at <15%, Red pulsing at <5%).
8. **`<CommitModal>`:** Intercepts structural saves (Forms, Graphs, Scripts) to capture a Git commit message and display a summary diff before committing via `git2`.
9. **`<ErrorBoundaryCard>`:** Graceful fallback card rendered when a dynamic SES compartment throws a runtime error, showing stack trace, offending line, and "Open in Editor" / "Rollback Git Commit" actions.

## PART 7: GLOBAL APPLICATION SHELL & NAVIGATION ARCHITECTURE

### 7.1 Desktop / Web / Tauri Layout (1440px+ Grid)

- **Top Global Bar (Height: 48px, Fixed):**
  - **Left:** Kosh Logo + **Org Switcher Dropdown** (displays active Org Name + Node Role Badge: `PRIMARY`, `WORKER`, `SUB-PRIMARY`, or `REPLICA`).
  - **Center:** Global Command Palette trigger (`Cmd/Ctrl + K` — search records, forms, scripts, or Git commits).
  - **Right:**
    - **Transport Status Pill** (e.g., `● P2P LAN · 4ms` or `● BLE CoC`).
    - **Sync Queue Indicator** (e.g., `↑ 3 pending ops` with click-to-inspect popover).
    - **Agent Activity Bell** (shows active Silicon Employees and any paused HITL escalations with a violet badge).
    - **"Edit View" Toggle Button** (for Admins/SIs: forks/opens the current screen in the In-Place Live Editor).
    - **User / Device Profile Avatar** (with Authorization TTL countdown ring).
- **Left Navigation Rail (Width: 240px, Collapsible to 64px):**
  - **Operations Section:** Installed Modules (expandable tree showing each Module's Forms).
  - **Automation & AI Section:** Org Scripts, Active Agents ("Silicon Employees"), HITL Escalation Queue.
  - **Governance Section:** Access Control (ACL), Node & Transport Topology, Embedded Git History & Rollbacks.
- **Main Workspace Canvas:** Fluid container rendering the active SES-sandboxed screen.

### 7.2 Mobile / Capacitor Edge Layout (390px Viewport)

- **Top Compact Header (Height: 52px):** Active Org Name, Transport Mode Icon, Sync Pending Badge, Offline Banner (if disconnected).
- **Bottom Tab Bar (Height: 60px, 4 Tabs):**
  1. **Assigned / Leased** (Records currently `downloaded` to this device).
  2. **Modules** (Browse forms & create offline `draft` records).
  3. **Sync & Peers** (Manual sync trigger, nearby P2P/BLE peers, Sub-Primary toggle).
  4. **Profile & TTL** (Device identity, QR enrollment, Authorization TTL status).
- **Note:** Heavy authoring screens (Monaco Editor, Status Graph Canvas, Visual Form Builder) are desktop-primary and show a clean read-only or "Best edited on Desktop" notice on narrow mobile viewports, except for emergency mobile rollbacks.

## PART 8: EXHAUSTIVE SCREEN-BY-SCREEN UX SPECIFICATION (ALL 13 CORE SCREENS)

Kosh's default ERP consists of **13 authoritative screens**. Screens 1 and 13 form the hardcoded Phase 1 Genesis shell; all remaining 11 screens are dynamically authored and rendered inside SES compartments.

### Screen 1: Org List Screen (Genesis Entry Point)

- **Purpose:** Global tenant selector. Remember: each Org is a physically isolated SQLite file + Git repo.
- **Layout:** Centered card grid (Desktop) or vertical list (Mobile) with a top action bar.
- **Key Elements:**
  - **Org Cards:** Org Name, Org ID hash, **Device Role Badge** (`PRIMARY`, `WORKER`, `SUB-PRIMARY`, `REPLICA`), Active Transport Mode icon, Last Sync timestamp, Pending Ops count, and Storage footprint (e.g., `14.2 MB SQLite · 128 Git commits`).
  - **Primary Actions:**
    - `+ Create New Organization` (Initializes a new 1:1 SQLite + `.git` repo locally, with optional **Generative AI Onboarding** prompt to scaffold modules/forms from natural language).
    - `Scan QR to Enroll` (Opens camera for Out-of-Band Device Enrollment into an existing Org Primary).

### Screen 2: Org Overview Screen

- **Purpose:** High-level dashboard of the active organization's installed modules, node health, and storage/Git status.
- **Layout:** Top KPI strip + 2-column grid (Installed Modules on left; Node & System Health on right).
- **Key Elements:**
  - **KPI Strip:** Total Records, Active Leased Records (`downloaded`), Active Silicon Employees, Latest Git Commit SHA.
  - **Module Cards Grid:** Each card shows Module Name, Icon, Form count, and quick-jump links to its primary forms. `+ New Module` button for Admins/SIs.
  - **Node & Transport Health Card:** Displays active transport modes in privacy-priority order, connected Worker/Replica peers, and a quick button to **Embedded Git History / Instant Rollback**.

### Screen 3: Org Access Control Management Screen (Unified ACL)

- **Purpose:** Manage permissions symmetrically for **Human Users**, **Bot Users**, and **AI Agents ("Silicon Employees")**.
- **Layout:** Tabbed workspace (`Actors`, `Roles & Policies`, `Enrolled Devices & TTLs`).
- **Key Elements:**
  - **Actors Table:** Avatar + Name, Type Badge (`Human`, `Silicon Employee`, `Bot`), Assigned Roles, Active Devices, Status (`Active`, `TTL Expiring`, `Revoked`).
  - **Agent-Specific Controls:** When inspecting a Silicon Employee, shows their **Pluggable LLM Route** (e.g., `Local Intranet Ollama` vs `Cloud API`), **Scoped Bypass Tokens** (e.g., allowed to auto-merge UI drafts, prohibited from ledger hooks), and **Responsible Human Officer** delegation chain.
  - **Role Matrix:** Granular CRUD + Row-Level Security (RLS) + Lease/Sub-Primary delegation toggles per Module and Form.
  - **Device Enrollment Panel:** Generate time-limited Out-of-Band **Enrollment QR Codes** and configure default **Fail-Closed Authorization TTLs** (e.g., 24h, 7d).

### Screen 4: Module Screen

- **Purpose:** Lists all Forms belonging to a specific business module (e.g., *Freight Logistics*, *Procurement*, *HCM*).
- **Layout:** Header with Module metadata + Grid/List of Form Cards.
- **Key Elements:**
  - **Form Cards:** Form Name, `textproto` schema version/epoch, Record count breakdown by Data State (`12 draft · 140 uploaded · 18 downloaded`), and quick actions: `Open Dashboard`, `Edit Form (Screen 7)`, `Status Graph (Screen 6)`, `Hooks (Screen 8)`.
  - **Primary CTA:** `+ Create Form` (Blank or AI-Generated).

### Screen 5: Form Dashboard

- **Purpose:** The primary daily operational workspace for end-users and dispatchers.
- **Layout:** Top Filter & View Switcher Bar + Main Content Area (DataGrid or Kanban).
- **Key Elements:**
  - **View Switcher:** `Table (DataGrid)` | `Kanban (Status Graph)` | `Split Detail`.
  - **2D Filter Bar:**
    - Filter by **Business Status** (multi-select pills from the Form's Status Graph).
    - Filter by **Data State** (`All`, `draft`, `uploaded`, `downloaded (Mine)`, `downloaded (Others)`, `sync_pending`, `discarded`).
    - Full-text & semantic search (`sqlite-vec` local vector search).
  - **Bulk Actions Bar (appears on selection):** `Claim / Download Lease`, `Upload Synced Ops`, `Change Status`, `Discard`.
  - **Primary CTA:** `+ New Record` (Creates a `draft` if offline/Worker, or `uploaded` if on Primary).

### Screen 6: Status Graph Management Screen

- **Purpose:** Visual editor for the directed graph of Business Statuses governing a Form's state machine.
- **Layout:** Infinite dot-grid node-graph canvas (Left/Center) + Inspector Sidebar (Right).
- **Key Elements:**
  - **Status Nodes:** Rounded cards showing Status Label, Color indicator, Initial/Terminal flags, and count of attached hooks.
  - **Directed Transition Edges:** Curved arrows connecting Status A → Status B. Clicking an edge opens the **Transition Inspector**:
    - Transition Name (e.g., *"Approve for Dispatch"*).
    - Allowed Roles (Human & Agent ACLs).
    - Required Fields before transition.
    - Attached `before_status_change` / `after_status_change` Boa/Wasm hooks.
    - Allowed Data States (e.g., *"Can execute offline while `downloaded`"* vs *"Primary-only"*).
  - **Commit Bar:** `Publish Graph` button triggers `<CommitModal>` to write the updated `textproto` to Git.

### Screen 7: Edit Form Screen (Bidirectional Visual + Code Mode)

- **Purpose:** The core metadata builder for Form schemas and fields.
- **Layout:** 3-Pane Studio (Desktop):
  - **Left Pane (Field Palette):** Draggable rich field types (`String`, `Number`, `Currency`, `Date/Time`, `Relation/Foreign Key`, `GeoJSON`, `File/Attachment`, `JSON/Metadata`, `Computed`).
  - **Center Pane (Toggleable: Visual Canvas | Split | `textproto` Code Mode):**
    - *Visual Canvas:* Drag-and-drop form layout preview showing field labels, required asterisks, and validation badges.
    - *Code Mode:* Embedded `<MonacoEditor>` displaying the raw `textproto` AST. Edits in either pane update the shared in-memory AST instantaneously.
  - **Right Pane (Field Properties Inspector):** `field_id`, `label`, `is_required`, `is_unique`, `validation_regex`, Relation target form, and **Read-Only Reference Snapshot** toggle (for offline Sub-Primary lookups).
- **Save Flow:** Clicking `Commit Schema` opens `<CommitModal>`, shows the deterministic SQLite `ALTER TABLE` diff preview, and commits to the embedded `.git` repo.

### Screen 8: Form Hooks Scripts Screen

- **Purpose:** Registry of all lifecycle triggers bound to a specific Form.
- **Layout:** Categorized list grouped by lifecycle event.
- **Lifecycle Categories:**
  - `on_record_insert` / `before_record_update` / `after_record_commit`
  - `before_status_change` / `after_status_change`
  - `on_lease_download` / `on_lease_upload`
- **Key Elements per Hook Row:** Hook Name, Runtime Badge (`Boa TS` vs `Wasmtime Rust`), Scope Badge (`Global Primary` vs `Local-Pure Offline`), Execution Order, Last Modified Git SHA, Active Toggle, and `Edit Code` button (opens Screen 9).

### Screen 9: Form Hooks Script Code Editor

- **Purpose:** Dedicated IDE for authoring and testing backend business logic inside the `boa_engine` / `wasmtime` sandbox.
- **Layout:** Split-screen IDE:
  - **Left/Main Pane:** `<MonacoEditor>` pre-loaded with strict `global.d.ts` autocomplete for `kosh.db.query`, `kosh.db.mutate`, `kosh.fail`, and the Form's exact typed fields.
  - **Right Pane (Sandbox Test Bench):**
    - Mock payload JSON editor to dry-run the hook inside a throwaway rolled-back SQLite transaction.
    - Real-time `swc` AST Linter & TypeScript compiler output.
    - Execution telemetry (Execution time in `ms`, Transaction status: `WOULD COMMIT` or `ROLLED BACK via kosh.fail()`).
- **Header Actions:** `Test in Sandbox`, `Commit to Git`, `View Git Diff / Rollback`.

### Screen 10: Record Screen

- **Purpose:** Detailed inspection and editing view for a single record.
- **Layout:** Sticky Record Header + 2-Column Body (Form Fields on Left; Activity, Custody & Audit Trail on Right).
- **Key Elements:**
  - **Sticky Header:** Record ID (Mono), **Business Status Pill**, **Data State Chip**, **Lease Ownership Banner**:
    - If `uploaded`: Shows `Claim / Download for Offline Edit` button.
    - If `downloaded` (Owned by Me): Shows Emerald banner with **TTL Countdown** and `Upload & Release Lease` button.
    - If `downloaded` (Owned by Another): Shows Amber locked banner (*"Locked by Ravi K. until 18:00 IST"*) and all form inputs are disabled (`read-only`).
    - If `sync_rejected`: Shows Crimson banner with the exact `kosh.fail()` trace from Depth 0 Primary.
  - **Form Body:** Dynamically rendered fields from the Form's `textproto` schema.
  - **Right Sidebar (Tabs):**
    - `Timeline & Audit`: Co-signed Ed25519 mutation log showing Human and Agent actions.
    - `Related Records`: Linked child/parent forms.
    - `Raw Op-Log`: Inspect pending offline operations if `sync_pending`.
  - **Primary CTA:** `Change Status` (opens Screen 11) and `Save Changes`.

### Screen 11: Record Status Change Screen

- **Purpose:** Dedicated modal or full-screen transition gate for safely mutating a record's Business Status inside an atomic ACID transaction.
- **Layout:** Focused stepped dialog / drawer.
- **Key Elements:**
  - **Transition Visualizer:** `[Current Status]` ⟶ `[Target Status Selector]` (only displays permitted outgoing edges from the Form's Status Graph).
  - **Transition Requirements:** Dynamically renders any fields required specifically for this transition (e.g., *Customs Seal Number* or *Rejection Reason*).
  - **Hook Preview:** Lists which `before_status_change` hooks will execute.
  - **Atomic Error Feedback:** If a backend hook calls `kosh.fail("Insufficient inventory in Lot #42")`, displays a prominent inline alert explaining the exact rule violation and confirming the database transaction was **atomically rolled back**.

### Screen 12: Org Scripts Screen

- **Purpose:** Organization-wide repository for scripts not tied to a single form's lifecycle.
- **Layout:** Filterable table with tabs: `Ad-Hoc Scripts`, `Cron / Scheduled Jobs`, `Webhooks & Bots (e.g., Telegram)`, `Custom UI Modules (.tsx)`.
- **Key Elements:** Script Name, Trigger Type, Runtime (`Boa TS`, `Wasmtime`, `SES TSX`), Last Run Status, Schedule/Endpoint URL, `Run Now` button (for Ad-Hoc), and `Open in Editor` (opens Screen 13).

### Screen 13: Org Script Code Editor (Genesis In-Place Studio)

- **Purpose:** Global code editor for org-level backend scripts AND custom frontend UI overrides (`.tsx`).
- **Layout:** Full `<SplitView>` Studio:
  - **Left Pane (When editing `.tsx` UI):** Live SES-sandboxed React preview rendering on keystroke inside a throwaway compartment wrapped in `<ErrorBoundaryCard>`.
  - **Right Pane:** `<MonacoEditor>` with full `@kosh/ui` (`KoshUI`, `KoshCharts`, `kosh.db`, `kosh.network`) TypeScript definitions.
  - **Bottom Drawer:** `swc` Compiler Console, Hijacked `console.log` stream, and Git Branch/Commit selector.
- **Key Actions:** `Fork Default Screen`, `Commit & Publish`, `Revert to Default`.

## PART 9: SPECIALIZED UX FLOWS & INTERACTION PATTERNS

### 9.1 The In-Place Live Editing Loop

Any Admin or SI can click **"Edit View"** in the top global bar on *any* screen:

1. The current screen smoothly slides into the left pane of a `<SplitView>`.
2. The right pane opens `<MonacoEditor>` loaded with that screen's `.tsx` source from the embedded Git repo.
3. As the user types, debounced code is sent to Rust `swc`, compiled, and evaluated in a throwaway SES Compartment.
4. If an infinite loop or syntax error occurs, only the left preview pane displays `<ErrorBoundaryCard>`, highlighting the exact line in Monaco without crashing the app shell.

### 9.2 Agentic Tri-State HITL Recovery Flow

When a Silicon Employee fails an AST lint or runtime hook check:

1. **State 1 (Retry Once) & State 2 (Bounded Auto-Retry):** Shown as a subtle status pill in the Agent Activity Bell (`Agent-04 retrying 2/3...`).
2. **State 3 (Interactive HITL Escalation):** When `MAX_RETRIES` is exceeded, execution pauses and fires a notification. Clicking it opens the **HITL Studio**:
  - **Left Pane:** Live UI preview or failed data payload + Natural Language Steering Prompt input (*"Use the `Customs_Clearance_No` field instead of `BoL_ID`"*).
  - **Right Pane:** `<MonacoEditor>` showing the agent's isolated Git branch (`agent-draft/task-[id]`) diff and exact `swc`/`boa_engine` traceback.
  - **Actions:** `Send Guidance to Agent` (triggers next draft commit) | `Edit Manually & Merge` | `Reject & Discard Branch`.

### 9.3 Out-of-Band QR Enrollment & Fail-Closed TTL Expiry

- **Enrollment:** Admin opens Screen 3 → clicks `Enroll Device` → displays a local QR code containing the Primary's Ed25519 public key, Org Hash, and local transport endpoints. Worker scans QR on Screen 1 → Noise_IK handshake completes with zero internet.
- **TTL Expiry Warning:** When a Worker's Authorization TTL drops below 15%, a persistent amber banner appears: *"Device authorization expires in 2h 14m. Sync with Primary Node to renew."* If it hits `00:00`, the device fails closed—locking access to sensitive org data until re-authorized.

## PART 10: REFERENCE DOMAIN UX BLUEPRINTS FOR FIGMA PROTOTYPING

To make the Figma prototype feel real and concrete, populate the 13 screens using these three verified Kosh domain blueprints:

### 10.1 Blueprint A: Cold-Chain Freight Management (Primary Demo)

- **Org:** *Vanguard Pharma Logistics (Zydus Cold-Chain Tenant)* — `PRIMARY` on Cloud/HQ, `WORKER` on Port Tablets & Truck Cabs.
- **Forms:** `ColdChain_Ocean_BoL` (Container ID, CDSCO Clearance, Target Temp, ICEGATE Seal) and `Pharma_Linehaul_Trip` (e-Way Bill, Reefer Telemetry Hash, Driver ID).
- **Custom Dashboard (Built via `KoshUI`):** **Dispatch Control Tower** showing live fleet Kanban + Map, color-coded by the 2D Matrix (Grey `draft` fuel expenses, Indigo `uploaded` pending customs, Emerald `downloaded` active transit).

### 10.2 Blueprint B: Public Sector / Regulated Enterprise ERP

- **Org:** *State Energy Corp (Air-Gapped Intranet)* — `PRIMARY` on On-Premise Host Node, Local Ollama LLM.
- **Modules:** Financial Management (GL, AP/AR), Procurement (Tender Management), HCM (APAR Appraisals).
- **Key Visual:** Strict multi-tier Status Graph approval pipeline with 1-click Offline Git Rollback and cryptographic audit trail.

### 10.3 Blueprint C: Telegram CRM Shared Inbox

- **Org:** *Mid-Market Distribution CRM*
- **Key Visual:** Custom split-screen React inbox built in Screen 13, ingesting Telegram Bot webhooks via Org Scripts (Screen 12) and mapping leads directly into a Sales Pipeline Kanban (Screen 5).

## PART 11: FIGMA HANDOFF GUIDELINES, COMPONENT ARCHITECTURE & AUTO-LAYOUT RULES

To ensure Figma generates a clean, developer-ready design system that maps directly to Kosh's Capacitor + React Web (`KoshUI`) codebase:

1. **Page Organization in Figma:**
  - `01 · Design Tokens & KoshUI` (Colors, Typography, 2D Matrix Badges, Transport Pills, DataGrid, Monaco Chrome).
  - `02 · Global Shell (Desktop & Mobile)` (Top Bar, Collapsible Sidebar, Bottom Mobile Tabs, Modals).
  - `03 · Genesis & Admin (Screens 1–4)` (Org List, Org Overview, Unified ACL, Module List).
  - `04 · Schema & Logic Studio (Screens 6–9, 12–13)` (Status Graph, Bidirectional Form Builder, Hooks & Live Split-Screen IDE).
  - `05 · Operational Runtime (Screens 5, 10, 11)` (Form Dashboard, Record Detail, Atomic Status Change).
  - `06 · Edge, AI HITL & Domain Prototypes` (Mobile Offline Lease Flow, Agent HITL Studio, Freight Control Tower).
2. **Strict Auto-Layout & Variants:**
  - Every `KoshUI` component must use Figma Auto-Layout (`Fill container` / `Hug contents`) to mirror CSS Flexbox/Grid in React Web.
  - Create explicit Component Properties for `DataState` (`draft`, `uploaded`, `downloaded_mine`, `downloaded_other`, `discarded`), `SyncPending` (boolean), and `ActorType` (`human`, `agent`, `bot`).
3. **Responsive Breakpoints:**
  - **Desktop Primary:** `1440px` (Studio, Admin, Dispatch Control Tower).
  - **Tablet / Sub-Primary:** `1024px` (Field Supervisor Hub).
  - **Mobile Edge (Capacitor):** `390px` (Field Worker Offline Execution).
