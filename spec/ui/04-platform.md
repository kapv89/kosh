# The platform the default UI runs on

This file records the machinery under the screens, because it decides what a screen is allowed
to be. A screen specification that needs something not listed here is not a hard screen — it is
an open question about the platform.

## Shell, sandbox, endowments

1. The `$.platform.shell` is the React platform. It has no business screens of its own.
2. At boot it hardens the JavaScript environment, then evaluates each compiled screen inside a
   `$.platform.sandbox` whose only globals are the `$.platform.endowments`.
3. Everything the default UI does passes through five endowments and nothing else.

| Endowment | What a screen may do with it |
| --- | --- |
| `React` | Build the component tree. |
| `KoshUI` | Compose interface from the supplied primitives. Known members: `DataGrid`, `StatusBadge`, `KanbanBoard`, `FormRenderer`. |
| `KoshCharts` | Charting components. |
| `kosh.db` | Read through live queries and write through mutations. Known members: `useLiveQuery`, `mutate`. |
| `kosh.network` | Reach anything outside, through the backend, which strips client tokens and adds backend-held secrets. |

4. Consequently, no screen in this spec may be specified to read or write browser storage, touch
   the document directly, open its own network connection, load a script or stylesheet from
   anywhere, or depend on any global.
   1. Persistence is through `kosh.db`, which is what `$.storage.record-store`,
      `$.storage.org-cache` and `$.storage.outbound-queue` are implemented on.
   2. External calls are through `kosh.network`.
   3. A fatal error in one screen's code crashes only its compartment, behind an error boundary,
      and the user sees a contained failure rather than a dead application.
5. An integrator cannot install an npm package at runtime. A dependency is registered through the
   admin UI; the host fetches it, bundles it, commits it under the org's repository and exposes
   it as a frozen endowment.

   `$.agent.ask.dependency-home`: registering an external dependency is described as happening
   "through the admin UI", but no canonical screen owns it. Does it belong on `$.screens.org`,
   on `$.screens.org-scripts`, or on a screen that does not exist yet?

`$.agent.ask.endowment-surface`: three things the screens below need are not in the table. What
is the full member list of `KoshUI` and `KoshCharts` beyond the four known components? What is
the full `kosh.db` surface beyond live queries and mutations — in particular, is there a way to
ask for a record the node does not have, and a way to observe `$.nodes.state`? And is there a
router endowment, or do screens navigate some other way?

## Everything authored is a commit

1. The org's git repository holds its schemas as textproto, its UI as TSX source, its hooks and
   scripts as TypeScript source, its vendored dependencies and its node configuration.
2. Therefore every authoring save is a `$.platform.commit`, and every authoring screen must say
   what is committed and on which branch.
3. On failure — a compile error, a lint rejection, a failed `$.actions.apply-migration` — the
   result is a git revert plus a database rollback. Nothing goes live and nothing is half-applied.
4. There is a single-step rollback to any previous verified commit, and it works offline.

   `$.agent.ask.history-home`: git history, the audit log and that single-step rollback have no
   screen. Are they a tab on each authoring screen, an org-level history surface, or something
   the integrator is expected to build?

## Genesis and sandboxed screens

1. Two screens are hardcoded into the `$.platform.shell` as a `$.platform.genesis-screen`:
   `$.screens.master-dashboard` and `$.screens.org-script-editor`. They are the bootstrap: with
   an org list you can enter an org, and with a script editor you can author everything else.
2. The other eleven canonical screens are a `$.platform.sandboxed-screen`, written as TSX in the
   default distribution's repository.
3. The form-editing UI is sandboxed, deliberately. It is not part of the bootstrap.

## Genesis mode

The two genesis screens only earn their place if they are reachable without any sandboxed code.
That is what `$.platform.genesis-mode` is for, and it is the condition the whole bootstrap
sequence runs in.

