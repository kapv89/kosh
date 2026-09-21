# Pre-authentication screens

`$.screens.splash`, `$.screens.login-screen`, `$.screens.new-username` and
`$.screens.new-private-key`. These come before any `$.entities.org` exists on the device and
before `$.screens.master-dashboard` is reachable. They are the only screens in the spec that run
with no org context.

`$.agent.ask.preauth-hosting`: are these four a `$.platform.genesis-screen` or a
`$.platform.sandboxed-screen`? Only two genesis screens are listed, and neither is one of these —
but these screens run before any org repository is available to compile TSX from, and
`$.screens.new-private-key` needs the `$.auth.key-vault`, which no endowment reaches. The
straightforward reading is that all four are shell code and the genesis list is about the
thirteen canonical screens only. That reading is not written in because it changes what three
other questions in this spec mean.

## Behaviour

1. `$.screens.splash`
   1. Launched when:
      1. `$.apps.mobile-app` is launched from a previously unlaunched state. The app behaves as a
         `$.nodes.ActorNode` by default, unless changed after login to a `$.nodes.replica-node`.
      2. `$.apps.web-app` of a `$.nodes.ActorNode` is visited and no `$.auth.auth-token.web` is
         found.
      3. `$.apps.desktop-app` is launched and `$.storage.auth-cache.session` is empty. The app
         behaves as a `$.nodes.ActorNode` by default, unless changed after login to a
         `$.nodes.replica-node`.
   2. Checks `$.actions.authentication`.
      1. `$.actions.authentication` is decided by the existence of the `$.auth.private-key`.
         1. If it exists, `$.actions.authentication` has succeeded.
         2. If it does not exist, `$.actions.authentication` has failed.
      2. The check is local, so it works on a `$.nodes.state.disconnected` node.
   3. If `$.auth.state.unauthenticated`, redirects to `$.screens.login-screen`.
   4. If `$.auth.state.authenticated`, redirects to `$.screens.master-dashboard`.
   5. Shows no controls. It is a routing screen, and a user who lands on it should not have time
      to read it.
2. `$.screens.login-screen`
   1. Shows a `$.ui.login-brand-banner` and a `$.ui.LoginButton`.
   2. On clicking the `$.ui.LoginButton`, the app goes to `$.screens.new-username`.
   3. Platform notes:
      1. `$.ui.login-brand-banner` is the surface an integrator rebrands per deployment, so it is
         specified to work at both `$.ui.app-frame.wide` and `$.ui.app-frame.compact` proportions
         without a second asset.
   4. `$.agent.ask.join-existing-org`: this screen offers one route — create a new identity.
      A user handed a device and an `$.auth.enrolment-qr` by an admin has no route from here at
      all. Does `$.actions.enrol-device` start with a second control on this screen, or somewhere
      else entirely?
3. `$.screens.new-username`
   1. Shows an input where the user can enter their username.
   2. The username is alphanumeric without spaces.
   3. Validates as the user types and states the rule rather than only rejecting the input.
   4. On providing a valid username and submitting, the app goes to `$.screens.new-private-key`.
   5. `$.agent.ask.username-uniqueness`: is the username checked for uniqueness at this point,
      and against what — this device, the `$.entities.org` the user is about to create or join,
      or nothing at all until enrolment? If it is checked against an org, this screen needs the
      `$.nodes.primary-node` and therefore an `$.outcomes.offline-unavailable` state, which it
      currently does not have.
4. `$.screens.new-private-key`
   1. Takes the user through generating a new `$.auth.private-key` for this device.
   2. States, before generating, what the key is and what losing it means: the device's access to
      every `$.entities.org` it is enrolled in ends, and only an admin can restore it by
      re-enrolling the device.
   3. Stores the generated key in the `$.auth.key-vault`.
      1. On `$.apps.mobile-app`, that is the Android Keystore.
      2. On `$.apps.desktop-app`, that is the operating system keychain.
      3. On `$.apps.web-app`, the key belongs to the host `$.nodes.ActorNode` and is generated
         there; the browser receives only an `$.auth.auth-token.web`.
   4. Can be in one of the following states:
      1. Explaining, before generation.
      2. Generating.
      3. Failed, when the `$.auth.key-vault` is unavailable — locked, absent, or refused by the
         user. The screen says which, and offers to retry. It does not fall back to storing the
         key anywhere less protected.
      4. Succeeded.
   5. On success, redirects to `$.screens.master-dashboard`.
   6. `$.agent.ask.key-backup`: is there any recovery path for a lost key on a device that is
      its org's `$.nodes.primary-node` — an export, a passphrase-wrapped escrow, a printed
      recovery code — or is re-enrolment by an admin the only answer? For a worker device
      re-enrolment is clearly enough. For the device holding an org's only copy of its data it
      plainly is not, and this screen is where a user would expect to be warned.
   7. `$.agent.ask.biometric-unlock`: the original note on this screen mentioned leaning on the
      device or browser key vault for extra safety. On Android that would mean requiring
      biometric or device-credential authentication to use the key, per session or per sensitive
      action. Is that wanted, and is it the user's choice or the org's policy?

## Definitions

#### `$.screens.splash`

The routing screen every app passes through on a cold start. It performs
`$.actions.authentication`, then sends the user to `$.screens.login-screen` or
`$.screens.master-dashboard`. It has no content of its own and no controls, and the three
`$.apps` reach it by three different triggers because they keep session material in three
different places.

---

#### `$.screens.login-screen`

The screen an `$.auth.state.unauthenticated` app lands on: a `$.ui.login-brand-banner` and a
`$.ui.LoginButton` leading to `$.screens.new-username`. It is deliberately almost empty, because
there is nothing to log in to yet — Kosh authenticates a device by key, so this screen begins
establishing a key rather than collecting a password.

---

#### `$.screens.new-username`

The screen that collects the username this device's identity will carry: alphanumeric, without
spaces. It is the first of the two steps that create an identity, and it leads to
`$.screens.new-private-key`.

---

#### `$.screens.new-private-key`

The screen that generates this device's `$.auth.private-key` and places it in the
`$.auth.key-vault`. It is the moment the device becomes something the
`$.nodes.primary-node` can recognise, and the moment at which losing the device starts to matter,
so it explains both before it generates anything. On success it redirects to
`$.screens.master-dashboard`.

---
