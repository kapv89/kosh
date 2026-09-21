# Shared UI components

Components the default UI composes once and reuses across screens. A thing belongs here when two
screens would otherwise each invent their own version of it.

These are not the primitives from the `KoshUI` and `KoshCharts` endowments. Those are the
materials; what follows is what the default UI builds out of them, and it is the built things
that a screen file refers to.

## Naming

The existing names `$.ui.OrgCard` and `$.ui.LoginButton` are in PascalCase; everything else in
this spec is kebab-case, including `$.ui.create-org-button` alongside them.

`$.agent.ask.ui-casing`: one rule, either way, would stop duplicates appearing. Either the two
PascalCase names become kebab-case, or PascalCase is reserved for components that map one-to-one
onto an exported TSX component and the kebab-case ones that qualify are renamed. New names added
in this pass are kebab-case, which is the current majority, and they are easy to change.

## Definitions

#### `$.ui.app-frame`

The chrome every screen renders inside: navigation, the current `$.entities.org` context, the
`$.auth.user`, and the `$.ui.connection-indicator`. It is the one place the three `$.apps`
genuinely differ, and it differs by viewport rather than by app — a narrow window on
`$.apps.desktop-app` gets the same frame as a phone. It comes in two forms,
`$.ui.app-frame.wide` and `$.ui.app-frame.compact`. Screens are written once, for both.

---

#### `$.ui.app-frame.wide`

The frame for pointer-and-keyboard viewports: `$.apps.desktop-app`, `$.apps.web-app`, and a
tablet held in landscape. Navigation down the containment hierarchy is persistent, so an org, its
modules and the current form stay visible while the user works in a record. Back navigation is
the browser's history on the web app and an in-frame control elsewhere. Authoring screens and
`$.platform.code-editor` assume this frame.

---

#### `$.ui.app-frame.compact`

The frame for touch viewports, which is always what `$.apps.mobile-app` gets. Navigation is one
level at a time rather than persistent, and back is the system gesture or button, which must
behave as the user expects at every depth: leaving a record returns to its form, and leaving the
top of the stack leaves the org rather than the application. An action that in the wide frame
sits in a toolbar sits here in a bottom action area within thumb reach, because the operator this
frame is designed for is standing at a loading bay holding the device one-handed.

---

#### `$.ui.connection-indicator`

The persistent statement, in `$.ui.app-frame`, of whether this node is `$.nodes.state.connected`
or `$.nodes.state.disconnected`, when the `$.nodes.primary-node` was last reached, and how much
is waiting in `$.storage.outbound-queue`. It is the single most-looked-at element for an offline
operator, and it is never hidden. On `$.apps.web-app` it describes the host
`$.nodes.ActorNode`'s connection, not the browser's.

---

#### `$.ui.status-indicator`

Shows one `$.entities.record`'s business `$.entities.status`, with the label the integrator gave
it. It carries no platform meaning whatsoever. It is one half of the two-axis rule, and it never
appears without a `$.ui.data-state-indicator` beside it in any surface where both apply.

---

#### `$.ui.data-state-indicator`

Shows one `$.entities.record`'s `$.data-state`, and on a `$.nodes.worker-node` whether the record
is held by this node or elsewhere. It is visually distinct from `$.ui.status-indicator` in shape
as well as colour, because the entire point is that a user never mistakes one axis for the other.
The two are never merged into a single badge, column or colour, however tempting it is when a
form happens to have a business status whose label resembles the word draft.

---

#### `$.ui.outcome-banner`

The one way an `$.outcomes` result other than `$.outcomes.ok` reaches the user. It states what
failed, why, and what can be done next, and for `$.outcomes.rejected-by-hook` it shows the
integrator's own message verbatim. Using one component for every refusal across seventeen screens
is what makes a Kosh refusal recognisable rather than a surprise each time.

`$.agent.ask.outcome-banner-placement`: does the banner sit inline where the action was taken, at
the top of the screen, or as a transient notification? Transient is wrong for
`$.outcomes.recalled`, which the operator must be able to read twice, and it is wrong for
anything that arrives from `$.storage.outbound-queue` long after the user moved on.

---

#### `$.ui.empty-state`

The standard treatment of a surface with nothing in it: what would be here, why there is nothing,
and the action that would create the first one. It matters more than usual in Kosh because a
fresh org is empty at every level at once, and because an empty list on a
`$.nodes.state.disconnected` node means something different from an empty list on the
`$.nodes.primary-node` — the first may mean "nothing has reached this device", and it must say so
rather than implying there is nothing to see.

---

#### `$.ui.confirm-dialog`

The single confirmation step before an action that a user would regret. It names the specific
thing being acted on rather than asking in the abstract, and it states what can be undone:
`$.actions.discard` is reversible until its TTL elapses, `$.actions.recall` will cause another
person's work to be refused, and `$.actions.apply-migration` changes a live schema. It is not
used for actions that are merely important.

---

#### `$.ui.login-brand-banner`

The brand banner shown on `$.screens.login-screen`. It is the one surface an integrator will
certainly rebrand per deployment, so it is a component rather than markup inside the screen.

---

#### `$.ui.LoginButton`

The button on `$.screens.login-screen` that begins establishing an identity on this device,
leading to `$.screens.new-username`.

---

