import assert from "node:assert/strict";
import test from "node:test";
import { loadGhlReferenceMapsSafe, syncGhlReference } from "../src/lib/work-os-ghl-reference-sync";
import type { GhlReferenceState, GhlReferenceStore } from "../src/lib/work-os-ghl-reference-store";
import type { GhlReferenceItem, GhlReferenceSource } from "../src/lib/work-os-ghl-reference";

const scope = { organizationId: "o", connectionId: "conn", locationId: "loc" };

function memoryStore() {
  const states = new Map<string, GhlReferenceState>();
  const records = new Map<string, Record<string, unknown>>();
  const store: GhlReferenceStore = {
    async loadState(connectionId, kind) {
      return states.get(`${connectionId}:${kind}`) ?? { state: "pending", cursor: null, scanned: 0, lastSyncedAt: null };
    },
    async saveState(connectionId, kind, state) {
      states.set(`${connectionId}:${kind}`, state);
    },
    async upsert(_scope, items: GhlReferenceItem[]) {
      for (const item of items) records.set(`${item.kind}:${item.externalId}`, item.data);
      return items.length;
    },
    async loadMap(_scope, kind) {
      const map = new Map<string, Record<string, unknown>>();
      for (const [key, value] of records) {
        if (key.startsWith(`${kind}:`)) map.set(key.slice(kind.length + 1), value);
      }
      return map;
    },
  };
  return { store, states, records };
}

function fakeSource(onPage?: (page: number) => void): GhlReferenceSource & { pages: number[] } {
  const pages: number[] = [];
  return {
    pages,
    async location() { return { location: { id: "loc", name: "Wrazy", timezone: "America/New_York" } }; },
    async pipelines() { return { pipelines: [] }; },
    async contacts({ page, limit }) {
      pages.push(page);
      onPage?.(page);
      const count = page < 4 ? limit : 50;
      return { items: Array.from({ length: count }, (_, index) => ({ id: `c-${page}-${index}` })), total: 350 };
    },
  };
}

test("contact reference sync resumes from the stored page and completes", async () => {
  const { store, states } = memoryStore();
  const source = fakeSource();
  const now = new Date("2026-12-14T12:00:00.000Z");
  const first = await syncGhlReference({ scope, now, maxPages: 3, source, store });
  assert.equal(first.contactsScanned, 300);
  assert.equal(first.contactsComplete, false);
  assert.equal(states.get("conn:contact")?.cursor, "4");
  const second = await syncGhlReference({ scope, now: new Date("2026-12-14T12:05:00.000Z"), maxPages: 3, source, store });
  assert.equal(second.contactsScanned, 50);
  assert.equal(second.contactsComplete, true);
  assert.deepEqual(source.pages, [1, 2, 3, 4]);
});

test("a fresh complete contact reference is skipped", async () => {
  const { store, states } = memoryStore();
  states.set("conn:contact", { state: "complete", cursor: null, scanned: 350, lastSyncedAt: "2026-12-14T11:00:00.000Z" });
  const source = fakeSource();
  const result = await syncGhlReference({ scope, now: new Date("2026-12-14T12:00:00.000Z"), maxPages: 3, source, store });
  assert.equal(result.contactsScanned, 0);
  assert.equal(source.pages.length, 0);
});

test("a source failure records a failed state and rethrows", async () => {
  const { store, states } = memoryStore();
  const source = fakeSource((page) => { if (page === 1) throw new Error("rate limited"); });
  await assert.rejects(() => syncGhlReference({ scope, now: new Date("2026-12-14T12:00:00.000Z"), maxPages: 1, source, store }), /rate limited/);
  assert.equal(states.get("conn:contact")?.state, "failed");
  assert.match(states.get("conn:contact")?.failureReason ?? "", /rate limited/);
});

test("reference load failure returns empty maps instead of throwing", async () => {
  const maps = await loadGhlReferenceMapsSafe(scope, async () => { throw new Error("reference unavailable"); });
  assert.deepEqual(maps, {});
});

