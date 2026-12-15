# Administration employee concerns

**Use when:** Operating, debugging, or changing the employee concern sweep,
the aggregate admin notification, or the People concern ledger.

## What a concern is

A concern is one durable, admin-only exception derived from the attendance,
recap, and EOD record. It is not an employee notification, it never changes an
employee session, and it does not advance `last_substantive_update_at`.
Concerns are organization-scoped and visible only to administrators.

The ledger lives in **People → Concerns**. Pending is the admin to-do queue;
Resolved is the decision history. The People rail carries a separate count
badge, and the bell carries one aggregate row for the whole pending batch.

## Rules and thresholds

All times are employee-local. A scheduled shift is required; flexible,
unscheduled, and leave days produce no concern.

| Kind | Trigger | Evidence |
|---|---|---|
| `late_clock_in` | Shift start + 30 minutes with no clock-in, or a clock-in at least 30 minutes late | Schedule window; clock-in time; actual late minutes |
| `no_clock_in_2h` | Shift start + 2 hours with no clock-in, or a clock-in at least 2 hours late | Same; the shift must be longer than 2 hours for the live stage |
| `no_clock_in` | Shift end + 15 minutes with no clock-in | Schedule window; shift end |
| `inactivity` | 15 quiet minutes on an open session or after an inferred mid-shift Worktivity reset | No-activity marker or inferred exit; quiet minutes |
| `no_recap` | Shift end + 2 hours: at least one ready recap and zero employee-reviewed recaps | Ready/reviewed counts; payroll auto-approval is not an employee review |
| `eod_missing` | Next scheduled shift start: the prior scheduled workday has a clock-in or plan and no submitted EOD | Report status/date; prior workday |

Details:

- **Attendance escalates.** `late_clock_in` → `no_clock_in_2h` → `no_clock_in`.
  The newer stage supersedes the older pending stage, which moves to Resolved
  with `resolution = 'superseded'`. Only one attendance concern stays pending
  per teammate/workday.
- **Idle and break are not inactivity.** An open session's five-minute
  no-activity marker needs ten more minutes. A `yet_to_start` reset that
  infers an exit from an active or clocked-in session starts a separate
  15-minute timer unless a no-activity gap is already open. A scheduled break
  interrupts that timer. The next clock-in event or shift end bounds the gap;
  use the event because a later session can adopt the original punch. The
  concern records recovery but stays pending for review. Confirmed exits
  do not start this timer.
- **No recap** requires that the system asked: zero reviewed out of at least
  one ready recap.
- **EOD missing** requires recorded work (a clock-in or a daily plan) on the
  prior scheduled workday. A draft or rejected report is not submitted; a
  rejected report keeps its original `submitted_at`, so the concern remains
  until the employee resubmits. Only a `pending_review` or `approved` EOD
  clears it, and only rows with `kind = 'eod'` are considered.
- **Manual resolution.** A condition that clears (activity resumes, a late EOD
  is submitted, recaps are reviewed) records `condition_cleared_at` and shows
  `Condition cleared`, but the row stays pending until an administrator
  resolves it. Only a superseded attendance stage moves automatically.
- **Excluded people.** A person record can be excluded from concern detection.
  The sweep skips excluded people, and excluding resolves that person's pending
  concerns with `resolution = 'excluded'` in the same transaction, so all active
  counts, flags, and notifications drop immediately. Resolved history stays in
  the ledger. Re-including only clears the flag; it never reopens a resolved
  concern.

## Detection and scheduling

The engine is `src/lib/work-os-admin-concerns.ts`. The sweep is bounded to
200 people per tick, reads schedules, exceptions, sessions, reports, recap
counts, and plans in batch, and returns aggregate counts only (no names or
person ids).

- The five-minute `attendance/sync-due` route runs the sweep in its `after()`
  block, after the provider observations for that tick are persisted. It runs
  before the Timebot outbox flush, so a slow webhook backlog cannot consume the
  callback lifetime before detection starts.
- `POST /api/work-os/admin/concerns/run-scheduled` is the explicit
  operations/future-timer entry point. It requires `CRON_SECRET`.
- The sweep is idempotent per `(organization_id, person_id, dedupe_key)`.
  Re-running it never duplicates a concern. A condition-cleared update never
  resolves a row; only an administrator or a supersede does.
