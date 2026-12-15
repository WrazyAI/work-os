# Administration sidebar pending counts — 2026-12-11

## Outcome

The administration rail now states the two workspace decisions the overview
already measures:

- **Tasks** counts overdue tasks across every employee.
- **EOD Review** counts submitted EOD reports awaiting review.
- **People** keeps its separate unresolved-concern badge, which still opens
  the concern ledger rather than the roster.
- **Payroll** stays unbadged for now. Its audit "needs review" count is
  page-local; a rail count would require a new workspace-wide payroll summary.

Both counts come from the same `AdminOverview` the Admin bell reads
(`counts.tasksOverdue` and `counts.reportsPendingReview`), so the rail adds no
new request. They hide at zero and cap at `99+`, and are part of the row's one
action and accessible name.

Task mutations now invalidate the overview alongside the task record, so
completing or rescheduling a task refreshes the rail count without waiting for
the 60-second poll. EOD decisions already invalidate the whole administration
query scope, which includes the overview.

## Verification

- Focused companion tests: `SidebarNav.render.test.tsx`,
  `adminNotificationModel.test.ts`, and `AdminWorkspace.render.test.ts` — 47
  passed.
- Full Companion Vitest: 266 files / 2,299 tests passed at `maxWorkers=2`
  with a 10s test timeout. The default 5s run still carries the unrelated
  admin task-pagination timing flake noted by the base branch.
- Companion TypeScript check and Vite production build passed.
- `npm run work-os:typecheck` passed.
- Full Work OS suite: 1,779 tests, 1,763 passed, 16 opt-in PostgreSQL tests
  skipped, 0 failed.
- Browser rendering used the DEV `?preview-admin&section=tasks` fixture, never
  a live account. The dense fixture shows Tasks `5` and EOD Review `2` in both
  the collapsed 68px rail and the expanded rail. People keeps its concern
  badge; Payroll and Settings stay quiet. No page errors or horizontal
  overflow.
- CodeRabbit review: one minor changelog wording finding, fixed.

## Boundaries

The checks used synthetic preview fixtures and made no task, EOD, payroll, or
concern writes. An installed Windows/macOS build was not exercised.
