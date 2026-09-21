# Kosh default UI — conventions

This folder is the specification of the **default ERP UI** that ships with Kosh: the screens a
systems integrator receives on day one and then modifies per deployment. Kosh is
domain-agnostic, so nothing here is about invoices, purchase orders or shipments. The screens
are about orgs, modules, forms, records, statuses, scripts and users. Where an example is
needed, the spec uses the Mundra-to-Sanand pharma cold-chain scenario and nothing else.

The spec covers three client applications — `$.apps.web-app`, `$.apps.mobile-app` and
`$.apps.desktop-app` — from one set of screen definitions. The screens are the same on all
three; what differs is the frame around them, where identity is kept, and what the device can
still do when it cannot reach the org's primary node. Those differences are stated once in
`02-nodes-and-apps.md` and repeated in a screen file only where that screen departs from them.

## How this spec is written

Every Kosh noun is a **concept reference**, written as inline code, so that the same idea is
never spelled three different ways across twenty files. Every concept is explained exactly
once, in a **definitions block at the foot of the file that owns it**. A reviewer can read a
file top to bottom as ordinary English and drop into the definitions block for anything
unfamiliar. The full mechanical rules are in `docs/knowledge/kosh-ui-spec-knowledge.md`, which
deliberately lives outside this folder.

Behaviour is written as a nested numbered list in plain declarative sentences. That form is
harder to waffle in than prose, and it survives being read out in a review meeting.

## What a screen file contains

Each screen file states, in this order:

1. **Identity** — the screen's canonical number, whether it is a `$.platform.genesis-screen` or
   a `$.platform.sandboxed-screen`.
2. **Entry** — every way of arriving, and what context arrives with it.
3. **Access** — which roles see it, what a read-only user sees, how an `$.entities.agent-user`
   experiences it.
4. **Node context** — behaviour on a `$.nodes.primary-node`, on a connected `$.nodes.worker-node`,
   on a disconnected one, and whether the screen exists at all on a `$.nodes.replica-node`.
5. **Platform notes** — only where the three apps differ.
6. **Reads** — what the screen live-queries.
7. **States** — empty, loading, populated, read-only with each distinct reason, error.
8. **Actions** — for each action, its preconditions, what it mutates or commits, and every
   outcome from the `$.outcomes` catalogue that applies.
9. **Exits** — every navigation out.
10. **Definitions** — the concepts this file owns.

## Where definitions live

Every concept is defined in exactly one file, decided by its top-level namespace. The
namespaces themselves are defined at the foot of this file.

| Namespace | Holds | Owning file |
| --- | --- | --- |
| `$.entities` | Domain entities: org, module, form, field, status, record, script, user, role. | `01-entities.md` |
| `$.data-state` | The four data states a record can be in. | `01-entities.md` |
| `$.nodes` | Node roles and connection state. | `02-nodes-and-apps.md` |
| `$.apps` | The three client applications. | `02-nodes-and-apps.md` |
| `$.storage` | Client-side stores and caches, as this spec names them. | `02-nodes-and-apps.md` |
| `$.auth` | Keys, tokens, sessions, enrolment, authentication state. | `03-auth.md` |
| `$.platform` | Shell, sandbox, endowments, commits, the code editor, agent branches. | `04-platform.md` |
| `$.outcomes` | The shared catalogue of ways an action can end. | `05-outcomes.md` |
| `$.ui` | Components composed by the default UI and reused across screens. | `06-ui-components.md` |
| `$.actions` | Named procedures with a success or failure result. | Beside the namespace they act on. |
| `$.screens` | One file per screen, under `screens/`. | `screens/*.md` |
| `$.agent` | Markers only. Never defined. | — |

## House rules a reviewer should hold the spec to

1. **Business status and data state are two separate axes and are never combined.** A record's
   position in its form's workflow and the question of which node currently holds it are
   unrelated facts, and the UI shows them as two indicators.
2. **There is no merge and no conflict-resolution interface anywhere in Kosh.** Claims are
   serialised at the primary, so two devices can never hold the same record. Where another
   system would show a conflict, Kosh shows a refusal with a reason.
3. **Every action ends in one of the `$.outcomes`.** A screen spec that names an action without
   naming its outcomes is incomplete.
4. **Nothing is specified that the sandbox cannot do.** Sandboxed UI code reaches the outside
   world only through the endowments listed in `04-platform.md`. No browser storage, no direct
   DOM access, no arbitrary network calls.
5. **Every authoring action is a commit.** Screens that edit schemas, hooks, scripts or UI say
   what is committed, on which branch, and what the user sees when compilation or migration
   fails.
