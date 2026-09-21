# Screen 1 — `$.screens.master-dashboard`

Canonical screen 1. A `$.platform.genesis-screen`, and therefore deliberately bare: it is
hardcoded into the `$.platform.shell`, cannot use any `$.platform.sandboxed-screen` component,
and exists so that a Kosh installation with an empty repository can still be entered.

## Behaviour

1. `$.screens.master-dashboard`
   1. Reached from:
      1. `$.screens.splash`, when `$.auth.state.authenticated`.
      2. `$.screens.new-private-key`, on success.
      3. Leaving an `$.entities.org`, from `$.screens.org` or, in
         `$.platform.genesis-mode`, from `$.screens.org-script-editor`.
   2. Reads `$.storage.org-cache`: the `$.entities.org` objects this `$.auth.user` can enter and
      the `$.entities.role` held in each.
      1. The read is local, so this screen works on a `$.nodes.state.disconnected` node.
   3. Can be in one of the following states:
      1. There are no `$.entities.org` in `$.storage.org-cache`.
         1. A `$.ui.no-org-component` is shown with the `$.ui.create-org-button`.
      2. There are `$.entities.org` objects in `$.storage.org-cache`.
         1. One `$.ui.OrgCard` is shown per org, containing the name of the org and the
            `$.auth.user`'s `$.entities.role` in it.
         2. An org in `$.platform.genesis-mode` says so on its card, because entering it leads
            somewhere different.
         3. The `$.ui.create-org-button` remains available.
   4. Actions:
      1. Enter an org. Sets the org context, then routes by the org's mode.
         1. Ordinarily, goes to `$.screens.org`.
         2. If the org is in `$.platform.genesis-mode`, goes to
            `$.screens.org-script-editor` instead. `$.screens.org` is a
            `$.platform.sandboxed-screen` and does not exist yet; this screen and the script
            editor are the only two that do. This is the bootstrap path, and it is the reason
            these two screens are the genesis pair.
         3. On `$.outcomes.denied-by-acl`, when the user's roles in that org have been withdrawn
            since the cache was last filled: the org cannot be entered and the card says so
            rather than disappearing silently.
      2. Create an `$.entities.org`, through the `$.ui.create-org-button`. This device becomes
         the new org's `$.nodes.primary-node`.
         1. On `$.outcomes.ok`: the org appears in `$.storage.org-cache` and the user enters
            it. A newly created org has no compiled UI, so it is in `$.platform.genesis-mode`
            and entering it arrives at `$.screens.org-script-editor` — unless the answer to
            `$.agent.ask.genesis-org-creation` in `04-platform.md` is that the default
            distribution's UI is copied in at creation.
      3. `$.actions.enrol-device`, joining an org an admin has created a user in.
         1. Requires `$.nodes.state.connected`; otherwise `$.outcomes.offline-unavailable`.
         2. See the enrolment questions below; this action's presence on this screen is not
            settled.
   5. Platform notes:
      1. This is the screen on which `$.apps.mobile-app` and `$.apps.desktop-app` offer the
         choice of behaving as a `$.nodes.replica-node` rather than the default
         `$.nodes.ActorNode`, since that choice is made after login and before entering an org.
      2. `$.apps.web-app` does not offer that choice; its host node's role is fixed.
      3. On `$.ui.app-frame.compact` the org cards are a single-column list; the frame's back
         affordance at this depth leaves the application rather than going anywhere.
   6. Leaves to:
      1. `$.screens.org`.
      2. `$.screens.org-script-editor`, when the org is in `$.platform.genesis-mode`.

2. Questions this screen cannot answer on its own.
   1. `$.agent.ask.dashboard-is-org-list`: the canonical screen 1 is named the org list and this
      screen is named the master dashboard. The spec treats them as the same screen under the
      sample's name. Confirm, and confirm that creating an org belongs here — on a
      `$.nodes.worker-node` in a managed deployment, creating an org may be exactly what a user
      should not be able to do.
   2. `$.agent.ask.org-kinds`: can this screen distinguish an org whose `$.nodes.primary-node` is
      this device from an org where the device is merely a `$.nodes.worker-node`? They are very
      different things to be looking at, and an operator with both would benefit from the
      distinction.
   3. `$.agent.ask.enrolment-entry`: where does `$.actions.enrol-device` start — here, on
      `$.screens.login-screen`, or on a screen of its own? This screen is the natural home,
      because enrolment is how an org joins `$.storage.org-cache`, but it is also a
      `$.platform.genesis-screen` and enrolment may need a camera.

## Definitions

#### `$.screens.master-dashboard`

Canonical screen 1: the list of `$.entities.org` objects this `$.auth.user` can enter, read from
`$.storage.org-cache`, shown as one `$.ui.OrgCard` each. Entering an org here sets the context
that every screen below inherits, and leaving an org returns here. It is one of the two
`$.platform.genesis-screen` surfaces, so it is hardcoded and minimal; with this screen and
`$.screens.org-script-editor` a bare Kosh installation can author everything else. Entering an
org in `$.platform.genesis-mode` goes straight to that editor, skipping `$.screens.org`, which
does not exist until the org's UI has been authored and compiled.

---
