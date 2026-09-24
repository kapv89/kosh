# Kosh

Read `docs/knowledge/kosh-build-spec.md` before doing anything. Work milestone by milestone (its
Part 3); do not start M(n+1) until M(n)'s exit criteria pass. Report at every milestone boundary.

Non-negotiables (spec Part 1.2) — violating any is a bug regardless of what else works:
one org = one SQLite file + one git repo; one transaction per mutation, hooks included; Boa has no
fs/net/process/eval; sandboxed UI has no globals except endowments; no Node.js/git/npm on the host;
business status and data state are separate columns; a record is held by at most one node, no
merges; every mutation attributed; no schema-version stamping of ops; replication by signed
sequenced ops.

When the spec is silent: Part 0.4. Product decisions are never guessed — stub with
`// KOSH-OPEN: …` and raise them. `rg KOSH-OPEN` must list every open decision in the code.

Commands: `make build | test | e2e | lint | node | cli ARGS=…`. Rust on the host; pnpm only under
`web/`.

UI screens follow `spec/ui/` (Pratyaya markdown). Read `docs/knowledge/kosh-ui-spec-knowledge.md`
before M6. Never write under `spec/ui/` without instruction. Check the spec with
`node scripts/pratyaya-check.mjs spec/ui`.

Where `spec/ui/` and the build spec disagree, `spec/ui/` wins (build spec 0.2). The known case:
genesis screens are a development-only layer beneath auth and orgs, and all seventeen default-UI
screens, including canonical screens 1 and 13, are sandboxed (`spec/ui/04-platform.md`).