6. **Offline behaviour is stated, not assumed.** Every record-facing screen says what it does on
   a disconnected worker.
7. **Gaps are written down, not filled in.** Where the spec needs a product decision that has not
   been made, an agent-ask marker sits at the exact place the answer will go, followed by the
   question. These markers are the spec's open-questions list and are meant to be read.

## Definitions

#### `$.screens`

A screen is a full-viewport destination the user navigates between. Kosh's default UI has
seventeen: four pre-authentication screens that establish an identity on the device, and the
thirteen canonical screens that are the org containment hierarchy turned into navigation. Two
of the thirteen are a `$.platform.genesis-screen`; the rest are a `$.platform.sandboxed-screen`.
The same screen set is used by all three of the `$.apps`; a screen is not per-platform, only its
frame is. Screen numbering is fixed and is part of each screen's identity.

---

#### `$.entities`

The things Kosh stores and the user manipulates: `$.entities.org`, `$.entities.module`,
`$.entities.form` and its `$.entities.field` and `$.entities.status-graph`,
`$.entities.record`, `$.entities.hook-script`, `$.entities.org-script`, `$.entities.user`,
`$.entities.role` and the mechanisms that govern them. Entities are domain-agnostic: Kosh has
no built-in notion of an invoice, only of a form that an integrator has named Invoice. An
entity is what the backend stores; a screen is how the user reaches it.

---

#### `$.data-state`

Where a `$.entities.record` currently lives and which node has authority over it. Exactly four
values exist and they are fixed by the platform, not by the integrator: `$.data-state.draft`,
`$.data-state.uploaded`, `$.data-state.downloaded` and `$.data-state.discarded`. This is the
second of the two axes every record sits on; the first is its business `$.entities.status`. The
two are independent, and the UI never merges them into one badge.

---

#### `$.nodes`

Nodes are the devices running Kosh. A node has a role — `$.nodes.primary-node`,
`$.nodes.worker-node` or `$.nodes.replica-node` — that decides what work it may do, and a
`$.nodes.state` that says whether it can currently reach its org's primary. An app runs on, or
connects to, exactly one node; the node's role and state constrain every screen the app shows.

---

#### `$.apps`

The three client applications Kosh ships: `$.apps.web-app`, `$.apps.mobile-app` and
`$.apps.desktop-app`. All three render the same `$.screens` from the same sandboxed sources
through the same `$.platform.shell`. They differ in how they are launched, where identity is
kept, which node they speak for, and how much of the screen set remains usable with no
connectivity.

---

#### `$.auth`

Everything to do with proving who a user is on a device: the `$.auth.private-key` that is the
device's identity, the `$.auth.auth-token.web` that a browser session holds, the
`$.auth.state` the app is in, and the `$.auth.user` a session is acting as. Authentication in
Kosh is key-based, not password-based, and the same machinery covers a human and an
`$.entities.agent-user`.

---

#### `$.storage`

The client-side stores this spec refers to by name, such as `$.storage.org-cache` and
`$.storage.outbound-queue`. These are spec-level names for state the app reads and writes; they
are implemented through the `kosh.db` endowment against the node's local SQLite, never through
browser storage, which the sandbox forbids. Naming them lets a screen say precisely what it is
reading without pretending to know the storage layout.

---

#### `$.actions`

A named procedure the user or the system invokes, which succeeds or fails and always ends in one
of the `$.outcomes`. Actions are defined once and referenced from every screen that offers them,
so that `$.actions.claim` means the same thing on `$.screens.form-dashboard` as it does on
`$.screens.record`. An action is defined in the file that owns the namespace it acts on.

---

#### `$.platform`

The machinery underneath the default UI: the `$.platform.shell` that boots and mounts it, the
`$.platform.sandbox` it runs inside, the `$.platform.endowments` that are its only capabilities,
the distinction between a `$.platform.genesis-screen` and a `$.platform.sandboxed-screen`, and
the fact that every authoring save is a `$.platform.commit`. The spec names these because they
decide what a screen is allowed to be.

---

#### `$.outcomes`

The closed catalogue of ways an action can end. Naming them once keeps seventeen screens
consistent and makes "does this screen handle every outcome?" a question with an answer. Every
entry is defined in `05-outcomes.md`, and any action on any screen lists the subset that applies
to it.

---

#### `$.ui`

Components the default UI composes and reuses across screens. A concept belongs here when two
screens would otherwise each invent their own version of the same thing. The primitives supplied
by the `KoshUI` and `KoshCharts` endowments are not concepts in this tree; they are the
materials, and the `$.ui` concepts are what the default UI builds out of them.

---
