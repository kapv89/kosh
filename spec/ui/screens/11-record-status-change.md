# Screen 11 — `$.screens.record-status-change`

Canonical screen 11. A `$.platform.sandboxed-screen`. Moving one `$.entities.record` along its
`$.entities.status-graph`.

## Behaviour

1. `$.screens.record-status-change`
   1. Reached from:
      1. `$.screens.record`, by choosing to change status.
      2. `$.screens.form-dashboard`, where a row offers a status change directly.
   2. Shows the record's current `$.entities.status` and a `$.ui.transition-picker` listing the
      `$.entities.transition` objects permitted from it.
      1. Transitions absent from the `$.entities.status-graph` are impossible rather than
         forbidden, so they are never shown and then refused.
      2. If no transition is permitted from the current status, the screen says the record is at
         a terminal status rather than showing an empty picker.
   3. Preconditions, the same as editing on `$.screens.record`:
      1. The `$.auth.user`'s `$.entities.acl` permits changing this record.
      2. The record is `$.data-state.draft` on this node, or `$.data-state.downloaded` to this
         node, or this node is the `$.nodes.primary-node` and the record is
         `$.data-state.uploaded`.
      3. If a precondition fails, the screen is not reached; `$.screens.record` shows the
         corresponding `$.ui.read-only-notice` instead.
   4. Actions:
      1. `$.actions.status-change`, choosing one `$.entities.transition`.
         1. On `$.outcomes.ok`: the record's `$.entities.status` changes, the screen returns to
            `$.screens.record`, and the `$.ui.status-indicator` there shows the new status. The
            record's `$.data-state` is untouched — moving along one axis never moves the other.
         2. On `$.outcomes.rejected-by-hook`: a before-status-change `$.entities.hook-script`
            vetoed the move. The whole transaction rolls back, the record is exactly as it was,
            and the hook's message is shown verbatim. This is the single most common place an
            org's own rules become visible to its operators, so the message is the content of
            the screen at that moment, not a footnote to it.
         3. On `$.outcomes.invalid-input`: a field the target status requires was not supplied —
            see the question below about what a transition may collect.
         4. On `$.outcomes.out-of-fuel`: a heavy-compute module invoked by the transition
            exhausted its budget; the transaction rolled back.
         5. On `$.outcomes.offline-unavailable`: for a `$.data-state.draft` or
            `$.data-state.downloaded` record on a `$.nodes.state.disconnected` node, the change
            is made locally and queued in `$.storage.outbound-queue`, and the screen says it is
            queued. The hook that might veto it runs on the `$.nodes.primary-node`, so a queued
            status change can still come back as `$.outcomes.rejected-by-hook` long afterwards,
            and the user must be told when it does.
         6. On `$.outcomes.schema-superseded`: the `$.entities.status-graph` changed under this
            device and the transition no longer exists.
   5. Leaves to `$.screens.record`.
   6. Platform notes:
      1. On `$.ui.app-frame.compact` this is a full-screen surface with the permitted transitions
         as large targets, which is the point of it being a screen rather than a menu: an
         operator wearing gloves at a loading bay is the person using it.
      2. On `$.ui.app-frame.wide` it may present as a panel beside `$.screens.record` rather than
         replacing it, as long as it remains the same specified behaviour.

2. Open questions.
   1. `$.agent.ask.status-screen-purpose`: why does this exist as a screen when
      `$.screens.record` can already change status? The reading this spec has taken is that a
      transition is more than a choice — that it collects something, and that collecting it
      deserves room. Confirm, and say what it collects: a comment, fields that only the target
      status requires, a signature, an attachment, a confirmation from a second user.
   2. `$.agent.ask.status-change-bulk`: `$.screens.form-dashboard` offers bulk
      `$.ui.data-state-actions`. Is bulk status change also offered, and if a transition collects
      input, is that input collected once for the whole selection or per record?
   3. `$.agent.ask.transition-permissions`, raised in `06-status-graph.md`, is felt here: if a
      transition can carry its own permissions, this screen must show a permitted-by-graph
      transition that this particular user may not take, and say why, rather than hiding it.

## Definitions

#### `$.screens.record-status-change`

Canonical screen 11: the screen on which `$.actions.status-change` is performed, offering through
`$.ui.transition-picker` only the `$.entities.transition` objects the record's current
`$.entities.status` permits. It exists separately from `$.screens.record` because a transition is
a deliberate act that a before-status-change `$.entities.hook-script` may veto, and because a
transition is expected to collect something on its way through.

---
