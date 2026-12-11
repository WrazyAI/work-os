# Work OS Tear tests

Install the repository’s npm dependencies and put Bun on `PATH`. Run all
passing Tear regressions with `npm run work-os:test:tear`:

- Payroll decisions: acknowledging a gap restores payable time after a prior
  exclusion. The model exercises repeated decisions over 200 trials.
- Recap evidence: the oldest and newest frames survive when app transitions
  exceed the evidence budget. The two-frame and default-budget cases are pinned.
- Admin tasks: a database `DATE` keeps its recorded day in Berlin, New York,
  and UTC; timestamp-based creation dates still use the UTC day.

## Approval lifecycle investigation

This exploratory model is separate from the passing test command. It exercises
the approval and reopen services with isolated PGlite data and a fixed provider
verification. It does not verify concurrent transactions or row locks.

```sh
npx tear test test/tear/payroll-approvals.tear.ts --test payroll-approval-lifecycle \
  --replay tpbt1_VFBCVAEBKF0RD4F5daICAAABAAAAAAABAgAAAACPllCJ --twice
```

**Open finding:** Approve a review with 60 payable minutes, then reopen it.
Reopening removes the active approval and keeps its historical receipt, but the
live review still returns `totals.approved = 60`. The model fails
`active-approved-minutes` because a reopened review has no active approval.
