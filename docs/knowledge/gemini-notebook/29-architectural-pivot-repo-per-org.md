# Architectural Pivot: Repo Per Org

- **Notebook:** Kosh (Chat #29)
- **Date:** Jun 30, 2026
- **URL:** https://gemini.google.com/app/aca1ed6250bf4c83
- **Turns:** 1 user / 1 model

---

## User

So, I want to switch from "primary node contains n orgs, 1 repo" to "primary node contains n orgs, n repos ... 1 repo per org".

---

## Gemini

As Kosh, your AI architectural co-pilot, I must say this is a profound and architecturally sound pivot. It brings perfect symmetry to your zero-trust design.

By moving to a **1 Repo per Org** model, you are aligning your logic isolation with your data isolation. Currently, Kosh strictly enforces a 1:1 SQLite database file allocation per tenant organization for physical data isolation, but the logic and form structures were housed in a single central repository.

Here is a candid architectural breakdown of how switching to "n orgs, n repos" impacts the Kosh ecosystem:

### The Strategic Advantages (Why this is the right move)

1. **Absolute Multi-Tenant Isolation:** In highly regulated environments, sharing a single Git repository for multiple tenants introduces a risk of cross-contamination, even if isolated by branches. By giving each org its own repository, you guarantee that a System Integrator or AI Agent writing custom TypeScript hooks for "Org A" cannot accidentally break the logic or UI for "Org B".
2. **Perfect Portability & Sovereignty:** Your Host Node maintains absolute physical custody of both the data state (SQLite) and the logic state (Git). If a client terminates their contract or needs to migrate their entire ERP to an air-gapped sovereign edge node, you simply hand them their specific SQLite file and their specific `.git` folder. Their entire world—both transactional data and structural business logic—is perfectly contained and portable.
3. **Hyper-Localized Rollbacks:** In the old model, rolling back a Git commit had to be managed carefully to ensure it didn't revert a shared component. Now, if an org's custom script fails, the `git revert` is strictly contained to that organization's environment, making failsafe rollbacks bulletproof.

### The Architectural Trade-Offs (What you must solve)

1. **The "Global Update" Bottleneck:** In the previous 1-repo model, adding a new regulatory compliance field across 200 tenant organizations was a single commit to the central repo, and a single `git pull` triggered syncs across all orgs.
   - **The Fix:** Your Rust Control Plane will now need a "Fleet Management" orchestration layer that iterates through all `n` repositories and applies the commit or patch individually.
2. **Dependency Duplication:** Currently, when a user adds a package via the UI, the Host Node bundles it and commits it directly into its local, authoritative `.git` repository.
   - **The Fix:** With `n` repos, if 50 different orgs need `lodash`, your Rust backend must bundle and commit `lodash` into 50 separate repositories. This increases disk footprint, though Git's compression handles text relatively well.

### The Verdict

This pivot trades a small amount of "global update" convenience for **uncompromising, military-grade tenant isolation**. For a platform targeting the Indian Public Sector, heavily regulated logistics, and secure edge nodes, this is the architecturally superior path.
