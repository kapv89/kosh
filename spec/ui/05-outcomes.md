# The outcomes catalogue

Almost every action on every screen ends in one of a small, fixed set of ways. Naming them once
keeps seventeen screens consistent, and makes "does this screen handle every outcome?" a question
a reviewer can actually check.

1. Every action in this spec lists the subset of `$.outcomes` that applies to it.
2. Every outcome except `$.outcomes.ok` is shown through a `$.ui.outcome-banner`, so that a user
   who has seen one refusal recognises the next.
3. Every failure in Kosh is clean. The backend runs each action, its hooks and its writes in one
   transaction, so a refusal leaves the data exactly as it was. No screen needs a
   partially-saved state, and no screen may invent one.
4. None of these outcomes is a merge conflict, because Kosh has no merge. Where another system
   would ask a user to reconcile two versions, Kosh has already refused one of them, and the
   screen's job is to say so clearly and say what to do next.

## Definitions

#### `$.outcomes.ok`

The action succeeded and its effects are durable. For an action performed against the
`$.nodes.primary-node` this means the primary accepted it; for an action queued in
`$.storage.outbound-queue` on a `$.nodes.state.disconnected` node it means only that the work is
safely recorded locally, which the UI must not overstate — the queued item can still be refused
later.

---

#### `$.outcomes.denied-by-acl`

The `$.auth.user`'s `$.entities.role` does not permit this action. The screen states what is not
permitted rather than merely disabling the control without explanation, because a user who cannot
tell a permission problem from a bug will report it as a bug. Where the rules permit viewing but
not changing, the screen is read-only rather than absent.

---

#### `$.outcomes.rejected-by-hook`

An `$.entities.hook-script` refused the action, and the whole transaction rolled back. The
message the hook supplied is user-facing text written by the integrator for this exact
situation, and the screen shows it verbatim rather than paraphrasing or wrapping it in a generic
error. This is the outcome that carries an org's own business rules to its users.

---

#### `$.outcomes.invalid-input`

The input failed the `$.entities.form`'s own validation: a required `$.entities.field` was empty,
a value did not match its pattern, or a unique value collided. The offending fields are marked
individually. Uniqueness is the interesting case: it cannot be fully checked on a
`$.nodes.state.disconnected` node, so a `$.data-state.draft` that looked valid offline can still
produce this outcome on `$.actions.upload`, and the message must make clear that the problem is
the value, not the device.

---

#### `$.outcomes.claim-refused`

`$.actions.claim` was refused because another node already holds the
`$.entities.write-lease`. The record stays `$.data-state.uploaded` and the screen stays
read-only. There is nothing to reconcile and no way to force the claim; the user waits, or asks
an admin for `$.actions.recall`.

`$.agent.ask.name-lease-holder`: may the refusal name who holds the record, or only that it is
held? Naming is much more useful in a depot with six tablets, and it requires the primary to
disclose lease holders to anyone who can see the record.

---

#### `$.outcomes.recalled`

The `$.entities.write-lease` this node held was invalidated — by `$.actions.recall`, by
`$.actions.revoke-user`, or by expiry — while the node was away, and the work it did in the
meantime is refused rather than merged. This is the harshest outcome in the catalogue and needs
the most careful copy: the operator did real work and it is not going to land. The screen says
what was refused, that it will not be merged, and what the operator can still salvage.

`$.agent.ask.recalled-work-salvage`: what happens to the refused edits — are they kept locally
so the operator can re-enter them against the current version, exported, or discarded? Something
has to be specified, because losing an afternoon of cold-chain checkpoints silently is not an
option.

---

#### `$.outcomes.schema-superseded`

The work was authored under a schema version that an `$.entities.migration` has replaced, and is
refused. Kosh deliberately does not stamp operations with their schema version, so there is no
mechanism to translate the old work forward; this cost was accepted knowingly. The operator's
message says their device was behind, not that their work was wrong, and the corresponding
admin-facing view says which devices are behind.

---

#### `$.outcomes.offline-unavailable`

The action needs the `$.nodes.primary-node` and the node is `$.nodes.state.disconnected`. The
action is shown disabled with this as the stated reason, before it is attempted — a user in a
tunnel should not have to tap a button to learn it cannot work. Actions that can be queued in
`$.storage.outbound-queue` do not produce this outcome; `$.actions.claim`,
`$.actions.apply-migration` and `$.actions.enrol-device` do.

---

#### `$.outcomes.compile-failed`

The host's linter or compiler rejected the source in `$.actions.save-source`: a syntax error, a
type error, or a banned global such as direct document or storage access. Nothing is committed
and nothing goes live. Errors are shown against the offending lines in the
`$.platform.code-editor`, and the banned-global case is worth distinguishing, since the code is
valid TypeScript and the author needs to be told which rule it broke.

---

#### `$.outcomes.migration-pending`

`$.actions.apply-migration` was accepted but has not completed, because acknowledgements from
peers and replicas are still outstanding. This is a normal outcome, not an error: the screen
keeps showing which nodes have not acknowledged and what eviction would mean, and the form stays
usable under its old schema until the migration lands.

---

#### `$.outcomes.out-of-fuel`

A heavy-compute module exhausted its metered fuel budget and was halted, rolling back the
enclosing transaction. It is distinct from `$.outcomes.rejected-by-hook` because nobody decided
to refuse anything: the computation was too large for its allowance. The message says so, rather
than reporting a generic failure, because the remedy is different — a smaller batch, or an
integrator raising the budget.

---
