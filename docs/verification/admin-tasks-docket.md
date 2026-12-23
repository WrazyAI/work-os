# Docket and week calendar: preservation and verification

The companion's administration Tasks & Recaps, rebuilt from the approved Docket
study with the Weekbook's week as an optional view. Reference date 2026-12-23,
branch `codex/paper-docket`. All browser evidence uses synthetic records.

## What the earlier page did, and where it is now

| Capability | Now |
| --- | --- |
| Open, completed and all tasks | Views in the toolbar, each with its exact size. Overdue is a view of its own |
| Open, overdue and weekly completed counts | Summary banner. Its overdue button opens the tasks it counts |
| Search over loaded rows | Search over the whole record, on the server |
| Person and project filters, sort | Same filters in searchable pickers; sort menu and column heads |
| 100 rows at a time, Show more, retry | Unchanged |
| Complete, reopen, status, edit, assign, archive, delete | Row mark, row menu and drawer, under the same capability payload |
| Evidence rule, overdue status lock, deactivated people | Same server rules, stated where they apply |
| Task details, subtasks, evidence, GoHighLevel context | Drawer with Details, Subtasks and Evidence |
| Recap ledger, filters, direct link, evidence, provenance | Same read-only records with a banner, week view and reading panel |
| Arrival from Overview, People, EOD Review, Insights, notifications, Otto | Unchanged entry points and filters |

New: List or Calendar for both tasks and recaps. Search, people, project, status
and sort survive the change; a chosen day does not outlive the calendar.

## Server additions

No migration. Administration access is still required for every read.

- `GET /api/work-os/tasks` accepts `overdue`, `dueFrom`, `dueTo` and `q`, applied
  before paging. A request that uses none of them keeps its earlier read.
- Its `summary` gains `completed`, and counts within the project and search scope
  as well as the person.
- `GET /api/work-os/admin/tasks/calendar` returns counts per effective due day for
  at most 42 days.
- The counts, the pages and the calendar share one membership rule. A person's
  counts therefore include the tasks they delegated, as their rows already did.

The companion works against an older server: figures it does not send are left
out, never estimated.

## Preview

`npm --prefix desktop/work-os-companion run dev -- --port 5331 --host 127.0.0.1`

`/?preview-admin&section=tasks` renders the shipped page over a scripted backend
held in memory: 369 tasks and 240 recaps, with real paging, counts, writes and
refusals. A production build ignores the address: like the other previews, the
sample records sit in a separate file that the shipped app never loads.

| Add to the URL | Shows |
| --- | --- |
| nothing | The Docket |
| `&view=recaps` | Recaps |
| `&recap=11111111-1111-4111-8111-111111111111` | A recap with every kind of evidence |
| `&theme=dark` | Dark theme |
| `&state=sparse`, `empty`, `readonly` | Few tasks, none, no permissions |
| `&state=loading`, `error`, `stale` | First load, failed load, failed refresh |

`window.__docketFail = "reason"` in the console makes every write fail.

## Checks

| Check | Result |
| --- | --- |
| Companion typecheck and production build | Pass |
| Companion Vitest | 2,811 passed, 0 failed |
| Root typecheck | Pass |
| Full Work OS suite | 1,970 passed, 0 failed, 16 opt-in tests skipped |
| Server reads on embedded PostgreSQL | Pass: month and year ends, default due dates, delegated work, tenant isolation, paging |
| ESLint on changed files | 0 errors |
| Scripted Chromium scenarios | 84 checks passed: list, calendar, task actions with failures, recaps, arrival from Overview and People, load states, offline |
| Layout audit | 1440, 1250, 1043, 981, 768, 390 and 360px, light and dark, seven surfaces: no overflow, covered control, target under 40px, low contrast or console error |
| CodeRabbit | One pass, 11 minor findings, all fixed; not run again on the fixes |
| TestSprite | Not run: its API key is invalid or revoked |

The full Work OS suite ran before the review fixes. Those changed companion files
only, so the companion suite and the 208 root tests that read companion files
were run again afterwards.

## Evidence

| Surface | Image |
| --- | --- |
| Before: tasks | ![Before: tasks](admin-tasks-docket/before-tasks-1440.webp) |
| Docket | ![Docket](admin-tasks-docket/list-1440.webp) |
| Docket, dark | ![Docket, dark](admin-tasks-docket/list-1440-dark.webp) |
| Docket, 1043px | ![Docket, 1043px](admin-tasks-docket/list-1043.webp) |
| Docket, phone | ![Docket, phone](admin-tasks-docket/list-390.webp) |
| Overdue, 1250px | ![Overdue, 1250px](admin-tasks-docket/overdue-1250.webp) |
| Week calendar | ![Week calendar](admin-tasks-docket/calendar-1440.webp) |
| Week calendar, phone, dark | ![Week calendar, phone, dark](admin-tasks-docket/calendar-390-dark.webp) |
| Task details | ![Task details](admin-tasks-docket/details-1440.webp) |
| Add task, dark | ![Add task, dark](admin-tasks-docket/form-1440-dark.webp) |
| Add task, phone | ![Add task, phone](admin-tasks-docket/form-390.webp) |
| Before: recaps | ![Before: recaps](admin-tasks-docket/before-recaps-1440.webp) |
| Recap evidence | ![Recap evidence](admin-tasks-docket/recap-evidence-1440.webp) |
| Recaps, phone | ![Recaps, phone](admin-tasks-docket/recaps-390.webp) |

## Not covered

- Not run in an installed Windows or Mac build.
- Not run against a live organization; server reads were run on an embedded
  PostgreSQL with synthetic records.
- The page still compares due dates with the device's day, as before. See
  [Task dates](../design/admin/tasks.md#task-dates-and-overdue-counts).