- The deployment runs one long-lived Next.js process. The in-process sweep
  guard serializes the attendance and operations entrypoints, and the rotating
  person offset reaches every person. A multi-process deployment would need a
  database lease/cursor; never enable two schedulers silently.
- The batch reads the recent detection window. A pending concern older than
  that window stays pending for manual resolution; it is never auto-resolved,
  and a later sweep may not write its condition-cleared note.
- The ledger is a bounded read of up to 500 rows. When more match, it reports
  truncation; cursor pagination is a deliberate later addition.

## APIs

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/work-os/admin/concerns/summary` | Aggregate count, latest pending concern, the current administrator's acknowledgement, and the bell copy |
| `GET` | `/api/work-os/admin/concerns` | Filtered ledger (`status`, `kind`, `personId`, `from`, `to`, `q`, `limit`; max 500) |
| `POST` | `/api/work-os/admin/concerns/:id/resolve` | Resolve one pending concern; idempotent; optional `note` |
| `POST` | `/api/work-os/admin/concerns/acknowledge` | Acknowledge the aggregate notification for this administrator |
| `POST` | `/api/work-os/admin/concerns/run-scheduled` | Service-only bounded sweep (`CRON_SECRET`) |
| `PATCH` | `/api/work-os/admin/people/:personId/concerns-exclusion` | Include or exclude one person from detection; excluding resolves their pending concerns |

All admin routes use `requireWorkOsAdmin` and scope every query to the
authorized organization. The resolve route writes the resolver's display-name
snapshot and an `admin_concern.resolved` audit action in one transaction: an
audit failure leaves the concern pending for a clean retry, and a repeat after
a successful commit returns the original decision without another audit row.
Acknowledgement is a read marker, not a business decision.

## Notification behavior

- One aggregate row: `N unresolved employee concerns`, with the teammate count
  and up to three type counts. One concern keeps its specific sentence.
- `View` acknowledges the batch and opens **People → Concerns**. `Dismiss`
  acknowledges only. The concerns stay pending in People.
- Acknowledgement is per administrator and per batch, through the latest
  concern instant the panel displayed. A concern that arrives during the click
  has a later detection instant and stays unread. Resolving a concern does not
  acknowledge it; dismissing does not resolve it. The acknowledgement marker
  only moves forward.
- The bell suppresses the broader `eod_outstanding` decision while an
  immediate `eod_missing` concern is pending. The Overview keeps the backlog.
- Otto receives one aggregate attention card/bubble per new batch, the same
  gold state used for submitted EODs and reviewed recaps. Its toast is
  count-only and never puts a teammate name on a lock screen.

## Data

`work_admin_concerns` stores the concern kind, employee-local concern date,
dedupe key, timezone, status, severity, occurrence/detection instants,
condition-cleared instant, evidence JSON, and the resolution fields
(`resolved_by`, `resolved_by_name`, `resolution`, `resolution_note`,
`superseded_by_id`). `work_people` carries `excluded_from_concerns`, the
exclusion instant, and the administrator's display-name snapshot. `work_admin_concern_acknowledgements` stores one row per
administrator and organization. `resolved_by` and `user_id` are bare UUIDs:
the deployed auth schema is Better Auth (`neon_auth.user` + `profiles`), and
the existing `work_audit_log.actor_user_id` and `work_org_members.user_id`
also carry no cross-schema auth foreign key. Both tables are service-role
only; there are no client RLS policies. The deployed `getPool()` connection uses the owning
database role, which bypasses RLS while the revokes keep client roles out. If
the runtime role ever changes to a non-owner, grant it explicit table
privileges and add the required RLS policy before rollout.

## Deployment

- Apply only the new additive migrations to an established database:
  `0091_work_admin_concerns.sql` on a database that predates concerns, then
  `0092_work_concern_exclusions.sql`. Verify the resolved host before writing;
  never replay the historical migration set.
- Deploy server changes through the Agent OS checkout's atomic
  `npm run redeploy`.
- This is an admin-facing companion outcome. Record it in
  `desktop/work-os-companion/release-queue.json` and `## Unreleased`; do not
  bump companion versions or dispatch packaging from the feature branch unless
  the accumulated batch reaches the policy threshold.
