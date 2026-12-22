/**
 * The real companion shell on a local fixture API, for browser verification.
 *
 *   node test/companion-fixture-preview.mjs        # http://127.0.0.1:5313
 *
 * One command starts both halves: the dev server, and the API it is pinned to.
 * Pinning matters, because an unconfigured browser build addresses the live
 * workspace.
 *
 * Open it with one of these tokens:
 *   ?token=fixture-employee   an employee session (no administration)
 *   ?token=fixture-admin      an administrator who is also an employee
 *   …-empty                   nothing waiting (both roles)
 *   …-long                    long names, long labels, very large counts
 *
 * Every payload is synthetic and comes from the companion's own fixtures. State
 * is per token and in memory: notification reads and concern acknowledgements
 * survive a page refresh, and nothing ever reaches a live workspace. Append any
 * `.suffix` to a token for an isolated copy of that state.
 *
 * POST /__fixture {token, reset?, fail?: string[], hold?: string[], slow?: string[], concern?, overdue?}
 * drives the states a real backend would: failing or stalled endpoints (matched
 * by path prefix after /api/work-os), a newly arrived concern, a newly overdue
 * task. It binds to loopback only and is never bundled into the app.
 */
import { createServer as createHttpServer } from "node:http";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { QueryClient } from "@tanstack/react-query";
import { createServer as createViteServer } from "vite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.FIXTURE_PORT ?? 5319);
const devPort = Number(process.env.PORT ?? 5313);
process.env.VITE_WORK_OS_API_URL = `http://127.0.0.1:${devPort}`;
process.env.VITE_WORK_OS_API_PROXY = `http://127.0.0.1:${port}`;
const vite = await createViteServer({ root, server: { host: "127.0.0.1", port: devPort, strictPort: true } });
const scenarios = await vite.ssrLoadModule("/src/scenarios.ts");
const fixtures = await vite.ssrLoadModule("/src/admin/adminFixtures.ts");
const { adminKeys, isoDaysAgo, todayIso } = await vite.ssrLoadModule("/src/admin/data.ts");

const ORG = "fixture-org";
const PERSON = "p-1";
const states = new Map();
const debug = { ...scenarios.DEFAULT_DEBUG_SCENARIO, enabled: true };

function createState(token) {
  const name = token.split(".")[0];
  const role = name.startsWith("fixture-admin") ? "admin" : "employee";
  const variant = name.endsWith("-empty") ? "empty" : name.endsWith("-long") ? "long" : "dense";
  const empty = variant === "empty";
  const long = variant === "long";
  const today = todayIso();
  const cache = new QueryClient();
  if (role === "admin") fixtures.seedAdminFixtures(cache, empty ? "empty" : "dense");
  const day = scenarios.applyDayScenario(null, debug);
  day.tasks = empty ? [] : day.tasks.map((task) => task.id === "debug-task-overdue" ? { ...task, due_date: isoDaysAgo(1) } : task);
  day.proposals = [];
  day.access = { organizationId: ORG, role, personId: PERSON, displayName: null, featureFlags: {}, capabilities: {} };
  const summary = role === "admin" ? structuredClone(fixtures.adminPreviewConcernSummary(empty ? "empty" : "dense")) : null;
  if (long && summary) summary.counts.pending = summary.unread = 128;
  const outstanding = empty ? [] : [
    { date: isoDaysAgo(1), status: "draft_unsubmitted", reportId: "fixture-report-1", observedMinutes: 296, completedTasks: 4, hasPlan: true },
    { date: isoDaysAgo(4), status: "changes_requested", reportId: "fixture-report-2", observedMinutes: 332, completedTasks: 6, hasPlan: true },
    ...(long ? [2, 3, 5, 6, 7, 8, 9, 10, 11, 12].map((ago) => ({ date: isoDaysAgo(ago), status: ago % 2 ? "no_draft" : "draft_unsubmitted", reportId: ago % 2 ? null : `fixture-report-long-${ago}`, observedMinutes: 300, completedTasks: 2, hasPlan: true })) : []),
  ];
  return {
    role, empty, long, today, cache, day, summary, outstanding,
    displayName: long ? "Oluwaseun Alexandrina Featherstonehaugh-Montgomery" : "Alex Morgan",
    reads: new Map(),
    overdue: empty ? 0 : long ? 246 : 1,
    memory: empty ? 0 : 2,
    fail: [], hold: [], slow: [],
  };
}

