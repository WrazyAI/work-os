# Employee Overdue Daily Digest Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give employees one in-app overdue digest per workday and an Overdue-only Tasks view that every reminder opens.

**Architecture:** The server exposes an exact all-overdue count, its workday date, and a rotating daily row key from the existing notification-keys endpoint. The companion shows one persistent digest card on the first positive count, keeps the bell row unread once per workday, and opens a server-paginated Overdue view that reuses the existing finder history route. A hidden-window toast deep-links to the same view.

**Tech Stack:** TypeScript, React 19, TanStack Query, Next.js route handlers, PostgreSQL RPC `work_find_person_task_page`, Tauri/Rust, Vitest, `node:test`, PGlite.

**Spec:** `docs/superpowers/specs/2026-12-10-employee-overdue-daily-digest-design.md`

## Global Constraints

- One digest per employee per local workday. It records the day only when it actually shows, so the first positive count later that workday can still produce it. After it shows, later growth only updates the bell.
- Include tasks day-scoped to My Day in both the count and the Overdue view.
- Overdue means open, a real due date, and `due_date < current workday`. Undated older work is carry-over, never overdue.
- The Overdue view always uses the current workday. Switching to it clears the task date pin and `planHistoryDate`; the masthead date navigator is hidden while it is active.
- The daily key is `overdue:digest:<YYYY-MM-DD>`. It rotates at the workday boundary and is separate from the per-task `overdue:<taskId>:<dueDate>` keys.
- The overdue badge category is `max(unread per-task keys, daily key unread ? 1 : 0)`. Three tasks plus the daily key contribute 3, never 4; all task keys read plus a daily key contributes 1, never 0 beside a bold row.
- The Tasks Overdue view uses `GET /api/work-os/me/tasks?view=history&status=overdue&completed=false`. Do not add or change `view=overdue`; that endpoint still serves avatar/Otto `display_overdue_tasks`.
- The keys endpoint accepts `?date=YYYY-MM-DD`, defaults to `employeeToday`, and returns `memory`, `overdue`, `overdueCount`, `overdueDate`, `overdueDigestKey`, and `truncated`.
- The keys query polls every 60 seconds. Task writes that can change completion, due date, archive/delete, or creation invalidate the `["work-os", "notification-keys"]` prefix.
- No model decides whether a task is overdue or how many tasks are overdue. The predicate and counts are server-side and deterministic.
- No email, Slack, push, or background service while the app is closed. The digest catches up on the next launch.
- Do not bump the companion version. Append one `feature` record to the release queue only after verification.
- The Windows toast target is `overdue`. No new Tauri command or ACL grant; `notify_focus` is already granted.
- Keep `overdueSummary(count)` as the singular/plural copy source.

## Review Focus

- **Administration with no personal person mapping** — no digest, no crash, and the bell keeps its existing fallback count and keys.
- **Workday rollover across midnight while the app stays open** — the keys date rotates, the daily key changes, and exactly one new digest can show; the old persistent card is replaced.
- **More than 500 overdue tasks** — the key list truncates, but the row count and digest stay exact, the row stays unread, and truncation cannot hide or reset the digest. The badge is bounded by the returned keys.
- **A task completed or rescheduled while the digest card is open** — the next poll or task write removes it; the card is a delivery snapshot and the bell remains the live count.
- **An older server omits `overdueCount`/`overdueDigestKey`** — the companion falls back to the backlog count and keys without crashing or falsely reporting zero.

## File Structure

**Server**
- Modify `packages/work-os-shared/src/engagement.ts` — add the digest key helper.
- Modify `src/modules/work-os/engagement.ts` — re-export the helper.
- Modify `src/lib/work-os-notification-keys.ts` — exact count, workday date, digest key.
- Modify `src/app/api/work-os/me/notification-keys/route.ts` — `?date=`.
- Modify `src/app/api/work-os/me/tasks/route.ts` — history `sortDate` fallback.

**Companion data**
- Modify `desktop/work-os-companion/src/types.ts` — notification keys fields.
- Modify `desktop/work-os-companion/src/queryClient.ts` — date-keyed notification keys.
- Modify `desktop/work-os-companion/src/workOsQueries.ts` — keys URL/query and task history URL/status.
- Modify `desktop/work-os-companion/src/app/hooks/useTaskCacheMutations.ts` — invalidate keys after task writes.

**Companion UI**
- Modify `desktop/work-os-companion/src/app/types.ts` — `TaskView` adds `"overdue"`.
- Modify `desktop/work-os-companion/src/app/views/TasksWorkspace.tsx` — Overdue chip, view, count, empty state.
- Modify `desktop/work-os-companion/src/NotificationsBell.tsx` — daily row key and badge max.
- Modify `desktop/work-os-companion/src/notificationsLogic.ts` — digest decision, state parse, unread badge max; remove one-shot overdue helpers.
- Modify `desktop/work-os-companion/src/app/constants.ts` — digest registry storage.
- Modify `desktop/work-os-companion/src/App.tsx` — queries, count, destination, digest effect, event listener.
- Modify `desktop/work-os-companion/src/scheduler.ts` — toast target union.

**Desktop shell**
- Modify `desktop/work-os-companion/src-tauri/src/lib.rs` — `overdue` toast target and event.

**Tests**
- Modify `test/work-os-engagement.test.mts`
- Modify `test/work-os-route-contracts.test.mts`
- Modify `test/work-os-task-finder.test.mts`
- Modify `desktop/work-os-companion/src/workOsQueries.test.ts`
- Modify `desktop/work-os-companion/src/notificationsLogic.test.ts`
- Modify `desktop/work-os-companion/src/NotificationsBell.render.test.ts`
- Modify `desktop/work-os-companion/src/tasksWorkspace.render.test.ts`
- Create `desktop/work-os-companion/src/OverdueDigestSurfaces.test.ts`

