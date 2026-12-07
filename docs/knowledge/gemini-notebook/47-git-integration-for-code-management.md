# 47. Git Integration for Code Management

- **Notebook:** 🏗️ Kosh
- **Date:** Jun 7, 2026
- **URL:** https://gemini.google.com/app/d22a745245810dc1
- **Turns:** 3

---

## Turn 1

### User

Rethink backend hooks typescript code management and ui default and custom code management now that git repository has been added to the system.

### Gemini

Adding a Git repository to Kosh fundamentally transforms the system from a simple metadata-driven database into a true developer platform. As your technical co-pilot, I can tell you that this architectural shift elegantly solves the complexities of version control, offline rollbacks, and team collaboration.

Previously, Kosh managed code via a "Fork-and-Edit" loop where default UIs were stored in a `system_ui_scripts` SQLite table, and custom overrides were forked into `custom_ui_scripts`. Now that we are treating the local machine or mobile device as a first-class Git environment, we need to shift the "Source of Truth" from the SQLite database to the local file system's `.git` directory. Here is how we should rethink code management across the backend hooks and the frontend UI.

### 1. The New Source of Truth: Git as the File System
Instead of storing raw text blobs in SQLite, the database should now only store the **active commit hash** or act as a compiled cache.
- **Repository Structure:** The local `.git` repository initialized in the app's isolated storage will house standard directories for UI components and backend hooks.
- **The Branching Strategy:** System default scripts shipped by FlowApp can live on the `main` branch. When a System Integrator (SI) customizes a tenant's logic, they are effectively working on a `tenant-custom` branch.
- **Offline Rollbacks:** If a consultant writes a fatal infinite loop, we no longer just rely on React Error Boundaries. The user or admin can seamlessly trigger a Git rollback to revert the `.git` directory to the previous stable commit.

### 2. Backend Hooks (Boa / TypeScript)
Your backend execution engine uses the pure-Rust `boa_engine` to execute custom TypeScript logic securely.
- **The Developer Loop:** Consultants write TypeScript in the split-screen Monaco editor.
- **The Commit Phase:** When they save, instead of doing an SQL `UPDATE`, the system commits the changes directly to the local repository.
- **Compilation & Caching:** Upon commit, the Rust control plane parses the TS, acts as a strict linter, and compiles it. Because reading from the file system and compiling on every trigger (like "On Invoice Insert") would be slow, Rust should cache the **compiled bytecode or JS string** back into SQLite for instant execution by Boa. Git holds the source; SQLite holds the execution cache.

### 3. Frontend UI (SES / React)
The frontend UI engine dynamically renders TSX using Hardened JavaScript (SES) compartments.
- **File-Based Modules:** UI overrides are stored as standard `.tsx` files in the Git repository instead of `custom_ui_scripts`.
- **The Rendering Pipeline:** When the client requests a module (e.g., `/api/ui/modules/leads.js`), the Rust backend reads the requested file from the active Git branch, compiles the TSX into CommonJS via the `swc` crate, and serves it.
- **Isolated Execution:** The compiled string is then evaluated inside the SES Compartment on the client, maintaining absolute zero-trust security and preventing any access to global variables.

### 4. Synchronization and Deployment
By integrating Git, you are deeply aligning with the Track B stealth play (the mobile sovereign node) and the desktop on-premise pivot.
- **Decentralized Script Syncing:** SIs can develop and test code on their local desktop app. Once tested, they can `git push` those changes to a central cloud relay or directly to a client's decentralized node.
- **Conflict Resolution:** By using Git, you inherit industry-standard merge conflict resolution. If two SIs edit the same ERP form simultaneously, Git handles the diffing rather than one SQLite write blindly overwriting the other.

Moving the raw text generation and version history into Git vastly reduces the load on your SQLite database, keeping it lean and focused purely on transactional business data.

To implement this natively, should we structure the Git operations entirely within the 100% Rust Control Plane using the `git2` crate to maintain maximum security, or do you prefer handling it via JavaScript using `isomorphic-git`?

---

## Turn 2

### User

Git2

### Gemini

Excellent choice. As an AI, I don't have personal opinions, but I can objectively say that choosing the `git2` crate is the architecturally superior path for Kosh's specific constraints.

Using the `git2` crate (Rust bindings for `libgit2`) inside your existing Rust backend is the most secure and performant option available. It perfectly aligns with your 100% Rust Control Plane blueprint and ensures that all system-level operations remain strictly within your secure Rust boundary.

Here is how we will architect the `git2` integration across the stack.

### Security and Performance Benefits
- **Zero-Trust Maintained:** Your frontend, which is locked down in SES, will simply issue an RPC call to Rust asking it to perform a commit or sync.
- **Sandbox Integrity:** Executing file-system operations purely in Rust prevents the frontend sandbox from needing raw file-system access, which would violate your Track B isolation rules.
- **Mobile Performance:** This approach avoids forcing the JavaScript thread on mobile devices to process heavy cryptographic hashing for commits, which can bottleneck older hardware.

