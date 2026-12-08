# Kosh Model Redesign

- **Notebook:** Kosh (Chat #0 — Model Redesign)
- **Date:** Dec 8, 2026
- **URL:** https://gemini.google.com/app/d583447cddf9cdc9
- **Turns:** 1 user / 1 model
- **Canvas Docs:** 0

---

## User

I took a dump of the chats and got the UX made. I noticed one glaring flaw - record status and state are independent of each other. They are not.

A status has a state property, the way it has "Badge Color" property. State signifies the physical location of the data.

Clearing this misconception based on what I saw in the UX developed by Antigravity by taking chats from this notebook, I foresee another problem that will need to be reworked - The fractal topology.

In the fractal topology, the level n+1 sub-statuses from a node which has downloaded some records would be nested *inside* the level n downloaded status.

Update your model of Kosh to reflect this feedback.

---

## Gemini

Model updated. The "2D Status-State Matrix" framing is retired—`state` is a metadata property of a `Status`, not an independent axis on a record.

### 1. The Corrected Status-State Model

A record only holds a `Status`. Its `State` (`draft`, `uploaded`, `downloaded`, `discarded`) is inherited directly from that status's definition in the form's status graph, the same way `color` (badge color) is:

```protobuf
message StatusNode {
  string status_id = 1;
  string label = 2;
  string badge_color = 3;
  DataState state = 4; // DRAFT | UPLOADED | DOWNLOADED | DISCARDED
  repeated string permitted_transitions = 5;
}
```

What this changes:

- **No independent state toggles:** A record cannot arbitrarily be `(Customs_Inspection, draft)` and `(Customs_Inspection, downloaded)`. If `Customs_Inspection` is defined with `state: DOWNLOADED`, then any record in `Customs_Inspection` physically resides on the assigned worker node.
- **Network movement = Status transition:** Uploading a draft, claiming (downloading) a record, submitting it back, or trashing it are not separate "sync buttons" decoupled from workflow—they are *directed edges* in the status graph between statuses with different `state` properties (e.g., transitioning from `Pending_Inspection [UPLOADED]` → `Customs_Inspection [DOWNLOADED]` → `Inspection_Complete [UPLOADED]`).
- **UX fix:** The Record Screen and Status Graph Editor should never display "Record State" as a separate, independently editable dropdown or badge divorced from Status. `State` is configured once per status node in the Status Graph Management Screen, and the UI derives locality/locking behavior from the current status's `state` property.

### 2. Reworked Fractal Topology (Nested Inside `downloaded` Statuses)

Because `state` belongs to the status node, the fractal topology no longer projects a flat `(status, state)` pair onto a separate 2D stack. Instead, level $n+1$ sub-statuses are nested directly *inside* the level $n$ status whose `state == DOWNLOADED`:

- **Entry into Level $n+1$:** When a record transitions into a level-$n$ status with `state: DOWNLOADED` (e.g., `Customs_Inspection [DOWNLOADED]`), the worker node holding that lease activates a nested status graph scoped *strictly inside* `Customs_Inspection`.
- **Local States Inside the Nested Graph:** Within `Customs_Inspection`, the level $n+1$ sub-primary defines (or instantiates) its own sub-statuses, each carrying its own `state` property relative to the level $n+1$ node:
  - `Awaiting_Seal_Check [UPLOADED]` (resides on the level $n+1$ sub-primary; multi-user actionable for its connected workers)
  - `Seal_Check_In_Progress [DOWNLOADED]` (claimed by a level $n+2$ worker—which can in turn nest a level $n+2$ sub-status graph *inside* `Seal_Check_In_Progress`)
  - `Local_Reject [DISCARDED]` (stays in the level $n+1$ trash bin)
- **Exit / Roll-Up to Level $n$:** The record remains in `Customs_Inspection [DOWNLOADED]` from level $n$'s perspective until all nested level $n+1$ work is complete (and no level $n+2$ `DOWNLOADED` sub-leases remain active). Completing the nested graph triggers the permitted level-$n$ outgoing edge (e.g., `Customs_Inspection [DOWNLOADED]` → `Inspection_Complete [UPLOADED]`), syncing the record and its nested transition audit trail back to level $n$.

```text
Level 0 (Org Primary)
├── Vessel_Inbound [state: UPLOADED]
├── Customs_Inspection [state: DOWNLOADED] ◄── Lease boundary
│   └── Level 1 (Sub-Primary Nested Graph)
│       ├── Awaiting_Seal_Check [state: UPLOADED]
│       ├── Temp_Audit [state: DOWNLOADED] ◄── Sub-lease boundary
│       │   └── Level 2 (Sub-Sub-Primary Nested Graph)
│       │       ├── Probe_Reading [state: UPLOADED]
│       │       └── ...
│       └── Ready_For_Sync [state: UPLOADED]
└── Inspection_Complete [state: UPLOADED]
```

### 3. Immediate Implications for UX & Engine

- **Status Graph Editor:** Needs to support *expandable/nested sub-graphs* exclusively on status nodes where `state == DOWNLOADED`. Non-`DOWNLOADED` statuses are leaf nodes.
- **Record Screen / Breadcrumbs:** A record's active position in a fractal hierarchy is naturally represented as a *status path* (e.g., `Customs_Inspection / Temp_Audit / Probe_Reading`) rather than an abstract depth-indexed tuple, where each segment's `state` property tells the UI who currently holds physical custody at that tier.
- **Transition Validation:** The Rust control plane enforces two simple rules: (1) illegal state jumps (like `UPLOADED` → `DRAFT`) are rejected at *graph-authoring time* when defining edges between `StatusNode`s, and (2) exiting a level-$n$ `DOWNLOADED` status is blocked while any nested level $n+1$ status with `state == DOWNLOADED` is still active.

Would you like to update the `textproto` schema for `StatusNode` and nested sub-graphs next so you can feed a clean spec back to Antigravity for the UX rework?
