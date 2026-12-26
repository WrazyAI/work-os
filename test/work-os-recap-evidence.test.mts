import assert from "node:assert/strict";
import { test } from "node:test";
import { markRecordedEvidence, recapEvidence, type RecapEvidenceDeps } from "../src/lib/work-os-recap-evidence.ts";
import type { WorkOsAccess } from "../src/lib/work-os-api.ts";

const RECAP = "4d2a6c1e-7b3f-4a52-9c1d-8e5f0a6b7c21";
const access = (flags: Record<string, boolean> = { github_evidence: true, ghl_evidence: true }) =>
  ({ organizationId: "org-1", personId: "person-1", featureFlags: flags }) as unknown as WorkOsAccess;

const github = (eventId: string, description: string, url: string | null, at: string) =>
  ({ kind: "push", relation: "performed", description, url, at, repository: "app", actor: "dev", eventId });
const ghl = (eventId: string, title: string, occurredAt: string, more: Record<string, unknown> = {}) =>
  ({ eventId, kind: "call", action: "sent", title, occurredAt, relation: "performed", snapshot: false, sourceUrl: null, excerpt: "private message text", ...more });

function deps(overrides: Partial<Record<keyof RecapEvidenceDeps, unknown>> = {}) {
  const reads: Array<Record<string, unknown>> = [];
  const row = { id: RECAP, window_start: new Date("2026-12-22T19:08:54Z"), window_end: new Date("2026-12-22T19:38:54Z") };
  const base = {
    loadInterval: async () => row,
    view: async () => ({ id: RECAP, recordedActivity: [] }),
    listGithub: async (input: Record<string, unknown>) => { reads.push({ source: "github", ...input }); return { items: [], capped: false }; },
    ghlScope: async () => ({ organizationId: "org-1", connectionId: "c", locationId: "l" }),
    listGhl: async (input: Record<string, unknown>) => { reads.push({ source: "ghl", ...input }); return { items: [], capped: false }; },
    ...overrides,
  };
  return { deps: base as unknown as RecapEvidenceDeps, reads };
}

test("every event in the window is listed and only the cited ones are marked", () => {
  const marked = markRecordedEvidence([
    { eventId: "g1", source: "github", relation: "performed", description: "Pushed 2 commits to app", url: "https://github.com/a/1", at: "2026-12-22T19:10:00.000Z" },
    { eventId: "c1", source: "ghl", relation: "performed", description: "call sent: Call outbound", url: null, at: "2026-12-22T19:12:00.000Z" },
    { eventId: "c2", source: "ghl", relation: "performed", description: "call sent: Call outbound", url: null, at: "2026-12-22T19:20:00.000Z" },
  ], [
    { description: "Pushed commits", relation: "performed", url: "https://github.com/a/1", source: "github" },
    { description: "call sent: Call outbound", relation: "performed", url: null, source: "ghl", eventId: "c2" },
  ]);
  assert.deepEqual(marked.map((entry) => [entry.eventId, entry.used]), [["g1", true], ["c1", false], ["c2", true]]);
});

test("one citation marks one event when several share a link", () => {
  const event = (eventId: string, description: string) =>
    ({ eventId, source: "github" as const, relation: "performed" as const, description, url: "https://github.com/a/pull/7", at: `2026-12-22T19:1${eventId}:00.000Z` });
  const marked = markRecordedEvidence([event("1", "Opened pull request #7"), event("2", "Merged pull request #7")],
    [{ description: "Merged pull request #7", relation: "performed", url: "https://github.com/a/pull/7", source: "github" }]);
  assert.deepEqual(marked.map((entry) => entry.used), [false, true]);
});

test("a cited event that can no longer be read stays in the list", () => {
  const marked = markRecordedEvidence([], [{ description: "Reviewed pull request #4", relation: "performed", url: null }]);
  assert.deepEqual(marked, [{ eventId: null, source: "github", relation: "performed", description: "Reviewed pull request #4", url: null, at: null, used: true }]);
});

