# Screen 13 — `$.screens.org-script-editor`

Canonical screen 13. A `$.platform.genesis-screen`: hardcoded into the `$.platform.shell`, and
therefore deliberately bare. With `$.screens.master-dashboard` it is the whole bootstrap — an
org you can enter, and a script editor you can author everything else from, including the
schemas and the TSX of the other eleven screens.

Being genesis, its specification is short on purpose. It cannot use any component from the
sandboxed set, and it is allowed to be crude.

## Behaviour

1. `$.screens.org-script-editor`
   1. Reached from:
      1. `$.screens.org-scripts`, by opening or creating an `$.entities.org-script`.
      2. `$.screens.master-dashboard` directly, when the org is in `$.platform.genesis-mode`.
         `$.screens.org-scripts` is a `$.platform.sandboxed-screen` and does not exist then, so
         entering the org arrives here.
   2. Is a `$.platform.code-editor` loaded with type definitions for the backend bridge, the same
      environment an `$.entities.hook-script` runs in, plus whatever the schema-authoring
      interface adds.
   3. Shows the script's trigger configuration alongside the source.
   4. Access: roles permitting org-level authoring.
   5. Node context: `$.actions.save-source` and `$.actions.run-script` require the
      `$.nodes.primary-node`.
   6. Actions:
      1. `$.actions.save-source`.
         1. On `$.outcomes.ok`: the `$.platform.commit` lands and the script is live for its next
            trigger.
         2. On `$.outcomes.compile-failed`: errors against the offending lines; nothing goes
            live.
         3. On `$.outcomes.offline-unavailable` or `$.outcomes.denied-by-acl`: nothing is
            attempted.
      2. `$.actions.run-script`, with the outcomes listed on `$.screens.org-scripts`.
      3. Where the script's run generated an `$.entities.migration`, the result points at it
         rather than applying it. Application stays an explicit, gated act — see
         `$.agent.ask.script-migrations` in `12-org-scripts.md` for where it surfaces.
   7. Leaves to:
      1. `$.screens.org-scripts`.
      2. `$.screens.master-dashboard`, when the org is in `$.platform.genesis-mode` and there is
         no `$.screens.org-scripts` to go back to. Leaving an org and re-entering it is the whole
         of navigation in that mode.
   8. In `$.platform.genesis-mode` this screen carries the bootstrap, so it states what is
      missing rather than presenting an ordinary empty editor: the org has no UI, scripts written
      here can author the schemas and the TSX of the other eleven screens, and the org leaves
      `$.platform.genesis-mode` once that source compiles.
      1. `$.agent.ask.genesis-bootstrap-aid`: does it do anything more than say so — offer the
         default distribution's UI as a starting point, a scaffold, a template script? A blank
         Monaco buffer as the entire onboarding of a new org is defensible for a bootstrap tool
         and indefensible for anything else.
   9. Platform notes:
      1. Specified for `$.ui.app-frame.wide`, on `$.apps.desktop-app` and `$.apps.web-app`.
      2. On `$.ui.app-frame.compact` the source is readable and `$.actions.run-script` is
         available; editing is not offered.
      3. As a `$.platform.genesis-screen` it is hardcoded, so unlike every other editing surface
         in this spec it cannot be replaced by an integrator without rebuilding Kosh. That is the
         price of it being the bootstrap.

2. Open questions.
   1. `$.agent.ask.editor-sameness`, raised in `09-form-hook-editor.md`, is sharpest here. If
      this screen and `$.screens.form-hook-editor` are one editor with different type definitions,
      then one implementation is hardcoded genesis and the other is sandboxed, which is an odd
      thing for one component to be. Confirm whether they are the same or deliberately separate.
   2. `$.agent.ask.genesis-lifetime`, raised in `04-platform.md`: if this screen is eventually
      superseded by a sandboxed editor, most of what is unspecified here can wait. If it is
      hardcoded forever, it needs the rest of the treatment now.

## Definitions

#### `$.screens.org-script-editor`

Canonical screen 13: a `$.platform.code-editor` over one `$.entities.org-script`, typed against
the backend bridge, with the script's trigger shown alongside. It is one of the two
`$.platform.genesis-screen` surfaces, which makes it both the crudest editor in Kosh and the most
important one: it is the tool an empty installation is bootstrapped with, and it is the one
screen an integrator cannot replace.

---
