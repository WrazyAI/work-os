# Employee overdue daily digest and Overdue task view

**Date:** 2026-12-10
**Status:** Approved
**Owner:** Work OS companion

## Intent

An employee should learn about overdue work without going looking for it. Work
OS already records overdue tasks and shows an overdue row in the bell, but the
proactive reminder is easy to miss and does not cover all overdue work. The
employee wants one daily in-app reminder that opens a list of only the overdue
tasks.

## What exists today

- The bell's `Needs attention` row counts overdue tasks and opens Tasks →
  Unfinished. `openOverdueTasks` in `App.tsx` sets `taskView("unfinished")`.
- A one-shot flyout announces each *newly* overdue task once per task and due
  date (`OVERDUE_NOTIFIED_KEY`, `unseenOverdueKeys`, `mergeOverdueKeys`). It is
  transient (7 seconds). When the main window is hidden it also sends a
  companion toast targeting `main`.
- The count and the one-shot reminder use `overdueBacklog`, built from the
  `excludeToday` backlog. Tasks day-scoped to My Day are deliberately excluded
  so the bell never counted work its Unfinished destination could not show.
- The bell's complete overdue keys come from
  `/api/work-os/me/notification-keys`, which does not exclude My Day. The key
  set and the count can disagree.
- The one-shot effect only runs while the employee backlog query is enabled. In
  Administration mode that query is off.
- Tasks has My day, Unfinished, Completed, and All tasks views. The task finder
  has an Overdue status pill, but there is no linkable Overdue-only view. The
  server finder RPC already supports `p_status = 'overdue'` with cursor
  pagination before rows are filtered
  (`work_find_person_task_page`, migration `0073`).
- `/api/work-os/me/tasks?view=overdue` already exists as the employee/Otto
  selection endpoint (up to 100 tasks) used by avatar `display_overdue_tasks`.
  The Tasks workspace must not reuse that `view` value; it uses the finder
  route `view=history&status=overdue` instead.

## Goals

1. Once per local workday, when any open task is past due, deliver one in-app
   digest: “N tasks are overdue.”
2. Make the bell's overdue row unread once per workday and keep its count
   aligned with every destination.
3. Add a Tasks → Overdue view that shows exactly the open tasks past due,
   including tasks planned for My Day, with exact count, server pagination,
   sort, and search.
4. Route the bell row, the digest's Review action, and the hidden-window toast
   to that view.
5. Work in both the personal workday and Administration's Employee tab without
   depending on the employee page being mounted.
6. Keep the behavior deterministic. No model decides whether a task is overdue
   or how many tasks are overdue.

## Non-goals

- No notifications while the app is closed. The digest catches up on the next
  launch.
- No email, Slack, push, or a new background service.
- No per-task notification stream. One digest per workday; new overdue tasks
  update the bell and unread state, not a second popup.
- No change to the overdue predicate for the rest of the product: open, real
  due date, before the current workday. Undated older work remains carry-over.
- No change to the floating companion's check-in/EOD prompt priorities. The
  bell, the notification flyout, and the hidden-window toast are the delivery
  surfaces.
- No change to administrator overdue counts or the administration task record.

## Product behavior

### Daily digest

- The reference date is the employee's current workday (server `employeeToday`,
  or the companion's current workday date sent to the keys endpoint).
- Evaluate while the companion is running and the keys and read state are
  loaded. The first time that workday has a positive count, when today's digest
  key is not already read, show one persistent in-app notification:
  - title: `overdueSummary(count)` — “3 tasks are overdue” / “1 task is overdue”
  - body: “Unfinished work is past its due date.”
  - Otto mark (`icon: "otto"`)
  - action: `Review` — close the card, switch to the employee workspace if
    needed, and open Tasks → Overdue
  - dismiss: the card's existing close control. Dismissing only dismisses the
    card for this device and workday.
- “Active presence” means the companion process is running and connected;
  focus is not required. A hidden main window still shows the persistent card
  and sends the toast. An app left open across midnight rolls to the new
  workday and can show the new day's digest.
- The digest is written to the local registry only when it actually shows. A
  zero count at first presence records nothing, so a task that becomes overdue
  later that day can still produce that workday's one digest. Once the digest
  has shown, a later change only updates the bell.
- The digest does not mark the bell read by itself. The bell row remains unread
  until the panel is opened, mirroring the existing recap and memory arrival
  behavior.
- If the main window is hidden when the digest is due, also send the existing
  companion toast with target `overdue`. Clicking it focuses the main window
  and opens the Overdue view.
