# Form prompts

### Fields

According to the deepest reasoning you can do, give me a thorough markdown report of the form field types that should be supported in Kosh.

A rough schema of the form field types is given in `spec/form.ts`. Some hacks have been applied to the types such that `number` represents a double and `bigint` represents
a long int.

Do a deep research on the space of field types that should be supported in Kosh to maximize the diversity of business operations that can be supported on Kosh.

Based on that create a `spec/formv2.ts` with the fully fleshed out types for fields and form. Also prepare a new knowledge doc in `docs/knowledge/antigravity` on why you are proposing the fields you are proposing.

---
---

There should be capability to attach a form to a `StatusTransistion` such that when performing that status transition, the attached form needs to be filled, and a companion entry is created for that status transition in that form referenced by the status transition.

The status transition maintains reference to the attached form entry, so when viewing/reading the status transition the attached form entry can be shown/read.

But how can the attached form's record maintain a reference to the status transition it was created against? Propose solutions for this.

Once you get an ok from me on the approach, update the knowledge in `docs/knowledge/antigravity` (in future may be referred to as antigravity knowledge docs) - both the form field types markdown and the companion `formv2.ts`.

---

"Option 1: Engine-Managed Provenance on FormRecordEnvelope (transitionOrigin)" is what we should go for. Making this field part of the UX is a matter of special handling for this field. It should automatically be visible in relevant screens if it is defined on the record. Maybe not in exactly the same way as normal form fields, but sufficient UX signals should be there to present this to the user when applicable.