import assert from "node:assert/strict";
import test from "node:test";
import { normalizeGhlRecord } from "../src/lib/work-os-ghl-normalize";
import { ghlReconcileRelation, ghlStoredEligibility } from "../src/lib/work-os-ghl-store";
import { ghlEvidenceRow } from "../src/lib/work-os-ghl-evidence-view";

const context = {
  scope: { organizationId: "o", connectionId: "conn", locationId: "loc" },
  identities: [],
  observedAt: "2026-12-14T12:00:00.000Z",
};
const base = { id: "m-1", userId: "u-1", status: "completed", dateAdded: "2026-12-13T10:00:00.000Z" };

test("unmapped outbound message is eligible for later mapping; inbound is not", () => {
  const [out] = normalizeGhlRecord("call", { ...base, direction: "outbound" }, context);
  const [inbound] = normalizeGhlRecord("call", { ...base, id: "m-2", direction: "inbound" }, context);
  assert.equal(out!.relation, "unknown");
  assert.equal(out!.performedEligible, true);
  assert.equal(inbound!.performedEligible, false);
});

test("api-sourced outbound message is not performed-eligible", () => {
  const [api] = normalizeGhlRecord("sms", { ...base, direction: "outbound", source: "api" }, context);
  assert.equal(api!.relation, "unknown");
  assert.equal(api!.performedEligible, false);
});

test("unmapped manual note is performed-eligible", () => {
  const [note] = normalizeGhlRecord("note", { id: "n-1", userId: "u-1", dateAdded: "2026-12-13T10:00:00.000Z" }, context);
  assert.equal(note!.performedEligible, true);
});

test("reconcile upgrades only eligible unknown records", () => {
  const identity = { externalId: "u-1", personId: "p-1", verified: true, shared: false, revision: "1" };
  assert.deepEqual(ghlReconcileRelation({ previous: "unknown", performedEligible: true, identity }), { relation: "performed", personId: "p-1" });
  assert.deepEqual(ghlReconcileRelation({ previous: "unknown", performedEligible: false, identity }), { relation: "unknown", personId: null });
  assert.deepEqual(ghlReconcileRelation({ previous: "automation", performedEligible: true, identity }), { relation: "automation", personId: null });
  assert.deepEqual(ghlReconcileRelation({ previous: "assigned_only", performedEligible: true, identity }), { relation: "assigned_only", personId: null });
  assert.deepEqual(ghlReconcileRelation({ previous: "unknown", performedEligible: true, identity: null }), { relation: "unknown", personId: null });
});

test("records stored before the eligibility flag keep or gain their person when a mapping is saved", () => {
  const identity = { externalId: "u-1", personId: "p-1", verified: true, shared: false, revision: "1" };
  const decide = (ghl: Record<string, unknown>) => ghlReconcileRelation({
    previous: String(ghl.relation) as "performed" | "unknown",
    performedEligible: ghlStoredEligibility(ghl),
    identity,
  });
  const call = { kind: "call", action: "sent", source: "app", actorId: "u-1" };
  assert.equal(decide({ ...call, relation: "performed" }).personId, "p-1", "saving a mapping must not un-assign existing work");
  assert.equal(decide({ ...call, relation: "unknown" }).personId, "p-1", "earlier outbound work is picked up");
  assert.equal(decide({ ...call, relation: "unknown", action: "received" }).personId, null, "an inbound call is still not credited");
  assert.equal(decide({ ...call, relation: "unknown", source: "api" }).personId, null);
  assert.equal(decide({ ...call, relation: "unknown", source: "workflow" }).personId, null);
  assert.equal(decide({ ...call, relation: "unknown", performedEligible: false }).personId, null, "a stored flag wins");
});

test("an inbound call keeps the owner GHL names without crediting them", () => {
  const verified = { ...context, identities: [{ externalId: "u-1", personId: "p-1", verified: true, shared: false, revision: "1" }] };
  const [call] = normalizeGhlRecord("call", { ...base, direction: "inbound" }, verified);
  assert.deepEqual(call!.assigneeIds, ["u-1"]);
  assert.equal(call!.relation, "unknown");
  assert.equal(call!.performedEligible, false);
  const [text] = normalizeGhlRecord("sms", { ...base, userId: undefined, direction: "inbound" }, verified);
  assert.deepEqual(text!.assigneeIds, [], "a text with no user has no owner to name");
});

test("an inbound call stored before owners were kept still names its owner", () => {
  const people = new Map([["u-1", { id: "p-1", displayName: "Ada Okafor" }]]);
  const row = ghlEvidenceRow({
    id: "e-1", person_id: null, occurred_at: "2026-12-13T10:00:00.000Z", title: "Call inbound",
    metadata: { ghl: { relation: "unknown", kind: "call", action: "received", actorId: "u-1", assigneeIds: [] } },
  }, people.get("u-1"), people);
  assert.deepEqual(row.ghl.assigneeLabels, ["Ada Okafor"]);
  assert.equal(row.ghl.actorLabel, "Actor unknown");
  assert.equal(row.person_id, null);
});

test("call duration, appointment status and task state come from the documented fields", () => {
  const [call] = normalizeGhlRecord("call", { ...base, direction: "outbound", meta: { call: { duration: 58, status: "completed" } } }, context);
  assert.equal(call!.durationSeconds, 58);
  assert.match(call!.summary, /duration 58s/);
  const [appointment] = normalizeGhlRecord("appointment", { id: "a-1", appointmentStatus: "confirmed" }, context);
  assert.equal(appointment!.status, "confirmed");
  const [task] = normalizeGhlRecord("task", { id: "t-1", completed: true, assignedTo: "u-1" }, context);
  assert.equal(task!.status, "completed");
});

test("an AI-sent message is automation, never the employee's own work", () => {
  const verified = { ...context, identities: [{ externalId: "u-1", personId: "p-1", verified: true, shared: false, revision: "1" }] };
  const [sms] = normalizeGhlRecord("sms", { ...base, direction: "outbound", source: "ai" }, verified);
  assert.equal(sms!.relation, "automation");
});
