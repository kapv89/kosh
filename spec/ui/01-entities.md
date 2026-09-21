# Entities and data states

The things the default UI puts on screen, and the two independent coordinates every
`$.entities.record` sits on.

## The containment hierarchy

An `$.entities.org` contains `$.entities.user` and `$.entities.role`, `$.entities.org-script`,
and `$.entities.module`. A module contains `$.entities.form`. A form contains
`$.entities.field`, a `$.entities.status-graph`, `$.entities.hook-script` and
`$.entities.record`. A record carries field values, one business `$.entities.status`, and one
`$.data-state`.

The thirteen canonical screens are this hierarchy turned into navigation: a list screen and a
detail screen at each level.

## The two axes

1. Every `$.entities.record` has a business `$.entities.status` and a `$.data-state`, and the
   two are unrelated.
   1. The business status is defined per form by the integrator, in the form's
      `$.entities.status-graph`. It answers "where is this in the work".
   2. The data state is one of four fixed platform values. It answers "where does this live and
      who may change it".
   3. A record can be business-status "Cleared" and `$.data-state.draft`, having been created
      offline already in that status. It can equally be business-status "Drafted" and
      `$.data-state.uploaded`.
2. Every screen that shows a record shows both, as two separate indicators: a
   `$.ui.status-indicator` and a `$.ui.data-state-indicator`.
   1. They are never combined into one badge, one column or one colour.
   2. The temptation to combine them is strongest when a form has a business status whose label
      resembles the word draft. That resemblance is a coincidence.

## Movement between data states

1. A record created on a `$.nodes.worker-node` begins as `$.data-state.draft` and is private to
   that node.
2. `$.actions.upload` moves a `$.data-state.draft` record, or a `$.data-state.downloaded` one,
   to `$.data-state.uploaded` on the `$.nodes.primary-node`.
3. `$.actions.claim` moves a `$.data-state.uploaded` record to `$.data-state.downloaded` on the
   requesting node, under an `$.entities.write-lease`.
   1. Claims are serialised at the primary. Two nodes can never hold the same record.
   2. A claim cannot be queued for later. It needs the primary, now.
4. `$.actions.recall` invalidates a download from the primary side. The record returns to
   `$.data-state.uploaded` and the holding node's later upload is refused with
   `$.outcomes.recalled`.
   1. Expiry of an `$.entities.write-lease` is handled by the same mechanism and looks the same
      to the holder.
5. `$.actions.discard` moves a record to `$.data-state.discarded`. It needs no coordination and
   synchronises on the next connection.
6. `$.actions.restore` moves a `$.data-state.discarded` record back to `$.data-state.uploaded`
   before its TTL elapses.

## Schema change

1. Creating a new `$.entities.form` or a new `$.entities.module` is unconstrained by
   connectivity. It is still a `$.platform.commit`.
2. Changing an existing form — its `$.entities.field`, its `$.entities.status-graph` — is an
   `$.entities.migration`, and migrations are gated.
   1. `$.actions.generate-migration` produces the migration and commits it. Nothing has changed
      in the database yet.
   2. `$.actions.apply-migration` is a separate, explicit step.
   3. The primary is marked fully migrated only once acknowledgements are in from peers and
      replicas, on a quorum-plus-eviction rule rather than unanimity. What is acknowledged is
      delivery of the migration, not its application.
3. Operations are not stamped with the schema version they were authored under. Work arriving
   from a device that is behind is refused outright, with `$.outcomes.schema-superseded`.
   1. The UI owes an operator a clear statement that their work was refused because their device
      was behind.
   2. The UI owes an admin a list of which devices are behind.

## Definitions

#### `$.entities.org`

A tenant: one SQLite file, one git repository, one `$.nodes.primary-node`. The org is Kosh's
hard isolation boundary — there is no cross-org query, no cross-org record and no shared
ownership, because isolation is enforced by operating-system file descriptors rather than by a
tenant column. A `$.auth.user` may belong to several orgs with a different `$.entities.role` in
each, and entering one through `$.screens.master-dashboard` sets the context for every screen
below it. Backing up, migrating or deleting an org is literally moving or deleting one file and
one repository, and any screen offering those operations should say so in those terms.

