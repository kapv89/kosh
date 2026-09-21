# Nodes, apps and platforms

Kosh ships three client applications over one screen set. This file states what differs between
them, so that the screen files can state only what is specific to a screen.

## Node roles

1. Every `$.entities.org` has exactly one `$.nodes.primary-node`. Kosh is never server-free.
   1. The primary is defined by authority, not by hosting. It can be a cloud instance, an
      on-premises host on an air-gapped intranet, or a phone acting as the hub for a field squad.
   2. A machine that is the primary of one org may simultaneously be a `$.nodes.worker-node` in
      another.
2. A `$.nodes.worker-node` is a user's device. It holds `$.data-state.draft` records it authored
   and `$.data-state.downloaded` records it has claimed, and it works with no connectivity.
3. A `$.nodes.replica-node` receives the replication stream and exists to be a failover target.
   It does no normal work.
4. A node is always in one of two `$.nodes.state` values with respect to its org's primary:
   `$.nodes.state.connected` or `$.nodes.state.disconnected`.
   1. The primary is never disconnected with respect to itself.
   2. Transport mode — local peer-to-peer, Bluetooth, an intranet tunnel, a public blind relay —
      does not change what any screen does. Screens care only whether the primary is reachable,
      when it was last reached, and what is waiting in `$.storage.outbound-queue`.

`$.agent.ask.node-taxonomy`: this spec uses `$.nodes.primary-node` and `$.nodes.worker-node` as
siblings of the existing `$.nodes.ActorNode` and `$.nodes.replica-node`, because the screens
cannot be written without naming the primary. Is that right, or is an actor node the parent of
the two — that is, should they become children under `$.nodes.ActorNode`? Nothing else in the
spec depends on the answer, but every file uses these names.

## The three apps

1. `$.apps.mobile-app` and `$.apps.desktop-app` install a Kosh node alongside the UI. The device
   they run on is the node.
   1. Each behaves as a `$.nodes.ActorNode` by default and can be switched to a
      `$.nodes.replica-node` after login.
2. `$.apps.web-app` is a browser client of a separate host `$.nodes.ActorNode`. The browser is
   not a node and stores nothing.
   1. Everything the web app can do is what its host node can do. When the spec says the web app
      is offline, it means the host node cannot reach the org's primary — not that the browser
      cannot reach the host node.
   2. If the browser cannot reach its host node, no screen renders at all; this is a connection
      failure of the application itself, not a `$.nodes.state`.

### Platform matrix

| | `$.apps.web-app` | `$.apps.desktop-app` | `$.apps.mobile-app` |
| --- | --- | --- | --- |
| Node it speaks for | a separate host `$.nodes.ActorNode` | the node installed with it | the node installed with it |
| Identity at rest | `$.auth.auth-token.web` in the browser session; the `$.auth.private-key` stays on the host node | `$.auth.private-key` in the desktop `$.auth.key-vault` | `$.auth.private-key` in the device `$.auth.key-vault` |
| Cold entry to `$.screens.splash` | the app is visited and no `$.auth.auth-token.web` is found | launch with an empty `$.storage.auth-cache.session` | launch from a previously unlaunched state |
| May become a `$.nodes.replica-node` | no; its host may be one | yes, chosen after login | yes, chosen after login |
| Local authoring with no primary | whatever the host node can do | full | full |
| Frame | `$.ui.app-frame.wide` | `$.ui.app-frame.wide` | `$.ui.app-frame.compact` |
| Back affordance | browser history | in-frame back | system back gesture or button |
| Primary input | pointer and keyboard | pointer and keyboard | touch |

### Android and the mobile app

1. `$.apps.mobile-app` is the same React web application as the other two, wrapped by Capacitor
   and running in a system WebView under a strict content security policy. It is not React
   Native: the hardened-JavaScript sandbox the whole platform depends on needs a
   standards-compliant engine, and the mobile JavaScript engines used by React Native are not
   one.
2. The default distribution's mobile target is Android. Every platform note in this spec that
   says mobile is written against Android behaviour: the system back gesture, cold start from a
   killed process, the Android Keystore as `$.auth.key-vault`, and the expectation that the
   process may be killed at any moment while `$.data-state.draft` records are unsent.
3. Because the process can be killed without warning, no screen on `$.apps.mobile-app` may hold
   unsaved work only in memory. Editing state is written to `$.storage.record-store` as it is
   entered, and a killed process resumes where it was.