#### `$.ui.no-org-component`

The `$.ui.empty-state` of `$.screens.master-dashboard`: shown when `$.storage.org-cache` holds no
`$.entities.org`, together with the `$.ui.create-org-button`. Because it is the first thing a new
user sees after authenticating, it carries the explanation of what an org is and of the two ways
one comes to exist — created here, or joined through `$.actions.enrol-device`.

---

#### `$.ui.create-org-button`

The control on `$.screens.master-dashboard` that creates a new `$.entities.org`, making this
device its `$.nodes.primary-node`. It appears both inside `$.ui.no-org-component` and alongside
an existing list of `$.ui.OrgCard`.

---

#### `$.ui.OrgCard`

One `$.entities.org` on `$.screens.master-dashboard`, showing the org's name and the
`$.auth.user`'s `$.entities.role` in it. It is the entry point that sets the org context for
every screen below.

---

#### `$.ui.module-card`

One `$.entities.module` in the list on `$.screens.org`, showing its name and enough of its
contents — how many `$.entities.form` it holds — to be worth a glance. It leads to
`$.screens.module`.

---

#### `$.ui.form-card`

One `$.entities.form` in the list on `$.screens.module`, showing its name and, for a user who can
author, whether it has an `$.entities.migration` in progress. It leads to
`$.screens.form-dashboard`.

---

#### `$.ui.user-card`

One `$.entities.user` in the list on `$.screens.org-access-control`, showing the user's name,
whether it is an `$.entities.agent-user`, its `$.entities.role`, and its enrolment state — never
enrolled, enrolled, or revoked. It is where `$.actions.revoke-user` is offered.

---

#### `$.ui.record-list`

The list of `$.entities.record` objects on `$.screens.form-dashboard`, built over the `DataGrid`
primitive and driven by a live query. Every row carries both a `$.ui.status-indicator` and a
`$.ui.data-state-indicator`. On a `$.nodes.worker-node` the list is the union of what the
`$.nodes.primary-node` has told this device about and what exists only in
`$.storage.record-store`, and the list says which is which rather than presenting a seamless
whole that silently changes when connectivity returns.

---

#### `$.ui.status-selector`

The control on `$.screens.form-dashboard` that filters `$.ui.record-list` by business
`$.entities.status`, listing the statuses of the form's `$.entities.status-graph` with a count
against each. It is one axis of filtering; `$.ui.data-state-filter` is the other, and both can be
applied at once.

---

#### `$.ui.data-state-filter`

The control on `$.screens.form-dashboard` that filters `$.ui.record-list` by `$.data-state`:
drafts on this device, records held by this device, records held elsewhere, uploaded records, and
the discarded ones. It is the operator's answer to "what do I still have to send" and the
authoring user's answer to "what is stuck".

---

#### `$.ui.record-form`

The field-by-field editor for one `$.entities.record` on `$.screens.record`, built over the
`FormRenderer` primitive from the `$.entities.form`'s own field definitions. It enforces the
metaschema's validation and marks offending fields individually on `$.outcomes.invalid-input`. It
renders read-only without changing layout, so that a user who cannot edit sees the same screen
rather than a different one.

`$.agent.ask.record-layout`: is the layout derived from field order alone, or is per-form layout —
grouping, sections, column widths, conditional visibility — something the integrator configures?
If it is configurable, `$.screens.form-edit` needs to own that, and this spec has not allowed for
it.

---

#### `$.ui.data-state-actions`

The cluster of `$.data-state` transitions offered for a record: `$.actions.upload`,
`$.actions.claim`, `$.actions.discard` and `$.actions.restore`. It appears on
`$.screens.record` for one record and on `$.screens.form-dashboard` for a selection. Only the
transitions legal from the record's current state and this node's role appear at all; the rest
are absent rather than shown disabled, except where the only obstacle is
`$.outcomes.offline-unavailable`, in which case the action is shown disabled with that reason.

---

#### `$.ui.read-only-notice`

The explanation, on `$.screens.record` and anywhere else that refuses editing, of which of the
several unrelated reasons applies: no permission under `$.entities.acl`; the record is
`$.data-state.downloaded` by another node; the record is `$.data-state.discarded`; or the node is
`$.nodes.state.disconnected` and does not hold the record. Each reason implies a different next
step, so a single generic read-only treatment would be a failure of the interface rather than a
simplification.

---

#### `$.ui.transition-picker`

The control on `$.screens.record-status-change` listing the `$.entities.transition` objects
permitted from the record's current `$.entities.status`, and nothing else. Transitions absent
from the `$.entities.status-graph` are impossible rather than forbidden, so they are never shown
and then refused.

---

#### `$.ui.migration-review`

The review surface for a generated `$.entities.migration` on `$.screens.form-edit` and
`$.screens.status-graph`: the change as a readable diff, what it does to live
`$.entities.record` objects, which nodes have acknowledged and which have not, and what eviction
would mean for the ones that have not. It remains on screen while the outcome is
`$.outcomes.migration-pending`, which may be for some time.

---

#### `$.ui.enrolment-dialog`

The surface on `$.screens.org-access-control` that presents a newly created `$.entities.user`'s
`$.auth.enrolment-qr` to the admin, together with its validity window and a way to reissue it. It
is shown once at creation and can be reopened while the code is still valid.

---