---

#### `$.entities.module`

A named grouping of `$.entities.form` within one `$.entities.org`. Forms carry a module
identifier, so a module is the first level of navigation inside an org and the unit an
integrator uses to keep a large deployment legible. Creating a module is a
`$.platform.commit` and is not gated on connectivity.

---

#### `$.entities.form`

A schema: a set of `$.entities.field` plus a `$.entities.status-graph`, belonging to one
`$.entities.module`. A form is authored as a human-readable textproto instance of a fixed
protobuf metaschema owned by the Rust backend, is stored in the org's git repository, and is
backed by one table in the org's SQLite file. Forms are where Kosh's domain-agnosticism lives:
the default UI knows about forms, and an integrator makes a form called Ocean Inbound BoL.
Creating a form is free; changing one is an `$.entities.migration`.

---

#### `$.entities.field`

A typed column of an `$.entities.form`. A field carries an identifier, a label, a type, and
validation attributes: whether it is required, whether it is unique, and an optional validation
pattern. The UI enforces these when editing an `$.entities.record`, with one honest exception:
uniqueness cannot be fully checked on a disconnected `$.nodes.worker-node`, so a draft that
looks valid offline may still fail on `$.actions.upload`.

`$.agent.ask.field-types`: the examples so far show string, decimal and blob types. What is the
complete field type enum, and which types need a bespoke input on `$.screens.record` rather than
whatever `FormRenderer` does by default?

---

#### `$.entities.status`

A node in an `$.entities.form`'s `$.entities.status-graph`, carrying an identifier, a label and
the set of statuses it may move to. A status is the record's position in its business workflow
and is one of the two axes in the two-axis rule; it has nothing to do with `$.data-state`.
Statuses are defined by the integrator per form, so the default UI never hardcodes a status name.

---

#### `$.entities.status-graph`

The directed graph of an `$.entities.form`'s statuses and the permitted transitions between
them. Transitions that are not in the graph are impossible rather than merely forbidden, which
is why `$.screens.record-status-change` offers only the permitted next statuses instead of
offering everything and rejecting the bad ones. The graph is edited on
`$.screens.status-graph`, and editing it is an `$.entities.migration`.

---

#### `$.entities.transition`

One permitted edge of an `$.entities.status-graph`: a move from one `$.entities.status` to
another. A transition is what `$.actions.status-change` performs, and it is the point at which a
before-status-change `$.entities.hook-script` may veto the move with `$.outcomes.rejected-by-hook`.

`$.agent.ask.transition-metadata`: does a transition carry anything of its own — its own
permissions, its own hooks, required fields, a required comment — or is it only a pair of
statuses?

---

#### `$.entities.record`

One row of an `$.entities.form`: a set of `$.entities.field` values, one business
`$.entities.status`, and one `$.data-state`. The record is the thing an operator spends the day
on, and `$.screens.record` is the screen it is spent on. Every rule about offline work, leases,
claims and refusals exists to keep exactly one node authoritative for a record at a time.

---

#### `$.entities.hook-script`

Synchronous TypeScript bound to an event on one `$.entities.form`, stored as source in the org's
git repository and executed by the backend's Boa interpreter inside the same transaction as the
action that fired it. A hook can read and stage writes through the backend bridge and can refuse
the whole action with a message, which the UI shows verbatim as `$.outcomes.rejected-by-hook`.
Because the hook runs inside the transaction, a refusal is always clean: nothing is half-saved,
and the UI never needs a partially-saved state.

`$.agent.ask.hook-events`: the known events are before-status-change and on-record-commit. What
is the complete event list, and when several hooks are bound to one event, what decides their
order?

---

#### `$.entities.org-script`

TypeScript at `$.entities.org` level rather than form level, run ad hoc, on a schedule, or by
another trigger. Org scripts are also the planned home of the schema-authoring interface, so
creating forms and generating migrations can happen from a script as well as from
`$.screens.form-edit`. They are listed on `$.screens.org-scripts` and edited on
`$.screens.org-script-editor`, which is one of the two genesis screens.