- The local announcement registry
  (`work-os.notifications.overdue-digest.v1`, `{ account, date }`) prevents a
  second popup on the same device that workday, including across restarts. If
  the registry is lost, it may announce once more; it never suppresses the bell
  row.
- No second popup when the count grows after the digest has shown. The bell
  count and unread keys update live. The next workday's digest includes the new
  task.
- The persistent card shows the count at delivery. The bell row is the live
  count; the card is a reminder, not a second counter.

### Bell

- The overdue row count is the exact all-overdue count from the keys endpoint
  (`overdueCount`), including My Day tasks.
- The keys response carries the per-task overdue keys and a separate daily row
  key `overdue:digest:<YYYY-MM-DD>` when the count is greater than zero.
- The row's unread and seen key set includes both. The daily key rotates at the
  workday boundary, so the row becomes unread once per workday. A newly overdue
  task also adds a new unread per-task key mid-day.
- The overdue category contributes the larger of the unread per-task keys and
  the daily row key treated as one row. Three unread tasks plus the daily key
  contribute 3, not 4. If every task key is already read but today's daily key
  is not, the row contributes 1 rather than leaving the badge at 0 beside a
  bold row.
- The row's meta and `Review` action stay as they are; the action now opens
  Tasks → Overdue instead of Unfinished.
- The row's copy stays `N tasks are overdue` / `1 task is overdue`, with the
  existing danger alert tile and “Unfinished work past its due date” meta.
- The keys query polls every 60 seconds, matching the existing open-count
  query. Task mutations that can change completion, due date, archive state,
  creation, or deletion invalidate it immediately, so the count and unread keys
  stay live within that minute.

### Tasks → Overdue view

- A fifth peer view chip: `My day · Unfinished · Overdue · Completed · All
  tasks`. The Overdue chip carries the exact current-workday count.
- The view is server-backed through the existing finder history contract:
  `GET /api/work-os/me/tasks?view=history&status=overdue&completed=false&...`
  calls `listPersonTaskPage` with `completed: "false"` and
  `finderStatus: "overdue"`. The existing finder RPC filters overdue before
  pagination and returns exact counts. The older `view=overdue` selection
  endpoint stays untouched for avatar/Otto cards.
- The predicate is the shared one: `completed = false`,
  `due_date < current workday`. My Day membership does not exclude a row.
- Search, date range, and column sort apply before pagination. The view keeps
  the 50-row explicit `Load more` contract, `Showing N of M`, loading, error,
  and empty states, and the existing task-row interactions.
- The view always uses the current workday as its reference. Switching to it
  from any surface clears the pinned history date, so a previously selected day
  cannot replace the overdue set. While it is active, the masthead date
  navigator is hidden and the view is not replaced by the historical-day list.
  Search and the toolbar date range still work as filters.
- Empty state: “No overdue work” / “Open tasks past their due date will appear
  here.” Filtered empty keeps the shared “No tasks match these filters” copy.
- The row keeps its existing danger due-date treatment; no new row chrome.

### Count alignment

One number feeds all four surfaces:

- keys endpoint `overdueCount` = RPC `total_overdue` for
  `completed = false`, no exclude-today, `sortDate = workday`
- bell `overdueTasks`
- Overdue chip when inactive
- digest title

When the Overdue view is active and search or date filters are applied, the
chip and `Showing N of M` use that page's filtered `counts.overdue` and
`totalCount`.

The bell badge never adds the daily row key as an extra item. The overdue
category is the larger of the unread per-task count and one for the row while
the daily key alone is unread. The row's own unread state includes the daily
key.

## Technical design

### Shared notification key

`packages/work-os-shared/src/engagement.ts`:

```ts
export function overdueDigestNotificationKey(localDate: string): string {
  return `overdue:digest:${localDate}`;
}
```

The existing key pattern already accepts it. The shared package is Work OS
owned; Agent OS consumes it read-only and needs no local edit.

### Server: notification keys

`src/lib/work-os-notification-keys.ts`

- Add an options argument `{ sortDate?: string }`; the route validates and
  defaults it.
- Return `overdueCount` from the first page's `counts.overdue` (exact, no
  exclude-today).
- Return `overdueDigestKey:
  overdueDigestNotificationKey(sortDate)` when `overdueCount > 0`, else `null`.
  Keep it out of the `overdue` per-task array.
- Return `overdueDate: sortDate`.
- Keep the 500-key bound and the `truncated` flag.
- Keep the existing paging loop; it stops at the first non-overdue row because
  `overdueFirst: true`.

