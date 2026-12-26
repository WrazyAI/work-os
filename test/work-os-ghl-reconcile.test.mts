import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { reconcileGhlAttribution } from "../src/lib/work-os-ghl-store";

const ORG = "00000000-0000-4000-8000-000000000001";
const PERSON = "00000000-0000-4000-8000-0000000000aa";
const scope = { organizationId: ORG, connectionId: "00000000-0000-4000-8000-000000000002", locationId: "location-1" };

test("re-checking stored calls credits answered ones, and a dry run writes nothing", async () => {
  const db = new PGlite();
  const previous = globalThis.__workOsPgPool;
  try {
    await db.exec(`
      create table work_organizations (id uuid primary key, legacy_owner_id text, created_by text);
      create table work_source_accounts (organization_id uuid, provider text, external_account_id text, person_id uuid, verified boolean, metadata jsonb);
      create table work_evidence_events (id uuid primary key default gen_random_uuid(), organization_id uuid, provider text, person_id uuid,
        attribution_method text, attribution_confidence numeric, occurred_at timestamptz, title text, summary text, artifact_url text,
        correction_status text default 'original', metadata jsonb, updated_at timestamptz);
      create table work_evidence (user_id text, organization_id uuid, person_id uuid, evidence_event_id uuid unique, evidence_date date,
        source text, title text, summary text, url text, metrics jsonb, raw jsonb, updated_at timestamptz);
      insert into work_organizations values ('${ORG}', 'owner', null);
      insert into work_source_accounts values ('${ORG}', 'ghl', 'u-1', '${PERSON}', true, '{}');
    `);
    for (const status of ["completed", "no-answer", "voicemail"]) {
      await db.query(
        "insert into work_evidence_events (organization_id, provider, occurred_at, title, summary, metadata) values ($1,'ghl','2026-10-28T15:00:00Z','Call inbound','',$2)",
        [ORG, JSON.stringify({ actor: { id: "u-1" }, ghl: { kind: "call", action: "received", status, actorId: "u-1", relation: "unknown", performedEligible: false, basis: "old", occurredAt: "2026-10-28T15:00:00Z" } })],
      );
    }
    globalThis.__workOsPgPool = db as unknown as typeof globalThis.__workOsPgPool;
    const credited = async () => (await db.query<{ status: string; basis: string }>(
      "select metadata->'ghl'->>'status' status, metadata->'ghl'->>'basis' basis from work_evidence_events where person_id is not null",
    )).rows;

    const changes: string[] = [];
    assert.deepEqual(await reconcileGhlAttribution(scope, "u-1", { dryRun: true, onChange: (change) => changes.push(`${change.status}:${change.to}`) }), { attributed: 1, retracted: 0 });
    assert.deepEqual(changes, ["completed:performed"]);
    assert.deepEqual(await credited(), []);
    assert.equal((await db.query("select 1 from work_evidence")).rows.length, 0);

    assert.deepEqual(await reconcileGhlAttribution(scope, "u-1"), { attributed: 1, retracted: 0 });
    assert.deepEqual((await credited()).map((row) => row.status), ["completed"]);
    assert.match((await credited())[0]!.basis, /answered call/);
    assert.equal((await db.query("select 1 from work_evidence where person_id = $1", [PERSON])).rows.length, 1);

    assert.deepEqual(await reconcileGhlAttribution(scope, "u-1"), { attributed: 0, retracted: 0 }, "a second run changes nothing");
  } finally {
    globalThis.__workOsPgPool = previous;
    await db.close();
  }
});