test("the read covers the recap's own window for the signed-in person", async () => {
  const { deps: routeDeps, reads } = deps({
    listGithub: async (input: Record<string, unknown>) => { reads.push({ source: "github", ...input }); return { items: [github("g1", "Pushed 1 commit to app", null, "2026-12-22T19:30:00.000Z")], capped: false }; },
    listGhl: async (input: Record<string, unknown>) => { reads.push({ source: "ghl", ...input }); return { items: [ghl("c1", "Call outbound", "2026-12-22T19:10:00.000Z"), ghl("s1", "Contact", "2026-12-22T19:11:00.000Z", { snapshot: true })], capped: true }; },
  });
  const result = await recapEvidence(access(), RECAP, routeDeps);
  assert.deepEqual(reads.map((read) => [read.source, read.personId, read.windowStart ?? read.from, read.windowEnd ?? read.through]), [
    ["github", "person-1", "2026-12-22T19:08:54.000Z", "2026-12-22T19:38:54.000Z"],
    ["ghl", "person-1", "2026-12-22T19:08:54.000Z", "2026-12-22T19:38:54.000Z"],
  ]);
  assert.equal(reads[1].includeOrganizationContext, false);
  assert.deepEqual(result?.recorded.map((entry) => [entry.eventId, entry.at]), [["c1", "2026-12-22T19:10:00.000Z"], ["g1", "2026-12-22T19:30:00.000Z"]], "oldest first, without snapshots");
  assert.deepEqual(result?.sources, { github: { state: "ready", capped: false }, ghl: { state: "ready", capped: true } });
  assert.doesNotMatch(JSON.stringify(result), /private message text/);
});

test("a source that is off is not read, and one that fails says so", async () => {
  const { deps: off, reads } = deps();
  const quiet = await recapEvidence(access({ github_evidence: false }), RECAP, off);
  assert.deepEqual(quiet?.sources, { github: { state: "off", capped: false }, ghl: { state: "off", capped: false } });
  assert.equal(reads.length, 0);

  const warn = console.warn;
  console.warn = () => undefined;
  try {
    const { deps: broken } = deps({ listGhl: async () => { throw new Error("read failed"); } });
    const result = await recapEvidence(access(), RECAP, broken);
    assert.equal(result?.sources.ghl.state, "failed");
    assert.equal(result?.sources.github.state, "ready", "one failed source never hides the other");
  } finally { console.warn = warn; }
});

test("another person's recap, or anything that is not an id, answers nothing", async () => {
  let loads = 0;
  const { deps: routeDeps, reads } = deps({ loadInterval: async () => { loads += 1; return null; } });
  assert.equal(await recapEvidence(access(), RECAP, routeDeps), null);
  assert.equal(await recapEvidence(access(), "not-an-id", routeDeps), null);
  assert.equal(loads, 1, "a malformed id never reaches the database");
  assert.equal(reads.length, 0);
});

test("GitHub activity a reviewer retracted is never read as something the person did", async () => {
  const { listGithubActivity } = await import("../src/lib/work-os-github-activity.ts");
  const holder = globalThis as unknown as { __workOsPgPool?: unknown };
  const before = holder.__workOsPgPool;
  const eventReads: string[] = [];
  holder.__workOsPgPool = {
    query: async (sql: string) => {
      if (/artifact_url/.test(sql)) { eventReads.push(sql); return { rows: [] }; }
      return { rows: [{ external_account_id: "dev", login: "dev" }] };
    },
  };
  try {
    const window = { organizationId: "org-1", personId: "person-1", windowStart: "2026-12-22T19:00:00.000Z", windowEnd: "2026-12-22T20:00:00.000Z" };
    await listGithubActivity(window);
    await listGithubActivity({ ...window, verifiedOnly: true });
  } finally {
    holder.__workOsPgPool = before;
  }
  assert.equal(eventReads.length, 2);
  assert.match(eventReads[0]!, /correction_status <> 'retracted'/);
  assert.match(eventReads[1]!, /correction_status in \('original', 'corrected'\)/);
});