---

#### `$.entities.user`

A member of an `$.entities.org`, human or `$.entities.agent-user`, holding cryptographic keys and
one or more `$.entities.role`. Users live in one table with one access-control mechanism
regardless of kind, which is the point: an agent cannot be given a capability that no human role
has. A user is created by an admin on the primary, which produces the `$.auth.enrolment-qr` that
binds a device to the identity.

---

#### `$.entities.agent-user`

An `$.entities.user` that is an AI actor rather than a person. It is registered in the same
table, holds its own keys, is bound by the same `$.entities.acl`, and cannot exceed what an
equivalent human role could do. Its authored changes land on a `$.platform.agent-draft-branch`
rather than on the main branch, and every mutation it makes is stamped with its identity in both
git and the audit log. From the UI's point of view an agent is a user that happens never to open
a screen — except where a human is asked to review its work.

---

#### `$.entities.role`

A named bundle of permissions held by an `$.entities.user` within one `$.entities.org`. Roles are
what `$.screens.master-dashboard` shows on each `$.ui.OrgCard`, and what decides whether a screen
is visible, editable or read-only. The same role machinery governs humans and agents.

---

#### `$.entities.acl`

The access-control rules attached to an `$.entities.role`: which schemas it may read and write,
and which rows within them. Kosh supports granular schema permissions and row-level security, and
an `$.entities.agent-user` may additionally hold a scoped bypass token that lets it auto-merge
within one UI module while remaining barred from, say, financial schemas.

`$.agent.ask.permission-model`: the spec cannot describe `$.screens.org-access-control` properly
without the permission model. What are the verbs, what scopes do they apply at (org, module,
form, status, field, row), does anything inherit, and how is a scoped bypass token expressed to
the admin editing it?

---

#### `$.entities.write-lease`

The `$.nodes.primary-node`'s signed, TTL-bound grant of exclusive edit rights on one
`$.entities.record` to one node. The lease is the mechanism behind `$.data-state.downloaded`:
while it is held, the record is locked against remote overwrite, and no second node can obtain
one. Leases are themselves replicated operations, so a failover does not lose track of who holds
what. Expiry and `$.actions.recall` are the same code path and look the same to the holder.

---

#### `$.entities.migration`

A generated change to an existing `$.entities.form`'s schema, produced by
`$.actions.generate-migration` and put into effect by the separate, explicit
`$.actions.apply-migration`. Migrations are gated on connectivity to peers and replicas and
complete on a quorum-plus-eviction rule; until then the action's outcome is
`$.outcomes.migration-pending`. Work arriving afterwards from a device that never received the
migration is refused with `$.outcomes.schema-superseded`, and the UI must be able to tell both
sides of that story.

---

#### `$.data-state.draft`

A `$.entities.record` created on an edge device and not yet sent. It exists only in that node's
`$.storage.record-store` and is invisible to the rest of the `$.entities.org`, including to
admins. Its only network transition is `$.actions.upload`. Drafts are the reason a
`$.nodes.worker-node` can work through three hundred kilometres with no coverage, and the reason
every record list must say plainly which of its rows exist nowhere but here.

---

#### `$.data-state.uploaded`

A `$.entities.record` received and verified by the `$.nodes.primary-node`. It is subject to the
org's rules, triggers and multi-user work, and it is visible to everyone whose `$.entities.acl`
permits. This is the normal resting state of a record. An edge node that wants to change it must
first take it to `$.data-state.downloaded` through `$.actions.claim`.

---

#### `$.data-state.downloaded`

A `$.entities.record` claimed by one edge node under an `$.entities.write-lease`. It remains
visible to the rest of the org but is locked against remote overwrite, and it is fully usable
offline on the holding node, including for signature capture. It returns to
`$.data-state.uploaded` when the holder runs `$.actions.upload`, or when an admin runs
`$.actions.recall`. Because the primary serialises claims, this state is the whole of Kosh's
concurrency control, and it is why no merge interface exists.

---

#### `$.data-state.discarded`