1. An `$.entities.org` is in `$.platform.genesis-mode` when the `$.platform.shell` has no usable
   sandboxed UI for it. That happens in three ways.
   1. A fresh org whose repository has no UI source in it yet. This is the bootstrap case: phase
      one of building Kosh, and every org created before its UI has been authored.
   2. The org's UI source fails to compile, so `$.outcomes.compile-failed` leaves nothing to
      mount.
   3. The org's UI crashes at the top level and the error boundary catches it, so there is a
      mounted compartment but no working screen.
2. In `$.platform.genesis-mode` the only screens that exist are `$.screens.master-dashboard` and
   `$.screens.org-script-editor`. The other eleven are simply absent, because they are the very
   thing that has not been authored or has not compiled.
3. Therefore `$.screens.master-dashboard` routes directly to `$.screens.org-script-editor` when
   an org is in `$.platform.genesis-mode`, rather than to `$.screens.org`. This is the only
   navigation in the spec that skips the containment hierarchy, and it exists because there is
   no hierarchy to walk yet.
4. From `$.screens.org-script-editor` an `$.entities.org-script` can author the schemas, through
   the script-level schema interface, and the TSX of the other eleven screens. Each
   `$.actions.save-source` is a `$.platform.commit`; once the UI source compiles, the org leaves
   `$.platform.genesis-mode` and the sandboxed screens become reachable.
5. A user is never left with nothing. Whatever goes wrong in sandboxed code, the two genesis
   screens remain reachable, because they are in the shell rather than in the compartment that
   failed.

`$.agent.ask.genesis-fallback`: cases 1.2 and 1.3 above — a broken or crashing UI in an org that
was working yesterday — are derived from the error boundary rather than stated anywhere. Is
falling back to `$.platform.genesis-mode` the intended behaviour, and does an operator with no
authoring rights fall back into it too? Dropping a driver into a code editor is not obviously
better than telling them the app is broken and to call their administrator.

`$.agent.ask.genesis-org-creation`: an org created on `$.screens.master-dashboard` is in
`$.platform.genesis-mode` from birth, with no UI at all. Does the default distribution's UI get
copied into a new org's repository at creation — making genesis mode a bootstrap-only state that
normal users never see — or does every new org genuinely start blank?

## Definitions

#### `$.platform.shell`

The React platform that boots the hardened environment, asks the host to compile TSX sources,
evaluates them in a `$.platform.sandbox`, and mounts the result behind an error boundary. It is
a renderer, not an application: apart from the two genesis screens it contains no business logic
and no screens. Kosh does not ship an empty shell for integrators to fill — it ships this shell
with a complete default UI already running on it.

---

#### `$.platform.sandbox`

The hardened-JavaScript compartment each piece of UI code is evaluated in, with the primordials
frozen and no globals except the `$.platform.endowments`. The sandbox is why the rules in this
file are hard limits rather than style advice, and why a crash in one screen cannot take the
application down. Default-UI code is exactly as constrained as integrator-authored code; the
development-only privilege that permits writing to the default distribution's repository grants
repository access, not a relaxed sandbox.

---

#### `$.platform.endowments`

The explicit dictionary of capabilities injected into a `$.platform.sandbox`: React, the
component and chart libraries, the reactive database proxy, and the network bridge. It is the
complete list of ways a screen touches anything outside itself. When a screen in this spec seems
to need something absent from it, the spec raises a question rather than assuming a capability.

---

#### `$.platform.genesis-screen`

One of the two screens hardcoded into the `$.platform.shell` rather than authored as TSX:
`$.screens.master-dashboard` and `$.screens.org-script-editor`. A genesis screen exists so that a
Kosh installation with an empty repository can still be used to author everything else. It is
deliberately bare, cannot use anything from the sandboxed component set, and its specification
should be short and ruthless rather than generous.

`$.agent.ask.genesis-lifetime`: are the two genesis screens eventually superseded by sandboxed
versions with the full treatment, or do they stay hardcoded and minimal forever? The answer
decides how much of `$.screens.master-dashboard` and `$.screens.org-script-editor` is worth
specifying now.

---

#### `$.platform.sandboxed-screen`

A screen delivered as TSX source in a git repository, compiled by the host and evaluated in a
`$.platform.sandbox`. Eleven of the thirteen canonical screens and — subject to the question on
`$.screens.splash` — the pre-authentication screens are of this kind. A sandboxed screen can be
replaced by an integrator per deployment without rebuilding Kosh, which is the whole point of the
architecture.

