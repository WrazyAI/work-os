# GHL Evidence Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add GHL reference context (location timezone, contacts, pipelines/stages), GHL actor mapping UX, and enriched opportunity evidence to Work OS without creating false employee attribution.

**Architecture:** A new server-only `work_ghl_reference` table holds current-state reference records; a resumable reference sync refreshes them independently from evidence sync so reference failures never block evidence. Evidence stays in `work_evidence_events` with enriched `ghl` metadata. Admin APIs expose unmapped GHL actor IDs and an on-demand `/users/search` lookup; mapping still goes through the existing verified `work_source_accounts` flow. Opportunity snapshots are normalized from v3 fields and enriched with pipeline/stage/contact/owner labels.

**Tech Stack:** Next.js 16 route handlers, TypeScript, Neon Postgres migrations, `node:test` + `tsx`, existing GHL read-only client/allowlist.

**Spec:** `docs/superpowers/specs/2026-12-14-ghl-employee-evidence-design.md`

## Global Constraints

- Read-only GHL access through `createGhlClient`; never add a write method or a non-allowlisted path.
- Never ingest `ssn`, `customFields` values, or the `Credit Card Authorization-secure` folder in this plan.
- Reference sync failure must be caught and must not stop evidence sync.
- `verified=true` on `work_source_accounts` remains an admin decision; only verified mappings produce `performed`.
- No raw provider payloads in evidence metadata; no invented actors.
- New tables are server-only: enable RLS with no policies and revoke PUBLIC privileges.
- Use native WSL Node (`export PATH=/home/zahemen/.nvm/versions/node/v22.20.0/bin:$PATH`), never Windows `node.exe`/`npm.cmd`.
- Focused test command: `node --import tsx --test test/<file>.test.mts`; typecheck: `npm run work-os:typecheck`.
- Commit at each task end; push the `codex/*` branch at least once per UTC day.

## Review Focus

1. **Contact pagination/resume** — a 21k-contact account must resume from the stored page after an interrupted run, not restart at page 1 or loop. Tested in Task 4.
2. **Timezone boundaries/DST** — local-day partition bounds must follow the location timezone, not the host or hardcoded New York. Tested in Task 5.
3. **Reference failure isolation** — a missing/failed reference read must leave evidence sync working with empty reference maps. Tested in Task 7.
4. **Unverified/duplicate actor mapping** — an unverified source account or an actor ID with no verified person must never become `performed`. Tested in Tasks 8 and 6.
5. **Opportunity observation dedupe** — re-observing the same opportunity state must produce the same evidence key; a value/stage/owner change must produce a new key. Tested in Task 6.

---

### Task 1: Reference tables migration

**Files:**
- Create: `supabase/migrations/0093_work_ghl_reference.sql`
- Modify: `test/work-os-migration.test.mjs` (append `0093` to the `migrations` array)

**Interfaces:**
- Produces: `work_ghl_reference` (`connection_id`, `kind`, `external_id`, `data`, `fingerprint`, `revision`, `observed_at`) and `work_ghl_reference_state` (`connection_id`, `kind` PK, `cursor_value`, `state`, `scanned`, `last_synced_at`, `failure_reason`).

- [ ] **Step 1: Write the additive migration**

```sql
-- Server-only GHL reference records and resumable reference-sync state.
create table if not exists work_ghl_reference (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references work_organizations(id) on delete cascade,
  connection_id uuid not null references work_provider_connections(id) on delete cascade,
  kind text not null check (kind in ('contact','location','pipeline')),
  external_id text not null,
  data jsonb not null default '{}'::jsonb,
  fingerprint text not null,
  revision bigint not null default 0,
  observed_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (connection_id, kind, external_id)
);
create index if not exists work_ghl_reference_org_kind_idx
  on work_ghl_reference (organization_id, kind);

create table if not exists work_ghl_reference_state (
  connection_id uuid not null references work_provider_connections(id) on delete cascade,
  kind text not null check (kind in ('contact','location','pipeline')),
  cursor_value text,
  state text not null default 'pending' check (state in ('pending','running','complete','failed')),
  scanned integer not null default 0,
  last_synced_at timestamptz,
  failure_reason text,
  updated_at timestamptz not null default now(),
  primary key (connection_id, kind)
);

alter table work_ghl_reference enable row level security;
alter table work_ghl_reference_state enable row level security;
revoke all on table work_ghl_reference from public;
revoke all on table work_ghl_reference_state from public;
```

- [ ] **Step 2: Register the migration in the PGlite migration test**

Add `"supabase/migrations/0093_work_ghl_reference.sql"` to the `migrations` array in `test/work-os-migration.test.mjs`.

- [ ] **Step 3: Run the migration test**

