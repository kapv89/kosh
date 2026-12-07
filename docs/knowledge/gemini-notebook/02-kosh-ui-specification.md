# Kosh UI Specification

- **Notebook:** Kosh (Chat #2)
- **Date:** Dec 7, 2026
- **URL:** https://gemini.google.com/app/0775554390804391
- **Turns:** 1 user / 1 model
- **Canvas Docs:** 1

---

## User

Prepare a detailed markdown document to provide to Stitch to create the UI for Kosh. Be as detailed as possible

---

## Gemini

I will now generate a comprehensive, screen-by-screen UI/UX design specification document tailored for Stitch, covering Kosh's design system, global shell, 2D Status-State visual language, and all 13 core screens.

I have created `kosh_stitch_ui_spec.md` with the complete visual design system, 2D Status-State color semantics, global app shell, and detailed specifications for all 13 Kosh screens.

Would you like me to also break this down into shorter, copy-pasteable individual prompts for Stitch (one per screen) so you can generate them sequentially without hitting prompt length limits?

---

### Canvas: Project Kosh — Comprehensive UI/UX Design Specification (for Stitch)

# Project Kosh — Comprehensive UI/UX Design Specification (for Stitch)

## 1. Product Overview & Context

**Kosh** is a sovereign, zero-trust, metadata-driven, agent-native Enterprise Resource Planning (ERP) and CRM platform. Unlike traditional cloud SaaS tools, Kosh operates on a **100% Rust control plane** with **physical 1:1 SQLite database and 1:1 embedded Git repository isolation per organization**.

Kosh is designed to be used across two primary environments using a single unified responsive web shell (Desktop Browser/Tauri & Mobile/Tablet Capacitor WebView):

1. **Back-Office / Admin / System Integrator (Desktop):** High-density data grids, visual form builders, directed status-graph editors, split-screen live code editors, and Git-backed audit/rollback controls.
2. **Field / Edge Operations (Tablet & Mobile):** Offline-first record creation, exclusive record leasing ("Claim / Download"), status transitions, and peer-to-peer / BLE sync indicators.

### Core Domain Concepts That Must Be Visible in the UI

- **The 2D Distributed Ownership Matrix (Business Status vs. Data State):**
  - **Business Status:** Where a record is in a business workflow (e.g., `Customs Cleared`, `In Transit`, `Approved`). Modeled as a directed graph per form.
  - **Data State:** Where the record physically lives and who owns the write lease:
    - `draft` — Created locally offline; has never existed on the Primary Node.
    - `uploaded` — Committed to the authoritative Primary Node (multi-user viewable/actionable).
    - `downloaded` — Exclusively leased to the current Edge/Worker device for offline editing (locked on Primary). Includes an optional `sync_pending` indicator for unsynced local edits.
    - `discarded` — Soft-deleted with a Time-To-Live (TTL) countdown.
- **Agent-Native Operations ("Silicon Employees"):** Autonomous AI agents are first-class users alongside humans in the Access Control List (ACL). They propose changes via isolated Git draft branches and escalate to humans via an **Interactive Human-in-the-Loop (HITL) Split-Screen Studio**.
- **Node Roles & Multi-Mode Transport:** Every device acts as a `Primary`, `Worker`, or `Replica` node for a given organization, syncing over Local P2P (mDNS/Wi-Fi), Application-Level BLE, Local Tunnel, or Public Cloud Tunnel.
- **Git-Backed Configuration:** All schemas (`textproto`), custom UIs (`.tsx`), and backend hooks (`.ts` / `.wasm`) are version-controlled in the org's embedded `.git` repo. Saving structural changes triggers a Git commit with a commit message.

## 2. Visual Identity & Design System

### Aesthetic Direction

**"Sovereign Industrial Precision"** — Clean, utilitarian, high-trust enterprise aesthetic inspired by Linear, Retool, and modern developer/mission-control consoles. Zero visual clutter, crisp 1px borders, high information density without feeling cramped, and unmistakable visual distinction between *operational data*, *network/sync state*, and *code/schema configuration*.

### Color Palette (Light Mode Default + Dark Mode Support)

- **Surfaces (Light Mode):**
  - App Canvas / Background: `#F8FAFC` (Cool Slate 50)
  - Card / Panel Surface: `#FFFFFF` (Pure White)
  - Subtle Secondary Surface / Table Header: `#F1F5F9` (Slate 100)
  - Borders & Dividers: `#E2E8F0` (Slate 200)
  - Code Editor Surface (Always Dark): `#0F172A` (Slate 900)
- **Brand & Interactive Accents:**
  - Primary Action (Sovereign Indigo): `#4F46E5` (Hover: `#4338CA`)
  - Secondary / Neutral Action: `#334155` (Slate 700)
  - Destructive / Rollback / Error: `#DC2626` (Red 600)
- **2D Data State Semantic Colors (Strictly Consistent Across All Screens):**
  - `draft`: Neutral Slate (`#64748B` text, `#F1F5F9` bg, dashed border)
  - `uploaded`: Cobalt Blue (`#2563EB` text, `#EFF6FF` bg, solid border)
  - `downloaded` (Leased to Me): Emerald Green (`#059669` text, `#ECFDF5` bg, lock icon)
  - `sync_pending` (Unsynced Edits): Amber (`#D97706` text, `#FFFBEB` bg, dot pulse)
  - `discarded`: Muted Crimson (`#991B1B` text, `#FEF2F2` bg, strikethrough text)
- **Actor Identity Badges:**
  - Human User: Slate/Blue avatar with initials.
  - Silicon Employee (AI Agent): Violet/Purple accent (`#7C3AED` text, `#F5F3FF` bg) with a subtle circuit/sparkle icon.

### Typography

- **UI & Headings:** `Inter` or `Geist Sans` (Crisp geometric sans-serif).
  - Page Title: `20px` SemiBold (`-0.02em` tracking)
  - Section Header: `14px` SemiBold
  - Body / Table Cell: `13px` Regular (`#0F172A`)
  - Secondary / Metadata: `12px` Medium (`#64748B`)
- **Technical / Monospace:** `JetBrains Mono` (Used for Record IDs, Git commit hashes like `a9f3c21`, `textproto` schemas, TypeScript code, TTL countdowns, and node public keys).

### Elevation, Radius & Iconography

- **Border Radius:** `6px` for buttons, inputs, and badges; `8px` for cards and modals; `4px` for dense table tags.
- **Elevation:** Flat 1px borders (`#E2E8F0`) for primary layout panels; subtle soft shadows (`0 4px 12px rgba(15, 23, 42, 0.08)`) only for dropdowns, popovers, and modals.
- **Icons:** `Lucide` icon set (`16px` stroke-width `1.75` for UI, `14px` for inline badges).

## 3. Global Application Shell & Navigation

All screens (except Screen 1: Org List) share a persistent, responsive **Kosh App Shell**:

1. **Top Utility Bar (`48px` height, sticky):**
  - **Left:** Org Switcher dropdown (shows active Org Name + Node Role pill: `PRIMARY`, `WORKER`, or `REPLICA`) + Breadcrumb trail (e.g., `Org / Freight Ops / Ocean BoL Manifest / Record #BOL-9940`).
  - **Center:** Global Command Palette trigger (`Cmd+K` — "Search records, forms, scripts, or Git commits...").
  - **Right:**
    - **Transport & Sync Status Pill:** Interactive popover showing active transport mode (e.g., `Local P2P • 12ms`, `BLE Connected`, `Public Tunnel`, or `Offline Mode`), pending op-log count, and Authorization TTL remaining.
    - **Git Repo Status Pill:** Monospace pill showing current branch & short hash (e.g., `main @ 8f4a21c`). Clicking opens a quick commit/rollback drawer.
    - **HITL / Agent Notifications Bell:** Badge count for AI Agent escalations requiring human review.
    - **User Profile Avatar:** Displays logged-in user and device Ed25519 fingerprint.
2. **Left Navigation Sidebar (`240px` collapsible to `60px` icon rail):**
  - **Workspace Section:**
    - Overview (Org Screen)
    - Modules & Forms (expandable tree of Modules → Forms)
  - **Automation & Logic Section:**
    - Org Scripts (Cron / Ad-hoc / Triggers)
    - AI Agents & HITL Queue
  - **Governance Section:**
    - Access Control (Unified ACL)
    - Transport & Nodes
    - Git History & Rollbacks

## 4. Detailed Screen-by-Screen Specifications (The 13 Core Screens)

### Screen 1: Org List Screen

- **Purpose:** Global entry point to select an active organization context, inspect device roles across orgs, and enroll in or create new organizations.
- **Layout:** Centered container (`max-width: 1120px`) with a clean header bar (Kosh logo, Device Identity pill, `+ Create Org` primary button, `Scan QR to Enroll` secondary button).
- **Key Components:**
  - **Search & Filter Bar:** Filter by Node Role (`All`, `Primary`, `Worker`, `Replica`).
  - **Organization Cards Grid (3 columns on desktop, 1 on mobile):** Each card represents a physically isolated 1:1 SQLite + Git tenant:
    - Org Name & Short ID (e.g., *Gujarat Cold-Chain Logistics* — `org_gccl_01`).
    - **Node Role Badge:** `PRIMARY NODE` (Indigo), `WORKER NODE` (Emerald), or `REPLICA (STANDBY)` (Slate).
    - **Storage & VCS Metadata:** SQLite file size (`42.8 MB`), Git HEAD (`main @ 4d1e9a`), Schema Epoch (`v14`).
    - **Sync & Transport Indicator:** e.g., `Synced 2m ago via Local P2P` or `3 unsynced ops (Offline)`.
    - **Auth TTL Bar:** Subtle progress indicator if running as a Worker with an expiring authorization TTL.
  - **Out-of-Band QR Enrollment Modal:** Triggered by "Scan QR to Enroll"—displays camera scanner frame or manual Ed25519 key paste field for air-gapped onboarding without public CAs.

### Screen 2: Org Screen (Organization Overview)

- **Purpose:** Central hub for an active organization displaying installed business modules, node health, transport configuration, and quick administrative actions.
- **Layout:** Standard App Shell with a 2-column asymmetric dashboard (Main content 70% left, System/Node Health panel 30% right).
- **Key Components:**
  - **Top KPI Strip (4 compact metric cards):** Active Modules (`6`), Total Forms (`24`), Active Leased Records (`18`), Active Silicon Employees (`4`).
  - **Installed Modules Grid (Left Column):**
    - Header with `+ New Module` button.
    - Cards for each module (e.g., *Freight & Logistics*, *Financial Ledger*, *Procurement*, *Fleet Maintenance*, *Customs Compliance*).
    - Each card shows Module Icon, Name, Description, Form Count (`5 Forms`), and quick-launch links to its top 2 forms.
  - **Sovereign Node & Transport Panel (Right Column):**
    - **Connected Peers List:** Shows active Worker and Replica nodes with their last ACKed Domain Op sequence number.
    - **Transport Modes Priority List:** Visual ordered list showing enabled modes (1. Local P2P/mDNS, 2. App-Level BLE, 3. Local Tunnel, 4. Public Tunnel) with toggle switches (at least 1 required).
    - **Quick Actions:** Links to `Manage Access Control`, `Org Scripts`, and `Backup SQLite + Git Bundle`.

### Screen 3: Org Access Control Management Screen (Unified ACL)

- **Purpose:** Manage permissions, roles, row-level security (RLS) policies, and authorization TTLs symmetrically for both **Human Operators** and **Autonomous AI Agents ("Silicon Employees")**.
- **Layout:** Full-width tabbed workspace with a split list-and-inspector layout.
- **Tabs:** `Principals (Humans & Agents)` | `Roles & Schema Matrix` | `Active Device Leases & TTLs`
- **Key Components:**
  - **Header Actions:** `+ Invite Human (QR / Key)` and `+ Provision Silicon Employee (AI Agent)`.
  - **Principals Table:**
    - Columns: Name & Avatar, Type Badge (`Human` vs. `AI Agent`), Assigned Role, Bound LLM Provider (for Agents, e.g., `Local Ollama / Llama-3` or `Anthropic Claude`), Auth TTL Policy (e.g., `7 Days Fail-Closed`), Status (`Active`, `Revoked`).
  - **Right Inspector Drawer (when a principal or role is selected):**
    - **Granular Form/Field Permission Matrix:** Checkboxes for `Create`, `Read`, `Update`, `Claim/Lease`, `Transition Status`, and `Edit Schema`.
    - **Agent Governance Controls (Visible for AI Agents):**
      - Max Auto-Retry Bound (`3 retries` before HITL escalation).
      - Scoped Bypass Tokens (e.g., `Allow auto-merge on UI drafts: OFF`, `Allow ledger posting: REQUIRE HITL`).
      - Responsible Human Officer (cryptographic delegation attribution).

### Screen 4: Module Screen

- **Purpose:** Displays all forms belonging to a specific business module (e.g., *Freight & Logistics*), allowing operators to open form dashboards and admins to configure form schemas, status graphs, and hooks.
- **Layout:** Header with Module title, description, `+ Create Form` button, and a clean list/grid toggle.
- **Key Components:**
  - **Form Cards / Table Rows:** Each form (e.g., `Ocean_BoL_Manifest`, `Pharma_Linehaul_Trip`, `Customs_Clearance_Log`) displays:
    - Form Name & technical ID (`pharma_linehaul_trip`).
    - Record count breakdown by Data State (mini stacked bar or pill counts: `142 Uploaded`, `12 Downloaded`, `3 Draft`).
    - Status Graph mini-preview (e.g., `5 Statuses • 8 Transitions`).
    - Active Hooks badge (e.g., `2 TS Hooks`, `1 Wasm Hook`).
    - **Quick Action Buttons:** `Open Dashboard` (Primary), `Edit Form`, `Status Graph`, `Hooks`.

### Screen 5: Form Dashboard

- **Purpose:** Daily operational workspace for viewing, filtering, claiming (downloading for offline work), and managing all records of a specific form.
- **Layout:** Full-bleed operational workspace with a collapsible left filter rail, top toolbar, and main DataGrid / Kanban viewport.
- **Key Components:**
  - **Top Toolbar:**
    - Form Title (`Pharma_Linehaul_Trip`) + View Switcher (`Table View` | `Kanban Board`).
    - Status Filter Pills (Horizontal scrollable bar showing counts: `All (157)`, `Scheduled (24)`, `In Transit (48)`, `Customs Hold (5)`, `Delivered (80)`).
    - Data State Filter Dropdown (`All States`, `Draft`, `Uploaded`, `Downloaded to Me`, `Sync Pending`, `Discarded`).
    - Primary Action: `+ New Record` (creates in `draft` if offline, or `uploaded` if online).
    - Secondary Admin Menu (`...`): `Edit Form Schema`, `Manage Status Graph`, `Form Hooks`, `Customize View (SES Studio)`.
  - **Main DataGrid (`<DataGrid>`):**
    - Columns: Checkbox, Record ID (Monospace), Key Form Fields (e.g., `e-Way Bill ID`, `Driver`, `Temp °C`, `Destination`), **Business Status Pill** (colored), **2D Data State Badge** (`draft`, `uploaded`, `downloaded` + lock icon + `sync_pending` dot), Lease Owner, Last Modified.
    - **Row Quick Actions:** `Claim / Download` (for `uploaded` records), `Upload / Release Lease` (for `downloaded` records), `Change Status`, `Open`.
  - **Kanban View (`<KanbanBoard>`):** Columns mapped directly to the form's Status Graph nodes; cards display Data State badges and allow drag-and-drop only along permitted directed edges (invalid drop targets visually dim).

### Screen 6: Status Graph Management Screen

- **Purpose:** Visual state-machine editor to define the directed graph of business statuses and permitted transitions for a form.
- **Layout:** Full-height interactive node-graph canvas (75% width) + Right Properties Inspector (25% width) + Top Action Bar (`Validate Graph`, `Discard Changes`, `Commit to Git`).
- **Key Components:**
  - **Interactive Graph Canvas (Dot-grid background):**
    - **Status Nodes:** Rounded cards displaying Status Label, Color dot, Initial/Terminal state badges, and number of attached hooks.
    - **Directed Edges (Arrows):** Labeled transition paths (e.g., `In Transit ──[Verify Seal]──► Customs Cleared`). Clicking an edge selects it.
    - **Canvas Controls (Bottom-Left):** Zoom in/out, Fit to screen, Auto-layout (Dagre/LR), `+ Add Status Node`.
  - **Right Properties Inspector:**
    - *When a Status Node is selected:* Status ID (monospace), Display Label, Badge Color Picker, Role permissions allowed to edit fields in this status, "Allow Edge Lease (`downloaded`)" toggle.
    - *When a Transition Edge is selected:* Source → Target status, Transition Label, Required Fields before transition, Allowed Roles/Agents, Attached Pre/Post Hooks link.

### Screen 7: Edit Form Screen (Hybrid Visual Builder + Code Mode)

- **Purpose:** Bidirectional metadata schema builder for managing form fields, validations, relationships, and layout—backed directly by `textproto` in Git.
- **Layout:** Top bar with Mode Switcher (`Visual Builder` | `Split View` | `Code Mode (textproto)`), Schema Epoch badge, and `Commit & Migrate` primary button.
- **Key Components:**
  - **Left Panel — Field Palette (in Visual/Split mode):** Draggable field types grouped by category:
    - *Primitives:* Text, Number, Currency, Date/Time, Boolean, Enum/Dropdown.
    - *Enterprise/Relational:* Foreign Key Relation (1:N), Polymorphic Join, GeoJSON/Coordinates, File/Signature Attachment, Ledger Reference.
  - **Center Panel — Live Form Canvas:** Drag-and-drop reorderable field list / grid layout. Clicking a field highlights it and opens its configuration.
  - **Right Panel — Field Inspector (Visual Mode) OR Monaco `textproto` Editor (Split/Code Mode):**
    - *Field Inspector:* `field_id` (snake_case), Display Label, Type, `Required` / `Unique` toggles, Regex Validation, Default Value, Role-based visibility.
    - *Code Mode:* Dark-themed Monaco editor showing live-synced `textproto` (`FormDefinition`, `FieldDefinition`). Editing the code updates the visual canvas in real time.
  - **Commit & Migrate Modal:** Clicking `Commit & Migrate` shows a deterministic SQLite `ALTER TABLE` migration diff preview, a mandatory Git Commit Message input (e.g., *"Added ICEGATE seal validation field"*), and an atomic `Commit to Git` button.

### Screen 8: Form Hooks Scripts Screen

- **Purpose:** Manage backend lifecycle triggers bound to a specific form, distinguishing between TypeScript (`boa_engine`) and high-performance Rust/WebAssembly (`wasmtime`) hooks.
- **Layout:** Standard header with `+ New Hook` button, followed by a structured list grouped by lifecycle event.
- **Key Components:**
  - **Lifecycle Event Groups:** `before_record_insert`, `after_record_insert`, `before_status_change`, `after_status_change`, `before_lease_upload`.
  - **Hook Cards / Rows:**
    - Hook Name & Filepath (e.g., `hooks/verify_customs_seal.ts` or `hooks/route_matrix.wasm`).
    - **Runtime Badge:** `TS / Boa Sandbox` (Blue) or `Rust / Wasmtime HPC` (Orange).
    - **Execution Scope Tag:** `Global Authoritative` vs. `Local-Pure (Edge Capable)`.
    - **Last Run Telemetry:** Avg execution time (`4.2ms`), Success rate (`99.8%`), Last Git Commit hash.
    - **Actions:** Enable/Disable toggle, `Edit Code` (opens Screen 9), `View Execution Logs`.

### Screen 9: Form Hooks Script Code Editor

- **Purpose:** Dedicated zero-trust IDE for authoring, type-checking, and testing backend form hooks with strict TypeScript (`swc`) and atomic SQLite transaction simulation.
- **Layout:** Full-height IDE layout (No left app sidebar to maximize space; compact top IDE bar).
- **Key Components:**
  - **Top IDE Bar:** Back to Hooks link, Filepath (`pharma_linehaul_trip/before_status_change.ts`), Runtime selector (`Boa TS` / `Wasmtime`), `swc` Type-Check status pill (`0 Errors`), `Dry-Run Test` button, `Commit to Git` button.
  - **Left/Main Pane (65% width):** Dark Monaco Editor preloaded with `global.d.ts` autocomplete for `kosh.db.query()`, `kosh.db.mutate()`, and `kosh.fail()`. Inline red squiggles for `swc` AST lint violations (e.g., attempting to use banned `fetch` or `fs`).
  - **Right Pane (35% width, Tabbed):**
    - `Test Runner & Transaction Trace`: Pick a sample record JSON, run the hook in a throwaway atomic SQLite transaction, and inspect the resulting DB mutations or `kosh.fail()` rollback trace.
    - `Schema Reference`: Quick-copy tree of the current form's field IDs and types.
    - `Git Diff / History`: Side-by-side diff against the last committed hash with one-click `Revert`.

### Screen 10: Record Screen

- **Purpose:** Detailed inspection and editing view for a single record, dynamically enforcing ACLs and the 2D Status-State ownership lock.
- **Layout:** Sticky Record Header + 2-column body (Form Fields 68% left, Ownership/Status/Audit Sidebar 32% right).
- **Key Components:**
  - **Sticky Record Header:**
    - Record Title & Monospace ID (`#TRIP-2026-0891`).
    - Prominent **Business Status Pill** + **2D Data State Badge** (`downloaded • Leased to This Device`).
    - **Primary Contextual Action:**
      - If `uploaded`: `Claim / Download for Offline Edit` button (fields below are read-only with a subtle lock banner: *"Record is hosted on Primary. Claim lease to edit offline or click Quick Edit."*).
      - If `downloaded`: `Upload & Release Lease` button + `Save Local Edit` button (fields are editable; unsynced changes show an amber `sync_pending` banner).
    - **Status Transition CTA:** `Change Status ▾` button (opens Screen 11).
  - **Left Column (Form Fields):** Clean, structured 2-column form layout rendering all fields defined in Screen 7. Locked fields display a subtle padlock icon and tooltip explaining whether the lock is due to ACL or Data State.
  - **Right Column (Metadata & Audit):**
    - **Lease & Ownership Card:** Current Owner, Lease Expiry TTL countdown (`04h 22m remaining`), Origin Device ID.
    - **Mini Status Graph:** Highlights the current status node and immediate next permitted statuses.
    - **Activity & Op-Log Timeline:** Chronological audit trail showing human and AI Agent mutations with Ed25519 signature verification badges.

### Screen 11: Record Status Change Screen (Modal / Focused Overlay)

- **Purpose:** Safe, transactional interface for mutating a record's position in the directed status graph, previewing all backend hooks that will execute inside the atomic SQLite transaction.
- **Layout:** Focused centered modal (`max-width: 600px`) or full-screen sheet on mobile.
- **Key Components:**
  - **Transition Visualizer:** Visual pill flow at top: `[Current Status: In Transit] ───► [Select Target Status ▾]` (only lists valid outgoing edges from the Status Graph).
  - **Transition-Required Fields:** Dynamically renders any fields required for the chosen transition (e.g., *Customs Seal Number*, *Inspector Remarks*, *Geo-Location Capture*).
  - **Atomic Transaction Preview Box:** Subtle technical info box listing the hooks that will fire atomically (e.g., `✓ verify_customs_seal.ts (Boa)`, `✓ update_inventory_ledger.wasm (Wasmtime)`). Notes: *"All mutations execute in a single ACID transaction. Any hook failure rolls back all changes."*
  - **Error / Rollback Banner (if a hook calls `kosh.fail()`):** Clear red alert box displaying the exact structured error message from the backend hook without losing user input.
  - **Footer:** `Cancel` and `Confirm Transition` primary button.

### Screen 12: Org Scripts Screen

- **Purpose:** Central repository for organization-wide scripts executed ad hoc, on cron schedules, via external webhooks (e.g., Telegram Bot / ICEGATE), or as custom UI overrides.
- **Layout:** Full-width table/grid workspace with category filter tabs (`All Scripts`, `Scheduled (Cron)`, `Ad-Hoc / Utilities`, `Webhook Triggers`, `Custom UI Views (.tsx)`).
- **Key Components:**
  - **Header:** Search bar + `+ New Org Script` button.
  - **Scripts Table:**
    - Columns: Script Name & Git Path, Trigger Type Badge (`Cron: 0 2 * * *`, `Ad-Hoc`, `Webhook`, `UI Module`), Runtime (`Boa TS`, `Wasmtime`, `SES React TSX`), Last Execution Status (`Success` / `Failed` / `HITL Paused`), Last Run Timestamp, Actions (`Run Now`, `Open Editor`, `Logs`).

### Screen 13: Org Script Code Editor & Live SES / HITL Studio

- **Purpose:** The ultimate self-modifying ERP studio—used to author org-level scripts, build live custom React (`.tsx`) dashboards inside zero-trust SES compartments, and review/steer AI "Silicon Employee" draft branches (Interactive HITL).
- **Layout:** Full-bleed **Bidirectional `<SplitView>`** with resizable divider.
- **Key Components:**
  - **Top Studio Bar:**
    - Filepath & Git Branch Pill (e.g., `agent-draft/task-402` in violet if reviewing an AI Agent commit, or `main`).
    - Compilation & Sandbox Status: `swc: Compiled (18ms)` | `SES Compartment: Locked Down (0 Globals)`.
    - Actions: `Run / Refresh Preview`, `Revert`, `Approve & Merge to Main` (for HITL) or `Commit to Git`.
  - **Left Pane — Live SES Sandbox Preview (50% width):**
    - Renders the live compiled React TSX component inside a bounded frame with a subtle top badge (`Isolated SES Compartment • koshEndowments Active`).
    - **Fault-Tolerant Error Boundary:** If the code crashes or hits an infinite loop, the left pane catches it cleanly in a structured error card (never crashing the outer Kosh shell) and highlights the offending line in the right pane.
    - **Interactive HITL Feedback Bar (Bottom of Left Pane, shown for Agent drafts):** Natural language prompt input (*"Guide the Silicon Employee: e.g., 'Filter out discarded records and highlight temperatures above 8°C in red'..."*) + `Send Steering Prompt` button + Retry Counter badge (`Attempt 2 / 3`).
  - **Right Pane — Monaco Editor (50% width):**
    - Full TypeScript/TSX syntax highlighting with `@kosh/ui` (`KoshUI`, `KoshCharts`, `kosh.db.useLiveQuery`) autocomplete.
    - Toggleable `Diff View` to compare the current edit or AI Agent draft against the `main` branch.
    - Bottom collapsible `Console & AST Linter` drawer showing hijacked `console.log` outputs and `swc` warnings.

## 5. Responsive & Mobile Field Adaptations (Capacitor WebView)

When rendered on tablets or mobile phones (Field Edge Worker Nodes):

- **Navigation:** Left sidebar collapses into a bottom tab bar (`Orgs`, `Forms`, `My Leases`, `Sync/Node`).
- **Offline Banner:** A persistent, high-contrast slim bar appears below the header when offline (`Offline Mode • 4 Ops Queued • BLE Ready`).
- **Touch-First Record Actions:** On Screen 5 (Form Dashboard) and Screen 10 (Record Screen), `Claim / Download` and `Change Status` become large, thumb-accessible primary buttons.
- **Split-Screen Studio (Screen 13):** Automatically stacks into a tabbed view (`Preview` | `Code` | `HITL Prompt`) on screens narrower than `768px`.

## 6. Prompting Tips for Stitch

When pasting this specification into Stitch:

1. **Generate the Global Shell & Screen 5 (Form Dashboard) first** to lock in the visual tokens, typography, and 2D Data State badges (`draft`, `uploaded`, `downloaded`, `sync_pending`).
2. **Generate Screens 6 (Status Graph), 7 (Hybrid Form Builder), and 13 (Split-Screen Live SES / HITL Studio) next** as the signature "hero" screens showcasing Kosh's developer-grade and agent-native capabilities.
3. **Use realistic domain data** (such as *Gujarat Cold-Chain Logistics*, `Pharma_Linehaul_Trip`, `Ocean_BoL_Manifest`, `e-Way Bill IDs`, and `ICEGATE Seal` fields) so Stitch produces authentic, high-density enterprise interfaces.
