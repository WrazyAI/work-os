import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { ROLE_SUGGESTION_LIMIT, ROLE_SUGGESTION_WINDOW_MS, readRoleSuggestionRequest, roleSuggestionWait, suggestForRole } from "../src/lib/work-os-role-suggestions";
import { CUSTOM_SPECIALTY_PREFIX, customSpecialtyName, validateArchetypeSelection, workProfileCatalog } from "../src/modules/work-os/onboarding";

const realFetch = globalThis.fetch, realKey = process.env.OPENROUTER_API_KEY;
afterEach(() => { globalThis.fetch = realFetch; if (realKey === undefined) delete process.env.OPENROUTER_API_KEY; else process.env.OPENROUTER_API_KEY = realKey; });
const answers = (content: string, status = 200) => {
  const sent: Record<string, unknown>[] = [];
  process.env.OPENROUTER_API_KEY = "test";
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => { sent.push(JSON.parse(String(init.body))); return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status }); }) as typeof fetch;
  return sent;
};

test("suggestions need a signed-in person", async () => {
  const { POST } = await import("../src/app/api/work-os/me/onboarding/suggest/route");
  const result = await POST(new Request("http://localhost/api/work-os/me/onboarding/suggest", { method: "POST", headers: { authorization: "invalid" }, body: "{}" }));
  assert.equal(result.status, 401);
});

test("only the role and the picks are sent, whatever else arrives", async () => {
  const sent = answers('{"specialties":["Rigging","rigging","Stage plots","Stage manager"]}');
  const ask = readRoleSuggestionRequest({ want: "specialties", role: "Stage manager", email: "sam@example.com", name: "Sam" })!;
  assert.deepEqual(await suggestForRole(ask), { specialties: ["Rigging", "Stage plots"] });
  assert.equal(JSON.stringify(sent).includes("sam@example.com"), false);
  assert.equal(JSON.stringify(sent).includes("Stage manager"), true);
});

test("a refusal, prose or a missing key is an error, not an invented list", async () => {
  const ask = readRoleSuggestionRequest({ want: "details", role: "Stage manager", specialties: [] })!;
  answers("", 500); await assert.rejects(suggestForRole(ask));
  answers("Sure! Here are some ideas."); await assert.rejects(suggestForRole(ask));
  delete process.env.OPENROUTER_API_KEY; await assert.rejects(suggestForRole(ask), /not configured/);
  assert.equal(readRoleSuggestionRequest({ want: "details", role: " " }), null);
  assert.equal(readRoleSuggestionRequest({ want: "anything", role: "Stage manager" }), null);
});

test("one person's requests are bounded without touching anyone else's", () => {
  const now = 1_000_000;
  for (let i = 0; i < ROLE_SUGGESTION_LIMIT; i += 1) assert.equal(roleSuggestionWait("limit-a", now), null);
  assert.equal(roleSuggestionWait("limit-a", now + 1000), (ROLE_SUGGESTION_WINDOW_MS - 1000) / 1000);
  assert.equal(roleSuggestionWait("limit-b", now + 1000), null);
  assert.equal(roleSuggestionWait("limit-a", now + ROLE_SUGGESTION_WINDOW_MS), null);
});

test("a role described by hand keeps its own specialties, and only that role", () => {
  const own = `${CUSTOM_SPECIALTY_PREFIX}Stage plots`;
  assert.deepEqual(validateArchetypeSelection("custom", [own]).specialtyIds, [own]);
  assert.equal(customSpecialtyName(own), "Stage plots");
  assert.throws(() => validateArchetypeSelection("engineering", [own]));
  for (const bad of ["custom:", "custom:--", `custom:${"a".repeat(41)}`, "custom:two\nlines", "stage-plots"]) assert.throws(() => validateArchetypeSelection("custom", [bad]), bad);
  assert.equal(workProfileCatalog().customSpecialties, true);
});
