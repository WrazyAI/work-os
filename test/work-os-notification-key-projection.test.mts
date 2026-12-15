import assert from "node:assert/strict";
import { test } from "node:test";
import { projectOverdueNotificationKeys } from "../src/lib/work-os-notification-key-projection.ts";

test("projects the exact overdue count and one rotating digest key", () => {
  const projection = projectOverdueNotificationKeys({
    tasks: [
      { id: "day", due_date: "2026-12-09" },
      { id: "older", due_date: "2026-12-01" },
      { id: "today", due_date: "2026-12-10" },
      { id: "future", due_date: "2026-12-11" },
      { id: "done", due_date: "2026-12-01", completed: true },
      { id: "undated", due_date: null },
    ],
    overdueCount: 2,
    sortDate: "2026-12-10",
    limit: 500,
  });
  assert.deepEqual(projection, {
    overdue: ["overdue:day:2026-12-09", "overdue:older:2026-12-01"],
    overdueCount: 2,
    overdueDigestKey: "overdue:digest:2026-12-10",
    truncated: false,
  });
});

test("keeps the exact count and digest key when the key list truncates", () => {
  const tasks = Array.from({ length: 501 }, (_, index) => ({ id: `task-${index}`, due_date: "2026-12-01" }));
  const projection = projectOverdueNotificationKeys({ tasks, overdueCount: 501, sortDate: "2026-12-10", limit: 500 });
  assert.equal(projection.overdue.length, 500);
  assert.equal(projection.overdueCount, 501);
  assert.equal(projection.overdueDigestKey, "overdue:digest:2026-12-10");
  assert.equal(projection.truncated, true);
});

test("returns no digest key when nothing is overdue", () => {
  assert.deepEqual(projectOverdueNotificationKeys({ tasks: [], overdueCount: 0, sortDate: "2026-12-10", limit: 500 }), {
    overdue: [],
    overdueCount: 0,
    overdueDigestKey: null,
    truncated: false,
  });
});