`$.agent.ask.ios-scope`: is iOS in scope for the default UI spec, or is Android the only mobile
target for now? The code path is the same, but the key vault, the back affordance and the
process lifecycle notes above differ enough to be worth writing separately if iOS ships.

## What every screen inherits

A screen file states only its departures from these.

1. **Frame.** Screens render inside `$.ui.app-frame`, which supplies navigation, the current org
   context, and the `$.ui.connection-indicator`. The frame is `$.ui.app-frame.wide` or
   `$.ui.app-frame.compact` according to viewport, not according to which app is running: a
   narrow desktop window gets the compact frame.
2. **Connection.** Every screen shows the `$.ui.connection-indicator`. Every screen that offers
   an action needing the primary shows that action disabled, with
   `$.outcomes.offline-unavailable` as the stated reason, rather than letting it fail.
3. **Replica.** On a `$.nodes.replica-node`, no screen below `$.screens.master-dashboard` does
   normal work.

   `$.agent.ask.replica-ui`: what does someone see when they open Kosh on a replica? Options are
   a single status screen showing replication lag and failover readiness; the full screen set in
   an unmistakable read-only mode; or a refusal to enter the org at all. This decides whether
   thirteen screens need a replica state or one screen needs to exist.
4. **Agents.** An `$.entities.agent-user` acts through the same surfaces under the same
   `$.entities.acl` as the equivalent human role. No screen has an agent-only affordance, and no
   screen hides from a human something an agent may do.
5. **Live data.** Screens read through live queries and update without a manual refresh. Nothing
   in the default UI has a refresh button.
6. **Genesis mode.** Every `$.platform.sandboxed-screen` is absent while its `$.entities.org` is
   in `$.platform.genesis-mode` — there is no compiled UI for it to be part of. Only
   `$.screens.master-dashboard` and `$.screens.org-script-editor` exist then, and the dashboard
   routes straight to the editor. A screen file does not repeat this; it is true of all eleven.

## Definitions

#### `$.nodes.primary-node`

The single authoritative node of an `$.entities.org`, holding the org's SQLite file and git
repository. It serialises every `$.actions.claim`, issues every `$.entities.write-lease`, is the
only place an `$.entities.migration` completes, and is the key authority for client nodes. Every
other node in the org is defined by its relationship to this one. A primary is never
`$.nodes.state.disconnected` with respect to its own org, which is why screens that behave
differently offline behave on the primary as though always connected.

---

#### `$.nodes.worker-node`

A user's device running Kosh as an ordinary participant in an `$.entities.org`. It holds the
`$.data-state.draft` records it authored and the `$.data-state.downloaded` records it has
claimed, both in its `$.storage.record-store`, and it can do a full day's work
`$.nodes.state.disconnected`. What it cannot do offline is anything that requires the
`$.nodes.primary-node` to decide something: claiming, migrating, recalling, enrolling.

---

#### `$.nodes.ActorNode`

A node that does normal work, as opposed to a `$.nodes.replica-node`. `$.apps.mobile-app` and
`$.apps.desktop-app` behave as an actor node by default and can be switched to a replica after
login; `$.apps.web-app` is served by, and authenticates to, a host actor node. The name comes
from the original spec sample and is kept; see the node-taxonomy question above for whether
`$.nodes.primary-node` and `$.nodes.worker-node` should sit under it.

---

#### `$.nodes.replica-node`

A standby node that receives the replication stream — a sequenced, signed, hash-chained stream of
mutating domain operations — replays it, and acknowledges each operation with a state root hash.
It is cryptographically locked to its `$.nodes.primary-node` and cannot serve another tenant. It
does no normal work: no drafts, no claims, no authoring. On failover the replica with the highest
contiguous acknowledged sequence is promoted and the epoch increments.

---

#### `$.nodes.state`

Whether a node can currently reach its `$.entities.org`'s `$.nodes.primary-node`: either
`$.nodes.state.connected` or `$.nodes.state.disconnected`. This is the only connectivity fact the
UI reasons about. Which of the four transport modes is carrying the traffic is deliberately not a
screen-level concern.

---

#### `$.nodes.state.connected`

The node can reach its org's `$.nodes.primary-node`. Every action is available subject only to
`$.entities.acl` and `$.data-state`, and `$.storage.outbound-queue` drains.

