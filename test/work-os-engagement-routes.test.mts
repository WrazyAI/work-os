import assert from "node:assert/strict";
import { test } from "node:test";
import {
  normalizeEngagementEvents,
  normalizeNotificationReadKeys,
  normalizePresenceInput,
  notificationReadWindowDays,
} from "../src/lib/work-os-engagement";

const event = {
  eventType: "prompt.fired",
  occurredAt: "2026-12-04T17:50:00.000Z",
  idempotencyKey: "event-1",
  surface: "desktop_toast",
  promptKey: "eod:2026-12-04",
  subjectKind: "eod",
  metadata: { permission: "granted" },
};

test("an engagement batch accepts bounded, typed events", () => {
  const events = normalizeEngagementEvents({ events: [event] });
  assert.equal(events.length, 1);
  assert.equal(events[0]?.eventType, "prompt.fired");
  assert.equal(events[0]?.surface, "desktop_toast");
  assert.equal(events[0]?.promptKey, "eod:2026-12-04");
});

test("an engagement batch rejects unknown event types, missing keys, oversized metadata, and overflow", () => {
  assert.throws(() => normalizeEngagementEvents({ events: [{ ...event, eventType: "prompt.teleported" }] }), /event type/i);
  assert.throws(() => normalizeEngagementEvents({ events: [{ ...event, idempotencyKey: "" }] }), /idempotency/i);
  assert.throws(() => normalizeEngagementEvents({ events: [{ ...event, idempotencyKey: "bad key" }] }), /idempotency/i);
  assert.throws(() => normalizeEngagementEvents({ events: [{ ...event, occurredAt: "not-a-time" }] }), /occurred/i);
  assert.throws(() => normalizeEngagementEvents({ events: [{ ...event, metadata: { text: "x".repeat(5000) } }] }), /metadata/i);
  assert.throws(() => normalizeEngagementEvents({ events: Array.from({ length: 51 }, (_, index) => ({ ...event, idempotencyKey: `event-${index}` })) }), /50/);
});

test("read keys are namespaced and bounded", () => {
  assert.deepEqual(normalizeNotificationReadKeys(["memory:fact-1", "eod:2026-12-04:no_draft"]), ["memory:fact-1", "eod:2026-12-04:no_draft"]);
  assert.throws(() => normalizeNotificationReadKeys(["not a key"]), /key/i);
  assert.throws(() => normalizeNotificationReadKeys([`memory:${"x".repeat(300)}`]), /key/i);
  assert.throws(() => normalizeNotificationReadKeys(Array.from({ length: 2_001 }, (_, index) => `memory:${index}`)), /2000/);
});

test("read state is current, so an absent window never expires it", () => {
  assert.equal(notificationReadWindowDays(undefined), null);
  assert.equal(notificationReadWindowDays(""), null);
  assert.equal(notificationReadWindowDays("not-a-number"), null);
  assert.equal(notificationReadWindowDays("0"), 1);
  assert.equal(notificationReadWindowDays("3650"), 3650);
  assert.equal(notificationReadWindowDays("99999"), 3650);
});

test("presence input has a bounded state and a device", () => {
  const open = normalizePresenceInput({ state: "open", deviceId: "device-1" });
  assert.equal(open.state, "open");
  assert.equal(open.deviceId, "device-1");
  assert.equal(typeof open.occurredAt, "string");
  const close = normalizePresenceInput({ state: "close", deviceId: "device-1", closeReason: "user_hidden" });
  assert.equal(close.closeReason, "user_hidden");
  assert.throws(() => normalizePresenceInput({ state: "visible", deviceId: "device-1" }), /state/i);
  assert.throws(() => normalizePresenceInput({ state: "open" }), /device/i);
  assert.throws(() => normalizePresenceInput({ state: "close", deviceId: "device-1", closeReason: "lost" }), /close reason/i);
});