const stateFor = (token) => {
  if (!states.has(token)) states.set(token, createState(token));
  return states.get(token);
};

function recap(state) {
  if (state.empty) return null;
  const at = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
  return {
    id: "fixture-recap", windowStart: at(75), windowEnd: at(15), label: "10:00–11:00", promptKind: "follow_up", generationStatus: "ready",
    reviewStatus: "inferred", revision: 1, reviewVersion: 0, headline: "Worked through the webhook retry test suite and left review comments.",
    detail: "The window shows one drafting block and one review pass.", activities: [], workflow: [], uncertainties: [], recordedActivity: [],
    employeeFeedback: null, failureReason: null, generatedAt: at(12), reviewedAt: null, evidenceExpired: false, evidenceCount: 5, evidence: [],
  };
}

function memoryFacts(state) {
  return Array.from({ length: state.memory }, (_, index) => ({
    id: `mem-${index + 1}`, content: ["Prefers TypeScript for companion changes.", "Keeps Friday afternoons for review work."][index % 2],
    review_status: "candidate", fact_key: `fixture-${index}`, local_date: state.today, occurred_at: new Date().toISOString(),
  }));
}

function eodReports(state) {
  return state.outstanding.filter((day) => day.reportId).map((day) => ({
    id: day.reportId, report_date: day.date, status: day.status === "changes_requested" ? "rejected" : "draft",
    submitted_at: null, reviewed_at: null, manager_note: day.status === "changes_requested" ? "Please name the tasks you finished." : null,
    summary: "Reviewed the recovery states.", completedTasks: day.completedTasks, observedMinutes: day.observedMinutes,
    markdown: "# End-of-day report\n\n## Summary\nReviewed the recovery states.\n\n## Completed today\n- Fix the debugger",
  }));
}

/** Administration reads are answered from the seeded query cache: exact filter
 * match first, then the closest seeded read of the same collection. */
function seeded(state, prefix, filters) {
  const entries = state.cache.getQueryCache().findAll({ queryKey: prefix });
  if (!entries.length) return undefined;
  if (!filters) return entries[0].state.data;
  const wanted = Object.entries(filters);
  let best = null;
  for (const entry of entries) {
    const have = entry.queryKey.at(-1);
    if (!have || typeof have !== "object") continue;
    const score = wanted.reduce((sum, [key, value]) => sum + (have[key] === value ? 1 : 0), 0)
      - Object.entries(have).reduce((sum, [key, value]) => sum + (value && filters[key] !== value ? 1 : 0), 0);
    if (!best || score > best.score) best = { score, data: entry.state.data };
  }
  return best?.data;
}