A soft-deleted `$.entities.record`, stamped with a TTL, sitting in the org's trash until the TTL
elapses. Discarding needs no coordination and propagates to the primary on the next connection.
A discarded record is visible but read-only, and `$.actions.restore` brings it back while the TTL
lasts.

`$.agent.ask.trash-home`: discarded records need a screen to be listed and restored on. Is that a
data-state filter on `$.screens.form-dashboard`, an org-level trash surface, or both? Who sets
the TTL, and where?

---

#### `$.actions.upload`

Sends a `$.data-state.draft` or `$.data-state.downloaded` `$.entities.record` to the
`$.nodes.primary-node`, where it becomes `$.data-state.uploaded`. This is the action that
carries a day's offline work back into the org, so it is also the action with the widest set of
failures: it can be refused with `$.outcomes.recalled` if the lease was revoked while the device
was away, with `$.outcomes.schema-superseded` if the device missed an `$.entities.migration`,
with `$.outcomes.rejected-by-hook` if a hook says no, or with `$.outcomes.invalid-input` where a
uniqueness constraint could not be checked offline. Unlike `$.actions.claim`, an upload can be
queued in `$.storage.outbound-queue` and attempted when connectivity returns.

---

#### `$.actions.claim`

Asks the `$.nodes.primary-node` for an `$.entities.write-lease` on a `$.data-state.uploaded`
`$.entities.record`, so that it becomes `$.data-state.downloaded` on this node and can be edited
offline. The primary serialises claims and answers yes or no; a refusal is
`$.outcomes.claim-refused`, never a merge. A claim cannot be queued: without the primary there
is nobody to grant it, so offline the action is shown disabled with
`$.outcomes.offline-unavailable` as its reason.

---

#### `$.actions.recall`

An admin's invalidation, from the `$.nodes.primary-node`, of an outstanding
`$.entities.write-lease`. The record returns to `$.data-state.uploaded` and becomes claimable
again immediately. If the recalled device resurfaces later with edits, its `$.actions.upload` is
refused with `$.outcomes.recalled` — the edits are not merged, and the spec must show both the
admin's side of this and the operator's.

`$.agent.ask.recall-home`: recall is an admin power with no screen assigned to it. Does it belong
on `$.screens.org-access-control`, on `$.screens.form-dashboard` filtered to held records, on the
`$.screens.record` of the held record when viewed from the primary, or on a devices surface that
does not exist yet?

---

#### `$.actions.discard`

Soft-deletes an `$.entities.record`, moving it to `$.data-state.discarded` with a TTL. It works
offline and needs no coordination, which makes it one of the few destructive actions that is
always available. Because it is reversible through `$.actions.restore` until the TTL elapses, it
is confirmed once in a `$.ui.confirm-dialog` rather than guarded more heavily.

---

#### `$.actions.restore`

Returns a `$.data-state.discarded` `$.entities.record` to `$.data-state.uploaded` before its TTL
elapses. After the TTL there is nothing to restore.

---

#### `$.actions.status-change`

Moves an `$.entities.record` along one `$.entities.transition` of its
`$.entities.status-graph`. Only transitions permitted from the current `$.entities.status` are
ever offered. The move, any before-status-change `$.entities.hook-script`, and the write all run
in one transaction, so a veto rolls the whole thing back and the record is exactly as it was.
The action is performed on `$.screens.record-status-change` and is also reachable from
`$.screens.record`.

---

#### `$.actions.generate-migration`

Produces an `$.entities.migration` from a proposed change to an existing `$.entities.form` and
commits it to the org's repository. Nothing in the database changes. This is deliberately
separate from `$.actions.apply-migration`, on the same model as a generated database migration
in ordinary development: the change is reviewable as a diff before it is real.

---

#### `$.actions.apply-migration`

Puts a generated `$.entities.migration` into effect. The backend diffs the new schema against
the live one and issues the schema changes inside a single atomic transaction; failure means a
git revert plus a rollback, with nothing half-applied. The action is gated on connectivity to
peers and replicas and resolves on a quorum-plus-eviction rule, so its immediate outcome is
frequently `$.outcomes.migration-pending` rather than `$.outcomes.ok`, and the screen must keep
showing who has not yet acknowledged.

---
