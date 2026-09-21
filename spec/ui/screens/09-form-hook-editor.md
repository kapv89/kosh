# Screen 9 — `$.screens.form-hook-editor`

Canonical screen 9. A `$.platform.sandboxed-screen`. Editing one `$.entities.hook-script`.

## Behaviour

1. `$.screens.form-hook-editor`
   1. Reached from `$.screens.form-hooks`, with the form and hook context.
   2. Is a `$.platform.code-editor` loaded with type definitions for the **backend** bridge, not
      for the `$.platform.endowments`. A hook runs in the backend interpreter, where the
      capabilities are a scoped query, a staged mutation and a refusal that carries a message. It
      has no filesystem, no network, no process access.
   3. Shows the hook's event binding alongside the source, because the same code means different
      things bound to different events.
   4. Access: roles permitting authoring on this `$.entities.form`.
   5. Node context: `$.actions.save-source` requires the `$.nodes.primary-node`, subject to
      `$.agent.ask.offline-authoring`.
   6. Actions:
      1. `$.actions.save-source`, which lints, compiles and commits.
         1. On `$.outcomes.ok`: the `$.platform.commit` lands on the main branch and the hook is
            enforced from the next matching event onwards. The screen says that plainly — a
            saved hook is a live rule, not a draft.
         2. On `$.outcomes.compile-failed`: errors are shown against the offending lines and
            nothing goes live. The banned-global case is distinguished from an ordinary type
            error, because the code is valid TypeScript and the author needs to know which rule
            it broke.
         3. On `$.outcomes.denied-by-acl` or `$.outcomes.offline-unavailable`: nothing is
            attempted.
      2. Change the event binding.
   7. Leaves to `$.screens.form-hooks`.
   8. Platform notes:
      1. Specified for `$.ui.app-frame.wide`, on `$.apps.desktop-app` and `$.apps.web-app`.
      2. On `$.ui.app-frame.compact` the source is readable, so that someone can see why their
         `$.actions.upload` was refused, and editing is not offered. A phone keyboard is not a
         place to write a rule that can block a depot.

2. Open questions.
   1. `$.agent.ask.hook-testing`: can a hook be test-executed from this screen against a chosen
      `$.entities.record` without committing? The backend already test-executes agent-authored
      code before merging, so the capability exists somewhere. Writing a rule that refuses
      actions with no way to try it first is an unpleasant way to work.
   2. `$.agent.ask.editor-history`: every save is a `$.platform.commit` and Kosh has single-step
      rollback to any verified commit. Is that history visible from inside this editor — previous
      versions, who committed them, a way back — or does it live wherever
      `$.agent.ask.history-home` in `04-platform.md` is answered?
   3. `$.agent.ask.editor-sameness`: is this screen the same editor as
      `$.screens.org-script-editor` with different type definitions loaded, or two different
      surfaces? If it is one, the difference between them is a parameter, and only one of them
      can be a `$.platform.genesis-screen`.

## Definitions

#### `$.screens.form-hook-editor`

Canonical screen 9: a `$.platform.code-editor` over one `$.entities.hook-script`, typed against
the backend bridge rather than the frontend `$.platform.endowments`, with the hook's event
binding shown alongside. Saving here is `$.actions.save-source`: a lint, a compile, a
`$.platform.commit`, and a rule that is enforced from the next matching event onwards.

---
