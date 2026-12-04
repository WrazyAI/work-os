# Engagement Telemetry and Bell Read State Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Record prompt delivery, in-app notification views, mascot presence, and morning-plan origin in Work OS Postgres, and make the employee bell badge count unread items.

**Architecture:** One append-only engagement event table carries prompt, bell, and flyout history. A current-state reads table makes the employee bell unread state sync across devices. A presence table stores visible mascot periods with a heartbeat. Completion remains in the existing domain tables (`work_reports`, `work_activity_intervals`, `work_daily_plans`) and the admin read joins them. No Grafana or OpenTelemetry; no notification bodies or employee content leave Postgres.

**Tech Stack:** Next.js 16 route handlers, Neon Postgres through `src/lib/db/pool.ts` / `createAdminClient()`, Tauri companion React client, node:test and Vitest.

**Spec:** `docs/design/areas/notifications.md`, `docs/design/areas/planning-and-focus.md`, and the approved chat design (2026-12-04).

## Global Constraints

- Employee bell badge = unread count only. Read-but-pending rows stay visible.
- Admin tab remains the live decision count; do not add read state there in this batch.
- Morning-plan origin is the goal/focus origin. Plan confirmation always uses an AI build id, so plan items are AI-assisted by design.
- `goal_origin` is immutable after the first non-null goal write; `goal_provenance` remains current.
- Event rows carry IDs and event names only: no notification title/body, no employee text, no screenshots.
- Every query is organization-scoped. Employee routes use the authenticated person; admin routes require manager/admin and `requireWorkOsPersonAccess`.
- Event idempotency keys are mandatory and unique per organization.
- Read state is per person, not per device. A read on one device clears the badge on another.
- Client timestamps and server receipt timestamps are both stored.

## Review Focus

- Notification permission denied or a failed invoke must record `prompt.permission_denied` / `prompt.failed`, never `prompt.fired`.
- A retried batch must not duplicate events or inflate counts; the unique idempotency key wins.
- Aggregate bell rows (memory, overdue) mark every current underlying key when seen; new keys later are unread.
- A read-but-pending row must not make the badge look busy, and an all-read list must not show the caught-up empty state.
- An employee editing an AI-drafted goal must not erase `goal_origin`.

---

### Task 1: Schema and shared engagement contract

**Files:**
- Create: `supabase/migrations/0089_work_engagement_telemetry.sql`
- Create: `src/modules/work-os/engagement.ts`
- Create: `test/work-os-engagement.test.mts`
- Modify: `test/work-os-migration.test.mjs`

**Interfaces:**
- Produces: `ENGAGEMENT_EVENT_TYPES`, `EngagementEventType`, `memoryNotificationKey`, `recapNotificationKey`, `overdueNotificationKey`, `eodNotificationKey`, `adminNotificationKey`, `isNotificationItemKey`, `unreadNotificationKeys`.
- Produces: tables `work_engagement_events`, `work_companion_presence`, `work_notification_reads`; column `work_daily_plans.goal_origin`.
- Produces: trigger `work_daily_plans_goal_origin` that fills `goal_origin` once from `goal_provenance` or a legacy `freeform_intent`.

- [ ] **Step 1: Write the failing shared-contract tests**

```ts
// test/work-os-engagement.test.mts
import assert from "node:assert/strict";
import { test } from "node:test";
import { eodNotificationKey, isNotificationItemKey, memoryNotificationKey, overdueNotificationKey, recapNotificationKey, unreadNotificationKeys } from "../src/modules/work-os/engagement";

test("bell keys are stable and namespaced", () => {
  assert.equal(memoryNotificationKey("fact-1"), "memory:fact-1");
  assert.equal(recapNotificationKey("interval-1", 4), "recap:interval-1:4");
  assert.equal(recapNotificationKey("interval-1", null), "recap:interval-1:0");
  assert.equal(overdueNotificationKey("task-1", "2026-12-04"), "overdue:task-1:2026-12-04");
  assert.equal(eodNotificationKey("2026-12-04", "draft_unsubmitted"), "eod:2026-12-04:draft_unsubmitted");
  assert.equal(isNotificationItemKey("recap:interval-1:4"), true);
  assert.equal(isNotificationItemKey("not a key"), false);
});

test("unread keys preserve current order and ignore unknown reads", () => {
  assert.deepEqual(unreadNotificationKeys(["a", "b", "c"], new Set(["b", "z"])), ["a", "c"]);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --import tsx --test test/work-os-engagement.test.mts`
