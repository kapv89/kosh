# Screen 7 — `$.screens.form-edit`

Canonical screen 7. A `$.platform.sandboxed-screen`, decided deliberately: the form editor is
not part of the bootstrap and does not need to be.

Editing a form's fields changes an existing schema, so this screen is the one where the
`$.entities.migration` machinery is most visible.

## Behaviour

1. `$.screens.form-edit`
   1. Reached from `$.screens.form-dashboard`, with the form context.
   2. Reads the `$.entities.form` definition — its name, its `$.entities.module`, and its
      `$.entities.field` list with each field's identifier, label, type and validation
      attributes.
   3. Access: visible only to roles permitting authoring on this form.
   4. Node context: `$.actions.generate-migration` and `$.actions.apply-migration` require the
      `$.nodes.primary-node`; offline the definition is readable and both are disabled with
      `$.outcomes.offline-unavailable`.
   5. Can be in one of the following states:
      1. Clean — the definition on screen matches the committed one.
      2. Modified — changes are staged but no `$.entities.migration` has been generated.
      3. Generated — a migration exists and `$.ui.migration-review` is showing it. The form is
         still live under its old schema.
      4. Applying — `$.outcomes.migration-pending`, with the unacknowledged nodes listed.
      5. Failed — the errors from `$.outcomes.compile-failed` or from a refused application, with
         nothing committed or applied.
   6. Actions:
      1. Add an `$.entities.field`.
      2. Change a field's label, type or validation attributes — whether it is required, whether
         it is unique, its validation pattern.
         1. Making an existing field required, or unique, can conflict with live data. The screen
            says how many `$.entities.record` objects would violate the new rule before a
            migration is generated, not after it fails.
      3. Remove a field. The screen states that the column and its data go, and confirms in a
         `$.ui.confirm-dialog`.
      4. `$.actions.generate-migration`, committing the migration without changing the database.
      5. `$.actions.apply-migration`, the explicit second step, with the same outcomes as on
         `$.screens.status-graph`: `$.outcomes.ok`, `$.outcomes.migration-pending`, or a clean
         failure with a git revert and a rollback.
      6. Throughout, `$.ui.migration-review` shows the change as a diff, its effect on live
         records, which nodes have acknowledged, which have not, and what evicting the
         stragglers would mean for them.
   7. Leaves to `$.screens.form-dashboard`.
   8. Platform notes:
      1. An authoring screen, specified for `$.ui.app-frame.wide`.
      2. On `$.ui.app-frame.compact` the definition and `$.ui.migration-review` are readable and
         `$.actions.apply-migration` can be approved, so that an org whose
         `$.nodes.primary-node` is a phone is not stuck. Field editing is not offered there.

2. Why the migration story is told on this screen in full.
   1. Kosh does not stamp operations with the schema version they were authored under. After a
      migration lands, a device that never received it has its work refused with
      `$.outcomes.schema-superseded` and there is no way to translate that work forward.
   2. So the user generating a migration is making a decision with a cost to people who are not
      in the room — the driver whose tablet has had no coverage since Tuesday. The screen shows
      which devices have not acknowledged and what evicting them means, and it does so before the
      migration is applied rather than reporting it afterwards.

3. Open questions.
   1. `$.agent.ask.form-edit-vs-scripts`: an `$.entities.org-script` is to gain a schema-authoring
      interface with bidirectional conversion to the metaschema. How does this screen relate to
      it — does the screen write the schema directly, generate script code, or both with
      round-tripping? If both, this screen needs a code mode using `$.platform.code-editor`, and
      the question of which representation wins on a conflict has to be answered.
   2. `$.agent.ask.form-edit-mode`: is a drag-and-drop field builder wanted alongside a code
      mode, or is one of them enough?
   3. `$.agent.ask.field-types`, raised in `01-entities.md`, is felt here first: this screen
      cannot offer a type chooser without the complete type list.

## Definitions

#### `$.screens.form-edit`

Canonical screen 7: the editor for one `$.entities.form` and its `$.entities.field` list. It is
sandboxed rather than a `$.platform.genesis-screen` by an explicit decision. Every change it
makes to an existing form is an `$.entities.migration`, generated and then applied in two
separate steps, gated on peer and replica acknowledgement, and visible throughout in
`$.ui.migration-review`. It is the screen where the cost of Kosh's no-version-stamping decision
is paid by whoever presses apply.

---