---

#### `$.nodes.state.disconnected`

The node cannot reach its org's `$.nodes.primary-node`. Authoring into `$.data-state.draft` and
editing `$.data-state.downloaded` records continue normally; anything the primary must decide is
unavailable and is shown as `$.outcomes.offline-unavailable`; and completed work accumulates in
`$.storage.outbound-queue`. A record list shows only what is in `$.storage.record-store`, which
may be stale or incomplete, and says so.

---

#### `$.apps.web-app`

Kosh rendered in a desktop or mobile browser, served by and authenticated to a host
`$.nodes.ActorNode`. The browser holds an `$.auth.auth-token.web` for that host and nothing
else — no keys, no records, no drafts, because the sandbox forbids browser storage. Every
capability the web app appears to have is really the host node's, so "offline" in the web app
means the host node is `$.nodes.state.disconnected`. It uses `$.ui.app-frame.wide` and browser
history for back navigation.

---

#### `$.apps.desktop-app`

Kosh installed on a laptop or workstation, bundling a node with the UI. It behaves as a
`$.nodes.ActorNode` by default and can be switched to a `$.nodes.replica-node` after login. It
keeps its `$.auth.private-key` in the operating system's `$.auth.key-vault` and a session in
`$.storage.auth-cache.session`; an empty session cache on launch sends it to
`$.screens.splash`. It is the app the integrator's consultant lives in, so the authoring screens
and `$.platform.code-editor` assume its viewport and keyboard.

---

#### `$.apps.mobile-app`

Kosh on a phone or tablet: the same React web application wrapped by Capacitor and running in a
system WebView, not React Native. It bundles a node, behaves as a `$.nodes.ActorNode` by default,
can be switched to a `$.nodes.replica-node` after login, and keeps its `$.auth.private-key` in the
device `$.auth.key-vault`. It is the app the reference cold-chain scenario runs on: authoring
`$.data-state.draft` records across hundreds of kilometres with no coverage, then draining
`$.storage.outbound-queue` on arrival. It always uses `$.ui.app-frame.compact` and the system back
affordance, and it assumes its process can be killed at any moment.

---

#### `$.storage.record-store`

The node's local store of the `$.entities.record` objects it knows about: its own
`$.data-state.draft` records, the `$.data-state.downloaded` records it holds, and whatever
`$.data-state.uploaded` records the `$.nodes.primary-node` has told it about. It is the only
thing a `$.nodes.state.disconnected` screen can read, which is why record lists must distinguish
what is authoritative from what is a local copy. It is implemented through the `kosh.db`
endowment over the node's SQLite file; the browser stores none of it.

---

#### `$.storage.outbound-queue`

The ordered queue of completed mutations on a node that have not yet been accepted by the
`$.nodes.primary-node`: uploads, discards, status changes. It drains when the node becomes
`$.nodes.state.connected`. An entry can still fail on arrival — with `$.outcomes.recalled`,
`$.outcomes.schema-superseded`, `$.outcomes.rejected-by-hook` or `$.outcomes.invalid-input` — so
the queue is not a promise that the work will land, and the UI must be able to tell a user that a
queued item was refused and why. `$.actions.claim` never enters the queue.

`$.agent.ask.queue-home`: the queue needs somewhere to be seen — its depth, its oldest entry, and
any entry that was refused on arrival. Is that a detail of the `$.ui.connection-indicator`, a
surface on `$.screens.org`, or a screen of its own that does not yet exist?

---

#### `$.storage.org-cache`

The node's local list of the `$.entities.org` objects this `$.auth.user` can enter, with the
user's `$.entities.role` in each. `$.screens.master-dashboard` reads it, and its emptiness is
what puts that screen into its no-org state. It is populated by enrolment, and on a
`$.nodes.state.disconnected` node it is what lets the user get into an org at all.

---

#### `$.storage.auth-cache`

The node's cache of authentication material for the current user, distinct from the
`$.auth.key-vault`, which holds the key itself. Its one member so far is
`$.storage.auth-cache.session`.

---

#### `$.storage.auth-cache.session`

The session entry of `$.storage.auth-cache`, used by `$.apps.desktop-app`. Finding it empty at
launch is one of the three conditions that send an app to `$.screens.splash`. Its lifetime is
bounded by `$.auth.ttl`.

---
