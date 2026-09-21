# Screen 3 — `$.screens.org-access-control`

Canonical screen 3. A `$.platform.sandboxed-screen`. The org's people — human and agent — their
roles, and the rules those roles carry.

The permission model itself is not settled, so this file specifies the surface around it and
stops where the model begins. That boundary is marked below.

## Behaviour

1. `$.screens.org-access-control`
   1. Reached from `$.screens.org`, with the org context.
   2. Reads the org's `$.entities.user` list, each user's `$.entities.role`, and each user's
      enrolment state, through a live query.
   3. Access:
      1. Visible only to a `$.entities.role` permitting user administration. There is no
         read-only mode for curiosity; a user who may not administer users does not see the
         screen.
   4. Node context:
      1. Every action on this screen changes authority, so every action requires the
         `$.nodes.primary-node`.
      2. On a `$.nodes.state.disconnected` `$.nodes.worker-node` the screen is readable from
         `$.storage.record-store` and every action is shown disabled with
         `$.outcomes.offline-unavailable`.
   5. Shows one `$.ui.user-card` per `$.entities.user`, humans and `$.entities.agent-user`
      together in one list with one model, distinguished by a marker rather than separated into
      two lists. Separating them would suggest they are governed differently, and they are not.
   6. Actions:
      1. Create an `$.entities.user`.
         1. On `$.outcomes.ok`: a key and an `$.auth.enrolment-qr` are generated and shown in a
            `$.ui.enrolment-dialog`, with the code's validity window and a way to reissue it.
         2. The user exists but is not enrolled until `$.actions.enrol-device` completes on their
            device.
      2. Create an `$.entities.agent-user`. The same action with the same fields; an agent is a
         user with keys and a role.
      3. Assign or change an `$.entities.role`.
      4. `$.actions.revoke-user`.
         1. Confirmed in a `$.ui.confirm-dialog` that names the user and states the consequence:
            any `$.data-state.downloaded` record they hold is recalled, and their unsent work
            will be refused with `$.outcomes.recalled`.
      5. Set `$.auth.ttl` for the org.
      6. Each of the above is subject to `$.outcomes.denied-by-acl`,
         `$.outcomes.offline-unavailable` and, where a hook guards user administration,
         `$.outcomes.rejected-by-hook`.
   7. Leaves to `$.screens.org`.
   8. Platform notes:
      1. `$.ui.enrolment-dialog` displays a QR code, so it needs enough space to be scanned from
         another device. On `$.ui.app-frame.compact` it is a full-screen surface rather than a
         dialog.
      2. The admin doing this work is almost always on `$.apps.desktop-app` or
         `$.apps.web-app`; the compact treatment exists because an org's primary can be a phone
         acting as a hub for a field squad, and that squad's admin has nothing else.

2. Where this specification stops.
   1. `$.agent.ask.permission-model`: everything above describes the surface. The substance is
      the model, and it is not written down anywhere. What are the verbs? What scopes do they
      apply at — org, `$.entities.module`, `$.entities.form`, `$.entities.status`,
      `$.entities.field`, row? Does anything inherit down the containment hierarchy? How is
      row-level security expressed by a human editing it? Until this is answered, the role editor
      on this screen cannot be specified at all, and it is the largest hole in this spec.
   2. `$.agent.ask.bypass-token-ui`: an `$.entities.agent-user` can hold a scoped bypass token
      permitting it to auto-merge within one UI module while barred from financial schemas or
      ledger hooks. How is that expressed to the admin granting it, and is it part of the role or
      separate from it?
   3. `$.agent.ask.device-management-home`, raised in `03-auth.md`, lands here: enrolled devices,
      lost-device wipe, key invalidation and "which devices are behind on migrations" are all
      per-device rather than per-user, and this screen is per-user.
   4. `$.agent.ask.recall-home`, raised in `01-entities.md`, may also land here, since
      `$.actions.recall` is an admin power over another user's held records.

## Definitions

#### `$.screens.org-access-control`

Canonical screen 3: the org's `$.entities.user` list — humans and `$.entities.agent-user` in one
list under one model — their `$.entities.role`, their enrolment through `$.auth.enrolment-qr`,
and `$.actions.revoke-user`. It is the only screen in the thirteen that changes who may do what,
so every action on it requires the `$.nodes.primary-node`. Its role editor cannot be specified
until the permission model is settled.

---
