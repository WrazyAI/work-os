# Employee sidebar pending counts — 2026-12-10

## Outcome

The employee rail states pending work beside the destination that owns it:

- **Tasks** counts every open parent task assigned to the employee, including
  today's work and the unfinished backlog. It reads the exact aggregate from
  `GET /api/work-os/me/tasks?view=open&limit=1` without `excludeToday`, so the
  label includes work the Tasks Unfinished view intentionally leaves out.
- **EOD Review** counts the outstanding workdays the bell already tracks —
  `no_draft`, `draft_unsubmitted`, and `changes_requested` — from
  `GET /api/work-os/me/eod/outstanding?days=14`.
- **Settings** counts proposed Otto memories awaiting review. While Settings is
  open, the same count moves to the **Otto memory** settings row.

Counts disappear at zero and cap at `99+`. They are pending-work counts, not
unread notification state; completing a task, submitting an EOD, or reviewing a
proposal clears them, while opening the destination does not. The count belongs
to the destination's one action and is included in its accessible name, so it is
not a second click target. Expanded, collapsed, and 390px bottom-bar layouts
keep the count at the destination's trailing corner.

## Verification

- Full companion Vitest, final code: 264 files / 2,287 tests, 2,286 passed at
  `maxWorkers=2`. The only failure was the pre-existing
  `adminTaskPagination.interaction.test.tsx` 5s timeout under load; it passed
  alone in 4.5s with a 15s limit. The base branch records the same flake.
- Companion TypeScript check and Vite production build passed.
- `npm run work-os:typecheck` passed.
- Full Work OS suite on the rebased branch: 1,779 tests, 1,762 passed, 16
  opt-in PostgreSQL tests skipped, 1 failed. The failure was the pre-existing
  admin-concerns scheduler timing test under concurrent suite load; the file
  passes 11/11 when run alone. The base branch's own recorded run is green
  (1,763 passed / 0 failed), and this change does not touch that code.
- Browser rendering used the DEV `?preview-tasks` and
  `?preview-settings-workspace` fixtures, never a live account:
  - Expanded dark 1920px: Tasks `7`, EOD Review `99+`, Settings `3`, My Day and
    Insights quiet.
  - Collapsed 68px rail: all three counts stayed inside the rail at the icon's
    trailing corner.
  - 390px bottom bar: all three counts stayed legible without widening the bar.
  - Settings rail: **Otto memory** carried the review count while Settings was
    open.
  - Expanded light theme: the same counts held contrast and placement.
- No page errors were captured; the only console entries were Vite and React
  development messages.
- CodeRabbit review of the completed change: 0 findings.

## Boundaries

The checks used synthetic preview fixtures and made no task, EOD, or memory
writes. The counts depend on the existing owner-scoped reads; no migration or
server route changed. An installed Windows/macOS build was not exercised.
