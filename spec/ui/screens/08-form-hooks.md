# Screen 8 — `$.screens.form-hooks`

Canonical screen 8. A `$.platform.sandboxed-screen`. The list of `$.entities.hook-script` objects
bound to one `$.entities.form`.

## Behaviour

1. `$.screens.form-hooks`
   1. Reached from `$.screens.form-dashboard`, with the form context.
   2. Reads the form's `$.entities.hook-script` list, each with the event it is bound to and its
      current state.
   3. Access: visible only to roles permitting authoring on this `$.entities.form`. Hooks are
      business rules with teeth — one can refuse any action on any record — so seeing them is
      itself a privilege.
   4. Node context: listing works from `$.storage.record-store` offline; creating, binding and
      deleting are `$.actions.save-source` and therefore subject to
      `$.agent.ask.offline-authoring` in `04-platform.md`.
   5. Can be in one of the following states:
      1. Empty, with a `$.ui.empty-state` explaining what a hook is and what it can do.
      2. Populated, one entry per hook showing its name, its bound event, and whether it last
         compiled cleanly.
      3. Read-only.
   6. Actions:
      1. Create an `$.entities.hook-script` and bind it to an event. The known events are
         before-status-change and on-record-commit.
      2. Open one for editing on `$.screens.form-hook-editor`.
      3. Delete one, confirmed in a `$.ui.confirm-dialog` that states the rule will stop being
         enforced from the next commit onwards.
      4. Each is a `$.platform.commit` and can end in `$.outcomes.compile-failed`,
         `$.outcomes.denied-by-acl` or `$.outcomes.offline-unavailable`.
   7. Leaves to `$.screens.form-hook-editor` and `$.screens.form-dashboard`.
   8. Platform notes:
      1. Listing works in every frame. Creating a hook leads to `$.platform.code-editor`, which
         carries the constraints described on `$.screens.form-hook-editor`.

2. Open questions.
   1. `$.agent.ask.hook-enablement`: can a hook be disabled without being deleted? An integrator
      debugging a refused `$.actions.upload` at two in the morning will want that, and it is a
      different thing from deleting and re-adding, because deletion loses the binding.
   2. `$.agent.ask.hook-ordering`, the ordering half of `$.agent.ask.hook-events` in
      `01-entities.md`: when two hooks are bound to one event, what decides which runs first, and
      is it editable here?
   3. `$.agent.ask.hook-drafts`: an `$.entities.agent-user` authoring a hook leaves it on a
      `$.platform.agent-draft-branch`. Does such a hook appear in this list, marked as pending
      review, or is it invisible until merged?

## Definitions

#### `$.screens.form-hooks`

Canonical screen 8: the `$.entities.hook-script` objects bound to one `$.entities.form`, each
with its event binding and compile state, and the route to `$.screens.form-hook-editor`. It is
the inventory of an org's enforced business rules for this form, which is why it is visible only
to roles that may author them.

---
