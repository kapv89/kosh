# SQLite Concurrency in Kosh Architecture

- **Notebook:** Kosh (Chat #8)
- **Date:** Oct 23, 2026
- **URL:** https://gemini.google.com/app/3606307ed0828a02
- **Turns:** 1 user / 1 model
- **Canvas Docs:** 0

---

## User

How does sqlite handle concurrent reads and writes?

---

## Gemini

Based on the provided sources, SQLite handles concurrent reads and writes—and is further optimized within the Kosh architecture—through the following mechanisms:

### 1. Write-Ahead Log (WAL) Mode

- **Concurrent Readers & Single Writer:** SQLite in Write-Ahead Log (WAL) mode enables multiple concurrent readers alongside a dedicated single writer.
- **Write Locking Limits:** Because SQLite is a file-based database, it can suffer from write-locking if subjected to heavy multi-user transactional write loads that exceed its single-writer WAL mode limits.

### 2. Architectural Mitigations in Kosh

To work within SQLite's single-writer concurrency model and eliminate write bottlenecks across an enterprise deployment, the Kosh architecture layers several structural strategies around SQLite:

- **1:1 File-Level Tenant Isolation:** Rather than using a monolithic shared database where multiple organizations compete for the same write lock, Kosh assigns a dedicated physical SQLite file to each tenant organization (e.g., `/data/org_a.sqlite`). This ensures that write contention *across* different organizations is mathematically zero.
- **Single Host Node Authority:** The physical SQLite database is restricted strictly to the authoritative Host/Primary Node, which eliminates distributed write collisions across the local network.
- **Pure-Rust ACID Transaction Wrapper:** Within the shared Rust control plane, multi-step mutations (such as those triggered by `boa_engine` JavaScript hooks or `wasmtime` modules) are executed inside a strict, isolated single-transaction SQLite wrapper. Staged writes (`kosh.db.mutate`) occur within the active transaction block and are either deterministically committed or atomically rolled back upon an error.
- **2D Status-State Matrix & Exclusive Write Leases:** To prevent concurrent write collisions and overwrites from remote edge workers, Kosh implements Optimistic Concurrency Control (OCC) and a 2D ownership state machine:
  - **`draft`:** Offline edge workers write locally to their own device's ephemeral SQLite cache without contending for the primary database.
  - **`downloaded` (Exclusive Edge Lease):** When an edge worker claims a record from the Primary Node, the Primary issues a cryptographically signed, single-owner write lease with a Time-To-Live (TTL). This locks the record on the Primary Node to prevent remote concurrent overwrites until the worker syncs their updates back to the `uploaded` state.
- **Standby Read Replicas:** For high availability and read scaling in cloud SaaS deployments, the Primary Node streams sequenced, mutating domain operations to Standby Replica Nodes, which replay the transactions against their own independent SQLite database files. Once a quorum of replicas acknowledges the operation, the state is marked safe for reading.