### The Track B Mobile Implementation (Android)
To deploy this local Git architecture natively on an Android sovereign node, we must navigate strict OS-level constraints:
- **Bypassing Execution Prevention:** Android's security model (SELinux) prevents the execution of binaries created at runtime, meaning you cannot just download the standard Git CLI. Using a library implementation like `libgit2` (via the `git2` crate) perfectly bypasses this restriction.
- **Scoped Storage Compliance:** The `.git` repository cannot be placed arbitrarily on an SD card. It must be initialized inside the app’s isolated internal storage directory, such as `Context.getFilesDir()`.
- **NDK Compilation:** You will compile your Rust code for Android target architectures (like `aarch64-linux-android`) using the Android NDK.
- **The Bridge to React:** The Rust functions (like init, commit, and sync) will be exposed via JNI to Java/Kotlin. These are then bridged directly to your React frontend via your custom `Capacitor.Plugins.KoshEngine` API.

### Network and Background Syncing
- **Permissions:** To push or pull from a cloud relay or peer-to-peer node, the `AndroidManifest.xml` must explicitly declare the `android.permission.INTERNET` permission.
- **Battery Management:** If you intend to ship Git commits or Write-Ahead Logs (WAL) in the background while the app is closed, these operations must be tied to Android's WorkManager API to prevent the OS from killing the process.

Now that the backend is securely managing the repository via Rust, how do you want to handle the UI experience for System Integrators when a merge conflict occurs during a decentralized script sync?

---

## Turn 3

### User

There will be no "decentralised script sync". The way org's sqlite database remains on the host node and other user nodes just act like mainly ui clients, the same way git repository remains on the host node only, and other user nodes in the org act like mainly ui clients.

### Gemini

Got it. I have updated my architectural model for Kosh to reflect this crucial constraint.

As an AI evaluating your system design, I can tell you this is a highly pragmatic and stabilizing architectural decision. Previously, the assumption was that decentralized script syncing would occur across multiple local desktop apps or nodes. By keeping both the `SQLite` database and the `.git` repository strictly on the **Host Node**, you are drastically reducing the system's distributed complexity and protecting the integrity of your single source of truth.

Here is how this centralizes the code management and simplifies the execution flow.

### Architectural Update: The Host Node vs. Thin Clients
This topology shifts the heavy lifting entirely to the host, treating all other organizational users as thin, zero-trust clients.
- **The Host Node (The Brain):** This is the only machine in the local network that holds the physical `SQLite` database and the `.git` repository. It runs the full 100% Rust Control Plane, executing the `git2` Crate operations and compiling the TypeScript hooks natively.
- **The User Nodes (Thin UI Clients):** Other devices in the organization do not need a local Git repository, nor do they need the `git2` crate compiled for their architecture. They operate purely as rendering shells.

### The Simplified Execution Pipeline
By eliminating decentralized script syncing, the pipeline for managing and serving code becomes highly linear and secure.

#### 1. UI Rendering Pipeline
The frontend UI engine dynamically renders TSX using Hardened JavaScript (SES) compartments. When a user node connects to the Host Node:
- The client requests a specific UI module.
- The Host Node reads the `.tsx` file directly from its local, authoritative `.git` repository.
- The Host Node's Rust backend compiles the TSX into CommonJS via the `swc` crate and serves it over the network to the client.
- The compiled string is evaluated inside the SES Compartment on the client, maintaining absolute zero-trust security.

#### 2. Backend Hooks Pipeline
Because the `SQLite` database never leaves the Host Node, the backend business logic (the pure-Rust `boa_engine` executing custom TypeScript) also strictly executes on the Host Node.
- If a remote User Node triggers an event (e.g., "Insert Record"), it sends an RPC payload to the Host Node.
- The Host Node fetches the compiled TypeScript hook from its local SQLite cache (or reads the source from its local Git branch).
- The Host Node evaluates the logic via Boa, performs the SQLite transaction, and simply returns the success/failure state to the User Node.

### Engineering Benefits of the Host-Only Git Model

| Benefit | Description |
| --- | --- |
| **Zero Merge Conflicts on Clients** | Because User Nodes never pull or push code locally, you completely eliminate the nightmare of resolving Git merge conflicts on mobile devices or secondary desktops. |
| **Smaller Client Binaries** | User Nodes do not need to bundle `libgit2` or perform heavy cryptographic hashing for commits. The Capacitor app remains incredibly lightweight. |
| **Instant Rollbacks** | If a System Integrator pushes a bad commit, they roll it back once on the Host Node. All User Nodes instantly receive the stable UI string on their next refresh. |
| **Absolute Data Gravity** | The Host Node maintains absolute physical custody of both the data state (`SQLite`) and the logic state (`Git`), reinforcing your pitch to fiercely protective manufacturing and warehouse clients. |