Expected: FAIL because `src/modules/work-os/engagement.ts` does not exist.

- [ ] **Step 3: Add the shared module**

Implement the constants and pure key helpers. Keep the module free of server-only imports so the companion can import it.

- [ ] **Step 4: Add the migration**

Create the three tables with the columns and indexes in the approved design. Use full unique constraints on `(organization_id, idempotency_key)` and `(organization_id, person_id, item_key)`, and a partial unique index for one open presence row per `(organization_id, person_id, device_id)`. Enable RLS and revoke from `public`/`anon`/`authenticated` using the role-guarded `do $$` pattern from `0075_work_cosmos_timebot_notifications.sql`.

Add `work_daily_plans.goal_origin` with a check constraint, backfill from `goal_provenance` (and `freeform_intent` when provenance is null), then add a `before insert or update of goal_provenance, focus_summary, freeform_intent` trigger that sets `goal_origin` only while it is null.

- [ ] **Step 5: Extend the migration test**

Add `supabase/migrations/0089_work_engagement_telemetry.sql` to the migration list. Assert the three tables exist, the unique indexes exist, and:

```sql
insert into work_daily_plans (...) values (..., goal_provenance => 'suggested', freeform_intent => 'mine', ...);
select goal_origin from work_daily_plans where id = ...; -- suggested
update work_daily_plans set goal_provenance = 'employee' where id = ...;
select goal_origin from work_daily_plans where id = ...; -- still suggested
```

Also insert the same engagement idempotency key twice and assert one row.

- [ ] **Step 6: Run the focused tests**

Run: `node --import tsx --test test/work-os-engagement.test.mts`
Run: `node --import tsx --test test/work-os-migration.test.mjs`
Expected: PASS (the migration test is the PGlite suite and runs locally).

- [ ] **Step 7: Commit**

```bash
git add supabase/migrations/0089_work_engagement_telemetry.sql src/modules/work-os/engagement.ts test/work-os-engagement.test.mts test/work-os-migration.test.mjs
git commit -m "feat(work-os): add engagement telemetry schema and bell keys"
```

---

### Task 2: Server engagement, read-state, and presence routes

**Files:**
- Create: `src/lib/work-os-engagement.ts`
- Create: `src/app/api/work-os/me/engagement-events/route.ts`
- Create: `src/app/api/work-os/me/notification-reads/route.ts`
- Create: `src/app/api/work-os/me/companion-presence/route.ts`
- Modify: `src/app/api/work-os/me/prompt-delivery/route.ts`
- Create: `test/work-os-engagement-routes.test.mts`
- Modify: `test/work-os-route-contracts.test.mts`

**Interfaces:**
- Consumes: shared keys and event types from Task 1.
- Produces: `recordEngagementEvents(access, events)`, `loadNotificationReads(access, options)`, `markNotificationReads(access, input)`, `recordCompanionPresence(access, input)`.
- Produces: `POST /api/work-os/me/engagement-events` body `{ events: EngagementEventInput[] }` -> `{ accepted: number }`.
- Produces: `GET /api/work-os/me/notification-reads` -> `{ reads: NotificationRead[] }`.
- Produces: `POST /api/work-os/me/notification-reads` body `{ keys: string[]; seenAt?: string; clicked?: boolean; surface?: string; deviceId?: string }` -> `{ marked: number }`.
- Produces: `POST /api/work-os/me/companion-presence` body `{ state: "open" | "heartbeat" | "close"; deviceId: string; occurredAt?: string; appVersion?: string; platform?: string; closeReason?: string }`.
- Modifies: prompt-delivery response adds `slotKey: string | null`.

- [ ] **Step 1: Write the failing pure-validation tests**

Test `normalizeEngagementEvents` (max 50, required idempotency key, known event type, bounded metadata), `normalizeNotificationKeys` (max 200, key shape), and `presenceState` transitions (open -> heartbeat -> close, stale open replaced, duplicate close idempotent).

- [ ] **Step 2: Run them and watch them fail**

Run: `node --import tsx --test test/work-os-engagement-routes.test.mts`
Expected: FAIL because the module and route files do not exist.

- [ ] **Step 3: Implement the library**

