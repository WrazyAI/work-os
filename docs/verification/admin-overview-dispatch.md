# Dispatch: preservation and verification

The companion's administration Overview, rebuilt from the approved Dispatch
study. Reference date 2026-12-23, branch `codex/paper-admin-dispatch`. All
browser evidence uses synthetic records unless a line says otherwise.

## What the earlier Overview did, and where it is now

| Capability | Data | Now | Opens |
| --- | --- | --- | --- |
| Ranked decisions | Overview `attention`, readiness | Inbox and Decision queue | The filtered record for each kind |
| Disputed evidence | `attention`, `counts.disputedEvidence` | Inbox, details with records | Evidence, disputed only, on that date |
| Reports awaiting review | `reportsPendingReview`, `pendingReviewOldestAt` | Inbox, Today's reports | EOD Review, on a window that reaches back a year so late reports are included |
| Missing EODs | `people[].eodOutstanding` | Inbox, details by person | Person record |
| Employee concerns | Shell concern summary (no new read) | Inbox and queue | People, Concerns |
| Overdue tasks | `tasksOverdue`, `tasksOpen` | Inbox and queue | Tasks, open, overdue first |
| Setup blockers and retry | Readiness | Inbox, queue footer, Sources | Features, Connections or Workspace status |
| On shift, paused, off shift, not observed | `people[].attendance` | Team now and its filters | Person record |
| Observation age, schedule, time zone | `attendance`, `schedule` | Team passes | Person record |
| Today by person | `people[]` counts | Team passes (everyone, not six) | Person record |
| Recent records | `recentActivity` | Recent activity, up to 24 | Exact report or recap, else the filtered page |
| Tasks completed, check-ins, recaps, evidence | `series` | Last seven workdays | Completed tasks, People, recaps, Evidence |
| Comparison, daily average, best day, days above | `series` | Workday record | Same actions |
| Full day on hover, focus and keys | `series`, `timeSeries` | Workday record and exact table | None |
| Observed time by workday and person | `timeSeries` | Observed time panel | Person record |
| Time corrections | `session.correctionStatus` | Observed time panel | Person record |
| Oldest waiting report, day close, recaps reviewed | `counts`, `people[].eodToday` | Today line and its panel | EOD Review, recaps, person |
| Source freshness | `freshness` | Sources and setup | Connections, Workspace status |
| Stale snapshot notice | `generatedAt` | Unchanged notification, live age, failure bar | Try again |
| Refresh, one 60s focused poll | Query cache | Unchanged | None |
| Rail, bell, Ask Otto, guides, workspace switch | Shell | Unchanged | Unchanged |
| Admin role and organization scope | `requireWorkOsAdmin` | Unchanged | None |

## Server correction

`GET /api/work-os/admin/overview` described fourteen workdays but read fourteen
calendar days, which hold ten. "Against the seven before" compared seven days
with three. The series now starts at the fourteenth workday back. The response
shape is unchanged. Until a server has this, the companion compares daily
averages and says "3 workdays before".

## Preview

`npm --prefix desktop/work-os-companion run dev -- --port 5314 --host 127.0.0.1`

`/?preview-admin&section=overview` renders the shipped page over a scripted
backend. Reads go through the real query code; every write is refused with 403
and the request log is `window.__dispatchRequests`. A production build ignores
the preview address, and the shipped page carries no sample records.

| Add to the URL | State |
| --- | --- |
| nothing | Several decisions |
| `&state=evidence`, `reports`, `missing`, `concerns`, `tasks`, `setup`, `connection`, `other` | One kind of issue |
| `&state=clear`, `empty` | Nothing waiting, no teammates |
| `&state=large`, `long` | 180 people, long names and six-digit counts |
| `&state=zero`, `unobserved` | Nobody on shift, attendance not reporting |
| `&state=short` | Ten workdays from an older server |
| `&state=resolved` | The first issue is handled on refresh |
| `&state=stale`, `degraded`, `error`, `loading` | Failing refresh, failing side reads, failed first load, loading |
| `&original` | The board this replaced |

## Browser evidence

Headless Chromium against the companion's development server.

- **Layout and accessibility.** 1440, 1250, 1150, 1024, 981, 768, 390 and 360px
  with normal and long content in light and dark, plus text at 130% and nine
  other states. No page overflow, clipped text, overlaps or console errors.
  axe found no WCAG A or AA violations on the page, or in the six dialogs at
  1150 and 390px. Chart bars are narrower than 24px on phones; arrow keys and
  the exact table give the same values.
- **Decisions.** Each action opened its page. Evidence opened filtered to
  disputed. Returning restored the issue and scroll position. A refresh that
  removed the selected issue moved to the next with no jump.
- **Failure.** A failed refresh kept the snapshot with its time; a failed first
  load recovered.
- **Keyboard and motion.** Focus stays on Next while stepping, is trapped in
  dialogs, and returns on Escape. No inbox animation on load or with reduced
  motion.
- **Real application shell, mocked account.** An administrator landed on
  Dispatch with one overview read and could switch to the employee workspace. An
  employee whose device had saved the admin workspace never saw administration
  and made no admin reads.

Not covered: a real signed-in account, the installed Windows or macOS app, and
the return switch from the employee workspace, whose data the mock omits.
