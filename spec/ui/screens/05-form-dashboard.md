# Screen 5 — `$.screens.form-dashboard`

Canonical screen 5. A `$.platform.sandboxed-screen`. The main working screen: one
`$.entities.form`'s records, filtered along both axes. An operator spends the day here and on
`$.screens.record`, so this is the screen whose offline behaviour matters most.

## Behaviour

1. `$.screens.form-dashboard`
   1. Reached from `$.screens.module` by opening a `$.ui.form-card`, with the org, module and
      form context.
   2. Reads, through live queries:
      1. The `$.entities.record` objects of this `$.entities.form` that this node knows about,
         as `$.ui.record-list`.
      2. The form's `$.entities.status-graph`, to populate `$.ui.status-selector` with a count
         against each `$.entities.status`.
   3. Shows both axes, always:
      1. Every row carries a `$.ui.status-indicator` and a `$.ui.data-state-indicator`. They are
         separate columns and are never combined.
      2. `$.ui.status-selector` filters by business `$.entities.status`.
      3. `$.ui.data-state-filter` filters by `$.data-state`: drafts on this device, records held
         by this device, records held elsewhere, uploaded, discarded.
      4. Both filters apply at once. "My unsent drafts that are still in customs hold" is one
         question, not two.
   4. Node context:
      1. On the `$.nodes.primary-node`, `$.ui.record-list` is the whole truth for this form,
         except that `$.data-state.draft` records on other devices are invisible to it — they
         exist nowhere but those devices.
      2. On a `$.nodes.state.connected` `$.nodes.worker-node`, the list is the union of what the
         primary has told this device about and what exists only in `$.storage.record-store`.
      3. On a `$.nodes.state.disconnected` `$.nodes.worker-node`, the list is
         `$.storage.record-store` alone. The screen states plainly that it is showing a local
         copy, when it was last refreshed, and that records may exist that this device has never
         been told about. It does not present a stale list as a complete one.
   5. Can be in one of the following states:
      1. Loading.
      2. Empty, with `$.ui.empty-state`. On a disconnected node the empty state says the device
         has nothing locally, which is a different statement from the form having no records.
      3. Populated.
      4. Read-only, when the user's `$.entities.acl` permits reading records but not creating or
         changing them.
   6. Actions:
      1. Create an `$.entities.record`.
         1. On a `$.nodes.worker-node` the new record is `$.data-state.draft` and private to this
            device, and creation works `$.nodes.state.disconnected`.
         2. On the `$.nodes.primary-node` the new record is `$.data-state.uploaded` immediately.
         3. The record opens on `$.screens.record`.
         4. On `$.outcomes.denied-by-acl`: the control is not offered.
      2. `$.ui.data-state-actions` on a selection of records: `$.actions.upload`,
         `$.actions.claim`, `$.actions.discard`, `$.actions.restore`.
         1. On `$.outcomes.ok`: the affected rows change `$.data-state` in place.
         2. On `$.outcomes.claim-refused`: the rows that were refused are identified
            individually. A bulk action never reports a single aggregate result.
         3. On `$.outcomes.recalled` and `$.outcomes.schema-superseded`: likewise, per record.
         4. On `$.outcomes.rejected-by-hook`: the integrator's message is shown per record, since
            different records can fail for different reasons.
         5. On `$.outcomes.offline-unavailable`: `$.actions.claim` is disabled with that reason;
            `$.actions.upload` and `$.actions.discard` are queued in
            `$.storage.outbound-queue` instead, and the screen says they are queued rather than
            done.
      3. Open the routes to authoring, for roles that permit it:
         `$.screens.status-graph`, `$.screens.form-edit`, `$.screens.form-hooks`.
   7. Leaves to:
      1. `$.screens.record`, by opening a row.
      2. `$.screens.record-status-change`, where a row offers a status change directly.
      3. `$.screens.status-graph`, `$.screens.form-edit`, `$.screens.form-hooks`.
      4. `$.screens.module`.
   8. Platform notes:
      1. On `$.ui.app-frame.wide`, `$.ui.record-list` is a grid with both filters beside it, and
         a selection can span many rows.
      2. On `$.ui.app-frame.compact`, `$.ui.record-list` is a single-column list; the two filters
         collapse into a filter surface that always states what is currently applied, because a
         filtered list that looks empty is the most common way a mobile operator loses
         confidence in an application. `$.ui.data-state-actions` for a selection sit in the
         bottom action area.
      3. The reference cold-chain scenario is the test: a driver's tablet, disconnected for
         hours, must show its own `$.data-state.draft` trip records first and unambiguously,
         because those are the only records that exist there and the only ones at risk.

2. Open questions.
   1. `$.agent.ask.selector-meaning`: canonical screen 5 is described as a record list, a status
      list and a selector. This spec has read the selector as `$.ui.status-selector`. If it means
      something else — a saved view, a column chooser, a record-type selector — say so, because
      it changes the shape of this screen.
   2. `$.agent.ask.alternate-views`: `KoshUI` supplies a Kanban board and `KoshCharts` supplies
      charts. Are a Kanban view over the `$.entities.status-graph` and a chart view alternative
      presentations of this dashboard in the default UI, or are they materials left for an
      integrator to use? Shipping a Kanban view means deciding what a card shows on the second
      axis, which is not obvious.
   3. `$.agent.ask.saved-views`: can a user, or an integrator, save a filter combination as a
      named view, and is it per user or per form?
   4. `$.agent.ask.bulk-limits`: is there a ceiling on how many records one
      `$.ui.data-state-actions` invocation may cover? A depot tablet claiming four hundred
      records at once is a plausible thing for someone to try.

## Definitions

#### `$.screens.form-dashboard`

Canonical screen 5: the working screen for one `$.entities.form`, showing its
`$.entities.record` objects as a `$.ui.record-list` filtered by `$.ui.status-selector` and
`$.ui.data-state-filter`. It is the screen where the two-axis rule earns its keep, the entry
point to `$.screens.record` and to the form's authoring screens, and the place where a
`$.nodes.state.disconnected` device has to be most honest about what it does and does not know.

---
