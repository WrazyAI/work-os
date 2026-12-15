import assert from "node:assert/strict";
import test from "node:test";
import { normalizeGhlUserOptions, summarizeGhlActors } from "../src/lib/work-os-ghl-identity";

test("summarizeGhlActors lists unmapped human actors and ignores null actor ids", () => {
  const actors = summarizeGhlActors([
    { actor_id: "u-1", events: 12, last_seen: "2026-12-13T10:00:00.000Z", relation: "unknown", titles: ["Call outbound"] },
    { actor_id: "u-2", events: 3, last_seen: "2026-12-12T10:00:00.000Z", relation: "unknown", titles: ["Email sent"] },
    { actor_id: null, events: 99, last_seen: "2026-12-13T10:00:00.000Z", relation: "automation", titles: ["Workflow"] },
    { actor_id: "u-3", events: 4, last_seen: "2026-12-11T10:00:00.000Z", relation: "automation", titles: ["Workflow"] },
  ], [
    { external_account_id: "u-2", person_id: "p-2", verified: true },
  ]);
  const ids = actors.map((actor) => actor.actorId);
  assert.deepEqual(ids, ["u-1"]);
  assert.equal(actors[0]!.mappedPersonId, null);
});

test("summarizeGhlActors drops verified mapped actors and keeps unverified ones", () => {
  const rows = [
    { actor_id: "u-1", events: 1, last_seen: "2026-12-13T10:00:00.000Z", relation: "unknown", titles: [] },
    { actor_id: "u-2", events: 1, last_seen: "2026-12-13T10:00:00.000Z", relation: "unknown", titles: [] },
  ];
  const actors = summarizeGhlActors(rows, [
    { external_account_id: "u-1", person_id: "p-1", verified: true },
    { external_account_id: "u-2", person_id: "p-2", verified: false },
  ]);
  assert.deepEqual(actors.map((actor) => actor.actorId), ["u-2"]);
  assert.equal(actors[0]!.mappedPersonId, "p-2");
  assert.equal(actors[0]!.mappedVerified, false);
});

test("normalizeGhlUserOptions extracts id, name, email, phone", () => {
  const users = normalizeGhlUserOptions({ users: [{ id: "u-1", name: "Ada Okafor", email: "ada@example.com", phone: "+1555" }] });
  assert.deepEqual(users, [{ id: "u-1", name: "Ada Okafor", email: "ada@example.com", phone: "+1555" }]);
});