`src/app/api/work-os/me/notification-keys/route.ts`

- Accept `?date=YYYY-MM-DD`; validate with `validateWorkOsDate`.
- Default to `employeeToday(access)`.
- Return `{ memory, overdue, overdueCount, overdueDate, overdueDigestKey,
  truncated }`.

### Server: tasks route

`src/app/api/work-os/me/tasks/route.ts`

- Reuse the existing `view === "history"` branch with
  `status=overdue&completed=false`. It already validates the finder status and
  passes `finderStatus` and `completed` to `listPersonTaskPage`, which chooses
  `work_find_person_task_page`.
- Ensure the history branch falls back to the employee's current workday when
  neither `sortDate` nor `date` is present:
  `sortDate ?? requestedDate ?? today`. The companion always sends the current
  workday for this view.
- Do not add or change `view === "overdue"`: that selection endpoint still
  serves avatar and Otto `display_overdue_tasks` cards.
- No migration: `work_find_person_task_page` already intersects
  `p_status = 'overdue'` before paging. The existing PGlite finder test already
  exercises the overdue status.

### Companion: queries and types

- `types.ts`: `NotificationKeysData` adds optional `overdueCount?: number`,
  `overdueDate?: string`, and `overdueDigestKey?: string | null`, so an older
  server never breaks the companion.
- `queryClient.ts`: `notificationKeys(date?: string)` includes the date in the
  query key.
- `workOsQueries.ts`:
  - `useNotificationKeysQuery({ enabled, date })` sends `?date=...`, polls
    every 60 seconds, and is invalidated by the `notification-keys` query-key
    prefix.
  - `useTaskHistoryQuery` adds `status?: TaskFinderStatus` and
    `openOnly?: boolean`; the query sends `view=history`, `status=overdue`, and
    `completed=false` for the Overdue view. The existing `view` union does not
    need a new value.
- `App.tsx`:
  - Derive the personal workday date for the keys query from
    `sharedStatusQuery.data?.shiftDate ?? dayMonitor.sharedDay?.shiftDate ??
    visibleDay?.shiftDate`, matching the existing open-count query, and include
    it in the keys query key. Omit it when all are absent so the server uses
    `employeeToday`.
  - `overdueTaskCount` prefers `notificationKeysQuery.data?.overdueCount`, then
    the existing backlog and open-count fallbacks.
  - Add `overdueHistoryQuery` (enabled in Tasks when `taskView === "overdue"`),
    include it in `activeTaskHistoryQuery` before the historical-day branch,
    and pass `overdueHistory` to `TasksWorkspace`.
  - Add `overdueCount` to `TasksWorkspace`.
  - `openOverdueTasks` sets `taskView("overdue")`, clears the task date pin,
    plan history date, search, and date filters, and sets the Tasks view.
  - The Tasks `onTaskView` wrapper clears the plan history date and pin when
    the next view is Overdue, so switching tabs from a historical day cannot
    carry that day into the overdue query.
  - Invalidate `["work-os", "notification-keys"]` from task mutations that can
    change completion, due date, archive/delete, or creation. The 60-second
    poll covers provider-side changes.
  - Remove the per-task one-shot effect and its `OVERDUE_NOTIFIED_KEY`,
    `unseenOverdueKeys`, `mergeOverdueKeys`, and `overdueNotifyKey` helpers.
  - Add the daily digest effect (keys, read state, local registry, persistent
    card, optional toast).
  - Add the `work-os://avatar-open-overdue` listener following the EOD and
    focus listener pattern.
- `NotificationsBell.tsx`:
  - Add `overdueDigestKey?: string | null`. The row's `data-notification-keys`
    and unread check include it; the badge count does not.
- `TasksWorkspace.tsx`:
  - Add the Overdue chip, view label, empty copy, `overdueHistory` branch,
    `overdueCount` prop, and `viewTotal` handling.
  - Force `historical = false` for Overdue so a selected history date never
    replaces the overdue list.
- `App.tsx` masthead: hide `TaskDateNavigator` when `taskView === "overdue"`.

### Notification delivery plumbing

- `scheduler.ts`: `fireCompanionToast` target union adds `"overdue"`.
- `src-tauri/src/lib.rs`: `notify_focus` maps `"overdue"` to the main window
  and emits `work-os://avatar-open-overdue` on activation; update the doc
  comment.
- The main listener switches to employee mode if needed and calls
  `openOverdueInEmployeeView`.
- No new Tauri command or ACL grant; `notify_focus` is already granted.

### Daily decision helper

`notificationsLogic.ts`:

