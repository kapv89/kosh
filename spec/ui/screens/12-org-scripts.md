# Screen 12 — `$.screens.org-scripts`

Canonical screen 12. A `$.platform.sandboxed-screen`. The list of an `$.entities.org`'s scripts.

## Behaviour

1. `$.screens.org-scripts`
   1. Reached from `$.screens.org`, with the org context.
   2. Reads the org's `$.entities.org-script` list, each with its trigger, its last run and that
      run's result.
   3. Access: visible only to roles permitting org-level authoring. An org script runs at org
      level, so it can reach anything the org holds.
   4. Node context: listing works offline from `$.storage.record-store`;
      `$.actions.run-script` and `$.actions.save-source` require the `$.nodes.primary-node`.
   5. Can be in one of the following states:
      1. Empty, with a `$.ui.empty-state` explaining what an org script is and the three ways one
         is triggered: ad hoc, on a schedule, or by another trigger.
      2. Populated, one entry per script with its name, its trigger, and the outcome of its last
         run.
      3. Read-only.
   6. Actions:
      1. Create an `$.entities.org-script`, which opens `$.screens.org-script-editor`.
      2. Configure a script's trigger.
      3. `$.actions.run-script`, running one ad hoc.
         1. On `$.outcomes.ok`: the result is shown to the user who ran it.
         2. On `$.outcomes.rejected-by-hook`: the script refused; its message is shown verbatim.
         3. On `$.outcomes.out-of-fuel`: a heavy-compute module exceeded its budget and the
            transaction rolled back.
         4. On `$.outcomes.denied-by-acl`: the running user's role did not permit what the script
            attempted. A script does not escape the `$.entities.acl` of whoever runs it.
         5. On `$.outcomes.offline-unavailable`: the action is disabled with the reason.
      4. Delete a script, confirmed in a `$.ui.confirm-dialog` that states whether any schedule
         attached to it goes with it.
   7. Leaves to `$.screens.org-script-editor` and `$.screens.org`.
   8. Platform notes:
      1. Listing and `$.actions.run-script` work in both frames. Editing carries the constraints
         described on `$.screens.org-script-editor`.
   9. This screen is a `$.platform.sandboxed-screen` while the editor it leads to is a
      `$.platform.genesis-screen`. The pair is therefore asymmetric: in
      `$.platform.genesis-mode` the editor exists and this list does not, and
      `$.screens.master-dashboard` routes past this screen entirely. Once the org has a compiled
      UI, this screen appears in front of an editor that was already there.
      1. `$.agent.ask.genesis-script-list`: with no list screen, how does a user in
         `$.platform.genesis-mode` reach a *second* `$.entities.org-script`, or find the one they
         wrote yesterday? Either `$.screens.org-script-editor` carries a minimal script switcher
         of its own in that mode, or the bootstrap is a single script, or a third genesis screen
         is missing. This is the last gap in the bootstrap path.

2. Open questions.
   1. `$.agent.ask.script-run-history`: is there a run history — when it ran, what triggered it,
      how long it took, what it changed, whether it failed — and does it live on this screen or
      on each script? A cron script that has been failing quietly for a week is the failure mode
      this screen exists to prevent.
   2. `$.agent.ask.script-triggers`: the triggers are described as ad hoc, cron, or any other
      trigger. What does the third cover — a record event, an inbound message, a schema change,
      a webhook through the network bridge? The trigger editor cannot be specified without the
      list.
   3. `$.agent.ask.script-migrations`: schema authoring through the script interface generates an
      `$.entities.migration`, which then needs the explicit `$.actions.apply-migration` with its
      connectivity gate and its `$.ui.migration-review`. Where does that surface — here, on this
      screen, or on the `$.screens.form-edit` of the affected `$.entities.form`?
   4. `$.agent.ask.script-scope`: can an `$.entities.org-script` be run by a role that could not
      perform the same operations by hand? The answer above assumes not. If a script can be
      privileged, that needs saying loudly on this screen.

## Definitions

#### `$.screens.org-scripts`

Canonical screen 12: the `$.entities.org-script` objects belonging to one `$.entities.org`, with
their triggers, their last results, `$.actions.run-script` for running one on demand, and the
route to `$.screens.org-script-editor`. Because org scripts are also the planned home of schema
authoring, this screen is a second entrance to the `$.entities.migration` machinery as well as an
automation inventory.

---
