import assert from "node:assert/strict";
import test from "node:test";
import { normalizeGhlRecord } from "../src/lib/work-os-ghl-normalize";
import { ghlReconcileRelation } from "../src/lib/work-os-ghl-store";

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