**Docs and release**
- Modify `docs/design/areas/notifications.md`
- Modify `docs/design/areas/tasks.md`
- Modify `desktop/work-os-companion/CHANGELOG.md`
- Modify `desktop/work-os-companion/release-queue.json`

---

### Task 1: Server notification key projection

**Files:**
- Modify: `packages/work-os-shared/src/engagement.ts`
- Modify: `src/modules/work-os/engagement.ts`
- Modify: `src/lib/work-os-notification-keys.ts`
- Modify: `src/app/api/work-os/me/notification-keys/route.ts`
- Test: `test/work-os-engagement.test.mts`
- Test: `test/work-os-route-contracts.test.mts`

**Interfaces:**
- Consumes: `listPersonTaskPage(userId, organizationId, personId, options)`; `employeeToday(access)`; `validateWorkOsDate(value, field)`.
- Produces: `overdueDigestNotificationKey(localDate: string): string`; `CurrentNotificationKeys` with `overdueCount: number`, `overdueDate: string`, `overdueDigestKey: string | null`; `listCurrentNotificationKeys(access, { sortDate: string })`.

- [ ] **Step 1: Write the failing shared key test**

In `test/work-os-engagement.test.mts`, add `overdueDigestNotificationKey` to the import and append:

```ts
test("overdue digest keys rotate by local day", () => {
  assert.equal(overdueDigestNotificationKey("2026-12-10"), "overdue:digest:2026-12-10");
  assert.equal(isNotificationItemKey("overdue:digest:2026-12-10"), true);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --import tsx --test test/work-os-engagement.test.mts`
Expected: FAIL because `overdueDigestNotificationKey` is not exported.

- [ ] **Step 3: Implement the shared helper and re-export it**

In `packages/work-os-shared/src/engagement.ts`:

```ts
export function overdueDigestNotificationKey(localDate: string): string {
  return `overdue:digest:${localDate}`;
}
```

Add `overdueDigestNotificationKey` to the named exports in `src/modules/work-os/engagement.ts`.

- [ ] **Step 4: Write the failing route-contract assertions**

In the existing `notification aggregate keys are owner-scoped and bounded` test in `test/work-os-route-contracts.test.mts`, add:

```ts
assert.match(route, /employeeToday/);
assert.match(route, /validateWorkOsDate/);
assert.match(lib, /overdueDigestNotificationKey/);
assert.match(lib, /overdueCount/);
assert.match(lib, /overdueDate/);
assert.match(lib, /overdueDigestKey/);
assert.match(lib, /counts\.overdue/);
```

- [ ] **Step 5: Run the contract test to verify it fails**

Run: `node --import tsx --test test/work-os-route-contracts.test.mts`
Expected: FAIL on the new assertions.

- [ ] **Step 6: Return the count, date, and digest key from the key projection**

In `src/lib/work-os-notification-keys.ts`:

- Add `overdueCount`, `overdueDate`, and `overdueDigestKey` to `CurrentNotificationKeys`.
- Change the signature to `listCurrentNotificationKeys(access: WorkOsAccess, options: { sortDate: string })`.
- Validate `options.sortDate` with `validateWorkOsDate`.
- Use it as `sortDate` in every `listPersonTaskPage` call.
- After the first page, read `page.counts.overdue` into `overdueCount` (it is exact and already excludes nothing).
- Return `overdueDate: sortDate` and `overdueDigestKey: overdueCount > 0 ? overdueDigestNotificationKey(sortDate) : null`.

In `src/app/api/work-os/me/notification-keys/route.ts`:

```ts
const requestedDate = new URL(req.url).searchParams.get("date");
const sortDate = requestedDate
  ? validateWorkOsDate(requestedDate, "date")
  : await employeeToday(auth.access);
const keys = await listCurrentNotificationKeys(auth.access, { sortDate });
return NextResponse.json(keys, { headers: { "Cache-Control": "no-store" } });
```

Import `employeeToday` from `@/lib/work-os-task-capabilities` and `validateWorkOsDate` from `@/lib/work-os-schedule-validation`.

- [ ] **Step 7: Run both tests to verify they pass**

