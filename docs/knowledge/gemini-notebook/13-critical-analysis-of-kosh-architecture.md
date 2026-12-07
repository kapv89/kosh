# Critical Analysis of Kosh Architecture

- **Notebook:** Kosh (Chat #13)
- **Date:** Nov 25, 2026
- **URL:** https://gemini.google.com/app/b747fe6ebba43b4b
- **Turns:** 2 user / 2 model

---

## User

Deeply critically analyse the choice to only work with sqlite? Should postgres support be a follow up in order to support orgs that grow beyond a certain size?

---

## Gemini

Committing Kosh exclusively to SQLite is not a shortcut—it is the structural keystone that makes your sub-30 MB binary footprint, 1:1 physical tenant isolation, and Track B mobile-primary topology possible. However, it also creates a very specific, quantifiable ceiling for large single-organization workloads.

### 1. Why SQLite-Only Is a Structural Superpower

- **Unmatched Cloud SaaS Density:** Because Kosh’s pure-Rust control plane idles under 30 MB of RAM and embeds SQLite directly via `rusqlite`, a single 64-core, 256 GB cloud host can run up to 1,000 physically isolated tenant primaries. Running 1,000 isolated Postgres instances (or even heavy connection pools) destroys those unit economics.
- **Zero-Friction Sovereign Edge (Track B):** Statically compiling SQLite and `sqlite-vec` into the Rust binary lets Kosh run identically on Linux servers, air-gapped desktops, and Android/iOS devices without touching OS-level databases or managing external database daemons.
- **True File-Level Portability:** Pairing a single `.sqlite` file with a single `.git` directory means backing up, snapshotting, air-gapping, or off-boarding an entire enterprise is just moving two directories.

### 2. Where SQLite Actually Breaks for Kosh

Organizations rarely outgrow SQLite because of **data volume** (SQLite handles multi-terabyte files) or **read traffic** (WAL mode supports concurrent readers, and Kosh can offload reads to Standby Replica Nodes). In Kosh, an organization will hit SQLite’s ceiling in three specific places:

- **The `boa_engine` + Single-Writer Lock Bottleneck:** SQLite in WAL mode allows only **one concurrent writer at a time**. Because Kosh wraps interpreted, non-JIT `boa_engine` TypeScript hooks inside a single atomic SQLite transaction block, every millisecond of JS execution holds an exclusive write lock on the entire organization's database. If a large PSU or 3PL has 300 concurrent users and dozens of "Silicon Employees" firing complex hooks simultaneously, write-queue latency will spike severely.
- **Heavy Analytical Aggregations (OLAP):** ERP reporting—such as multi-entity Balance Sheets, P&L statements, and aging reports across millions of ledger rows—requires heavy set-oriented aggregations. SQLite lacks Postgres’s parallel query execution, native materialized views, and advanced index types (GIN/GiST/BRIN), meaning heavy reporting queries on the primary node will degrade transactional performance.
- **Enterprise DBA & Compliance Inertia:** Large public sector undertakings (PSUs) and tier-1 enterprises often have procurement checklists that explicitly mandate "Enterprise RDBMS (Oracle/PostgreSQL)" simply because their internal IT teams already know how to monitor, audit, and back up Postgres.

### 3. The Hidden Trap of "Just Adding Postgres Later"

Treating Postgres as a simple "enterprise tier toggle" is a classic systems-engineering trap:

- **The Dual-Engine Tax:** Supporting both SQLite and Postgres forces Kosh’s Rust control plane—specifically your `textproto`-to-DDL schema diffing engine, `kosh.db` query builder, and ACID transaction wrappers—to maintain two divergent SQL dialects, type systems, and locking semantics. Every new feature in Kosh will permanently cost 2x to build and test.
- **Loss of Track B Parity:** You cannot embed PostgreSQL on an iPhone or Android tablet. Any enterprise running on Postgres immediately loses the ability to move that exact same physical database file onto a ruggedized sovereign edge node.
- **Schema Mutation Locking:** Dynamically running `ALTER TABLE` statements on multi-million-row production Postgres tables triggers exclusive table locks that can stall heavy write operations, reintroducing the exact migration friction you left behind.

### 4. Should Postgres Be a Follow-Up?

**Do not build Postgres support for Track A or Phase 1.** You will burn critical engineering runway solving a scaling problem that 95% of mid-market Indian SIs and regional PSUs will never hit.

Instead, extend SQLite’s runway by an order of magnitude first:

- **Shrink the Write-Lock Window:** Split `boa_engine` hook execution into a read/compute phase (using snapshot reads outside the write lock) followed by a microsecond-level, pure-Rust atomic write commit.
- **Offload Reporting to Standby Replicas:** Route all heavy ERP financial aggregations and BI queries to your Standby Replica Nodes so analytical scans never contend with primary writes.
- **Keep the Storage Layer Plug-Ready:** Because you wisely replaced raw SQLite WAL shipping with **Mutating Domain Operation ACKs** for replication, your replication and transport layers are *already* storage-engine agnostic. If a mega-enterprise ever genuinely outgrows SQLite's single-writer throughput—or writes a seven-figure check demanding Postgres—you can build a Postgres backend behind a clean Rust `StorageEngine` trait without rewriting your transport, replication, or sandbox layers.

Would you like to design that two-phase `boa_engine` execution model to keep SQLite write locks down to microseconds, or map out what a clean Rust `StorageEngine` trait boundary would look like?

---

## User

> Would you like to design that two-phase boa_engine execution model to keep SQLite write locks down to microseconds

Let's start with this

---

## Gemini

To keep SQLite write locks down to microseconds without changing the developer-facing `kosh.db` API, Kosh should shift from **pessimistic locking** (holding a SQLite write transaction open while `boa_engine` interprets TypeScript) to **Two-Phase Optimistic Execution** (Speculative Compute → Pure-Rust Atomic Commit).

Because SQLite in WAL mode allows multiple concurrent readers alongside a single writer, you can run dozens of `boa_engine` hooks in parallel against pinned read snapshots and serialize *only* the final microsecond-level SQL mutations in pure Rust.

```
   CONCURRENT WORKERS (Multi-Threaded)              SINGLE SERIALIZED WRITER (1 Thread)
+-----------------------------------------+      +---------------------------------------+
|  PHASE 1: SPECULATIVE COMPUTE (No Lock) |      |  PHASE 2: ATOMIC COMMIT (< 500 µs)    |
|                                         |      |                                       |
|  1. Pin SQLite WAL Read Snapshot (seq)  |      |  5. BEGIN IMMEDIATE                   |
|  2. Run `boa_engine` (TS Hook)          |      |  6. Fast-Path: if db_seq == seq, skip |
|     • `kosh.db.query()` -> Snapshot +   |      |  7. Else: Validate `ReadSet` versions |
|       Overlay + record in `ReadSet`     | ---> |     • Stale? Abort & retry Phase 1    |
|     • `kosh.db.mutate()` -> Append to   | mpsc |  8. Apply `WriteSet` SQL mutations    |
|       in-memory `WriteSet` (no disk)    |      |  9. Bump versions + emit Mutating Op  |
|  3. `kosh.fail()` -> Drop memory, exit  |      | 10. COMMIT (Release write lock)       |
|  4. Boa exits -> Send TransactionIntent |      | 11. Dispatch post-commit Outbox/Sync  |
+-----------------------------------------+      +---------------------------------------+
```

### 1. Phase 1: Speculative Execution (Zero Write Locks)

Every incoming RPC or hook trigger executes on a worker thread with a read-only SQLite connection from a connection pool—never touching the write lock.

- **Pinned WAL Snapshot:** Rust begins a read transaction (`BEGIN DEFERRED` followed by reading the current global `op_sequence`) to pin a consistent MVCC point-in-time snapshot of the database.
- **In-Memory Write Buffer (`WriteSet`):** When the TypeScript hook calls `kosh.db.mutate(formId, record)`, the Host Bridge does *not* execute SQL. Instead, it validates the payload against the form's `textproto` schema in memory and stages the mutation inside a local `WriteSet` vector and an overlay map keyed by `(form_id, record_id)`.
- **Read-Your-Own-Writes Overlay (`ReadSet`):** When the hook calls `kosh.db.query(formId, filter)`, Rust queries the read-only WAL snapshot, merges any matching staged changes from the in-memory overlay so the script sees its own writes, and logs what it read into a `ReadSet` (recording `(form_id, record_id, row_version)` for point lookups, or `(form_id, table_version)` for filtered range scans).
- **Zero-Cost Rollbacks:** If the hook throws an exception or invokes `kosh.fail(msg)`, Rust simply drops the `WriteSet` and closes the read snapshot. No SQLite write lock was ever acquired, and no disk rollback occurs.

### 2. Phase 2: Pure-Rust Atomic Commit (The Writer Actor)

Once `boa_engine` finishes execution cleanly, the interpreter is torn down (or returned to a warm pool) and the resulting `TransactionIntent` (`snapshot_seq`, `ReadSet`, `WriteSet`) is sent over a bounded `mpsc` channel to a **single dedicated SQLite Writer Actor**. No JavaScript ever executes on this thread.

- **Fast-Path Bypass:** Inside `BEGIN IMMEDIATE`, the Writer Actor checks if the database's current `op_sequence` equals `intent.snapshot_seq`. If no other write committed while Boa was running, there is zero possibility of conflict—Rust skips validation entirely and applies the `WriteSet` immediately.
- **OCC Validation (On Concurrent Writes):** If `op_sequence` advanced, Rust checks the `ReadSet` against current SQLite row versions (and an in-memory per-form write counter for range queries). If any dependency changed, the Writer Actor rolls back the empty transaction and signals the worker thread to **automatically re-run Phase 1** against the fresh snapshot (bounded by `MAX_OCC_RETRIES`, e.g., 3 attempts).
- **Microsecond Commit & Replication Packaging:** If validation passes, the Writer Actor executes the parameterized SQL statements from the `WriteSet`, bumps the touched row/form versions and global `op_sequence`, packages the deterministic **Mutating Domain Operation** frame for Standby Replicas, and executes `COMMIT`. Because this is purely compiled Rust executing prepared statements against an already-validated patch, the lock window stays in the tens to hundreds of microseconds.

### 3. Handling the Two Hard Edge Cases

- **Phantom Reads on Range Queries:** Checking individual row versions catches concurrent edits to existing rows, but misses a *new* row inserted into a table that would have matched a `WHERE` filter (for example, summing all open invoices for a customer credit check). To solve this cleanly without heavy predicate locking, maintain a lightweight in-memory `HashMap<FormId, u64>` (or `HashMap<(FormId, PartitionKey), u64>`) inside the Rust control plane. Any mutation increments that form's counter; any range query in Phase 1 records that counter in its `ReadSet` and validates it in Phase 2.
- **Side-Effecting External Calls (`kosh.network`):** In Kosh, hooks can query external APIs—such as a Customs Authority API to verify a seal hash—via the backend proxy. Running an HTTP call inside a SQLite write lock would stall the entire org for hundreds of milliseconds. Under this two-phase model:
  - **Read-only external lookups** (like verifying a customs hash) run safely in Phase 1 with zero database lock held.
  - **Mutating external calls** (like charging a payment gateway or sending a webhook) must never execute before Phase 2 commits, because an OCC retry would fire them twice. Instead, `kosh.network.dispatch(...)` appends an entry to a transactional `Outbox` inside the `WriteSet`, which an asynchronous Rust worker executes only *after* Phase 2 commits.

### 4. Core Rust Data Structures

Here is the minimal boundary between the concurrent Boa worker pool and the single-threaded Writer Actor:

```rust
pub struct TransactionIntent {
    pub snapshot_seq: u64,
    pub read_set: ReadSet,
    pub write_set: Vec<StagedMutation>,
    pub outbox_events: Vec<OutboxCall>,
}

pub struct ReadSet {
    /// Point lookups: (form_id, record_id) -> expected_row_version
    pub rows: Vec<(String, String, u64)>,
    /// Range/aggregate scans: form_id -> expected_form_write_epoch
    pub forms: Vec<(String, u64)>,
}

pub enum StagedMutation {
    Insert { form_id: String, record_id: String, cols: Vec<(String, SqlValue)> },
    Update { form_id: String, record_id: String, cols: Vec<(String, SqlValue)> },
    StatusTransition { form_id: String, record_id: String, from: String, to: String },
}

pub enum CommitOutcome {
    Committed { new_seq: u64, domain_op_frame: Vec<u8> },
    ConflictRetry { reason: &'static str },
    HardError(KoshError),
}
```

This design preserves Kosh's exact `kosh.db` sandbox ergonomics, eliminates `boa_engine`'s non-JIT interpreter latency from SQLite's critical section, and naturally produces the exact deterministic `WriteSet` needed to feed your **Mutating Domain Operation** replica stream.

Would you like to map out the **Outbox & `kosh.network` retry semantics** next, or design the **hardcoded Rust Double-Entry Ledger / Inventory Host Bridge primitives** that plug into this same `WriteSet`?