```ts
export const OVERDUE_DIGEST_KEY = "work-os.notifications.overdue-digest.v1";
export type OverdueDigestState = { account: string; date: string };
export function parseOverdueDigestState(value: unknown): OverdueDigestState | null;
export function overdueDigestDecision(input: {
  account: string | null;
  date: string | null;
  count: number;
  digestKey: string;
  readKeys: ReadonlySet<string>;
  state: OverdueDigestState | null;
}): boolean;
```

Rules: announce only when account and date are present, count is greater than
zero, the digest key is unread, and the stored state is not the same account
and date. The effect writes the state before showing to survive StrictMode and
re-renders.

Storage helpers live beside the other best-effort registries in
`app/constants.ts`.

## Edge cases

- **My Day tasks**: included everywhere; the Overdue view's predicate does not
  consult the daily plan.
- **Administration workspace**: the keys query is enabled from personal
  notification access, not the employee page backlog. The digest can fire while
  Administration is open, and Review switches to the employee workspace before
  navigating.
- **App closed across midnight**: on launch the keys endpoint returns the new
  workday date and a new digest key; the local state's date differs, so one
  digest fires for the new day.
- **App open across midnight**: the day refresh changes the keys date, the
  query refetches, the digest key rotates, and the local state date differs.
  The stable `overdue-digest` persistent card is updated.
- **New task becomes overdue before the digest has shown**: the count becomes
  positive and the workday's one digest shows then. **After it has shown**: the
  per-task key makes the bell unread and the count grows; no second popup that
  day.
- **Task completed or rescheduled**: it drops out of the count and keys on the
  next poll or mutation invalidation; the bell row disappears when the count
  reaches zero. A rescheduled task that becomes overdue again gets a new task
  and due key.
- **Bell opened before the digest effect**: the digest key is read, so the
  flyout is suppressed; the row was visible.
- **Badge count**: the daily row key never adds a fourth to three unread tasks.
  The overdue category is `max(unread task keys, daily key unread ? 1 : 0)`, so
  the row can be bold without a zero badge.
- **Read state unavailable or offline**: the local registry still dedupes this
  device; the bell falls back to the existing backlog keys. The Overdue view
  remains available and exact when the server answers.
- **Keys endpoint older than the companion**: `overdueCount` and `overdueDate`
  are absent. The bell falls back to the existing backlog count and keys, and
  the digest uses the local workday plus backlog count once per day. No crash
  and no false zero.
- **Clock or timezone mismatch**: the server date is the source for the keys
  and digest key. The companion passes its workday date; the server returns
  `overdueDate`, which the local registry and copy use.
- **More than 500 overdue keys**: the bell count and digest use the exact
  `overdueCount`. The key list is truncated at 500 and `truncated` stays true.
  Clicking marks the returned keys; the daily key is always included.

## Accessibility and visual behavior

- The Overdue tab joins the existing peer-view tablist: one tab stop,
  left/right/Home/End, and the count in the accessible name.
- Opening Overdue from the bell or digest closes the panel or card, moves focus
  into the Tasks workspace, and lands on the active Overdue tab. Dismissing the
  bell restores focus to its trigger first.
- The persistent digest card uses the existing notification stack: status role,
  mascot mark, visible focus, Escape and close, and no auto-dismiss. It stacks
  with the same insets at every width.
- The bell row keeps its danger alert tile and text count; color is not the
  only signal.
- The Overdue view's loading, refreshing, empty, filtered-empty, dense, and
  error states follow the shared data and state contract. `Showing N of M` is
  announced politely.
- Reduced motion: the view switch and card use existing motion rules; no new
  animation.
- Narrow and zoom: the fifth tab fits the existing wrapping tab row; the chip
  row must not overflow horizontally.

## Tests

- `desktop/work-os-companion/src/notificationsLogic.test.ts`: digest decision
  for the same day, a new day, a read key, a zero count, and a missing account;
  state parsing; `overdueDigestNotificationKey`.
- `desktop/work-os-companion/src/NotificationsBell.render.test.ts`: overdue
  row count and keys, unread daily key, Review callback, and the badge's
  `max(task keys, daily row)` behavior.
- `desktop/work-os-companion/src/tasksWorkspace.render.test.ts`: Overdue chip
  and order, rows, empty state, `Showing N of M`.
- `desktop/work-os-companion/src/workOsQueries.test.ts`:
  `view=history&status=overdue&completed=false`, keys `date` parameter and
  query key.