Use `getPool()` for batched inserts/upserts and presence transactions. Use `requireWorkOsAccess` at the route layer, never in the pure validators. `recordEngagementEvents` inserts with `on conflict (organization_id, idempotency_key) do nothing`. `markNotificationReads` upserts with `least(seen_at)` for first-seen and `coalesce(clicked_at)` for first-click. Presence closes stale rows before opening a new one.

- [ ] **Step 4: Add the routes**

Follow the auth shape of `src/app/api/work-os/me/activity-intervals/latest/route.ts`: `requireWorkOsAccess` with `requirePerson: true` and `feature: "employee_companion"`; `Cache-Control: no-store`. Validate request bodies with the pure normalizers; return `jsonError` on failure.

- [ ] **Step 5: Record the server claim**

In `prompt-delivery/route.ts`, after `markActivityIntervalNotified`, record `prompt.claimed` with `subjectKind: "recap"`, `promptKey: slotKey`, `surface: "server"`, and idempotency key `prompt-claimed:${slotKey}`. Return `slotKey` in the JSON response.

- [ ] **Step 6: Add source-contract assertions**

In `test/work-os-route-contracts.test.mts`, assert each new route uses `requireWorkOsAccess`, `requirePerson: true`, `Idempotency-Key` where relevant, and organization-scoped reads.

- [ ] **Step 7: Run the focused tests**

Run: `node --import tsx --test test/work-os-engagement-routes.test.mts`
Run: `node --import tsx --test test/work-os-route-contracts.test.mts`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/lib/work-os-engagement.ts src/app/api/work-os/me/engagement-events/route.ts src/app/api/work-os/me/notification-reads/route.ts src/app/api/work-os/me/companion-presence/route.ts src/app/api/work-os/me/prompt-delivery/route.ts test/work-os-engagement-routes.test.mts test/work-os-route-contracts.test.mts
git commit -m "feat(work-os): record engagement events, reads, and companion presence"
```

---

### Task 3: Companion engagement client and prompt/mascot instrumentation

**Files:**
- Create: `desktop/work-os-companion/src/engagement.ts`
- Create: `desktop/work-os-companion/src/engagement.test.ts`
- Modify: `desktop/work-os-companion/src/AvatarApp.tsx`
- Modify: `desktop/work-os-companion/src/workOsQueries.ts`
- Modify: `desktop/work-os-companion/src/types.ts` if the prompt-delivery response type lives there.

**Interfaces:**
- Consumes: `sendOrQueue` from `src/api.ts`; shared event types and keys from `src/modules/work-os/engagement.ts`.
- Produces: `engagementDeviceId()`, `recordEngagementEvents(events)`, `recordCompanionPresence(state, options)`, `engagementPromptKey(...)`, `resetEngagementForTests()`.
- Produces: `deliverActivityIntervalPrompt` returns `{ delivered: boolean; slotKey?: string | null }`.

- [ ] **Step 1: Write the failing client tests**

Test `engagementPromptKey("recap", ...)`, `engagementPromptKey("eod", "2026-12-04")`, stable device id from storage, and event batching/deduping in the pure queue helper.

- [ ] **Step 2: Run them and watch them fail**

Run: `npx vitest run src/engagement.test.ts`
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement the client**

Use `crypto.randomUUID()` for event keys and a `localStorage` device id. Cache the app version from Tauri `getVersion()`; omit it until resolved. Batch events with `sendOrQueue("/api/work-os/me/engagement-events", "POST", { events })`. Presence uses `apiRequest` directly (best-effort; do not offline-queue heartbeats). Read marks use `sendOrQueue`.

- [ ] **Step 4: Instrument prompt delivery and clicks**

In `AvatarApp.tsx`:
- `fireNotification` accepts an engagement descriptor and records `prompt.fired` after a successful OS/Tauri call, `prompt.permission_denied` when permission is false, and `prompt.failed` when the invoke throws.
- `openEodReview` records `prompt.clicked` for `eod:<shiftDate>`.
- `openGoalPlan` records `prompt.clicked` for `sod:<shiftDate>`.
- `openFocusInApp` records `prompt.clicked` for the current recap key.
- A deduped effect records `prompt.shown` once per `agenda` / `eod` / `check_in` prompt instance. Use `promptKey` plus a local set so re-renders do not spam.

- [ ] **Step 5: Instrument mascot presence**

In `AvatarApp.tsx`, react to the existing `avatarVisible` state: on true, `open`; then a 60s heartbeat while visible; on false/unmount, `close` with `user_hidden`. Include `deviceId`, `appVersion`, `platform`.

- [ ] **Step 6: Run the client tests**

Run: `npx vitest run src/engagement.test.ts`
Run: `npx vitest run src/AvatarApp.test.tsx` if it exists; otherwise run the nearest avatar tests.
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add desktop/work-os-companion/src/engagement.ts desktop/work-os-companion/src/engagement.test.ts desktop/work-os-companion/src/AvatarApp.tsx desktop/work-os-companion/src/workOsQueries.ts
git commit -m "feat(companion): report prompt delivery and mascot presence"
```

