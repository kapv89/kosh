# Screen 10 — `$.screens.record`

Canonical screen 10. A `$.platform.sandboxed-screen`. One `$.entities.record`. With
`$.screens.form-dashboard`, this is where an operator spends the day, and it is where every
refusal in the `$.outcomes` catalogue can surface.

## Behaviour

1. `$.screens.record`
   1. Reached from:
      1. `$.screens.form-dashboard`, by opening a row.
      2. Creating a new `$.entities.record`, which opens here.
      3. `$.screens.record-status-change`, on returning.
   2. Shows one `$.entities.record` of one `$.entities.form`, through `$.ui.record-form`.
   3. Shows the record's `$.entities.status` and its `$.data-state` as two separate indicators —
      a `$.ui.status-indicator` and a `$.ui.data-state-indicator`. They are never combined into
      a single badge.
   4. Can be in one of the following states:
      1. **Editable.** All of the following hold:
         1. The `$.auth.user` has an `$.entities.role` whose `$.entities.acl` permits editing
            this `$.entities.form`.
         2. The record is `$.data-state.draft` on this node, or `$.data-state.downloaded` to this
            node, or this node is the `$.nodes.primary-node` and the record is
            `$.data-state.uploaded`.
      2. **Read-only, held elsewhere.** The record is `$.data-state.downloaded` by another node.
         `$.ui.read-only-notice` says so and offers nothing but waiting or asking an admin for
         `$.actions.recall`.
      3. **Read-only, not permitted.** The user's roles do not permit editing. The notice says
         that, rather than leaving the user to guess.
      4. **Read-only, discarded.** The record is `$.data-state.discarded`. `$.actions.restore` is
         offered while its TTL lasts.
      5. **Read-only, not held here.** The node is `$.nodes.state.disconnected` and the record is
         `$.data-state.uploaded` — this device has a copy from `$.storage.record-store` but no
         authority over it. The notice says the copy may be stale and that claiming it needs the
         `$.nodes.primary-node`.
      6. Each of these is a different situation with a different next step, so each has its own
         wording. A single generic read-only treatment would be a failure of the interface.
   5. Actions on the record's content:
      1. Edit fields, subject to the `$.entities.field` validation from the metaschema.
      2. Save.
         1. On `$.outcomes.invalid-input`: the offending field inputs are marked individually.
            Uniqueness is the case to be careful with — it cannot be fully checked on a
            `$.nodes.state.disconnected` node, so a `$.data-state.draft` that saved cleanly can
            still fail later on `$.actions.upload`, and the message must blame the value rather
            than the device.
         2. On `$.outcomes.rejected-by-hook`: nothing is saved and the integrator's message is
            shown verbatim.
         3. On `$.outcomes.denied-by-acl`: the screen was not editable and the action was not
            offered.
         4. On `$.outcomes.out-of-fuel`: a heavy-compute module invoked by the save exhausted its
            budget and the transaction rolled back; the message says so rather than reporting a
            generic failure.
   6. Actions on the record's `$.data-state`, through `$.ui.data-state-actions`:
      1. `$.actions.claim`, offered when the record is `$.data-state.uploaded` and this node is
         not the `$.nodes.primary-node`.
         1. The node asks the primary for an `$.entities.write-lease`.
         2. On `$.outcomes.ok`: the record becomes `$.data-state.downloaded` to this node and the
            screen becomes editable.
         3. On `$.outcomes.claim-refused`: the screen stays read-only and says the record is held
            elsewhere.
         4. On `$.outcomes.offline-unavailable`: the action is shown disabled with the reason. A
            claim cannot be queued.
      2. `$.actions.upload`, offered when the record is `$.data-state.draft` or
         `$.data-state.downloaded` on this node.
         1. On `$.outcomes.ok`: the record becomes `$.data-state.uploaded` and, if it was
            downloaded, the lease is released.
         2. On `$.outcomes.recalled`: the lease was invalidated while this node was away. The
            work is refused, not merged. The screen says what was refused and that it will not be
            merged — see `$.agent.ask.recalled-work-salvage` in `05-outcomes.md` for what happens
            to the edits.
         3. On `$.outcomes.schema-superseded`: this device missed an `$.entities.migration`. The
            message says the device was behind, not that the work was wrong.
         4. On `$.outcomes.rejected-by-hook` or `$.outcomes.invalid-input`: as for save.
         5. On `$.outcomes.offline-unavailable`: the upload enters
            `$.storage.outbound-queue` and the screen says it is queued, not that it is done.
      3. `$.actions.discard`, confirmed in a `$.ui.confirm-dialog` that states the TTL and that
         `$.actions.restore` exists. It works offline and needs no coordination.
      4. `$.actions.restore`, offered while a `$.data-state.discarded` record's TTL lasts.
   7. Actions on the record's `$.entities.status`:
      1. Change status, which goes to `$.screens.record-status-change`.
      2. Available only when the record is editable by this node, by the same conditions as
         above.
   8. Node context:
      1. On the `$.nodes.primary-node`, an `$.data-state.uploaded` record is directly editable
         and no claim is involved.
      2. On a `$.nodes.state.connected` `$.nodes.worker-node`, editing requires the record to be
         `$.data-state.draft` here or `$.data-state.downloaded` here.
      3. On a `$.nodes.state.disconnected` `$.nodes.worker-node`, drafts and downloaded records
         are fully editable, including signature capture; everything else is read-only and marked
         as a possibly stale local copy.
   9. Leaves to:
      1. `$.screens.record-status-change`.
      2. `$.screens.form-dashboard`.
   10. Platform notes:
       1. On `$.ui.app-frame.compact`, `$.ui.data-state-actions` sit in the bottom action area
          within thumb reach, and the two indicators sit together at the top where they are read
          before anything else.
       2. On `$.apps.mobile-app` the process can be killed at any moment, so field edits are
          written to `$.storage.record-store` as they are entered rather than held in memory
          until save. Reopening the record resumes exactly where the operator left off.
       3. On `$.ui.app-frame.wide` the same content is a single column with the actions in a
          toolbar; nothing about the record differs between the apps except its frame.

2. Open questions.
   1. `$.agent.ask.record-history`: does this screen show a record's history — who changed what,
      when, which node it was on, which `$.entities.transition` it went through? The audit log
      exists in the backend and is stamped per mutation. This is the obvious place to read it
      from, and it is also the thing a regulated customer will ask for first.
   2. `$.agent.ask.attachments`: a `$.entities.field` can be a blob. What does that look like on
      this screen — a file picker, a camera capture, a preview — and where does the data go on a
      `$.nodes.state.disconnected` device, given that a blob may be large and
      `$.storage.outbound-queue` has to carry it?
   3. `$.agent.ask.signature-capture`: the architecture mentions signature capture on
      `$.data-state.downloaded` records, and it is exactly the thing a cold-chain handover needs.
      Drawing a signature needs pointer or touch input against a canvas, which no endowment in
      `04-platform.md` provides. Is there a component in `KoshUI` for it, or is this a gap in the
      endowment surface?
   4. `$.agent.ask.record-layout`, raised in `06-ui-components.md`, is felt here: is the field
      layout derived from field order, or configurable per form?

## Definitions

#### `$.screens.record`

Canonical screen 10: one `$.entities.record`, its `$.entities.field` values in a
`$.ui.record-form`, its business `$.entities.status` and its `$.data-state` shown as two separate
indicators, and the actions that move it along either axis. It is read-only for four unrelated
reasons, each with its own `$.ui.read-only-notice`, and it is the screen where an operator learns
that their claim was refused, their lease was recalled, or their device was behind.

---