function handle(state, method, url, body) {
  const path = url.pathname.replace("/api/work-os", "");
  const query = Object.fromEntries(url.searchParams);
  const now = new Date().toISOString();
  const day = () => ({ ...structuredClone(state.day), at: now });
  if (path === "/session") return { organizationId: ORG, organizationName: "Fixture workspace", userId: `user-${state.role}`, personId: PERSON, displayName: state.displayName, email: "alex@example.test", role: state.role, featureFlags: { employee_companion: true, desktop_companion: true, work_memory: true }, capabilities: { voice_input: false } };
  if (path === "/me/day" || path === "/me/workday") return day();
  if (path === "/me/onboarding") {
    const data = scenarios.applyOnboardingScenario(null, { ...debug, onboardingState: "complete" });
    return { ...data, onboardingRequired: false, profile: { ...data.profile, displayName: state.displayName, email: "alex@example.test" } };
  }
  if (path === "/me/guides") return { autoOpen: false, seen: { today: true, tasks: true, review: true, insights: true, settings: true }, seenPages: ["today", "tasks", "review", "insights", "settings"] };
  if (path === "/me/memory") return { facts: !query.status || query.status === "candidate" ? memoryFacts(state) : [], recent: [], factTotals: { confirmed: 0, candidate: state.memory }, factNextCursors: { confirmed: null, candidate: null } };
  if (path === "/me/proposals") return { proposals: [] };
  if (path === "/me/insights") return scenarios.insightsFixture(day(), query.range ?? "7d", query.through);
  if (path === "/me/plan") return { plan: state.day.plan };
  if (path === "/me/up-next") return { date: state.today, choice: null };
  if (path === "/me/eod/outstanding") return { from: isoDaysAgo(14), through: state.today, count: state.outstanding.length, days: state.outstanding };
  if (path === "/me/eod/reports") { const reports = eodReports(state); return { reports, total: reports.length, nextOffset: null }; }
  if (path === "/me/eod/screenshots") return { date: query.date, processed: 0, excludedPolicy: 0, excludedSensitive: 0, unavailable: 0, pending: 0, total: 0, viewable: [], hours: [] };
  if (path === "/me/eod/screenshots/prepare") return { pending: 0, analyzed: 0, remaining: 0 };
  if (path === "/me/notification-reads") {
    if (method === "POST") {
      for (const key of body.keys ?? []) {
        const previous = state.reads.get(key);
        state.reads.set(key, { key, seenAt: previous?.seenAt ?? body.seenAt ?? now, clickedAt: body.clicked ? previous?.clickedAt ?? now : previous?.clickedAt ?? null });
      }
      return { ok: true };
    }
    return { reads: [...state.reads.values()] };
  }
  if (path === "/me/notification-keys") return { memory: memoryFacts(state).map((fact) => `memory:${fact.id}`), overdue: [], overdueCount: state.overdue, overdueDate: state.today, overdueDigestKey: state.overdue ? `overdue:digest:${state.today}` : null, truncated: false };
  if (path === "/me/activity-intervals/latest") return { date: state.today, interval: recap(state) };
  if (path === "/me/activity-intervals") { const row = recap(state); return { date: state.today, from: isoDaysAgo(29), through: state.today, total: row ? 1 : 0, nextCursor: null, intervals: row ? [row] : [] }; }
  if (path === "/me/activity-intervals/ensure") return { status: "ready", interval: recap(state), reason: null };
  if (path === "/attendance/observe") return { changed: false, attendance: state.day.attendance };
  if (path === "/me/tasks") {
    if (query.view === "options") return { people: [{ id: PERSON, displayName: state.displayName, email: "alex@example.test" }], projects: [] };
    const tasks = state.day.tasks;
    return { tasks, nextCursor: null, totalCount: tasks.length, counts: { total: tasks.length, open: tasks.length, completed: 0, overdue: state.overdue } };
  }
  if (path.startsWith("/me/tasks/")) {
    const task = state.day.tasks.find((row) => row.id === decodeURIComponent(path.split("/").at(-1)));
    return task ? { task, subtasks: [], moveTargets: [], completionEvidence: [] } : undefined;
  }
  if (path.startsWith("/me/") && method !== "GET") return { ok: true, delivered: true, accepted: true };

  const administration = /^\/(admin|people|projects|tasks|reports|evidence|organization|integrations|blueprints|status|readiness|payroll)(\/|$)/.test(path);
  if (administration && state.role !== "admin") return { __status: 403, error: "Administrator access is required." };
  if (path === "/admin/concerns/summary") return state.summary;
  if (path === "/admin/concerns/acknowledge") {
    // Same boundary as the server: only what the panel displayed is acknowledged.
    state.summary.acknowledgedAt = body.through ?? now;
    state.summary.unread = state.summary.latestPendingAt && state.summary.latestPendingAt > state.summary.acknowledgedAt ? 1 : 0;
    return { acknowledgedAt: state.summary.acknowledgedAt };
  }
  if (path === "/admin/concerns") return fixtures.adminPreviewConcerns(state.empty ? "empty" : "dense", query.status === "resolved" ? "resolved" : "pending");
  if (path === "/admin/overview") {
    const data = structuredClone(seeded(state, adminKeys.overview(state.today)));
    if (state.long && data?.needsAttention) for (const row of data.needsAttention) row.label = `${row.label} — with an unusually long explanation that has to wrap without pushing anything out of place`;
    return data;
  }
  if (path === "/admin/otto/context") return { schemaVersion: 1, scope: { userId: `user-${state.role}`, organizationId: ORG, mode: "admin" }, personId: PERSON, displayName: state.displayName, avatarUrl: null, voiceAvailable: false, transcriptionAvailable: false };
  if (path === "/admin/otto/inbox") return { schemaVersion: 1, items: [], total: 0, nextCursor: null, asOf: now, coverage: [], unread: 0, catchupPending: false };
  if (path === "/admin/otto/inbox/claim") return { schemaVersion: 1, lease: null };
  if (path === "/admin/otto/chat") return { schemaVersion: 1, conversationId: null, contextVersion: 0, result: null, resultStatus: "none", turns: [] };
  if (path === "/readiness") return { status: "ready", issues: [], checks: { people: { active: 8 }, organization: { activeTeams: 2 }, tasks: { open: 12 } } };
  if (method === "GET") {
    const segments = path.split("/").filter(Boolean);
    if (path === "/people") return seeded(state, adminKeys.people());
    if (path === "/projects") return seeded(state, adminKeys.projects()) ?? { projects: [] };
    if (path === "/admin/insights") return seeded(state, adminKeys.insights(query.range ?? "7d", query.personId ?? ""));
    if (path === "/tasks") return seeded(state, ["work-os", "admin", "tasks"], query)?.pages?.[0] ?? { tasks: [], nextOffset: null };
    if (segments[0] === "tasks") return seeded(state, adminKeys.taskDetails(decodeURIComponent(segments[1])));
    if (path === "/reports") return seeded(state, ["work-os", "admin", "reports"], query);
    if (path === "/evidence") return seeded(state, ["work-os", "admin", "evidence"], query);
    if (path === "/admin/activity-intervals") return seeded(state, ["work-os", "admin", "intervals"], query) ?? { intervals: [] };
    if (path === "/admin/payroll" && query.view === "audits") return { audits: [], nextCursor: null };
    if (path === "/organization") return seeded(state, adminKeys.organization());
    if (path === "/integrations/connections") return seeded(state, adminKeys.connections());
    if (path === "/blueprints") return seeded(state, adminKeys.blueprints());
    if (path === "/status") return seeded(state, adminKeys.status());
    if (segments[0] === "admin" && segments[1] === "integrations") return seeded(state, ["work-os", "admin", segments[2], segments[3]]);
    if (segments[0] === "admin" && segments[1] === "people") return segments[3] === "engagement"
      ? seeded(state, [...adminKeys.person(segments[2]), "engagement"])
      : seeded(state, adminKeys.person(segments[2]));
  }
  return undefined;
}