Run: `node --import tsx --test test/work-os-engagement.test.mts test/work-os-route-contracts.test.mts`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add packages/work-os-shared/src/engagement.ts src/modules/work-os/engagement.ts src/lib/work-os-notification-keys.ts src/app/api/work-os/me/notification-keys/route.ts test/work-os-engagement.test.mts test/work-os-route-contracts.test.mts
git commit -m "feat(work-os): expose daily overdue notification keys"
```

---

### Task 2: Overdue task history query

**Files:**
- Modify: `src/app/api/work-os/me/tasks/route.ts`
- Modify: `desktop/work-os-companion/src/workOsQueries.ts`
- Test: `test/work-os-task-finder.test.mts`
- Test: `desktop/work-os-companion/src/workOsQueries.test.ts`

**Interfaces:**
- Consumes: the existing history branch and `finderStatus`; `listPersonTaskPage`.
- Produces: `taskHistoryUrl(options: { view?: "history" | "open" | "day"; sort?: TaskSort; currentDate?: string; completedOnly?: boolean; openOnly?: boolean; status?: TaskFinderStatus; search?: string; fromDate?: string; toDate?: string; excludeToday?: boolean; cursor?: string | null }): string`; `useTaskHistoryQuery` options add `status?: TaskFinderStatus` and `openOnly?: boolean`.

- [ ] **Step 1: Write the failing task history URL test**

In `desktop/work-os-companion/src/workOsQueries.test.ts`, import `taskHistoryUrl` and add:

```ts
it("builds the overdue history view through the finder status", () => {
  const url = new URL(taskHistoryUrl({
    view: "history",
    currentDate: "2026-12-10",
    sort: { key: "due", direction: "desc" },
    status: "overdue",
    openOnly: true,
    search: "needle",
    fromDate: "2026-12-01",
    toDate: "2026-12-10",
  }));
  expect(url.pathname).toBe("/api/work-os/me/tasks");
  expect(url.searchParams.get("view")).toBe("history");
  expect(url.searchParams.get("status")).toBe("overdue");
  expect(url.searchParams.get("completed")).toBe("false");
  expect(url.searchParams.get("sortDate")).toBe("2026-12-10");
  expect(url.searchParams.get("search")).toBe("needle");
  expect(url.searchParams.has("excludeToday")).toBe(false);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm --prefix desktop/work-os-companion test -- src/workOsQueries.test.ts`
Expected: FAIL because `taskHistoryUrl` is not exported.

- [ ] **Step 3: Implement the URL builder and use it in the hook**

In `desktop/work-os-companion/src/workOsQueries.ts`:

- Export `taskHistoryUrl` with the signature above. It builds `/api/work-os/me/tasks` with `view`, `limit=50`, `cursor`, `date` for `day`, `excludeToday` for `open`, `completed=true` for `completedOnly`, `completed=false` for `openOnly`, `status`, `sort`, `direction`, `sortDate`, `search`, `from`, and `to` exactly as the current hook does.
- Replace the inline URL construction in `useTaskHistoryQuery` with `taskHistoryUrl({ ...options, cursor: pageParam })`.
- Add `status` and `openOnly` to the query key: include `options.status ?? "all"` and `options.openOnly === true` so the Overdue query cannot share a cache entry with All tasks.

- [ ] **Step 4: Write the failing route fallback test**

In `desktop/work-os-companion/src/workOsQueries.test.ts`, the URL test above covers the client. In `test/work-os-task-finder.test.mts`, add after the existing `in_progress` request:

```ts
const overdue = await request("view=history&status=overdue&completed=false");
assert.equal(overdue.status, 200);
const overdueOptions = calls[1][3] as Record<string, unknown>;
assert.equal(overdueOptions.finderStatus, "overdue");
assert.equal(overdueOptions.completed, "false");
assert.equal(overdueOptions.sortDate, "2026-11-11");
```

Adjust the existing `calls.length` assertions from 1 to 2 after this request, and keep the rejected request's expected count at 2.

- [ ] **Step 5: Run the route test to verify it fails**

Run: `node --import tsx --test test/work-os-task-finder.test.mts`
Expected: FAIL because the history branch passes `undefined` when neither `sortDate` nor `date` is present.

- [ ] **Step 6: Add the history `sortDate` fallback**

In `src/app/api/work-os/me/tasks/route.ts`, change the history branch's `sortDate` to:

```ts
sortDate: sortDate ?? requestedDate ?? today,
```

No other route change. `view=overdue` remains the existing selection endpoint.

- [ ] **Step 7: Run the client and route tests to verify they pass**

Run:
`node --import tsx --test test/work-os-task-finder.test.mts`
`npm --prefix desktop/work-os-companion test -- src/workOsQueries.test.ts`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/app/api/work-os/me/tasks/route.ts desktop/work-os-companion/src/workOsQueries.ts desktop/work-os-companion/src/workOsQueries.test.ts test/work-os-task-finder.test.mts
git commit -m "feat(companion): query overdue tasks through the finder history"
```

---

### Task 3: Overdue Tasks view

**Files:**
- Modify: `desktop/work-os-companion/src/app/types.ts`
- Modify: `desktop/work-os-companion/src/app/views/TasksWorkspace.tsx`
- Test: `desktop/work-os-companion/src/tasksWorkspace.render.test.ts`

**Interfaces:**
- Produces: `TaskView = "today" | "unfinished" | "overdue" | "completed" | "all"`; `TasksWorkspace` props `overdueHistory?: TaskRow[] | null` and `overdueCount?: number`.

- [ ] **Step 1: Write the failing render tests**

Add a `baseProps` helper to `tasksWorkspace.render.test.ts` that returns the existing required props, then add:

```ts
it("renders the Overdue view from server rows and ignores a historical date", () => {
  const markup = renderToStaticMarkup(createElement(TasksWorkspace, {
    ...baseProps(),
    taskView: "overdue",
    currentDate: "2026-08-26",
    historyDate: "2026-08-20",
    overdueHistory: [{ id: "overdue-1", title: "Late report", due_date: "2026-08-20", completed: false }],
    overdueCount: 1,
    pageCounts: { total: 1, open: 1, completed: 0, overdue: 1 },
    pageTotal: 1,
  }));
  expect(markup).toContain('id="task-list-tab-overdue"');
  expect(markup).toContain('aria-selected="true"');
  expect(markup).toContain("Late report");
  expect(markup).not.toContain("No tasks surfaced");
});

it("says no overdue work when the view is empty", () => {
  const markup = renderToStaticMarkup(createElement(TasksWorkspace, {
    ...baseProps(),
    taskView: "overdue",
    overdueHistory: [],
    overdueCount: 0,
  }));
  expect(markup).toContain("No overdue work");
  expect(markup).toContain("Open tasks past their due date will appear here.");
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm --prefix desktop/work-os-companion test -- src/tasksWorkspace.render.test.ts`
Expected: FAIL because `"overdue"` is not a view and the props do not exist.

- [ ] **Step 3: Implement the view**

- `desktop/work-os-companion/src/app/types.ts`: add `"overdue"` to `TaskView`.
- `TasksWorkspace` destructure `overdueHistory = null` and `overdueCount = 0`; add both to the prop type.
- Set `const historical = taskView !== "overdue" && selectedDate !== currentDate;`.
- Add `taskView === "overdue" ? overdueHistory ?? []` to `displayedCandidates`.
- Add `taskView === "overdue" ? "Overdue"` to `viewLabel`.
- Add the empty copy above.
- Add the chip after Unfinished and before Completed:

```ts
{ id: "overdue", label: "Overdue", count: taskView === "overdue" ? pageCounts?.overdue ?? parentTasks(uniqueTasks(overdueHistory ?? [])).length : overdueCount },
```

- `viewTotal` already uses `pageTotal`; no extra branch is needed.

- [ ] **Step 4: Run the render tests to verify they pass**

Run: `npm --prefix desktop/work-os-companion test -- src/tasksWorkspace.render.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add desktop/work-os-companion/src/app/types.ts desktop/work-os-companion/src/app/views/TasksWorkspace.tsx desktop/work-os-companion/src/tasksWorkspace.render.test.ts
git commit -m "feat(companion): add the Overdue task view"
```

---

### Task 4: Bell daily key and badge truth

**Files:**
- Modify: `desktop/work-os-companion/src/types.ts`
- Modify: `desktop/work-os-companion/src/notificationsLogic.ts`
- Modify: `desktop/work-os-companion/src/NotificationsBell.tsx`
- Test: `desktop/work-os-companion/src/notificationsLogic.test.ts`
- Test: `desktop/work-os-companion/src/NotificationsBell.render.test.ts`

**Interfaces:**
- Produces: `NotificationKeysData` optional `overdueCount`, `overdueDate`, `overdueDigestKey`; `EmployeeBellItemKeys` optional `overdueDigest`; `unreadBellCount` max behavior; `NotificationsBell` prop `overdueDigestKey?: string | null`.

- [ ] **Step 1: Write the failing unread-count tests**

In `notificationsLogic.test.ts`, add to the existing `employeeBellItemKeys` / `unreadBellCount` block:

```ts
it("keeps the daily row key from inflating the overdue badge", () => {
  const overdue = ["overdue:a:2026-12-01", "overdue:b:2026-12-01", "overdue:c:2026-12-01"];
  const digest = "overdue:digest:2026-12-10";
  expect(unreadBellCount({ memory: [], recap: null, overdue, eod: [], overdueDigest: digest }, new Set())).toBe(3);
  expect(unreadBellCount({ memory: [], recap: null, overdue, eod: [], overdueDigest: digest }, new Set(overdue))).toBe(1);
  expect(unreadBellCount({ memory: [], recap: null, overdue, eod: [], overdueDigest: digest }, new Set([...overdue, digest]))).toBe(0);
});

it("counts a large returned overdue key set without overflow", () => {
  const overdue = Array.from({ length: 501 }, (_, index) => `overdue:task-${index}:2026-12-01`);
  expect(unreadBellCount({ memory: [], recap: null, overdue, eod: [], overdueDigest: "overdue:digest:2026-12-10" }, new Set())).toBe(501);
});
```

Update the existing `keys` fixture in the same block to include `overdueDigest: "overdue:digest:2026-12-10"` and adjust its expected `unreadBellCount` only if the existing assertions become ambiguous.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm --prefix desktop/work-os-companion test -- src/notificationsLogic.test.ts`
Expected: FAIL because the input type has no `overdueDigest` and the count still sums every key.

- [ ] **Step 3: Write the failing bell render test**

In `NotificationsBell.render.test.ts`, add:

```ts
it("keeps the overdue row unread without inflating the badge", () => {
  const overdue = ["overdue:a:2026-12-01", "overdue:b:2026-12-01", "overdue:c:2026-12-01"];
  const markup = render({
    overdueTasks: 3,
    overdueKeys: overdue,
    overdueDigestKey: "overdue:digest:2026-12-10",
    readKeys: new Set(overdue),
    open: true,
  });
  expect(markup).toContain("notifications-row review overdue is-unread");
  expect(markup).toContain('aria-label="Notifications, 1 unread"');
  expect(markup).toContain('data-notification-keys="overdue:a:2026-12-01 overdue:b:2026-12-01 overdue:c:2026-12-01 overdue:digest:2026-12-10"');
});
```

- [ ] **Step 4: Run both tests to verify they fail**

Run: `npm --prefix desktop/work-os-companion test -- src/notificationsLogic.test.ts src/NotificationsBell.render.test.ts`
Expected: FAIL because the input type has no `overdueDigest`, the count still sums every key, and the bell has no daily row key.

- [ ] **Step 5: Implement the max rule and the bell prop**

- `desktop/work-os-companion/src/types.ts`: add optional `overdueCount?: number`, `overdueDate?: string`, `overdueDigestKey?: string | null` to `NotificationKeysData`.
- `notificationsLogic.ts`:
  - Add `overdueDigest?: string | null` to `EmployeeBellItemKeys`.
  - Include it in `employeeBellItemKeys`.
  - Change `unreadBellCount` to count memory/recap/EOD normally and use `Math.max(unreadNotificationKeys(input.overdue, read).length, input.overdueDigest && !read.has(input.overdueDigest) ? 1 : 0)` for the overdue category.
- `NotificationsBell.tsx`:
  - Add `overdueDigestKey?: string | null` to the props and destructuring.
  - Pass `overdueDigest: overdueDigestKey` to `unreadBellCount`.
  - Build `overdueRowKeys` as `[...(overdueKeys ?? []), ...(overdueDigestKey ? [overdueDigestKey] : [])]`; use it for the row's `data-notification-keys`, unread class, and `markClicked`.
  - Add `overdueDigestKey` to the observer effect's dependencies.

- [ ] **Step 6: Run both tests to verify they pass**

Run: `npm --prefix desktop/work-os-companion test -- src/notificationsLogic.test.ts src/NotificationsBell.render.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add desktop/work-os-companion/src/types.ts desktop/work-os-companion/src/notificationsLogic.ts desktop/work-os-companion/src/NotificationsBell.tsx desktop/work-os-companion/src/notificationsLogic.test.ts desktop/work-os-companion/src/NotificationsBell.render.test.ts
git commit -m "feat(companion): make the overdue bell row daily without inflating the badge"
```

---

### Task 5: Daily digest decision and local registry

**Files:**
- Modify: `desktop/work-os-companion/src/notificationsLogic.ts`
- Modify: `desktop/work-os-companion/src/app/constants.ts`
- Test: `desktop/work-os-companion/src/notificationsLogic.test.ts`

**Interfaces:**
- Produces: `OverdueDigestState = { account: string; date: string }`; `parseOverdueDigestState(value: unknown): OverdueDigestState | null`; `overdueDigestDecision(input: { account: string | null; date: string | null; count: number; digestKey: string | null; readKeys: ReadonlySet<string>; state: OverdueDigestState | null }): boolean`; `OVERDUE_DIGEST_KEY = "work-os.notifications.overdue-digest.v1"`; `readOverdueDigestState(): OverdueDigestState | null`; `writeOverdueDigestState(state: OverdueDigestState): void`.
- Removes: `OVERDUE_NOTIFIED_KEY`, `overdueNotifyKey`, `unseenOverdueKeys`, `mergeOverdueKeys`.

- [ ] **Step 1: Write the failing decision tests**

In `notificationsLogic.test.ts`, add the imports and:

```ts
it("announces once per account and workday, only for an unread positive count", () => {
  const base = {
    account: "org:person",
    date: "2026-12-10",
    count: 3,
    digestKey: "overdue:digest:2026-12-10",
    readKeys: new Set<string>(),
    state: null,
  };
  expect(overdueDigestDecision(base)).toBe(true);
  expect(overdueDigestDecision({ ...base, state: { account: "org:person", date: "2026-12-10" } })).toBe(false);
  expect(overdueDigestDecision({ ...base, date: "2026-12-11", digestKey: "overdue:digest:2026-12-11", state: { account: "org:person", date: "2026-12-10" } })).toBe(true);
  expect(overdueDigestDecision({ ...base, readKeys: new Set(["overdue:digest:2026-12-10"]) })).toBe(false);
  expect(overdueDigestDecision({ ...base, count: 0 })).toBe(false);
  expect(overdueDigestDecision({ ...base, account: null })).toBe(false);
  expect(overdueDigestDecision({ ...base, digestKey: null })).toBe(false);
});

it("parses only a bounded account and calendar date", () => {
  expect(parseOverdueDigestState({ account: "org:person", date: "2026-12-10" })).toEqual({ account: "org:person", date: "2026-12-10" });
  expect(parseOverdueDigestState({ account: "", date: "2026-12-10" })).toBeNull();
  expect(parseOverdueDigestState({ account: "org:person", date: "12/10/2026" })).toBeNull();
  expect(parseOverdueDigestState(null)).toBeNull();
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm --prefix desktop/work-os-companion test -- src/notificationsLogic.test.ts`
Expected: FAIL because the exports and state type do not exist.

- [ ] **Step 3: Implement the pure decision and state parse**

In `notificationsLogic.ts`:

- Add the `OverdueDigestState` type and `parseOverdueDigestState`. Accept only a non-empty string account of at most 200 characters and a `YYYY-MM-DD` date.
- Add `overdueDigestDecision` with the rules above: account, date, and digest key present; `count > 0`; the digest key is not in `readKeys`; the state is not the same account and date.
- Remove the one-shot overdue helpers and `OVERDUE_NOTIFIED_KEY`; keep `overdueSummary`.

In `app/constants.ts`, add `OVERDUE_DIGEST_KEY` and best-effort `readOverdueDigestState` / `writeOverdueDigestState` using `parseOverdueDigestState`, following the existing `readSeenIds` / `writeSeenIds` shape.

- [ ] **Step 4: Remove the old overdue helper tests**

Delete the `unseenOverdueKeys`, `mergeOverdueKeys`, and `overdueNotifyKey` tests and imports from `notificationsLogic.test.ts`. Keep `overdueSummary` coverage.

- [ ] **Step 5: Run the logic tests to verify they pass**

Run: `npm --prefix desktop/work-os-companion test -- src/notificationsLogic.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add desktop/work-os-companion/src/notificationsLogic.ts desktop/work-os-companion/src/app/constants.ts desktop/work-os-companion/src/notificationsLogic.test.ts
git commit -m "feat(companion): decide the daily overdue digest once per workday"
```

---

### Task 6: App wiring for the Overdue view and live count

**Files:**
- Modify: `desktop/work-os-companion/src/queryClient.ts`
- Modify: `desktop/work-os-companion/src/workOsQueries.ts`
- Modify: `desktop/work-os-companion/src/app/hooks/useTaskCacheMutations.ts`
- Modify: `desktop/work-os-companion/src/App.tsx`
- Modify: `desktop/work-os-companion/src/app/views/TasksWorkspace.tsx`
- Test: `desktop/work-os-companion/src/workOsQueries.test.ts`
- Create: `desktop/work-os-companion/src/OverdueDigestSurfaces.test.ts`

**Interfaces:**
- Produces: `workOsKeys.notificationKeys(date?: string)`; `notificationKeysUrl(date?: string): string`; `useNotificationKeysQuery({ enabled, date })` with a 60-second poll; Tasks wiring for `overdueHistory`, `overdueCount`, `taskViewFocusRequest`, `openOverdueTasks`, and the date navigator.
- Consumes: Task 1's keys response, Task 2's `taskHistoryUrl`, Task 3's `TasksWorkspace` props, Task 4's bell prop.

- [ ] **Step 1: Write the failing keys URL test**

In `workOsQueries.test.ts`:

```ts
it("keys the notification read by the personal workday", () => {
  expect(notificationKeysUrl("2026-12-10")).toBe("/api/work-os/me/notification-keys?date=2026-12-10");
  expect(workOsKeys.notificationKeys("2026-12-10")).toEqual(["work-os", "notification-keys", "2026-12-10"]);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm --prefix desktop/work-os-companion test -- src/workOsQueries.test.ts`
Expected: FAIL because `notificationKeysUrl` does not exist and the key has no date parameter.

- [ ] **Step 3: Implement the date-keyed query**

- `queryClient.ts`: `notificationKeys: (date?: string) => ["work-os", "notification-keys", date ?? "current"] as const`.
- `workOsQueries.ts`: add `notificationKeysUrl(date?: string)`; `useNotificationKeysQuery({ enabled, date })` uses the key and URL, keeps `staleTime`, and adds `refetchInterval: 60_000`.
- `App.tsx`: define `personalWorkdayDate` as `sharedStatusQuery.data?.shiftDate ?? dayMonitor.sharedDay?.shiftDate ?? visibleDay?.shiftDate` and pass it to the query. Omit it when all are absent.

- [ ] **Step 4: Write the failing App source-guard test**

Create `OverdueDigestSurfaces.test.ts` following `RecapFilterSurfaces.test.ts`:

```ts
const app = read("App.tsx");
it("routes every overdue surface into the Overdue view", () => {
  expect(app).toContain("sharedStatusQuery.data?.shiftDate ?? dayMonitor.sharedDay?.shiftDate ?? visibleDay?.shiftDate");
  expect(app).toContain("notificationKeysQuery.data?.overdueCount");
  expect(app).toContain("backlogQuery.data?.counts?.overdue");
  expect(app).toContain('setTaskView("overdue")');
  expect(app).toContain('status: "overdue"');
  expect(app).toContain("openOnly: true");
  expect(app).toContain("overdueHistory={");
  expect(app).toContain("overdueCount={overdueTaskCount}");
  expect(app).toContain("taskViewFocusRequest");
  expect(app).toContain("overdueDigestKey={");
  expect(app).toContain('taskView !== "overdue" && visibleDay?.shiftDate');
  expect(app).toContain('["work-os", "notification-keys"]');
});
```

- [ ] **Step 5: Run the source guard to verify it fails**

Run: `npm --prefix desktop/work-os-companion test -- src/OverdueDigestSurfaces.test.ts`
Expected: FAIL on the missing wiring.

- [ ] **Step 6: Wire the count, query, and invalidation**

In `App.tsx`:

- Change `overdueTaskCount` to prefer `notificationKeysQuery.data?.overdueCount`, then the existing backlog and open-count fallbacks.
- Add `overdueHistoryQuery` with `enabled: employeePageEnabled && view === "tasks" && taskView === "overdue" && !!visibleDay?.shiftDate`, `workspace: true`, `view: "history"`, `status: "overdue"`, `openOnly: true`, the active sort, `currentDate: visibleDay?.shiftDate`, search, and date filters.
- Put `taskView === "overdue"` first in `activeTaskHistoryQuery`.
- Derive `overdueTaskHistory` from the pages and pass `overdueHistory={overdueTaskHistory}` and `overdueCount={overdueTaskCount}` to `TasksWorkspace`.
- In `useTaskCacheMutations.ts`, add a `revalidateNotificationKeys` callback that invalidates `["work-os", "notification-keys"]`, and call it from `patchTaskCaches`, `removeTaskFromCaches`, and `replaceTaskInCaches`.

- [ ] **Step 7: Wire the destination and reset the date**

In `App.tsx`:

- Change `openOverdueTasks` to `setTaskView("overdue")` and keep the task-date pin, plan history date, search, and date-filter resets.
- Change the `TasksWorkspace` `onTaskView` prop to clear `taskDatePinnedRef.current` and `setPlanHistoryDate("")` when `next === "overdue"`, then `setTaskView(next)`.
- Hide the masthead `TaskDateNavigator` when `taskView === "overdue"`:
  `view === "tasks" && taskView !== "overdue" && visibleDay?.shiftDate`.
- Pass `overdueDigestKey={notificationKeysQuery.data?.overdueDigestKey ?? null}` to both `NotificationsBell` renders.

- [ ] **Step 8: Focus the active Overdue tab**

- In `App.tsx`, add `const [taskViewFocusRequest, setTaskViewFocusRequest] = useState(0);` beside `taskView`.
- Increment it in `openOverdueTasks` after `setView("tasks")`, and in the `onTaskView` wrapper when `next === "overdue"`.
- Pass `focusViewRequest={taskViewFocusRequest}` to `TasksWorkspace`.
- In `TasksWorkspace.tsx`, add `focusViewRequest?: number` to the props. Add an effect that, when the request changes and the view is Overdue, focuses the active tab through `taskTabRefs` on the next animation frame. Do not focus on ordinary tab clicks where the tab already has focus.

- [ ] **Step 9: Run the query and source-guard tests**

Run:
`node --import tsx --test test/work-os-task-finder.test.mts`
`npm --prefix desktop/work-os-companion test -- src/workOsQueries.test.ts src/OverdueDigestSurfaces.test.ts`
Expected: PASS.

- [ ] **Step 10: Commit**

```bash
git add desktop/work-os-companion/src/queryClient.ts desktop/work-os-companion/src/workOsQueries.ts desktop/work-os-companion/src/app/hooks/useTaskCacheMutations.ts desktop/work-os-companion/src/App.tsx desktop/work-os-companion/src/app/views/TasksWorkspace.tsx desktop/work-os-companion/src/workOsQueries.test.ts desktop/work-os-companion/src/OverdueDigestSurfaces.test.ts
git commit -m "feat(companion): wire the overdue count and task destination"
```

---

### Task 7: Overdue toast target and deep link

**Files:**
- Modify: `desktop/work-os-companion/src/scheduler.ts`
- Modify: `desktop/work-os-companion/src-tauri/src/lib.rs`
- Modify: `desktop/work-os-companion/src/App.tsx`
- Test: `desktop/work-os-companion/src/OverdueDigestSurfaces.test.ts`

**Interfaces:**
- Produces: `fireCompanionToast` target union includes `"overdue"`; Rust emits `work-os://avatar-open-overdue`; main listener opens the Overdue view.

- [ ] **Step 1: Write the failing source guards**

In `OverdueDigestSurfaces.test.ts`, add the companion-relative Rust reader beside the existing `read` helper:

```ts
const readRust = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
```

Then add:

```ts
it("delivers a hidden-window overdue toast that opens the view", () => {
  expect(read("scheduler.ts")).toContain('"main" | "avatar" | "eod" | "memory" | "overdue"');
  expect(readRust("src-tauri/src/lib.rs")).toContain('target == "overdue"');
  expect(readRust("src-tauri/src/lib.rs")).toContain('work-os://avatar-open-overdue');
  expect(read("App.tsx")).toContain('listen("work-os://avatar-open-overdue"');
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm --prefix desktop/work-os-companion test -- src/OverdueDigestSurfaces.test.ts`
Expected: FAIL on the missing union and event.

- [ ] **Step 3: Implement the target and listener**

- `scheduler.ts`: add `"overdue"` to the `fireCompanionToast` target union.
- `src-tauri/src/lib.rs`: include `"overdue"` in the main-window target mapping and emit `work-os://avatar-open-overdue` to `main` when activated; update the doc comment.
- `App.tsx`: add a listener following the EOD listener. It switches to employee mode when needed and calls `openOverdueTasks()`.

- [ ] **Step 4: Run the source guard and Rust check**

Run:
`npm --prefix desktop/work-os-companion test -- src/OverdueDigestSurfaces.test.ts`
`cargo check --manifest-path desktop/work-os-companion/src-tauri/Cargo.toml`
Expected: Vitest PASS; cargo check succeeds.

- [ ] **Step 5: Commit**

```bash
git add desktop/work-os-companion/src/scheduler.ts desktop/work-os-companion/src-tauri/src/lib.rs desktop/work-os-companion/src/App.tsx desktop/work-os-companion/src/OverdueDigestSurfaces.test.ts
git commit -m "feat(companion): open overdue tasks from the companion toast"
```

---

### Task 8: Daily digest delivery

**Files:**
- Modify: `desktop/work-os-companion/src/App.tsx`
- Test: `desktop/work-os-companion/src/OverdueDigestSurfaces.test.ts`
- Test: `desktop/work-os-companion/src/notificationsLogic.test.ts`

**Interfaces:**
- Consumes: Task 1 keys; Task 4 bell; Task 5 decision and registry; Task 7 toast target.
- Produces: one persistent `overdue-digest` card per workday; removal of the per-task one-shot effect.

- [ ] **Step 1: Write the failing delivery source guards**

In `OverdueDigestSurfaces.test.ts`:

```ts
it("shows one persistent digest and removes the per-task announcement", () => {
  expect(app).not.toContain("OVERDUE_NOTIFIED_KEY");
  expect(app).not.toContain("unseenOverdueKeys");
  expect(app).toContain("overdueDigestDecision");
  expect(app).toContain("readOverdueDigestState");
  expect(app).toContain('notifications.persistent("overdue-digest"');
  expect(app).toContain('target: "overdue"');
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm --prefix desktop/work-os-companion test -- src/OverdueDigestSurfaces.test.ts`
Expected: FAIL because the old effect is still present.

- [ ] **Step 3: Replace the per-task effect with the daily digest**

In `App.tsx`:

- Remove the old `overdueNotifiedRef` effect and the imports `OVERDUE_NOTIFIED_KEY`, `overdueNotifyKey`, `unseenOverdueKeys`, and `mergeOverdueKeys`.
- Add imports for `overdueDigestDecision`, `readOverdueDigestState`, and `writeOverdueDigestState`.
- Add one effect that runs when `notificationKeysQuery.data` and `notificationReadsQuery.data` are ready and personal notification reads are enabled:

```ts
const digestKey = notificationKeysQuery.data?.overdueDigestKey ?? null;
const digestDate = notificationKeysQuery.data?.overdueDate ?? null;
const count = notificationKeysQuery.data?.overdueCount ?? 0;
const account = workSessionQuery.data ? `${workSessionQuery.data.organizationId}:${workSessionQuery.data.personId}` : null;
const state = readOverdueDigestState();
if (!overdueDigestDecision({ account, date: digestDate, count, digestKey, readKeys: notificationReadKeys, state })) return;
writeOverdueDigestState({ account: account!, date: digestDate! });
notifications.persistent("overdue-digest", "Unfinished work is past its due date.", overdueSummary(count), "warning", {
  icon: "otto",
  action: { label: "Review", onClick: () => { notifications.clearPersistent("overdue-digest"); requestProfileLeave(openOverdueInEmployeeView); } },
});
if (document.hidden) {
  void fireCompanionToast({ title: overdueSummary(count), body: "Open Tasks to review overdue work.", target: "overdue" });
}
```

- Use the existing recap effect's eslint-disable pattern for the stable setters/handlers. Do not add a server read mark from the flyout; the bell row remains unread until the panel opens.

- [ ] **Step 4: Run the logic and source-guard tests**

Run:
`npm --prefix desktop/work-os-companion test -- src/notificationsLogic.test.ts src/OverdueDigestSurfaces.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add desktop/work-os-companion/src/App.tsx desktop/work-os-companion/src/OverdueDigestSurfaces.test.ts
git commit -m "feat(companion): deliver one overdue digest per workday"
```

---

### Task 9: Docs, changelog, release record, and full verification

**Files:**
- Modify: `docs/design/areas/notifications.md`
- Modify: `docs/design/areas/tasks.md`
- Modify: `desktop/work-os-companion/CHANGELOG.md`
- Modify: `desktop/work-os-companion/release-queue.json`

**Interfaces:**
- Consumes: every earlier task.
- Produces: the shipped feature record and the employee-facing note.

- [ ] **Step 1: Update the notifications design contract**

In `docs/design/areas/notifications.md`, change the overdue row description from “opens Unfinished” to “opens the Tasks Overdue view,” and document:

- one persistent digest per workday, first positive count, zero records nothing;
- the daily row key and its unread rotation;
- the badge max rule;
- My Day tasks included;
- the 60-second keys refresh and task-write invalidation;
- the hidden-window toast target.

- [ ] **Step 2: Update the Tasks design contract**

In `docs/design/areas/tasks.md`, add Overdue as the fifth view, document the current-workday-only reference, the hidden date navigator, the finder-backed route, My Day inclusion, and the exact count alignment.

- [ ] **Step 3: Add the changelog bullet**

Under `## Unreleased` in `desktop/work-os-companion/CHANGELOG.md`:

```md
- Otto reminds you once a day about overdue tasks; the bell row now opens an Overdue-only task view.
```

- [ ] **Step 4: Run focused checks**

Run:
`npm --prefix desktop/work-os-companion test -- src/notificationsLogic.test.ts src/NotificationsBell.render.test.ts src/tasksWorkspace.render.test.ts src/workOsQueries.test.ts src/OverdueDigestSurfaces.test.ts`
`node --import tsx --test test/work-os-engagement.test.mts test/work-os-route-contracts.test.mts test/work-os-task-finder.test.mts`
`npm run work-os:typecheck`
Expected: all pass.

- [ ] **Step 5: Run the full gates**

Run:
`npm run work-os:test`
`npm --prefix desktop/work-os-companion test`
`npm --prefix desktop/work-os-companion run build`
Expected: the full Work OS suite, full Companion Vitest suite, Companion tsc, and Vite build pass. The 11 opt-in PostgreSQL tests may skip.

- [ ] **Step 6: Verify rendered states**

Using the companion dev fixture (`?preview-tasks&view=overdue`,
`?preview-tasks&view=overdue&scenario=filtered-empty`,
`?preview-outstanding&state=normal`, `?preview-outstanding&state=empty`,
`?preview-outstanding&state=dense`, and
`?preview-outstanding&state=selected&digest=overdue`), inspect at 1440, 1024,
760, and 390:

- bell closed with the daily overdue row unread and the badge max;
- bell open with task keys read but the daily key unread (row bold, badge 1);
- digest card with Otto mark, Review, and close;
- Review lands on Tasks with the Overdue tab selected and the current workday;
- Overdue loading, empty, filtered-empty, dense, error, and `Showing N of M`;
- keyboard tablist (left/right/Home/End), focus return from the bell and card;
- reduced motion and horizontal-overflow checks.

Record the actual states exercised. A build or DOM assertion is not visual acceptance.

- [ ] **Step 7: Live probe the server paths**

Read-only first:

```bash
curl -s "$WORK_OS_BASE/api/work-os/me/notification-keys?date=<workday>" -H "Authorization: Bearer $TOKEN" -H "x-work-os-organization-id: $ORG"
curl -s "$WORK_OS_BASE/api/work-os/me/tasks?view=history&status=overdue&completed=false&sortDate=<workday>" -H "Authorization: Bearer $TOKEN" -H "x-work-os-organization-id: $ORG"
```

Expected: `overdueCount` equals the overdue page's `counts.overdue`; the digest key matches the workday; no My Day task is missing. Then use the smallest completion or reschedule write to prove the count drops and returns on the next read.

- [ ] **Step 8: Append the release-queue feature outcome**

Add one record at the end of `updates` in `desktop/work-os-companion/release-queue.json`:

```json
{
  "id": "employee-overdue-daily-digest",
  "type": "feature",
  "summary": "Otto reminds employees once a day about overdue tasks, and the bell row opens an Overdue-only task view.",
  "verification": "<actual focused and full results, typecheck, build, rendered states, and live probe>",
  "macosSpecific": false
}
```

Do not change the version or `operatorOverride`. Run `npm run companion:release:status` and confirm the pending count includes this feature.

- [ ] **Step 9: Commit and push**

```bash
git add docs/design/areas/notifications.md docs/design/areas/tasks.md desktop/work-os-companion/CHANGELOG.md desktop/work-os-companion/release-queue.json
git commit -m "docs(companion): record the overdue digest and task view"
git push
```

Open or update the Draft PR with the verification summary. Do not merge until the user asks.