- New `desktop/work-os-companion/src/OverdueDigestSurfaces.test.ts` (source
  guard, following `RecapFilterSurfaces.test.ts`): `openOverdueTasks` sets
  `"overdue"`, the digest uses the daily helper, the toast target is
  `"overdue"`, the listener exists, and the per-task effect is gone.
- `test/work-os-task-finder.test.mts`: the existing PGlite overdue case already
  proves `p_status = 'overdue'` filters before pagination; extend it only if
  the new route needs a My Day-inclusive count assertion.
- `test/work-os-route-contracts.test.mts`: notification keys accept a date and
  return `overdueCount`, `overdueDate`, and `overdueDigestKey`; the tasks route
  reuses the history branch with `finderStatus: "overdue"` and
  `completed: "false"`.
- Full Companion Vitest suite; `npm run work-os:typecheck`; full
  `npm run work-os:test`; Companion production build.
- Rendered verification at 1440, 1024, 760, and 390: bell row read and unread, digest
  card, Review to Overdue, empty, filtered, dense, error, keyboard tablist and
  focus return, no overflow.
- Live probe: read-only notification keys with and without overdue tasks; task
  page `view=history&status=overdue&completed=false` counts match the keys
  count; then the smallest completion or reschedule write to prove the row
  disappears and returns.

## Release

- Record one `feature` outcome in
  `desktop/work-os-companion/release-queue.json` with the verification
  reference; `macosSpecific: false` (the toast target is Windows-specific, but
  the in-app surfaces are cross-platform).
- Add one plain-language `## Unreleased` bullet: “Otto reminds you once a day
  about overdue tasks; the bell row now opens an Overdue-only task view.”
- Do not bump the companion version unless this is the fifth pending outcome or
  the operator explicitly asks for an early Nightly.

## Decisions made here

- Once per workday, on the first positive count while the companion is running,
  not a fixed clock time. A zero count at launch records nothing, so the first
  overdue task later that day can still produce the digest.
- One digest for all overdue tasks, not one per task.
- Persistent card, not a 7-second toast.
- Include My Day tasks in the count and the view.
- The bell's daily digest key drives the daily unread state; the local registry
  only dedupes announcements. The daily key does not add one to the badge.
- The Overdue view is current-workday only, clears a pinned history date, and
  hides the date navigator while active.
- The Overdue view reuses the existing history finder route
  (`status=overdue&completed=false`); the older `view=overdue` selection
  endpoint stays untouched for avatar/Otto cards.
- The keys query uses the live shared workday source before the cached visible
  day, polls every 60 seconds, and is invalidated by task writes.
- The digest uses the existing task-row danger treatment; no new color
  language.

## Left to the builder

- Exact CSS and token choices for the fifth tab and the digest card; reuse the
  existing tab and notification styles.
- Whether the digest card uses the existing close control only or an explicit
  quiet “Dismiss” action; prefer the existing close control unless the rendered
  card needs the extra affordance.
- Exact test fixture names and the live-probe account date.
- Whether to keep or remove the now-unused `overdueTasks` helper in
  `avatarLogic.ts` if no caller remains.

## Builder check

A fresh builder review read the draft and raised six questions. All were
settled here without changing the user-approved shape.

1. **Route conflict.** `view=overdue` is already the employee/Otto selection
   endpoint. The Tasks view uses the existing history finder contract
   (`view=history&status=overdue&completed=false`) instead. The old selection
   endpoint keeps its response shape and consumers.
2. **Workday date source.** The keys query prefers the live
   `sharedStatusQuery`/`dayMonitor` date over the cached `visibleDay`, matching
   the existing open-count query. The date is part of the query key, so a
   workday rollover refetches instead of pinning yesterday.
3. **Presence and a zero count.** The digest evaluates whenever the companion is
   running with keys and reads loaded. It records the local state only when it
   actually shows, so the first positive count later in the workday can still
   produce the one digest. Once shown, later growth only updates the bell. An
   app left open across midnight rolls to the new workday.
4. **Historical date selected.** Switching to Overdue from any surface clears
   the pinned history date and task date pin. The query always uses the current
   workday, so the chip, `Showing N of M`, and keys count cannot disagree.
5. **Badge count.** The daily row key is a separate `overdueDigestKey`, not an
   item in the `overdue` per-task array. The overdue category is the larger of
   the unread task count and one row marker, so it can bold the row without
   inflating three tasks to four or leaving a bold row with a zero badge.
6. **Mid-day freshness.** The keys query polls every 60 seconds and task
   mutations invalidate the `notification-keys` prefix. The bell count, unread
   keys, and digest candidate update within a minute and immediately after a
   local task write.