Run: `export PATH=/home/zahemen/.nvm/versions/node/v22.20.0/bin:$PATH && node --import tsx --test test/work-os-migration.test.mjs`
Expected: PASS (PGlite applies all listed migrations, including `0093`).

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/0093_work_ghl_reference.sql test/work-os-migration.test.mjs
git commit -m "feat: add GHL reference tables"
```

---

### Task 2: Reference normalization

**Files:**
- Create: `src/lib/work-os-ghl-reference.ts`
- Modify: `src/lib/work-os-ghl-types.ts`
- Test: `test/work-os-ghl-reference.test.mts`

**Interfaces:**
- Produces:
  - `type GhlReferenceKind = "contact" | "location" | "pipeline"`
  - `interface GhlReferenceItem { kind: GhlReferenceKind; externalId: string; data: Record<string, unknown>; fingerprint: string }`
  - `referenceFingerprint(data: unknown): string`
  - `normalizeGhlLocation(payload: unknown): GhlReferenceItem | null`
  - `normalizeGhlContact(payload: unknown): GhlReferenceItem | null`
  - `normalizeGhlPipelines(payload: unknown): GhlReferenceItem[]`
  - In `src/lib/work-os-ghl-types.ts`: `interface GhlNormalizeReferences { pipelines?: Map<string, { name: string; stages: Map<string, string> }>; contacts?: Map<string, { displayName: string; assignedTo: string | null }> }`

- [ ] **Step 1: Write failing tests**

Create `test/work-os-ghl-reference.test.mts`:

```ts
import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeGhlContact,
  normalizeGhlLocation,
  normalizeGhlPipelines,
  referenceFingerprint,
} from "../src/lib/work-os-ghl-reference";

test("location reference keeps timezone and name", () => {
  const item = normalizeGhlLocation({ id: "loc-1", location: { id: "loc-1", name: "Wrazy", timezone: "America/New_York" } });
  assert.equal(item?.kind, "location");
  assert.equal(item?.externalId, "loc-1");
  assert.equal(item?.data.timezone, "America/New_York");
  assert.equal(item?.data.name, "Wrazy");
});

test("contact reference keeps core fields and excludes sensitive values", () => {
  const item = normalizeGhlContact({
    id: "c-1",
    name: "Ada Okafor",
    firstName: "Ada",
    email: "ada@example.com",
    phone: "+15551234567",
    assignedTo: "u-1",
    tags: ["lead", "vip"],
    lastActivity: "2026-12-13T10:00:00.000Z",
    ssn: "123-45-6789",
    customFields: [{ id: "f-1", value: "secret" }],
  });
  assert.equal(item?.kind, "contact");
  assert.equal(item?.data.displayName, "Ada Okafor");
  assert.equal(item?.data.assignedTo, "u-1");
  assert.deepEqual(item?.data.tags, ["lead", "vip"]);
  assert.equal("ssn" in (item?.data ?? {}), false);
  assert.equal("customFields" in (item?.data ?? {}), false);
});

test("contact reference falls back to email or id when name is blank", () => {
  const item = normalizeGhlContact({ id: "c-2", firstName: "", lastName: "", email: "nobody@example.com" });
  assert.equal(item?.data.displayName, "nobody@example.com");
});

test("pipeline reference keeps stage ids, names, positions, win probabilities", () => {
  const items = normalizeGhlPipelines({
    pipelines: [{
      id: "p-1",
      name: "Google Ads Checkup",
      stages: [
        { id: "s-1", name: "Red Light", position: 1, stageWinProbability: 10 },
        { id: "s-2", name: "Green Light", position: 2, stageWinProbability: 80 },
      ],
    }],
  });
  assert.equal(items.length, 1);
  assert.equal(items[0]!.kind, "pipeline");
  assert.equal(items[0]!.data.name, "Google Ads Checkup");
  assert.equal((items[0]!.data.stages as Array<{ id: string }>)[1]!.id, "s-2");
});

