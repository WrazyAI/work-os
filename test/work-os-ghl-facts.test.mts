import assert from "node:assert/strict";
import test from "node:test";
import { eodGhlFactsFromActivity } from "../src/lib/work-os-ghl-activity";
import type { GhlActivity, GhlActivityItem, GhlKind, GhlRelation } from "../src/lib/work-os-ghl-types";

function item(kind: GhlKind, action: string, relation: GhlRelation = "performed", overrides: Partial<GhlActivityItem> = {}): GhlActivityItem {
  return {
    key: `${kind}:${action}:${overrides.eventId ?? "1"}`,
    eventId: `${kind}-${action}-1`,
    kind,
    objectId: "object-1",
    action,
    actorId: "actor-1",
    assigneeIds: [],
    relation,
    occurredAt: "2026-12-09T15:00:00.000Z",
    updatedAt: null,
    observedAt: "2026-12-09T15:05:00.000Z",
    title: `${kind} ${action}`,
    summary: "",
    source: "app",
    sourceUrl: null,
    conversationId: null,
    emailId: null,
    status: null,
    durationSeconds: null,
    basis: "test",
    snapshot: false,
    personId: "person-1",
    excerpt: null,
    contentExpiresAt: null,
    contentId: null,
    ...overrides,
  };
}

const activity: GhlActivity = {
  items: [
    item("call", "sent", "performed", { eventId: "call-out-1" }),
    item("call", "sent", "performed", { eventId: "call-out-2" }),
    item("email", "sent", "performed", { eventId: "email-out-1" }),
    item("email", "sent", "performed", { eventId: "email-out-2" }),
    item("note", "created", "performed", { eventId: "note-1" }),
    item("task", "completed", "performed", { eventId: "task-1" }),
    item("appointment", "created", "performed", { eventId: "appointment-1" }),
    item("opportunity", "created", "performed", { eventId: "opportunity-1" }),
    item("call", "sent", "automation", { eventId: "call-automation" }),
    item("note", "created", "performed", { eventId: "note-snapshot", snapshot: true }),
    item("email", "received", "unknown", { eventId: "email-unknown" }),
  ],
  coverage: [],
  lastSyncedAt: null,
  capped: false,
};

test("GHL facts keep the employee's performed actions by direction", () => {
  const facts = eodGhlFactsFromActivity(activity);
  assert.equal(facts.performed.call, 2);
  assert.equal(facts.performed.email, 2);
  assert.equal(facts.performed.note, 1);
  assert.equal(facts.outboundCalls, 2);
  assert.equal(facts.emailsSent, 2);
  assert.equal(facts.totalPerformed, 8);
  assert.equal(facts.context, 3, "automation, snapshot, and unknown records stay context");
});

test("an answered inbound call counts as a call but not as an outbound one", () => {
  const facts = eodGhlFactsFromActivity({ ...activity, items: [
    ...activity.items,
    item("call", "received", "performed", { eventId: "call-in-answered" }),
    item("call", "received", "unknown", { eventId: "call-in-missed" }),
  ] });
  assert.equal(facts.performed.call, 3);
  assert.equal(facts.outboundCalls, 2);
  assert.equal(facts.context, 4, "the missed call stays context");
});
