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

test("unmapped outbound messages and answered calls are eligible for later mapping; other inbound is not", () => {
  const eligible = (kind: "call" | "sms", payload: Record<string, unknown>) =>
    normalizeGhlRecord(kind, { ...base, ...payload }, context).map((record) => [record.relation, record.performedEligible])[0];
  assert.deepEqual(eligible("call", { direction: "outbound" }), ["unknown", true]);
  assert.deepEqual(eligible("call", { direction: "inbound" }), ["unknown", true]);
  assert.deepEqual(eligible("call", { direction: "inbound", status: "no-answer" }), ["unknown", false]);
  assert.deepEqual(eligible("sms", { direction: "inbound" }), ["unknown", false]);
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
  assert.equal(decide({ ...call, relation: "unknown", action: "received", status: "voicemail" }).personId, null, "a call nobody answered is not credited");
  assert.equal(decide({ ...call, relation: "unknown", source: "api" }).personId, null);
  assert.equal(decide({ ...call, relation: "unknown", source: "workflow" }).personId, null);
  assert.equal(decide({ ...call, relation: "unknown", performedEligible: false }).personId, null, "a stored flag wins");
});

test("answered inbound calls stored under the old rule are credited when re-checked", () => {
  const identity = { externalId: "u-1", personId: "p-1", verified: true, shared: false, revision: "1" };
  const decide = (ghl: Record<string, unknown>, who = identity) => ghlReconcileRelation({ previous: "unknown", performedEligible: ghlStoredEligibility(ghl), identity: who });
  const call = { kind: "call", action: "received", status: "completed", source: null, actorId: "u-1", relation: "unknown" };
  assert.equal(decide(call).personId, "p-1");
  assert.equal(decide({ ...call, performedEligible: false }).personId, "p-1", "the flag was written under the old rule");
  assert.equal(decide({ ...call, actorId: null }).personId, null, "no user, no credit");
  assert.equal(decide({ ...call, kind: "sms" }).personId, null);
  assert.equal(decide(call, { ...identity, shared: true }).relation, "shared_account");
});

test("an answered inbound call is the routed person's work; an unanswered one only names them", () => {
  const verified = { ...context, identities: [{ externalId: "u-1", personId: "p-1", verified: true, shared: false, revision: "1" }] };
  const inbound = (payload: Record<string, unknown>, where = verified) => normalizeGhlRecord("call", { ...base, direction: "inbound", ...payload }, where)[0]!;
  assert.equal(inbound({}).relation, "performed");
  assert.deepEqual(inbound({}).assigneeIds, ["u-1"]);
  for (const status of ["no-answer", "voicemail", "busy", "failed", "ringing", undefined]) {
    const missed = inbound({ status });
    assert.equal(missed.relation, "unknown", String(status));
    assert.equal(missed.performedEligible, false, String(status));
    assert.deepEqual(missed.assigneeIds, ["u-1"], String(status));
  }
  assert.equal(inbound({ userId: undefined }).relation, "unknown", "no user, no credit");
  assert.equal(inbound({ source: "workflow" }).relation, "automation");
  assert.equal(inbound({ source: "api" }).relation, "unknown");
  assert.equal(inbound({}, { ...verified, identities: [{ ...verified.identities[0]!, shared: true }] }).relation, "shared_account");
  const [text] = normalizeGhlRecord("sms", { ...base, direction: "inbound" }, verified);
  assert.equal(text!.relation, "unknown", "a received text is not the owner's action");
  const [ownerless] = normalizeGhlRecord("sms", { ...base, userId: undefined, direction: "inbound" }, verified);
  assert.deepEqual(ownerless!.assigneeIds, [], "a text with no user has no owner to name");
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