---

### Task 4: Bell unread state and read-aware badge

**Files:**
- Modify: `desktop/work-os-companion/src/notificationsLogic.ts`
- Modify: `desktop/work-os-companion/src/NotificationsBell.tsx`
- Modify: `desktop/work-os-companion/src/notificationsLogic.test.ts`
- Modify: `desktop/work-os-companion/src/NotificationsBell.render.test.ts`
- Modify: `desktop/work-os-companion/src/queryClient.ts`
- Modify: `desktop/work-os-companion/src/workOsQueries.ts`
- Modify: `desktop/work-os-companion/src/App.tsx`
- Modify: `desktop/work-os-companion/src/styles/workspace-surfaces.css`

**Interfaces:**
- Consumes: shared key helpers from Task 1; read-state routes from Task 2.
- Produces: `employeeBellItemKeys(...)`, `unreadBellCount(...)`, `NotificationReadsData`, `useNotificationReadsQuery`, `markNotificationReads`.
- Produces: bell props `memoryKeys`, `overdueKeys`, `recapKey`, `eodKeys`, `readKeys`, `onSeen(keys, clicked)`, `onBellEvent(event)`.

- [ ] **Step 1: Write the failing logic tests**

```ts
test("unread bell count excludes read keys but keeps pending rows visible", () => {
  const keys = { memory: ["memory:1", "memory:2"], recap: "recap:r:1", overdue: ["overdue:t:2026-12-04"], eod: ["eod:2026-12-04:no_draft"] };
  assert.equal(unreadBellCount(keys, new Set(["memory:1", "recap:r:1"])), 3);
});
```

Add render assertions for an unread dot on a partially read list and for the empty state only when there are no items.

- [ ] **Step 2: Run them and watch them fail**

Run: `npx vitest run src/notificationsLogic.test.ts src/NotificationsBell.render.test.ts`
Expected: FAIL on the new functions/props.

- [ ] **Step 3: Implement the read-state query**

Add `workOsKeys.notificationReads()` and a 30s stale time. `useNotificationReadsQuery` reads `/api/work-os/me/notification-reads`. In `App.tsx`, merge keys, pass them to the bell, and optimistically update the cache when `onSeen` fires. Send `POST /api/work-os/me/notification-reads` through `sendOrQueue`.

- [ ] **Step 4: Implement seen tracking in the bell**

Add `data-notification-keys` to each row. When open, use `IntersectionObserver` (50% visible for 1s) to collect keys and call `onSeen(keys, false)` once per key per mount. On click, call `onSeen(keys, true)` and `onBellEvent({ eventType: "bell.item_clicked", ... })`. Record `bell.opened`, `bell.closed`, and `bell.tab_viewed` via `onBellEvent`.

- [ ] **Step 5: Calibrate the badge and empty state**

`employeeCount` becomes the unread count. Add `hasEmployeeItems` for the empty state and skeleton/error checks. Keep the admin count live. Update the aria label from “N items need attention” to “N unread” for the employee tab. Add a subtle `.notifications-row.is-unread` dot or weight change that is not color-only.

- [ ] **Step 6: Update the design guide**

In `docs/design/areas/notifications.md`, replace the local-seen-only contract with: the employee badge is unread; server read state syncs across devices; opening the panel marks visible rows read; read-but-pending rows remain; admin stays live.

- [ ] **Step 7: Run the tests**