---

#### `$.platform.genesis-mode`

The condition of an `$.entities.org` for which the `$.platform.shell` has no usable sandboxed UI:
a repository with no UI source yet, a source that will not compile, or a top-level crash caught
by the error boundary. In this mode only the two `$.platform.genesis-screen` surfaces exist, and
`$.screens.master-dashboard` routes straight to `$.screens.org-script-editor` so that the org can
be authored out of the condition. It is the state Kosh bootstraps itself from, and the state it
falls back to rather than showing a user nothing.

---

#### `$.platform.commit`

A git commit in the org's repository, which is what every authoring save in Kosh actually is.
Saving an `$.entities.hook-script`, an `$.entities.org-script`, a form definition or a piece of
UI produces one. A screen that offers a save therefore owes the user three things: what is being
committed, which branch it lands on, and what happens when the compile or the migration behind
it fails. "Save" is never merely save.

---

#### `$.platform.code-editor`

The code-editing surface shared by `$.screens.org-script-editor`, `$.screens.form-hook-editor`
and the code mode of `$.screens.form-edit`. It is a Monaco editor loaded with type definitions,
and which definitions it loads is what distinguishes its uses: the backend bridge for hook and
org scripts, the `$.platform.endowments` for UI sources. It is a pointer-and-keyboard surface
and is specified for `$.apps.desktop-app` and `$.apps.web-app`; see each editor screen for what
`$.apps.mobile-app` does instead.

---

#### `$.platform.live-edit-loop`

The split pane in which UI sources are authored: the left side renders the live result through
the compile-and-sandbox pipeline, the right side is a `$.platform.code-editor` with completion
against the endowments. Compilation is continuous into a throwaway compartment, so a fatal error
kills only that compartment. This is how the eleven sandboxed screens were authored in the first
place and how an integrator changes them afterwards.

---

#### `$.platform.agent-draft-branch`

The isolated git branch an `$.entities.agent-user`'s authored changes land on, named for the task
it is working. Changes there are linted and test-executed before anything is merged, and every
mutation is stamped with the agent's identity in git and in the audit log. An agent that cannot
get its work to compile retries with the compiler's output fed back, then retries a bounded
number of times, then escalates to a human.

`$.agent.ask.hitl-home`: that escalation is described as a split screen — a live preview with
diagnostics on one side, the failing diff and stack trace on the other, and a box whose text is
injected into the agent's context. It is not one of the canonical thirteen. Does it appear as a
mode of `$.screens.form-hook-editor` and `$.screens.org-script-editor`, as a review queue
somewhere on `$.screens.org`, or somewhere else?

---

#### `$.actions.save-source`

Commits an edited source file — an `$.entities.hook-script`, an `$.entities.org-script`, a form
definition, or UI code — to the org's repository. The host lints and compiles first: on
`$.outcomes.compile-failed` the errors are shown against the offending lines and nothing goes
live, and on `$.outcomes.ok` the commit lands and the new logic or UI takes effect. Saving
requires the `$.nodes.primary-node`, so on a `$.nodes.state.disconnected` node the action is
shown disabled with `$.outcomes.offline-unavailable`.

`$.agent.ask.offline-authoring`: is that last sentence right for all authoring, or may an
integrator edit and commit on a disconnected `$.nodes.worker-node` and push later? The answer
decides the offline behaviour of six screens, so it is worth settling early.

---

#### `$.actions.run-script`

Executes an `$.entities.org-script` on demand, outside its ordinary trigger, from
`$.screens.org-scripts` or `$.screens.org-script-editor`. The script runs on the
`$.nodes.primary-node` inside a transaction; its output or its failure is shown to the user who
ran it. Failure can be `$.outcomes.rejected-by-hook` when the script itself refuses,
`$.outcomes.out-of-fuel` when a heavy-compute module exceeds its budget, or
`$.outcomes.denied-by-acl` when the running user's role does not permit what the script attempts.

---