const server = createHttpServer(async (request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${port}`);
  let raw = "";
  for await (const chunk of request) raw += chunk;
  let body = {};
  try { body = raw ? JSON.parse(raw) : {}; } catch { /* multipart and empty bodies are not read here */ }
  const send = (status, payload) => {
    if (response.destroyed) return;
    response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
    response.end(JSON.stringify(payload));
  };
  if (url.pathname === "/__fixture") {
    if (body.reset) states.delete(body.token);
    const state = stateFor(body.token);
    if (body.fail) state.fail = body.fail;
    if (body.hold) state.hold = body.hold;
    if (body.slow) state.slow = body.slow;
    if (body.overdue !== undefined) state.overdue = body.overdue;
    if (body.concern && state.summary) Object.assign(state.summary, { latestPendingAt: new Date(Math.max(Date.now(), Date.parse(state.summary.latestPendingAt ?? 0)) + 1000).toISOString(), unread: 1, counts: { ...state.summary.counts, pending: state.summary.counts.pending + 1 } });
    return send(200, { reads: [...state.reads.values()], summary: state.summary });
  }
  const token = (request.headers.authorization ?? "").replace(/^Bearer /, "");
  if (!token.startsWith("fixture-")) return send(401, { error: "Use a fixture token." });
  const state = stateFor(token);
  const path = url.pathname.replace("/api/work-os", "");
  if (state.hold.some((prefix) => path.startsWith(prefix))) return; // left open: the loading state
  if (state.fail.some((prefix) => path.startsWith(prefix))) return send(500, { error: "The fixture is failing this request." });
  try {
    const result = handle(state, request.method, url, body);
    if (result === undefined || result === null) { console.warn(`no fixture: ${request.method} ${url.pathname}${url.search}`); return send(404, { error: "This record is not in the fixture." }); }
    const { __status, ...payload } = structuredClone(result);
    // Answered from now, delivered late: a slow connection.
    if (request.method === "GET" && state.slow.some((prefix) => path.startsWith(prefix))) await new Promise((resolve) => setTimeout(resolve, 1500));
    send(__status ?? 200, payload);
  } catch (error) {
    console.error(request.method, url.pathname, error);
    send(500, { error: "The fixture could not answer. See its terminal." });
  }
});
server.listen(port, "127.0.0.1", async () => {
  await vite.listen();
  const open = (query) => `  http://127.0.0.1:${devPort}/?${query}`;
  console.log(["Companion on fixture data:", open("token=fixture-employee"), open("token=fixture-admin")].join("\n"));
});
