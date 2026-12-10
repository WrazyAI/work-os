import assert from "node:assert/strict";
import { test } from "node:test";
import {
  eodNotificationKey,
  isNotificationItemKey,
  memoryNotificationKey,
  overdueDigestNotificationKey,
  overdueNotificationKey,
  recapNotificationKey,
  unreadNotificationKeys,
} from "../src/modules/work-os/engagement";

test("bell keys are stable and namespaced", () => {
  assert.equal(memoryNotificationKey("fact-1"), "memory:fact-1");
  assert.equal(recapNotificationKey("interval-1", 4), "recap:interval-1:4");
  assert.equal(recapNotificationKey("interval-1", null), "recap:interval-1:0");
  assert.equal(overdueNotificationKey("task-1", "2026-12-04"), "overdue:task-1:2026-12-04");
  assert.equal(eodNotificationKey("2026-12-04", "draft_unsubmitted"), "eod:2026-12-04:draft_unsubmitted");
  assert.equal(isNotificationItemKey("recap:interval-1:4"), true);
  assert.equal(isNotificationItemKey("not a key"), false);
  assert.equal(isNotificationItemKey("eod:2026-12-04:no_draft"), true);
});

test("overdue digest keys rotate by local day", () => {
  assert.equal(overdueDigestNotificationKey("2026-12-10"), "overdue:digest:2026-12-10");
  assert.equal(isNotificationItemKey("overdue:digest:2026-12-10"), true);
});

test("unread keys preserve current order and ignore unknown reads", () => {
  assert.deepEqual(unreadNotificationKeys(["a", "b", "c"], new Set(["b", "z"])), ["a", "c"]);
  assert.deepEqual(unreadNotificationKeys([], new Set(["b"])), []);
  assert.deepEqual(unreadNotificationKeys(["a"], new Set()), ["a"]);
});