test("fingerprint is stable for equal data and changes with data", () => {
  assert.equal(referenceFingerprint({ b: 1, a: 2 }), referenceFingerprint({ a: 2, b: 1 }));
  assert.notEqual(referenceFingerprint({ a: 1 }), referenceFingerprint({ a: 2 }));
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `export PATH=/home/zahemen/.nvm/versions/node/v22.20.0/bin:$PATH && node --import tsx --test test/work-os-ghl-reference.test.mts`
Expected: FAIL with module-not-found for `work-os-ghl-reference`.

- [ ] **Step 3: Implement normalization**

Create `src/lib/work-os-ghl-reference.ts` with:
- `createHash("sha256")` stable stringify (recursively sort object keys).
- `normalizeGhlLocation`: accept `{ location: {...} }` or the location object directly. `externalId = id`; data `{ id, name, timezone, address, city, state, country, postalCode, website, phone, email }`.
- `normalizeGhlContact`: `externalId = id`; data `{ id, displayName, firstName, lastName, email, phone, companyName, businessId, timezone, source, assignedTo, tags, dnd, lastActivity, dateAdded, dateUpdated, attributionSource, lastAttributionSource }`. `displayName = name || [firstName,lastName].join(" ").trim() || email || phone || id`. (`dndSettings`/`inboundDndSettings` are optional; include if present as objects.)
- `normalizeGhlPipelines`: `pipelines` array; data `{ id, name, stages: [{ id, name, position, stageWinProbability }] }`.

- [ ] **Step 4: Run test to verify it passes**

Run: `export PATH=/home/zahemen/.nvm/versions/node/v22.20.0/bin:$PATH && node --import tsx --test test/work-os-ghl-reference.test.mts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/work-os-ghl-reference.ts test/work-os-ghl-reference.test.mts
git commit -m "feat: normalize GHL reference records"
```

---

### Task 3: Reference source

**Files:**
- Modify: `src/lib/work-os-ghl-reference.ts`
- Test: `test/work-os-ghl-reference.test.mts`

**Interfaces:**
- Produces:
  - `interface GhlReferenceSource { location(): Promise<unknown>; pipelines(): Promise<unknown>; contacts(input: { page: number; limit: number }): Promise<{ items: unknown[]; total: number | null }> }`
  - `createGhlReferenceSource(scope: GhlScope, client: GhlClient): GhlReferenceSource`

- [ ] **Step 1: Write failing source test**

Append to `test/work-os-ghl-reference.test.mts`:

```ts
import { createGhlReferenceSource } from "../src/lib/work-os-ghl-reference";
import type { GhlClient } from "../src/lib/work-os-ghl-client";

test("reference source reads location, pipelines, and paged contacts", async () => {
  const calls: Parameters<GhlClient["read"]>[0][] = [];
  const client: GhlClient = {
    async read(input) {
      calls.push(input);
      if (input.path === "/locations/location-1") return { location: { id: "location-1", name: "Wrazy", timezone: "America/New_York" } };
      if (input.path === "/opportunities/pipelines") return { pipelines: [] };
      return { contacts: [{ id: `c-${input.body?.page}` }], total: 101 };
    },
  };
  const source = createGhlReferenceSource({ organizationId: "o", connectionId: "conn", locationId: "location-1" }, client);
  await source.location();
  await source.pipelines();
  const page = await source.contacts({ page: 2, limit: 100 });
  assert.equal(page.items.length, 1);
  assert.equal(page.total, 101);
  assert.equal(calls[0]!.path, "/locations/location-1");
  assert.equal(calls[1]!.path, "/opportunities/pipelines");
  assert.equal(calls[1]!.query?.locationId, "location-1");
  assert.equal(calls[2]!.method, "POST");
  assert.equal(calls[2]!.path, "/contacts/search");
  assert.equal(calls[2]!.body?.page, 2);
  assert.equal(calls[2]!.body?.pageLimit, 100);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --import tsx --test test/work-os-ghl-reference.test.mts`
Expected: FAIL with `createGhlReferenceSource` not exported.

- [ ] **Step 3: Implement the source**

- `location()`: `client.read({ path: `/locations/${encodeURIComponent(scope.locationId)}` })`.
- `pipelines()`: `client.read({ path: "/opportunities/pipelines", query: { locationId: scope.locationId } })`.
- `contacts({ page, limit })`: `client.read({ path: "/contacts/search", method: "POST", body: { locationId: scope.locationId, page, pageLimit: limit } })`; extract `contacts` array; `total` number or null.

- [ ] **Step 4: Run test to verify it passes**

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/work-os-ghl-reference.ts test/work-os-ghl-reference.test.mts
git commit -m "feat: add GHL reference source"
```

---

### Task 4: Reference store and resumable sync

**Files:**
- Create: `src/lib/work-os-ghl-reference-store.ts`
- Create: `src/lib/work-os-ghl-reference-sync.ts`
- Test: `test/work-os-ghl-reference-sync.test.mts`

**Interfaces:**
- Consumes: `GhlReferenceItem`, `GhlReferenceKind`, `normalizeGhlLocation`, `normalizeGhlContact`, `normalizeGhlPipelines`, `createGhlReferenceSource` (Tasks 2–3); `GhlNormalizeReferences` (Task 2).
- Produces:
  - `interface GhlReferenceState { state: "pending" | "running" | "complete" | "failed"; cursor: string | null; scanned: number; lastSyncedAt: string | null; failureReason?: string | null }`
  - `interface GhlReferenceStore { loadState(connectionId: string, kind: GhlReferenceKind): Promise<GhlReferenceState>; saveState(connectionId: string, kind: GhlReferenceKind, state: GhlReferenceState): Promise<void>; upsert(scope: GhlScope, items: GhlReferenceItem[], now: Date): Promise<number>; loadMap(scope: GhlScope, kind: GhlReferenceKind): Promise<Map<string, Record<string, unknown>>> }`
  - `createPostgresGhlReferenceStore(db?: { query(sql: string, values?: unknown[]): Promise<{ rows: unknown[] }> }): GhlReferenceStore`
  - `syncGhlReference(input: { scope: GhlScope; now: Date; maxPages?: number; source?: GhlReferenceSource; store?: GhlReferenceStore }): Promise<{ contactsScanned: number; contactsComplete: boolean; locationUpdated: boolean; pipelinesUpdated: boolean }>`
  - `loadGhlLocationTimezone(scope: GhlScope): Promise<string | null>`
  - `loadGhlReferenceMaps(scope: GhlScope): Promise<GhlNormalizeReferences>`
  - `loadGhlReferenceMapsSafe(scope: GhlScope, loader?: typeof loadGhlReferenceMaps): Promise<GhlNormalizeReferences>`

- [ ] **Step 1: Write failing sync tests with an in-memory store and fake source**

Create `test/work-os-ghl-reference-sync.test.mts`:

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { loadGhlReferenceMapsSafe, syncGhlReference } from "../src/lib/work-os-ghl-reference-sync";
import type { GhlReferenceState, GhlReferenceStore } from "../src/lib/work-os-ghl-reference-store";
import type { GhlReferenceItem, GhlReferenceKind } from "../src/lib/work-os-ghl-reference";
import type { GhlReferenceSource } from "../src/lib/work-os-ghl-reference";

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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --import tsx --test test/work-os-ghl-reference-sync.test.mts`
Expected: FAIL with module-not-found.

- [ ] **Step 3: Implement the Postgres store**

`src/lib/work-os-ghl-reference-store.ts`:
- `loadState`: `select ... from work_ghl_reference_state where connection_id=$1 and kind=$2`; default `{ state: "pending", cursor: null, scanned: 0, lastSyncedAt: null }`.
- `saveState`: `insert ... on conflict (connection_id, kind) do update set ...`.
- `upsert`: `insert ... on conflict (connection_id, kind, external_id) do update set data=excluded.data, fingerprint=excluded.fingerprint, revision = case when work_ghl_reference.fingerprint = excluded.fingerprint then work_ghl_reference.revision else work_ghl_reference.revision + 1 end, observed_at=excluded.observed_at, updated_at=now()`; return `items.length`.
- `loadMap`: `select external_id, data from work_ghl_reference where connection_id=$1 and kind=$2`; return Map.

- [ ] **Step 4: Implement sync**

`src/lib/work-os-ghl-reference-sync.ts`:
- Constants: contact page limit 100; contact refresh 24h; location/pipeline refresh 7d; default maxPages 5.
- Default source (when `input.source` is omitted): `createGhlReferenceSource(scope, createGhlClient({ scope, token: await loadGhlCredential(scope) }))` using the existing credential helper.
- `syncGhlReference`:
  - location: if no state or stale, fetch/normalize/upsert, save `complete` + lastSyncedAt. `locationUpdated` true.
  - pipelines: same.
  - contacts: if state complete and `now - lastSyncedAt < 24h`, skip. Otherwise page = `Number(cursor) || 1`; loop up to maxPages: source.contacts; normalize each; upsert; save state running with next cursor; stop if items.length < limit → complete + lastSyncedAt=now.
  - On error: saveState failed with `failureReason` (bounded to 200 chars), rethrow.
- `loadGhlLocationTimezone`: load map location, first value `timezone` string or null.
- `loadGhlReferenceMaps`: flatten pipelines into `Map<id, { name, stages: Map<stageId, name> }>` and contacts into `Map<id, { displayName, assignedTo }>`.
- `loadGhlReferenceMapsSafe`: try loader, catch return `{}`.

- [ ] **Step 5: Run test to verify it passes**

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/work-os-ghl-reference-store.ts src/lib/work-os-ghl-reference-sync.ts test/work-os-ghl-reference-sync.test.mts
git commit -m "feat: sync GHL reference records resumably"
```

---

### Task 5: Use the location timezone in sync partitions

**Files:**
- Modify: `src/lib/work-os-ghl-sync.ts`
- Test: `test/work-os-ghl-reference-sync.test.mts`

**Interfaces:**
- Produces: `ghlPartitionPlan(now: Date, timeZone?: string): GhlPartitionPlan[]` (default remains `"America/New_York"` for existing tests).

- [ ] **Step 1: Write failing timezone test**

Append to `test/work-os-ghl-reference-sync.test.mts`:

```ts
import { ghlPartitionPlan } from "../src/lib/work-os-ghl-sync";

test("partition boundaries use the supplied location timezone", () => {
  const now = new Date("2026-12-14T03:30:00.000Z"); // Dec 13 in LA, Dec 14 in NY
  const la = ghlPartitionPlan(now, "America/Los_Angeles");
  const ny = ghlPartitionPlan(now, "America/New_York");
  const laBackfill = la.find((plan) => plan.key === "backfill:Call")!;
  const nyBackfill = ny.find((plan) => plan.key === "backfill:Call")!;
  assert.notEqual(laBackfill.from, nyBackfill.from);
  assert.equal(new Date(laBackfill.from).toISOString().endsWith("08:00:00.000Z"), true);
  assert.equal(new Date(nyBackfill.from).toISOString().endsWith("05:00:00.000Z"), true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --import tsx --test test/work-os-ghl-reference-sync.test.mts`
Expected: FAIL because `ghlPartitionPlan` ignores the timezone argument.

- [ ] **Step 3: Implement**

- Change `ghlPartitionPlan(now: Date, timeZone = LOCATION_TIMEZONE)` and pass `timeZone` to `ghlBackfillWindow(now, timeZone)`.
- In `runGhlSync`, load the timezone once with `try { (await loadGhlLocationTimezone(scope)) ?? LOCATION_TIMEZONE } catch { LOCATION_TIMEZONE }`, then call `ghlPartitionPlan(now, timeZone)`.
- Keep `ghlBackfillDates`/`ghlBackfillWindow` signatures backward compatible.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --import tsx --test test/work-os-ghl-reference-sync.test.mts test/work-os-ghl-sync-paging.test.mts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/work-os-ghl-sync.ts test/work-os-ghl-reference-sync.test.mts
git commit -m "feat: plan GHL backfill in the location timezone"
```

---

### Task 6: Enrich opportunity evidence from v3 fields

**Files:**
- Modify: `src/lib/work-os-ghl-types.ts` (add `details?: Record<string, unknown>` to `GhlRecord`)
- Modify: `src/lib/work-os-ghl-normalize.ts`
- Modify: `src/lib/work-os-ghl-store.ts` (`eventMetadata` includes details)
- Modify: `src/lib/work-os-ghl-evidence-view.ts` (safeGhl includes opportunity details)
- Test: `test/work-os-ghl-opportunity.test.mts`

**Interfaces:**
- Consumes: `GhlNormalizeReferences` (Task 2).
- Produces:
  - `NormalizeContext.references?: GhlNormalizeReferences`
  - Opportunity `GhlRecord.details` keys: `contactId`, `pipelineId`, `stageId`, `pipelineName`, `stageName`, `value`, `lostReasonId`, `forecastProbability`, `forecastExpectedCloseDate`.

- [ ] **Step 1: Write failing tests**

Create `test/work-os-ghl-opportunity.test.mts`:

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --import tsx --test test/work-os-ghl-opportunity.test.mts`
Expected: FAIL on title/summary/details assertions (current snapshot has no details/value).

- [ ] **Step 3: Implement opportunity normalization**

- Add `details?: Record<string, unknown>` to `GhlRecord`.
- In `normalizeGhlRecord.ts`, export `GhlNormalizeReferences`; add optional `references` to `NormalizeContext`.
- Replace the opportunity branch in `snapshotKind` with `normalizeOpportunity(payload, context)`:
  - Resolve pipeline/stage/contact names from `context.references`; default `"unknown"`.
  - Owner label is not resolved here (identity labels are added at projection); use assignee IDs.
  - `occurredAt = instant(payload.createdAt ?? payload.dateAdded)`, `updatedAt = instant(payload.updatedAt ?? payload.dateUpdated)`.
  - Title: `Opportunity ${name} — ${stageName} (${status ?? "unknown"})`.
  - Summary: `Opportunity ${name} in ${pipelineName}/${stageName}; value $${Number(monetaryValue).toLocaleString("en-US")}; status ${status ?? "unknown"}; updated ${updatedAt ?? "unknown"}.` Keep under 2,000 chars.
  - `keySuffix = `${updatedAt ?? ""}:${pipelineStageId ?? ""}:${status ?? ""}:${monetaryValue ?? ""}:${assignedTo ?? ""}:${lostReasonId ?? ""}``.
  - `details` as listed in Interfaces.
  - Relation `assigned_only` when assignee(s) exist, else `unknown`; `actorId` null; `snapshot: true`.
- Keep `snapshotKind` for `"task"` unchanged.
- `eventMetadata`: put `...record.details` first inside `ghl`, then the existing fields so details cannot override core keys.
- `ghlEvidenceRow`: add to `safeGhl`: `contactId`, `pipelineId`, `stageId`, `pipelineName`, `stageName`, `value`, `lostReasonId`, `forecastProbability`, `forecastExpectedCloseDate` when present.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --import tsx --test test/work-os-ghl-opportunity.test.mts test/work-os-ghl-evidence-label.test.mts`
Expected: PASS. Existing label tests must remain green (assigned-only never names a person as actor).

- [ ] **Step 5: Commit**

```bash
git add src/lib/work-os-ghl-types.ts src/lib/work-os-ghl-normalize.ts src/lib/work-os-ghl-store.ts src/lib/work-os-ghl-evidence-view.ts test/work-os-ghl-opportunity.test.mts
git commit -m "feat: enrich GHL opportunity evidence from v3 fields"
```

---

### Task 7: Wire reference context into evidence sync

**Files:**
- Modify: `src/lib/work-os-ghl-sync.ts`
- Test: `test/work-os-ghl-reference-sync.test.mts`

**Interfaces:**
- `runGhlSync` accepts optional `references?: GhlNormalizeReferences`; if absent it calls `loadGhlReferenceMapsSafe(scope)`.
- `processPartition` passes `references` into every `normalizeGhlRecord` context.
- `syncDueGhlEvidence` calls `syncGhlReference({ scope, now, maxPages: 5 })` inside `try/catch` before `runGhlSync`.

- [ ] **Step 1: Confirm the isolation test from Task 4 exists**

Run: `node --import tsx --test test/work-os-ghl-reference-sync.test.mts`
Expected: PASS, including `reference load failure returns empty maps instead of throwing`.

- [ ] **Step 2: Implement wiring**

- Add `references?: GhlNormalizeReferences` to `processPartition` input and pass `references` in each `normalizeGhlRecord(..., { scope, identities, observedAt, references })` call.
- In `runGhlSync`, resolve `const references = input.references ?? await loadGhlReferenceMapsSafe(scope);` once before the loop; pass to `processPartition`.
- In `syncDueGhlEvidence`, after resolving `scope` and before `runGhlSync`, wrap `await syncGhlReference({ scope, now: input.now, maxPages: 5 })` in `try/catch` and ignore failure (evidence still runs). Cap the extra work inside the existing 40s budget by keeping maxPages at 5.
- Do not let a reference failure change the returned `{ processed, pending, failed }` counts.

- [ ] **Step 3: Run tests to verify they pass**

Run: `node --import tsx --test test/work-os-ghl-reference-sync.test.mts test/work-os-ghl-opportunity.test.mts test/work-os-ghl-sync-paging.test.mts`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/lib/work-os-ghl-sync.ts
git commit -m "feat: feed GHL reference context into evidence sync"
```

---

### Task 8: Unmapped GHL actor/user APIs and eligibility-aware mapping backfill

**Files:**
- Create: `src/lib/work-os-ghl-identity.ts`
- Create: `src/app/api/work-os/admin/integrations/ghl/actors/route.ts`
- Create: `src/app/api/work-os/admin/integrations/ghl/users/route.ts`
- Modify: `src/lib/work-os-ghl-types.ts` (`GhlRecord.performedEligible?: boolean`)
- Modify: `src/lib/work-os-ghl-normalize.ts` (set `performedEligible` for messages/notes)
- Modify: `src/lib/work-os-ghl-store.ts` (`eventMetadata` stores it; `reconcileGhlAttribution` uses it)
- Modify: `src/app/api/work-os/integrations/connections/route.ts` (GHL uses `reconcileGhlAttribution`)
- Test: `test/work-os-ghl-identity.test.mts`
- Test: `test/work-os-ghl-attribution.test.mts`

**Interfaces:**
- Produces:
  - `interface GhlActorSummary { actorId: string; events: number; lastSeen: string; relation: string; titles: string[]; mappedPersonId: string | null; mappedVerified: boolean }`
  - `summarizeGhlActors(rows: Array<{ actor_id: string | null; events: number; last_seen: string; relation: string; titles: string[] }>, accounts: Array<{ external_account_id: string; person_id: string | null; verified: boolean }>): GhlActorSummary[]`
  - `normalizeGhlUserOptions(payload: unknown): Array<{ id: string; name: string; email: string | null; phone: string | null }>`
  - `ghlReconcileRelation(input: { previous: GhlRelation; performedEligible: boolean; identity: GhlIdentity | null }): { relation: GhlRelation; personId: string | null }`
- Routes return `{ actors }` and `{ users }`; admin-only; no DB writes.
- Mapping backfill for GHL upgrades only `performedEligible` events; inbound/API/automation/assigned-only records stay context.

- [ ] **Step 1: Write failing tests**

Create `test/work-os-ghl-identity.test.mts`:

```ts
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
});

test("normalizeGhlUserOptions extracts id, name, email, phone", () => {
  const users = normalizeGhlUserOptions({ users: [{ id: "u-1", name: "Ada Okafor", email: "ada@example.com", phone: "+1555" }] });
  assert.deepEqual(users, [{ id: "u-1", name: "Ada Okafor", email: "ada@example.com", phone: "+1555" }]);
});
```

Create `test/work-os-ghl-attribution.test.mts`:

```ts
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --import tsx --test test/work-os-ghl-identity.test.mts test/work-os-ghl-attribution.test.mts`
Expected: FAIL with module-not-found / missing `performedEligible` / missing `ghlReconcileRelation`.

- [ ] **Step 3: Implement helpers, routes, and eligibility-aware backfill**

- `summarizeGhlActors`: filter rows where `actor_id` is non-empty and `relation !== "automation"`; find account by ID; if `verified && person_id` drop; else include with `mappedPersonId`/`mappedVerified`; sort by `events` desc, then `actorId`.
- `normalizeGhlUserOptions`: accept `{ users: [...] }` or array; return `id`, `name` (fallback `${firstName} ${lastName}` or email or id), `email`, `phone`.
- `actors/route.ts`: `requireWorkOsAccess({ roles: ["admin"] })`; load latest GHL connection (`work_provider_connections` select id, external_workspace_id, active); if none return `{ actors: [] }`; query with `getPool()`:
  ```sql
  select metadata->'ghl'->>'actorId' as actor_id,
         metadata->'ghl'->>'relation' as relation,
         count(*)::int as events,
         max(occurred_at) as last_seen,
         (array_agg(distinct title order by title))[1:3] as titles
    from work_evidence_events
   where organization_id = $1 and provider = 'ghl'
     and correction_status <> 'retracted'
     and metadata->'ghl'->>'connectionId' = $2
     and metadata->'ghl'->>'actorId' is not null
   group by 1,2
   order by last_seen desc
   limit 200
  ```
  Load `work_source_accounts` for `provider='ghl'` and org, then return `{ actors: summarizeGhlActors(rows, accounts) }`.
- `users/route.ts`: admin auth; load latest active GHL connection; resolve `scope`; `createGhlClient({ scope, token: await loadGhlCredential(scope) })`; `read({ path: "/users/search", query: { locationId: scope.locationId, limit: 100 } })`; return `{ users: normalizeGhlUserOptions(body) }`. Read-only; no persistence.
- Add cache-control `private, no-store` headers.
- `GhlRecord.performedEligible?: boolean`; `base()` in `normalizeGhlRecord` sets it. In `normalizeMessage`: `true` only when `direction === "outbound"`, `actorId` exists, and source is not `api`/automation. In `normalizeNote`: `true` when `actorId` exists and source is not automation. Other kinds default false.
- `eventMetadata` in `work-os-ghl-store.ts` stores `performedEligible: record.performedEligible === true`.
- Export `ghlReconcileRelation` from `work-os-ghl-store.ts` implementing the interface above. Replace the inline relation logic in `reconcileGhlAttribution` with it, reading `performedEligible` from `metadata.ghl`.
- In `src/app/api/work-os/integrations/connections/route.ts`, for `provider === "ghl"` call `reconcileGhlAttribution({ organizationId, connectionId: String(connection.id), locationId: externalWorkspaceId }, externalAccountId)` instead of `attributeProviderActor`; keep `attributeProviderActor` for other providers. Accumulate `attributed`; include retracted in the response only if already exposed (do not change the contract shape otherwise).

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --import tsx --test test/work-os-ghl-identity.test.mts test/work-os-ghl-attribution.test.mts test/work-os-ghl-evidence-label.test.mts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/work-os-ghl-identity.ts src/app/api/work-os/admin/integrations/ghl/actors/route.ts src/app/api/work-os/admin/integrations/ghl/users/route.ts src/lib/work-os-ghl-types.ts src/lib/work-os-ghl-normalize.ts src/lib/work-os-ghl-store.ts src/app/api/work-os/integrations/connections/route.ts test/work-os-ghl-identity.test.mts test/work-os-ghl-attribution.test.mts
git commit -m "feat: add GHL actor APIs with eligibility-aware backfill"
```

---

### Task 9: Admin Evidence mapping UX

**Files:**
- Modify: `src/modules/work-os/admin/api.ts`
- Modify: `src/modules/work-os/admin/AdminEvidence.tsx`
- Test: `test/work-os-route-contracts.test.mts` (only if it asserts the new route/strings; otherwise no assertion change)

**Interfaces:**
- `GhlIntegrationActorsResponse { actors: GhlIntegrationActor[] }`
- `GhlIntegrationUsersResponse { users: Array<{ id: string; name: string; email: string | null; phone: string | null }> }`
- `adminKeys.ghlActors()`, `adminKeys.ghlUsers()`

- [ ] **Step 1: Add API types/keys**

In `src/modules/work-os/admin/api.ts`:
```ts
export interface GhlIntegrationActor {
  actorId: string;
  events: number;
  lastSeen: string;
  relation: string;
  titles: string[];
  mappedPersonId: string | null;
  mappedVerified: boolean;
}
export interface GhlIntegrationActorsResponse { actors: GhlIntegrationActor[]; }
export interface GhlIntegrationUsersResponse {
  users: Array<{ id: string; name: string; email: string | null; phone: string | null }>;
}
```
Add `ghlActors: () => ["work-os", "admin", "ghl", "actors"] as const` and `ghlUsers: () => ["work-os", "admin", "ghl", "users"] as const` to `adminKeys`.

- [ ] **Step 2: Add queries and mapping mutation**

In `AdminEvidence.tsx`:
- `ghlConnection`: first active GHL connection in `connections.data`.
- `ghlActors = useQuery<GhlIntegrationActorsResponse>({ queryKey: adminKeys.ghlActors(), queryFn: () => adminFetch("/api/work-os/admin/integrations/ghl/actors"), enabled: !!ghlConnection, staleTime: 30_000 })`.
- `const [ghlUsersEnabled, setGhlUsersEnabled] = useState(false);` and `ghlUsers = useQuery<GhlIntegrationUsersResponse>({ queryKey: adminKeys.ghlUsers(), queryFn: () => adminFetch("/api/work-os/admin/integrations/ghl/users"), enabled: ghlUsersEnabled, staleTime: 300_000 })`.
- Generalize `mapActor.mutationFn` to accept `{ provider: "github" | "ghl"; workspace: string; actorId: string; personId: string; metadata?: Record<string, unknown> }`; keep GitHub behavior unchanged and add a GHL call with `provider: "ghl"`, `external_workspace_id: ghlConnection.external_workspace_id`, `accounts: [{ external_account_id: actorId, person_id, verified: true, metadata: { login: actorId, locationId: String(ghlConnection.external_workspace_id) } }]`.
- Render a new section (after the GitHub unmapped section) headed **“Unmapped GHL accounts”**, using the same row pattern:
  - Show actor ID; if `ghlUsers.data` has a user with that id, show `name · email`.
  - Show events/last seen/titles.
  - A “Load GHL names” button sets `ghlUsersEnabled(true)` (disabled while loading).
  - Person select + “Map & backfill” button; disabled until a person is chosen; on success show receipt and invalidate `adminKeys.ghlActors()`.
  - If no unmapped actors, render nothing (or a short “No unmapped GHL accounts.” line).
- Keep the section admin-only (the page already is admin).

- [ ] **Step 3: Run typecheck and focused tests**

Run: `export PATH=/home/zahemen/.nvm/versions/node/v22.20.0/bin:$PATH && npm run work-os:typecheck`
Expected: PASS.
Run: `node --import tsx --test test/work-os-route-contracts.test.mts test/work-os-ghl-identity.test.mts`
Expected: PASS (update route-contract assertions only if they enumerate admin routes).

- [ ] **Step 4: Rendered check**

Start the dev server if needed and open `/work-os/admin/evidence` with the GHL connection active. Verify:
- Desktop (≥1280) and narrow (≤390) layouts render the “Unmapped GHL accounts” section without overflow.
- Loading state while actors/users load, empty state when none, error notice if the route fails, keyboard focus on the select/button, and no layout shift.
- Mapping a test actor updates the section and shows the backfill receipt.
Capture screenshots (kept out of the repo).

- [ ] **Step 5: Commit**

```bash
git add src/modules/work-os/admin/api.ts src/modules/work-os/admin/AdminEvidence.tsx test/work-os-route-contracts.test.mts
git commit -m "feat: map unmapped GHL actors in admin evidence"
```

---

### Task 10: Verification and handoff

- [ ] **Step 1: Run focused GHL tests**

Run:
```bash
export PATH=/home/zahemen/.nvm/versions/node/v22.20.0/bin:$PATH
node --import tsx --test test/work-os-ghl-reference.test.mts test/work-os-ghl-reference-sync.test.mts test/work-os-ghl-opportunity.test.mts test/work-os-ghl-identity.test.mts test/work-os-ghl-attribution.test.mts test/work-os-ghl-evidence-label.test.mts test/work-os-ghl-sync-paging.test.mts test/work-os-ghl-facts.test.mts test/work-os-ghl-evidence-sources.test.mts test/work-os-migration.test.mjs
```
Expected: all PASS.

- [ ] **Step 2: Lint changed files**

Run: `npx eslint src/lib/work-os-ghl-reference.ts src/lib/work-os-ghl-reference-store.ts src/lib/work-os-ghl-reference-sync.ts src/lib/work-os-ghl-identity.ts src/lib/work-os-ghl-normalize.ts src/lib/work-os-ghl-sync.ts src/lib/work-os-ghl-store.ts src/lib/work-os-ghl-evidence-view.ts src/lib/work-os-ghl-types.ts src/app/api/work-os/admin/integrations/ghl/actors/route.ts src/app/api/work-os/admin/integrations/ghl/users/route.ts src/app/api/work-os/integrations/connections/route.ts src/modules/work-os/admin/api.ts src/modules/work-os/admin/AdminEvidence.tsx`
Expected: PASS.

- [ ] **Step 3: Typecheck**

Run: `npm run work-os:typecheck`
Expected: PASS.

- [ ] **Step 4: Typecheck + focused route contract + full gate before merge**

Run:
```bash
node --import tsx --test test/work-os-route-contracts.test.mts
npm run work-os:test
```
Expected: PASS (full suite ~13 minutes; 11 PG tests skip unless configured).

- [ ] **Step 5: Commit and push the task branch**

```bash
git status --short
git push -u origin codex/ghl-evidence-v2
```
Expected: clean status, branch pushed.

---

## Self-recording ledger checkpoint

Update the ledger subtasks after each task:
- `25d71156-50f3-47a4-a705-bcb4ebf9b67b` — Phase 0.
- Mark complete only after Task 10 passes.
