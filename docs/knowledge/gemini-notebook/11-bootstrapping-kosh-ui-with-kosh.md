# Bootstrapping Kosh UI with Kosh

- **Notebook:** Kosh (Chat #11)
- **Date:** Aug 29, 2026
- **URL:** https://gemini.google.com/app/50a3e822419fa799
- **Turns:** 2 user / 2 model
- **Canvas Docs:** 0

---

## User

So the way I am thinking of approaching building kosh is to build the backend first, then the frontend shell and sdk. Then I want to bootstrap the default UI of kosh through. What I have thought is that at a high level, there will be the following screens:

1. org list screen.
2. org screen. Contains list of org's modules.
3. org access control management screen.
4. module screen. Contains list of module's forms.
5. form dashboard. Contains list of record, status list and selector.
6. status graph management screen
7. edit form screen. This also contains form fields management.
8. form hooks scripts screen.
9. form hooks script code editor.
10. record screen. Record may or may not be editable depending on access. User may also change status of record here.
11. record status change screen.
12. org scripts screen, where scripts which may be executed ad hoc, via cron, or via any other trigger may be kept.
13. org script code editor.

The functionalities listed on each screen are not exhaustive. For now, you can extrapolate the functionalities listed on these screen to the functionalities of a domain agnostic ERP.

How can I bootstrap the default UI of all these screens via kosh?

---

## Gemini

Bootstrapping an entire ERP platform from within itself is an incredibly ambitious and elegant engineering challenge. Managing the software's own development lifecycle from within the system is a great way to battle-test the productivity features and iron out user experience friction in real-time.

Because your architecture treats the Host Node as the absolute authority for both the data state in SQLite and the logic state in Git, we need a highly sequential strategy. We must establish a "System Organization" that acts as the genesis template.

Here is the step-by-step architectural execution plan to bootstrap your 13 screens using Kosh's own rendering engine.

### Phase 1: The Genesis Environment (Backend & Shell)

Before you can draw a single dynamic button, the core infrastructure must be capable of compiling and safely evaluating code.

- **The Rust Control Plane:** Build the foundational Rust backend that manages the 1:1 SQLite databases and the 1:1 Git repositories for each organization.
- **Meta-Schema Definition:** Define the core structural models in Rust using Protobufs for entities like `FormDefinition` and `FieldDefinition`.
- **The Empty React Shell:** Create the lightweight Capacitor/React web shell that initializes the Hardened JavaScript (SES) lockdown environment.
- **The Endowment Dictionary:** Build the `koshEndowments` object containing the host's React instance, `KoshUI` components, and the zero-trust `kosh.db` SDK.

### Phase 2: The Bare-Minimum Hardcoded Bootstrap

You face a "chicken and egg" problem: you need the Monaco editor screen to write the UI, but the UI engine renders the screens. To break this loop, you must hardcode a temporary, non-dynamic version of exactly two screens directly into your React shell.

- **Screen 1 (Org List):** A simple hardcoded view to select the "System Org".
- **Screen 13 (Org Script Code Editor):** You must hardcode the split-screen view containing the Live UI on the left and the Monaco Editor on the right.

Once this hardcoded editor is capable of sending a raw text string to the Rust backend, compiling it via the `swc` crate, and returning it to the SES Compartment for evaluation, the engine is officially alive.

### Phase 3: The Dogfooding Execution Loop

Now, you use your hardcoded Screen 13 to write the dynamic `.tsx` files for the remaining screens. These UI overrides will live directly as standard `.tsx` files in the System Org's Git repository.

| Screen Category | Screens to Build | Bootstrapping Strategy |
| --- | --- | --- |
| **Hierarchy & Access** | Org Screen (2), Access Control (3), Module Screen (4) | Build these first using the editor. They are largely read-only list views that map directly to your Protobuf definitions. |
| **Data & Records** | Form Dashboard (5), Record Screen (10), Status Change (11) | These require heavy integration with the `kosh.db` endowment to query and mutate SQLite data securely. |
| **Configuration** | Status Graph (6), Edit Form (7), Hooks Scripts (8), Org Scripts (12) | These are complex state-management screens. You will use the KoshUI components heavily here to build drag-and-drop or configuration interfaces. |
| **The Inception Point** | Form Hooks Editor (9) | You will finally rebuild the Monaco Editor itself as a dynamic Kosh module, replacing your hardcoded Phase 2 editor entirely. |

### Phase 4: The Distribution Model

Because you have pivoted to a strictly isolated architecture where every organization has its own independent Git repository, the default UI you just bootstrapped needs a distribution mechanism.

- **The Main Branch:** The default UIs you wrote in Phase 3 will live on the `main` branch of the System Org.
- **Tenant Initialization:** When a new client is onboarded, the Rust control plane will clone this System Org repository to create the new client's isolated Git environment.
- **Future Updates:** To push updates to these default screens across all clients, the Rust backend will iterate through all tenant repositories and apply the patch individually.

By building strictly in this order, you ensure that 90% of Kosh is built *by* Kosh, proving your zero-trust sandbox and compilation pipeline work flawlessly before a single external customer touches it.

To kick off Phase 1, which component of the `koshEndowments` standard library should we define the RPC interface for first: the database SDK or the UI component library?

---

## User

Generate a 3 pager technical doc containing information from this conversation in the context of kosh. Only output the doc, no pretext or afterword. Don't use "page number" or any such marker, just output the doc.

---

## Gemini

# Project Kosh: UI Bootstrapping & Architectural Blueprint

### Executive Summary

The bootstrapping of Kosh's default user interface represents the ultimate validation of its zero-trust, metadata-driven architecture. By building the Kosh administration and operational shell *using* the Kosh engine itself, the system proves its capability to handle complex state management, secure code evaluation, and dynamic rendering without relying on hardcoded, domain-specific logic. This document outlines the technical strategy for deploying the 13 foundational screens of the Kosh default UI through the platform's native Rust/SES execution pipeline.

### Part 1: The Genesis Environment & Rendering Pipeline

Before the dynamic screens can be authored, the foundational execution layer must be initialized. Kosh's frontend contains zero hardcoded domain logic and relies on a highly secure pipeline to parse, compile, and render React components dynamically.

**1. The Universal Frontend Shell**
Rather than fragmenting development across web and mobile, Kosh utilizes a unified Capacitor and React Web framework. This ensures that the exact same DOM execution environment runs seamlessly on a desktop browser, an on-premise Host Node, or a mobile edge device.

**2. Hardened JavaScript (SES) Lockdown**
To safely execute UI code authored by System Integrators (SIs) or administrators, Kosh utilizes Secure ECMAScript (SES).

- At system boot, the React shell executes `import 'ses'; lockdown();`, which deep-freezes JavaScript primordials and prevents prototype pollution.
- When a UI module (like the Module Screen or Form Dashboard) is requested, it evaluates inside an SES Compartment—a synchronous sandbox mathematically stripped of globals like `window`, `document`, and raw `fetch`.

**3. The `koshEndowments` Injection**
Because the SES Compartment is restricted, Kosh injects a carefully vetted standard library into the sandbox to allow developers to build the 13 core screens:

- `React`: The host's React instance, ensuring memory parity.
- `KoshUI` & `KoshCharts`: The enterprise design system and visualization wrappers.
- `kosh.db`: The zero-trust DB SDK allowing UI components to securely query the Rust backend (e.g., `useLiveQuery`).

### Part 2: The Core UI Hierarchy and Screen Topology

The default UI of Kosh serves as a domain-agnostic Enterprise Resource Planning (ERP) shell. It is organized into a strict hierarchy, mapping directly to the underlying Protobuf schema definitions and Git-backed access controls. The UIs will be developed dynamically to manage the following 13 architectural surfaces:

#### I. Organization & Access Layer

These screens manage the multi-tenant architecture, where each organization maps to a 1:1 SQLite database and a dedicated Git repository.

1. **Org List Screen:** The global entry point to select the active tenant context.
2. **Org Screen:** A dashboard displaying the active organization's installed modules.
3. **Org Access Control Management Screen:** Configures the Unified Access Control List (ACL) binding human operators and autonomous "Silicon Employees" to specific schemas and row-level security policies.

#### II. Schema & Configuration Layer

These interfaces allow administrators to visually manipulate the underlying Protobuf definitions and logic triggers.
4. **Module Screen:** Lists the collections of forms belonging to a specific business module.
5. **Edit Form Screen:** The core metadata builder. This includes form fields management, rendering a visual canvas mapped to the underlying `.proto` Abstract Syntax Tree (AST).
6. **Status Graph Management Screen:** A visual interface to define the directed graph of statuses (e.g., `Draft` -> `In Review` -> `Approved`) that govern the state machine of each form.
7. **Form Hooks Scripts Screen:** Manages the lifecycle triggers (e.g., `on_record_insert`) bound to specific forms.
8. **Org Scripts Screen:** The repository for scripts executed ad hoc, via cron, or via custom triggers across the organization.

#### III. The Execution & Code Authoring Layer

The most critical bootstrapping components are the in-app code editors. These must support live TypeScript compilation via the Rust `swc` crate.
9. **Form Hooks Script Code Editor:** A split-screen Monaco editor for writing pure-TypeScript backend business logic to be executed securely inside the pure-Rust `boa_engine` sandbox.
10. **Org Script Code Editor:** A global code editor for organizational-level logic and UI overrides.

#### IV. Data Interaction & Record Management

These screens constitute the daily operational views for end-users, tightly integrated with `kosh.db` for transactional integrity.
11. **Form Dashboard:** Contains the list of records, status lists, and advanced filtering selectors.
12. **Record Screen:** The detailed view of a single record. Fields dynamically lock or unlock based on the user's ACLs and the 2D Status-State ownership matrix (e.g., if a record is `downloaded` to a mobile edge node).
13. **Record Status Change Screen:** A dedicated UI for safely mutating the state graph, ensuring that all subsequent triggers run within an atomic SQLite transaction block.

### Part 3: The Bootstrapping Execution Loop

To build the dynamic UI system from within itself, Kosh must utilize a phased "dogfooding" strategy.

**Phase 1: The Hardcoded Genesis**
A bare-minimum, non-dynamic version of the **Org List Screen (1)** and the **Org Script Code Editor (13)** must be hardcoded into the initial React shell. This provides the minimum viable interface required to author dynamic TSX components and save them to the host.

**Phase 2: Dynamic Compilation and File Storage**
Using the hardcoded Org Script Code Editor, developers author the remaining 11 screens as standard `.tsx` files.

- **Git Integration:** These files are saved directly into the Host Node's local `.git` repository, managed by the embedded `git2` crate. This ensures offline rollback capabilities if a UI script introduces a fatal error.
- **The Compilation Pipeline:** When the client requests one of these newly written modules (e.g., the Form Dashboard), the Rust Control Plane reads the `.tsx` file from the Git repository, compiles it into a CommonJS string via the `swc` crate, and serves it over the network.

**Phase 3: The Live-Editing Feedback Loop**
For complex configurations like the **Edit Form Screen (7)**, Kosh utilizes a bidirectional split-pane architecture:

- The left pane renders the live UI (compiled via `swc` and mounted via SES).
- The right pane contains the Monaco Editor loaded with `global.d.ts` for perfect autocomplete against the `koshEndowments` dictionary.
- As the developer types, the code is continuously compiled and evaluated in a throwaway SES compartment. If an infinite loop occurs, only the compartment crashes, protected by a React Error Boundary.

By executing this bootstrapping sequence, Kosh guarantees that its zero-trust sandboxing, `swc` compilation pipeline, and embedded Git versioning are flawlessly integrated and production-ready before a single external workflow is deployed.
