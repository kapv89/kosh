# Authentication and identity

Kosh authenticates devices by keys, not people by passwords. A device that holds a valid
`$.auth.private-key` is authenticated; a device that does not is not. Everything else —
sessions, tokens, caches — is convenience on top of that one fact.

## How a session begins

1. `$.actions.authentication` is decided by the existence of the `$.auth.private-key`.
   1. If it exists, the app is `$.auth.state.authenticated`.
   2. If it does not, the app is `$.auth.state.unauthenticated`.
2. The three apps ask the question at different moments and about different storage.
   1. `$.apps.mobile-app` asks on cold launch.
   2. `$.apps.web-app` asks when it is visited and finds no `$.auth.auth-token.web`.
   3. `$.apps.desktop-app` asks when `$.storage.auth-cache.session` is empty.
3. All three then go to `$.screens.splash`, which routes to `$.screens.login-screen` or to
   `$.screens.master-dashboard`.
4. A session is bounded by `$.auth.ttl`, which an admin sets per org.

## Two ways an identity comes to exist

The spec knows of two, and does not yet know how they fit together.

1. **Self-service on the device.** The user passes through `$.screens.new-username` and
   `$.screens.new-private-key`, and a key is generated on the device.
2. **Enrolment by an admin.** An admin creates an `$.entities.user` on the
   `$.nodes.primary-node`; a key and an `$.auth.enrolment-qr` are produced; the user scans the
   code in Kosh on their device and the exchange completes.

`$.agent.ask.identity-flows`: how do these two relate? A plausible reading is that the
self-service flow creates a fresh identity on a device that is about to become or create a
primary, while `$.actions.enrol-device` joins an existing org as a `$.nodes.worker-node` — which
would mean `$.screens.login-screen` needs a second route, "join an org by scanning a code",
alongside its existing button. That reading is not written into the spec because it is a guess.
Which is it, and where does a user scan the code?

## Definitions

#### `$.auth.private-key`

The private key of the device. Its existence is what `$.actions.authentication` tests, and its
holder is what the `$.nodes.primary-node` recognises. It is generated on
`$.screens.new-private-key` or received through `$.actions.enrol-device`, and it is kept in the
`$.auth.key-vault`. On `$.apps.web-app` the key belongs to the host `$.nodes.ActorNode` and never
enters the browser.

---

#### `$.auth.key-vault`

The platform-provided secure store the `$.auth.private-key` is kept in: the Android Keystore on
`$.apps.mobile-app`, the operating system keychain on `$.apps.desktop-app`. On
`$.apps.web-app` there is no key vault in the browser, because the key lives on the host node.
The vault is the reason a lost device can be made useless without the key ever having been
copyable.

`$.agent.ask.key-vault-endowment`: `$.screens.new-private-key` has to generate a key and put it
in the vault, and the sandbox's endowments offer no route to either. Is the pre-authentication
flow shell code rather than sandboxed code, or is there a key endowment that is not yet written
down? The same question decides whether that screen can offer biometric unlock.

---

#### `$.auth.auth-token`

Session material an app holds to prove an already-established `$.actions.authentication`, as
distinct from the `$.auth.private-key` that established it. Its one member so far is
`$.auth.auth-token.web`.

---

#### `$.auth.auth-token.web`

The web app's auth token for its host `$.nodes.ActorNode`. It is the only authentication
material `$.apps.web-app` holds in the browser; the key itself stays on the host. Its absence
when the app is visited is what sends the web app to `$.screens.splash`, and its lifetime is
bounded by `$.auth.ttl`.

---

#### `$.auth.state`

Whether the app currently has an authenticated identity: `$.auth.state.authenticated` or
`$.auth.state.unauthenticated`. It is a property of the app on this device, not of the
`$.entities.user` in an org — a user can be authenticated on this device and still have no
`$.entities.role` in a given `$.entities.org`.

---

#### `$.auth.state.authenticated`

The `$.auth.private-key` exists and the session is within `$.auth.ttl`. `$.screens.splash`
sends the app to `$.screens.master-dashboard`. This says nothing about what the user may do
inside any org; that is `$.entities.acl`.

---

#### `$.auth.state.unauthenticated`

No `$.auth.private-key` is available to this app. `$.screens.splash` sends the app to
`$.screens.login-screen`. No org screen is reachable in this state.

---

#### `$.auth.user`

The `$.entities.user` the current session is acting as. The spec uses this name where it means
"the person or agent at this device right now" and `$.entities.user` where it means a record in
the org's user table — for example, `$.screens.org-access-control` lists
`$.entities.user` objects, one of which may be the `$.auth.user`.

---

#### `$.auth.enrolment-qr`

The QR code produced on the `$.nodes.primary-node` when an admin creates an `$.entities.user`,
carrying the material the user's device needs to complete the key exchange. It is the handoff
point between the admin's screen and the user's device, and it is short-lived by nature.

`$.agent.ask.qr-scan-endowment`: scanning a QR code needs a camera, and the endowment surface has
no camera in it. Does the scan happen in shell code outside the sandbox, is there a device
endowment that is not yet written down, or is there a manual fallback — a pasted code — that the
spec should describe instead? `$.apps.web-app` raises the same question in a sharper form, since
the browser's camera is not the host node's.

---

#### `$.auth.ttl`

The lifetime an admin sets, per `$.entities.org`, for authenticated sessions. When it elapses the
app returns to `$.auth.state.unauthenticated` and to `$.screens.splash`. It is one of the
settings managed alongside users on `$.screens.org-access-control`.

---

#### `$.actions.authentication`

The check that decides whether this app may proceed past `$.screens.splash`. It is satisfied by
the existence of the `$.auth.private-key` and nothing else: success means
`$.auth.state.authenticated`, failure means `$.auth.state.unauthenticated`. It is performed
locally and therefore works on a `$.nodes.state.disconnected` node — a driver whose tablet has
had no coverage for six hours still opens the app normally.

---

#### `$.actions.enrol-device`

Binds a device to an `$.entities.user` that an admin has already created on the
`$.nodes.primary-node`, by scanning the `$.auth.enrolment-qr` and completing the key exchange.
It requires the primary to be reachable. Afterwards the device holds an `$.auth.private-key` and
the org appears in `$.storage.org-cache`.

---

#### `$.actions.revoke-user`

An admin's withdrawal of an `$.entities.user`'s access from the `$.nodes.primary-node`. The
user's keys stop being recognised; a device that was holding `$.data-state.downloaded` records
has them recalled by the same mechanism as `$.actions.recall`; and a device reported lost is
wiped as soon as its Kosh next connects. A newly promoted primary can also invalidate the
previous primary's keys wholesale.

`$.agent.ask.device-management-home`: revocation is per user, but wipe, key invalidation and
"which devices are enrolled, and which are behind on migrations" are per device, and there is no
devices screen in the canonical thirteen. Does device management live on
`$.screens.org-access-control`, or is a screen missing?

---
