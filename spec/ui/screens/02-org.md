# Screen 2 — `$.screens.org`

Canonical screen 2. A `$.platform.sandboxed-screen`. The home screen of one `$.entities.org`,
and the junction from which its modules, its people and its scripts are reached.

## Behaviour

1. `$.screens.org`
   1. Reached from `$.screens.master-dashboard` by entering an `$.entities.org`. The org context
      arrives with it and is held for every screen below.
   2. Reads the org's `$.entities.module` list through a live query.
   3. Access:
      1. A user sees the modules their `$.entities.acl` permits. A module containing no form they
         may see is not shown.
      2. Creating a module, and the routes to `$.screens.org-access-control` and
         `$.screens.org-scripts`, appear only for roles permitting them.
   4. Node context:
      1. This screen is a `$.platform.sandboxed-screen`, so it does not exist while the org is in
         `$.platform.genesis-mode`: `$.screens.master-dashboard` routes past it, straight to
         `$.screens.org-script-editor`. Authoring UI source until it compiles is what brings this
         screen into existence, and it is the first screen a new org gets.
      2. On the `$.nodes.primary-node` and on a `$.nodes.state.connected` `$.nodes.worker-node`,
         the module list is authoritative.
      3. On a `$.nodes.state.disconnected` node the list is whatever
         `$.storage.record-store` holds, and the screen says so rather than implying the org has
         only these modules.
   5. Can be in one of the following states:
      1. Empty — a `$.ui.empty-state` explaining what a module is and offering to create the
         first one. A fresh org is always in this state.
      2. Populated — one `$.ui.module-card` per `$.entities.module`.
      3. Read-only, when the user's `$.entities.role` permits viewing but not authoring.
   6. Actions:
      1. Create an `$.entities.module`. This is a `$.platform.commit` and is not gated on
         connectivity, because it adds rather than changes.
         1. On `$.outcomes.ok`: the module appears and the user may enter it.
         2. On `$.outcomes.denied-by-acl`: the control is not offered.
         3. On `$.outcomes.compile-failed`: the definition was rejected; nothing is committed.
      2. Rename or describe a module.
   7. Leaves to:
      1. `$.screens.module`, by opening a `$.ui.module-card`.
      2. `$.screens.org-access-control`.
      3. `$.screens.org-scripts`.
      4. `$.screens.master-dashboard`, by leaving the org.
   8. Platform notes:
      1. On `$.ui.app-frame.wide` the routes to access control and scripts sit in the persistent
         navigation. On `$.ui.app-frame.compact` they are entries in the module list's own
         surface, because the compact frame has no room for a second navigation level.

2. `$.agent.ask.org-health-home`: does this screen carry org-level health — connection to the
   `$.nodes.primary-node` beyond what `$.ui.connection-indicator` shows, `$.nodes.replica-node`
   status and replication lag, the depth of `$.storage.outbound-queue`, and which devices are
   behind on an `$.entities.migration`? Several capabilities in this spec have no home and this
   screen is the only org-level surface that exists. Making it the org's operational dashboard
   as well as its module list is a real decision, not a detail.

3. `$.agent.ask.org-settings-home`: an org has settings — `$.auth.ttl`, permitted transport
   modes, lease policy, replication targets, the TTL on `$.data-state.discarded` records. They
   are currently homeless. Are they part of this screen, part of
   `$.screens.org-access-control`, or a separate surface?

## Definitions

#### `$.screens.org`

Canonical screen 2: the inside of one `$.entities.org`, listing its `$.entities.module` as
`$.ui.module-card` objects and leading on to `$.screens.org-access-control` and
`$.screens.org-scripts`. It is where the org context is established for everything below it, and
it is the only org-level surface in the canonical thirteen, which is why several open questions
about org health and settings land on it. Being sandboxed, it is also the first screen an org in
`$.platform.genesis-mode` does not have.

---
