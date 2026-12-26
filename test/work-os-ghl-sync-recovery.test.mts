import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { GhlRequestError } from "../src/lib/work-os-ghl-client";
import { runGhlSync, type GhlSyncSource } from "../src/lib/work-os-ghl-sync";
import type { GhlRecord, GhlScope } from "../src/lib/work-os-ghl-types";

const scope: GhlScope = {
  organizationId: "00000000-0000-4000-8000-000000000001",
  connectionId: "00000000-0000-4000-8000-000000000002",
  locationId: "location-1",
};
const NOW = new Date("2026-12-26T01:00:00.000Z");

const emptyPage = { items: [], nextCursor: null, capped: false };
const emptySource: GhlSyncSource = {
  messages: async () => emptyPage,
  calendars: async () => [],
  appointments: async () => emptyPage,
  contacts: async () => emptyPage,
  notes: async () => [],
  tasks: async () => [],
  opportunities: async () => emptyPage,
};

async function withDatabase(run: (db: PGlite) => Promise<void>) {
  const db = new PGlite();
  const previous = globalThis.__workOsPgPool;
  try {
    const migration = await readFile(new URL("../supabase/migrations/0073_work_os_ghl_evidence.sql", import.meta.url), "utf8");
    const syncState = migration.match(/create table if not exists work_ghl_sync_state \([\s\S]*?\n\);/)![0];
    await db.exec(`
      create table work_organizations (id uuid primary key);
      create table work_provider_connections (id uuid primary key);
      create table work_source_accounts (organization_id uuid, provider text, external_account_id text, person_id uuid, verified boolean, metadata jsonb);
      create table work_evidence_events (organization_id uuid, provider text, occurred_at timestamptz, metadata jsonb);
      ${syncState}
      insert into work_organizations values ('${scope.organizationId}');
      insert into work_provider_connections values ('${scope.connectionId}');
    `);
    globalThis.__workOsPgPool = db as unknown as typeof globalThis.__workOsPgPool;
    await run(db);
  } finally {
    globalThis.__workOsPgPool = previous;
    await db.close();
  }
}

async function sync(source: Partial<GhlSyncSource>, now = NOW) {
  const saved: GhlRecord[] = [];
  await runGhlSync({
    scope,
    now,
    maxPages: 50,
    deadlineMs: 30_000,
    source: { ...emptySource, ...source },
    references: {},
    persist: async (_scope, records) => {
      saved.push(...records);
      return { written: records.length, rejectedStaleMapping: false };
    },
  });
  return saved;
}

test("a page the provider rejects drops its saved position so the next run starts over", async () => {
  await withDatabase(async (db) => {
    await db.query(
      `insert into work_ghl_sync_state (organization_id, connection_id, kind, partition_key, state, range_from, range_through, cursor_value)
       values ($1,$2,'opportunity','opportunities','pending','2026-11-26','2026-12-25','1:dead')`,
      [scope.organizationId, scope.connectionId],
    );
    const cursors: Array<string | null> = [];
    const source: Partial<GhlSyncSource> = {
      async opportunities({ cursor }) {
        cursors.push(cursor);
        if (cursor) throw new GhlRequestError("GHL read failed (status 400)", 400);
        return emptyPage;
      },
    };
    await sync(source);
    const state = async () => (await db.query<{ state: string; cursor_value: string | null }>(
      "select state, cursor_value from work_ghl_sync_state where partition_key = 'opportunities'",
    )).rows[0]!;
    assert.deepEqual(await state(), { state: "failed", cursor_value: null });
    await sync(source, new Date(NOW.getTime() + 300_000));
    assert.deepEqual(cursors, ["1:dead", null]);
    assert.equal((await state()).state, "complete");
  });
});

test("each run reads new notes for recently contacted people, and only inside the window", async () => {
  await withDatabase(async (db) => {
    const event = (contactId: string, occurredAt: string) => db.query(
      "insert into work_evidence_events values ($1,'ghl',$2,$3)",
      [scope.organizationId, occurredAt, JSON.stringify({ ghl: { kind: "call", contactId, connectionId: scope.connectionId } })],
    );
    for (let index = 0; index < 30; index += 1) await event(`contact-${String(index).padStart(2, "0")}`, "2026-12-25T20:00:00.000Z");
    await event("contact-old", "2026-12-20T20:00:00.000Z");
    const asked: string[] = [];
    const source: Partial<GhlSyncSource> = {
      async notes(contactId) {
        asked.push(contactId);
        return contactId === "contact-00" ? [
          { id: "note-new", userId: "u-1", dateAdded: "2026-12-25T20:05:00.000Z" },
          { id: "note-old", userId: "u-1", dateAdded: "2026-08-01T20:05:00.000Z" },
        ] : [];
      },
    };
    const saved = await sync(source);
    assert.deepEqual(saved.map((record) => record.objectId), ["note-new"]);
    assert.equal(asked.length, 25, "one run stays bounded");
    await sync(source, new Date(NOW.getTime() + 300_000));
    assert.equal(new Set(asked).size, 30, "the next run carries on with the rest");
    assert.equal(asked.includes("contact-old"), false);
  });
});
