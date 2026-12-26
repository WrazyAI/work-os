import assert from "node:assert/strict";
import test from "node:test";
import { createGhlSyncSource, type GhlPage } from "../src/lib/work-os-ghl-sync";
import { GhlRequestError, type GhlClient } from "../src/lib/work-os-ghl-client";
import type { GhlScope } from "../src/lib/work-os-ghl-types";

const scope: GhlScope = {
  organizationId: "org-1",
  connectionId: "connection-1",
  locationId: "location-1",
};

type ReadInput = Parameters<GhlClient["read"]>[0];

const FROM = "2026-10-21T04:00:00.000Z";
const THROUGH = "2026-11-20T15:00:00.000Z";

/** Behaves like the live export: newest first when asked, bounded by
 * startDate/endDate, and a provider cursor that is dead by the next run. */
function exportClient(messages: Array<{ id: string; dateAdded: string }>, reads: ReadInput[]): GhlClient {
  return {
    async read(input) {
      reads.push(input);
      const query = input.query ?? {};
      if (query.cursor) throw new GhlRequestError("GHL read failed (status 400)", 400);
      const matching = messages
        .filter((item) => item.dateAdded >= String(query.startDate) && item.dateAdded <= String(query.endDate))
        .sort((left, right) => right.dateAdded.localeCompare(left.dateAdded));
      const items = matching.slice(0, Number(query.limit));
      return { messages: items, nextCursor: matching.length > items.length ? "expires-in-two-minutes" : null, total: matching.length };
    },
  };
}

async function readAll(load: (cursor: string | null) => Promise<GhlPage>, maxPages = 20) {
  const ids = new Set<string>();
  let cursor: string | null = null;
  for (let page = 1; page <= maxPages; page += 1) {
    const result = await load(cursor);
    for (const item of result.items) ids.add((item as { id: string }).id);
    if (!result.nextCursor) return { ids, pages: page };
    cursor = result.nextCursor;
  }
  throw new Error("paging never finished");
}

test("GHL message export reads every page although provider cursors expire between runs", async () => {
  const start = Date.parse("2026-11-01T00:00:00.000Z");
  const messages = Array.from({ length: 1387 }, (_, index) => ({
    id: `call-${index}`,
    // Pairs share an instant, so a page boundary can fall inside a tie.
    dateAdded: new Date(start + Math.floor(index / 2) * 60_000).toISOString(),
  }));
  const reads: ReadInput[] = [];
  const source = createGhlSyncSource(scope, exportClient(messages, reads));
  const { ids, pages } = await readAll((cursor) => source.messages({ channel: "Call", from: FROM, through: THROUGH, cursor, limit: 500 }));
  assert.equal(ids.size, 1387);
  assert.equal(pages, 3);
  assert.ok(reads.every((read) => !read.query?.cursor && !("lastMessageId" in (read.query ?? {}))));
});

test("a stored provider cursor from before the change restarts the window instead of failing forever", async () => {
  const reads: ReadInput[] = [];
  const source = createGhlSyncSource(scope, exportClient([{ id: "call-1", dateAdded: "2026-11-01T00:00:00.000Z" }], reads));
  const page = await source.messages({ channel: "Call", from: FROM, through: THROUGH, cursor: "157d0f27-13ee-4151-b4b8-d77866ce2028", limit: 1000 });
  assert.equal(page.items.length, 1);
  assert.equal(reads[0]!.query?.endDate, THROUGH);
});

test("more messages at one instant than a page holds are all read, then older ones", async () => {
  const instant = "2026-11-10T00:00:00.000Z";
  const messages = [
    ...Array.from({ length: 25 }, (_, index) => ({ id: `burst-${index}`, dateAdded: instant })),
    ...Array.from({ length: 12 }, (_, index) => ({ id: `older-${index}`, dateAdded: new Date(Date.parse(instant) - (index + 1) * 60_000).toISOString() })),
  ];
  let run = 0;
  // A provider cursor works within the run that received it and is dead after.
  const client: GhlClient = {
    async read(input) {
      const query = input.query ?? {};
      const [issuedIn, offset] = String(query.cursor ?? `${run}:0`).split(":").map(Number);
      if (issuedIn !== run) throw new GhlRequestError("GHL read failed (status 400)", 400);
      const matching = messages.filter((item) => item.dateAdded <= String(query.endDate));
      const items = matching.slice(offset, offset! + Number(query.limit));
      const end = offset! + items.length;
      return { messages: items, nextCursor: end < matching.length ? `${run}:${end}` : null };
    },
  };
  const source = createGhlSyncSource(scope, client);
  const { ids } = await readAll((cursor) => {
    run += 1;
    return source.messages({ channel: "SMS", from: FROM, through: THROUGH, cursor, limit: 10 });
  });
  assert.equal(ids.size, 37);
});

/** Live search ignores `startAfterId` on its own and serves page one again. */
function opportunityClient(total: number): GhlClient {
  const rows = Array.from({ length: total }, (_, index) => ({ id: `opp-${index}`, at: 2_000_000 - index }));
  return {
    async read(input) {
      const query = input.query ?? {};
      const after = query.startAfterId && query.startAfter
        ? rows.findIndex((row) => row.id === query.startAfterId && row.at === Number(query.startAfter)) + 1
        : 0;
      const items = rows.slice(after, after + Number(query.limit));
      const last = items.at(-1);
      return { opportunities: items, meta: { total, startAfterId: last?.id, startAfter: last?.at } };
    },
  };
}

test("GHL opportunity search advances past the first page and finishes", async () => {
  const source = createGhlSyncSource(scope, opportunityClient(250));
  const { ids, pages } = await readAll((cursor) => source.opportunities({ from: FROM, through: THROUGH, cursor, limit: 100 }));
  assert.equal(ids.size, 250);
  assert.equal(pages, 3);
});

test("an opportunity cursor stored before the change restarts from the first page", async () => {
  const source = createGhlSyncSource(scope, opportunityClient(5));
  const page = await source.opportunities({ from: FROM, through: THROUGH, cursor: "XEwEtaNgn66MATIFT1xG", limit: 100 });
  assert.equal(page.items.length, 5);
  assert.equal(page.nextCursor, null);
});

test("contact notes and tasks are read from the keys the provider returns", async () => {
  const client: GhlClient = {
    async read({ path }) {
      return path.endsWith("/notes") ? { notes: [{ id: "note-1" }], traceId: "t" } : { tasks: [{ id: "task-1" }], traceId: "t" };
    },
  };
  const source = createGhlSyncSource(scope, client);
  assert.deepEqual(await source.notes("contact-1"), [{ id: "note-1" }]);
  assert.deepEqual(await source.tasks("contact-1"), [{ id: "task-1" }]);
});
