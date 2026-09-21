# Screen 6 — `$.screens.status-graph`

Canonical screen 6. A `$.platform.sandboxed-screen`. Editing one `$.entities.form`'s
`$.entities.status-graph`: its statuses and the transitions between them.

Editing the graph changes an existing form, so everything here is an `$.entities.migration`.

## Behaviour

1. `$.screens.status-graph`
   1. Reached from `$.screens.form-dashboard`, with the form context.
   2. Reads the form's `$.entities.status-graph` and, for each `$.entities.status`, how many live
      `$.entities.record` objects currently occupy it. That count is not decoration: it is what
      makes a removal safe or unsafe.
   3. Access: visible to roles permitting authoring on this `$.entities.form`. Others reach the
      screen read-only from `$.screens.form-dashboard` if at all, since understanding a form's
      workflow is useful to an operator who cannot change it.
   4. Node context:
      1. `$.actions.generate-migration` and `$.actions.apply-migration` both require the
         `$.nodes.primary-node`.
      2. On a `$.nodes.state.disconnected` node the graph is readable and both actions are
         disabled with `$.outcomes.offline-unavailable`.
   5. Shows the graph as statuses and their permitted `$.entities.transition` edges, with each
      status's label, identifier and live record count.
   6. Actions:
      1. Add an `$.entities.status`.
      2. Rename a status's label.
      3. Add or remove an `$.entities.transition`.
         1. Removing a transition does not affect records already past it.
      4. Remove an `$.entities.status`.
         1. If live records occupy it, the screen refuses to generate a migration until the user
            has said what happens to them, and states how many there are.
         2. `$.agent.ask.status-removal`: what are the options — move the occupants to a
            nominated status, block the removal entirely, or something else? The backend applies
            a migration in one atomic transaction, so whatever is chosen has to be expressible as
            part of that migration rather than as a separate cleanup pass.
      5. `$.actions.generate-migration`, producing the change as a reviewable
         `$.entities.migration` and committing it. Nothing has changed in the database yet.
         1. On `$.outcomes.ok`: `$.ui.migration-review` shows the diff and what it does to live
            records.
         2. On `$.outcomes.compile-failed`: the proposed graph was rejected; nothing is
            committed and the errors are shown.
      6. `$.actions.apply-migration`, the explicit second step, confirmed in a
         `$.ui.confirm-dialog`.
         1. On `$.outcomes.ok`: the new graph is live and `$.screens.record-status-change` begins
            offering the new transitions.
         2. On `$.outcomes.migration-pending`: `$.ui.migration-review` stays on screen listing
            the nodes that have not acknowledged, and what eviction would mean for them. The form
            keeps working under the old graph until the migration lands.
         3. On `$.outcomes.rejected-by-hook` or a failure to apply: git revert plus rollback, and
            the reason is shown. Nothing is half-applied.
   7. Leaves to `$.screens.form-dashboard`.
   8. Platform notes:
      1. This is an authoring screen and is specified for `$.ui.app-frame.wide`.
      2. On `$.ui.app-frame.compact` the graph is readable and `$.ui.migration-review` is
         reviewable — an admin in the field may well need to approve a migration from a phone —
         but editing the graph is not offered. Graph editing on a phone is a poor idea, not an
         impossible one, so this is a deliberate omission rather than a technical limit.

2. `$.agent.ask.status-graph-editing`: is this a graphical editor with draggable nodes and
   drawn edges, a list of statuses each with its permitted next statuses, or both with the list as
   the authoritative form? The visual editor is more pleasant and the list is more reviewable as
   a diff, which matters when every change is a `$.platform.commit`.

3. `$.agent.ask.transition-permissions`: may a single `$.entities.transition` carry its own
   permissions, so that only a quality role can move a record from inspection to cleared, and its
   own `$.entities.hook-script` binding? If so, this screen owns that editing and both this
   screen and `$.screens.record-status-change` need more than they currently have.

## Definitions

#### `$.screens.status-graph`

Canonical screen 6: the editor for one `$.entities.form`'s `$.entities.status-graph`, where
statuses are added and removed and permitted transitions are drawn between them. Because the
graph belongs to an existing form, every change here is an `$.entities.migration` and follows the
generate-then-apply model with its connectivity gate. It is also where the awkward case lives:
removing a status that live `$.entities.record` objects currently occupy.

---
