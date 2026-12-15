import assert from "node:assert/strict";
import test from "node:test";
import { normalizeGhlRecord } from "../src/lib/work-os-ghl-normalize";
import { ghlEvidenceRow } from "../src/lib/work-os-ghl-evidence-view";

const scope = { organizationId: "o", connectionId: "conn", locationId: "loc" };
const context = {
  scope,
  identities: [{ externalId: "u-1", personId: "p-1", verified: true, shared: false, revision: "1" }],
  observedAt: "2026-12-14T12:00:00.000Z",
  references: {
    pipelines: new Map([["p-1", { name: "Google Ads Checkup", stages: new Map([["s-2", "Green Light"]]) }]]),
    contacts: new Map([["c-1", { displayName: "Saifo Towing", assignedTo: "u-1" }]]),
  },
};

const payload = {
  id: "opp-1",
  name: "Saifo Towing",
  monetaryValue: 2500,
  pipelineId: "p-1",
  pipelineStageId: "s-2",
  assignedTo: "u-1",
  status: "open",
  source: "manual",
  contactId: "c-1",
  lastStatusChangeAt: "2026-12-13T10:00:00.000Z",
  lastStageChangeAt: "2026-12-12T10:00:00.000Z",
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-13T10:00:00.000Z",
  forecastProbability: 60,
  forecastExpectedCloseDate: "2026-12-31",
};

test("opportunity snapshot keeps value, stage, contact, and stays assigned-only", () => {
  const [record] = normalizeGhlRecord("opportunity", payload, context);
  assert.equal(record!.relation, "assigned_only");
  assert.equal(record!.actorId, null);
  assert.deepEqual(record!.assigneeIds, ["u-1"]);
  assert.match(record!.title, /Saifo Towing/);
  assert.match(record!.summary, /\$2,500/);
  assert.match(record!.summary, /Green Light/);
  assert.equal(record!.details?.stageName, "Green Light");
  assert.equal(record!.details?.contactId, "c-1");
  assert.equal(record!.details?.value, 2500);
});

test("re-observing the same state yields the same key; value or stage change yields a new key", () => {
  const [first] = normalizeGhlRecord("opportunity", payload, context);
  const [again] = normalizeGhlRecord("opportunity", payload, context);
  const [moved] = normalizeGhlRecord("opportunity", { ...payload, pipelineStageId: "s-1" }, context);
  const [repriced] = normalizeGhlRecord("opportunity", { ...payload, monetaryValue: 3000 }, context);
  assert.equal(first!.key, again!.key);
  assert.notEqual(first!.key, moved!.key);
  assert.notEqual(first!.key, repriced!.key);
});

test("missing references still produce a readable opportunity snapshot", () => {
  const [record] = normalizeGhlRecord("opportunity", { ...payload, pipelineId: "unknown", pipelineStageId: "unknown" }, { ...context, references: {} });
  assert.equal(record!.relation, "assigned_only");
  assert.match(record!.summary, /unknown/i);
});

test("evidence projection exposes opportunity details without changing attribution", () => {
  const [record] = normalizeGhlRecord("opportunity", payload, context);
  const row = ghlEvidenceRow({
    id: "e-1",
    person_id: null,
    occurred_at: "2026-12-01T10:00:00.000Z",
    title: record!.title,
    summary: record!.summary,
    evidence_class: "activity_observation",
    correction_status: "original",
    metadata: { ghl: { relation: "assigned_only", kind: "opportunity", action: record!.action, actorId: null, assigneeIds: ["u-1"], ...record!.details } },
  }, null, new Map([["u-1", { id: "p-1", displayName: "Ada Okafor" }]]));
  assert.equal((row.ghl as Record<string, unknown>).stageName, "Green Light");
  assert.equal((row.ghl as Record<string, unknown>).relation, "assigned_only");
  assert.deepEqual((row.ghl as Record<string, unknown>).assigneeLabels, ["Ada Okafor"]);
  assert.equal(row.person_id, null);
});