Run: `npx vitest run src/notificationsLogic.test.ts src/NotificationsBell.render.test.ts src/NotificationFlyouts.test.ts`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add desktop/work-os-companion/src/notificationsLogic.ts desktop/work-os-companion/src/NotificationsBell.tsx desktop/work-os-companion/src/notificationsLogic.test.ts desktop/work-os-companion/src/NotificationsBell.render.test.ts desktop/work-os-companion/src/queryClient.ts desktop/work-os-companion/src/workOsQueries.ts desktop/work-os-companion/src/App.tsx desktop/work-os-companion/src/styles/workspace-surfaces.css docs/design/areas/notifications.md
git commit -m "feat(companion): make the employee bell badge count unread items"
```

---

### Task 5: Admin engagement read and morning-plan origin

**Files:**
- Create: `src/lib/work-os-admin-engagement.ts`
- Create: `src/app/api/work-os/admin/people/[personId]/engagement/route.ts`
- Create: `test/work-os-admin-engagement.test.mts`
- Modify: `test/work-os-route-contracts.test.mts`

**Interfaces:**
- Consumes: the tables and `goal_origin` from Task 1.
- Produces: `loadAdminEngagement(access, personId, { from, to })` returning prompts, bell, mascot, and plan-origin summaries.
- Produces: `planOriginCategory(goalOrigin, goalProvenance)` returning `employee | ai_draft | ai_accepted | ai_inferred | mixed | none | legacy_unknown`.
- Produces: `GET /api/work-os/admin/people/[personId]/engagement?from=&to=`.

- [ ] **Step 1: Write the failing pure tests**

Test `planOriginCategory` for every provenance pair, including AI origin + employee current = `mixed`, and legacy null + `freeform_intent` = `employee`.

- [ ] **Step 2: Run them and watch them fail**

Run: `node --import tsx --test test/work-os-admin-engagement.test.mts`
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement the admin read**

Use `getPool()` with organization and person filters. Count completion from `work_reports` (`submitted_at`), `work_activity_intervals` (`reviewed_at`), and `work_daily_plans` (`confirmed_at`). Join event rows by `prompt_key` for fired/clicked/dismissed counts. Return `firstAt`/`lastAt`/`events` and zero/empty values when there is no record.

- [ ] **Step 4: Add the route**

Require manager/admin, then `requireWorkOsPersonAccess`. Bound the range to 31 days. Return no-store.

- [ ] **Step 5: Add the source-contract assertions**

Assert the route uses organization scoping, `requireWorkOsPersonAccess`, and a bounded date range. Assert the migration includes `goal_origin`.

- [ ] **Step 6: Run the focused tests**

Run: `node --import tsx --test test/work-os-admin-engagement.test.mts`
Run: `node --import tsx --test test/work-os-route-contracts.test.mts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/lib/work-os-admin-engagement.ts src/app/api/work-os/admin/people/[personId]/engagement/route.ts test/work-os-admin-engagement.test.mts test/work-os-route-contracts.test.mts
git commit -m "feat(work-os): read prompt engagement and morning-plan origin for admins"
```

---

### Task 6: Verification, design guide, and release record

**Files:**
- Modify: `docs/design/areas/notifications.md` (if not already done in Task 4)
- Modify: `desktop/work-os-companion/release-queue.json`
- Modify: `desktop/work-os-companion/CHANGELOG.md`

- [ ] **Step 1: Run the full focused set**

Run: `npm run work-os:typecheck`
Run: `npx vitest run` in `desktop/work-os-companion` (or the repo's companion test command)
Run: `node --import tsx --test test/work-os-engagement.test.mts test/work-os-engagement-routes.test.mts test/work-os-admin-engagement.test.mts test/work-os-route-contracts.test.mts test/work-os-migration.test.mjs`
Expected: PASS.

- [ ] **Step 2: Run the full Work OS suite**

Run: `npm run work-os:test`
Expected: PASS; the 11 opt-in PostgreSQL tests may skip.

- [ ] **Step 3: Render the bell states**

Use the companion preview/fixture to check:
- all unread
- partially read (dot on unread rows, badge count)
- all read but still pending (no badge, rows visible, no caught-up empty state)
- admin tab unchanged
- keyboard focus and Escape close

- [ ] **Step 4: Append the release record**

Run `npm run companion:release:status`; this is pending update #2, so do not bump versions. Append one record to `release-queue.json` and one `## Unreleased` bullet in `CHANGELOG.md` describing the employee-visible result.

- [ ] **Step 5: Commit**

```bash
git add docs/design/areas/notifications.md desktop/work-os-companion/release-queue.json desktop/work-os-companion/CHANGELOG.md
git commit -m "docs(companion): record engagement telemetry and unread bell"
```
