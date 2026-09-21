# Screen 4 — `$.screens.module`

Canonical screen 4. A `$.platform.sandboxed-screen`. The list of one `$.entities.module`'s forms.

## Behaviour

1. `$.screens.module`
   1. Reached from `$.screens.org` by opening a `$.ui.module-card`. The org and module context
      arrive with it.
   2. Reads the module's `$.entities.form` list through a live query.
   3. Access:
      1. A user sees the forms their `$.entities.acl` permits.
      2. Creating a form appears only for roles permitting authoring.
   4. Node context:
      1. On a `$.nodes.state.disconnected` node the list comes from
         `$.storage.record-store` and is marked as possibly incomplete.
   5. Can be in one of the following states:
      1. Empty — a `$.ui.empty-state` offering to create the first `$.entities.form`.
      2. Populated — one `$.ui.form-card` per form. A form with an `$.entities.migration` in
         progress says so on its card, because that fact changes what a user should expect when
         they open it.
      3. Read-only.
   6. Actions:
      1. Create an `$.entities.form`. A new form is unconstrained by connectivity — it adds
         rather than changes — and is still a `$.platform.commit`.
         1. On `$.outcomes.ok`: the form appears and can be opened.
         2. On `$.outcomes.compile-failed`: the definition was rejected and nothing is committed.
         3. On `$.outcomes.denied-by-acl`: the control is not offered.
      2. Edit the module's own name and description, which is a change and therefore subject to
         the same commit rules.
   7. Leaves to:
      1. `$.screens.form-dashboard`, by opening a `$.ui.form-card`.
      2. `$.screens.org`.

2. `$.agent.ask.module-packaging`: a module is the obvious unit for an integrator to build once
   and reuse across deployments. Is there such a thing as exporting or importing a module — its
   forms, status graphs, hooks and the UI that goes with them — and if so, does it belong on this
   screen? Nothing in the architecture forbids it, and nothing in it promises it either.

## Definitions

#### `$.screens.module`

Canonical screen 4: the `$.entities.form` objects inside one `$.entities.module`, shown as
`$.ui.form-card` objects, with the route onward to each form's `$.screens.form-dashboard`.
Creating a form here is free of the connectivity gate that governs changing one, which makes this
screen the cheapest place in Kosh to start modelling a domain.

---
