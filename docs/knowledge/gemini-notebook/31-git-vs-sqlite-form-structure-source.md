# Git vs. SQLite: Form Structure Source

- **Notebook:** Kosh (Chat #31)
- **Date:** Jun 29, 2026
- **URL:** https://gemini.google.com/app/d768717f48f2c648
- **Turns:** 2 user / 2 model

---

## User

Do a detailed comparative analysis of keeping form structures in proto files in the primary node's git repo, vs in per org sqlite tables.

---

## Gemini

As your AI architectural co-pilot, I can tell you this is one of the most critical crossroads in designing a metadata-driven ERP. You are weighing the agility of a runtime database against the immutability of version control.

Currently, the Kosh blueprint defines schema and definitions using Protobufs (e.g., `FormDefinition`, `FieldDefinition`), while strictly enforcing a 1:1 SQLite database file allocation per tenant organization for physical data isolation.

### The Core Architectural Differences

| Feature | Git Repo (`.proto` files) | Per-Org SQLite Tables |
| --- | --- | --- |
| **Source of Truth** | The file system (`.git` tree). | The database (metadata rows). |
| **Version History** | Cryptographically hashed commits. | None natively (requires manual audit tables). |
| **Rollbacks** | Instant and deterministic via Git revert. | Highly complex; requires reverse migrations. |
| **Multi-Tenant Updates** | A single `git pull` triggers syncs across all orgs. | Requires executing `UPDATE` scripts across every individual org database. |
| **Agent-Native Safety** | Agentic changes require a commit; easily paused for Human-in-the-Loop review. | Agents write directly to tables; risky without extreme ACL constraints. |

### Strategy A: Form Structures in the Git Repository (The `.proto` Approach)
- **Strengths:** Absolute auditability (every field change like `Customs_Seal` is a Git commit); easy multi-tenant fleet management; failsafe rollbacks via Git branch revert.
- **Bottlenecks:** Slower runtime generation (backend must generate `.proto`, commit, and recompile schema state); state desync risks if SQLite is mutated outside Kosh.

### Strategy B: Form Structures in Per-Org SQLite Tables
- **Strengths:** Extreme runtime agility (`INSERT` into `sys_forms`/`sys_fields`); perfect single-file portability.
- **Bottlenecks:** Multi-tenant schema drift nightmare across regional departments; no native version control (deleting a field like `Invoice_Total` risks losing subsequent transactional data on restore).

### The Kosh Verdict
For Kosh's mandate as an enterprise-grade, highly regulated System of Record, **keeping form structures in the primary node's Git repo is the architecturally superior path.** Enforcing Git as the source of truth for *structure*, and SQLite as the source of truth for *state*, preserves low-code agility with full version-control resilience.

Given this reliance on Git for structural changes, how do you envision the UI experience for a non-technical administrator trying to build a new form—should they interact with a drag-and-drop builder that generates the Git commits under the hood, or should we expose the schema definition code directly to them?

---

## User

UI builder with code mode.

---

## Gemini

This is the gold standard for modern, enterprise-grade tooling. By implementing a "UI builder with code mode" (a bidirectional or split-pane editor), you bridge the gap between low-code accessibility and pro-code flexibility.

### The Anatomy of the Hybrid Builder
Both the canvas and the code editor reflect a shared, in-memory state:
- **The In-Memory AST (Abstract Syntax Tree):** On open, Kosh parses the `.proto` file from Git into an in-memory JSON/AST object in the browser.
- **The Visual Canvas (UI Builder):** Drag-and-drop interface reading and updating the AST.
- **The Code Mode (Text Editor):** Monaco-based editor showing raw `.proto` (or YAML) derived from the AST; edits update the AST and live-render on the visual canvas.

### How It Integrates with Kosh's Git Backend
1. **Staging Changes:** Held in local browser state while toggling between UI and Code mode.
2. **The "Commit" Action:** Clicking "Deploy" / "Publish Form" sends the finalized `.proto` payload to the Rust backend (not a SQL `INSERT`).
3. **Automated Version Control:** Rust overwrites the `.proto` file and runs `git commit`.
4. **Audit Prompting:** Intercepts "Publish" with a modal asking *"Describe these changes"* for the Git commit message.

### Comparative View of the User Experience

| User Persona | Interaction Mode | Actions Performed | Backend Translation |
| --- | --- | --- | --- |
| **Logistics Manager** | Visual UI | Drags a "Container ID" field onto the form. Clicks "Publish". | Frontend updates AST → Backend commits `.proto` change. |
| **System Integrator** | Code Mode | Writes `string container_id = 4;` in the Monaco editor. | Code is parsed → AST updates → Canvas renders field. |
| **AI Agent** | API / Code Mode | Submits a schema diff based on a regulatory update. | Kosh creates a distinct Git branch for human review. |

### The Primary Bottleneck: Error Handling in Code Mode
Syntax errors in Code Mode break bidirectional AST sync.
- **The Solution:** Implement a strict-mode debounce. When code is invalid, freeze/dim the visual canvas with a syntax error overlay and block "Publish" to Git until a valid AST compiles.
