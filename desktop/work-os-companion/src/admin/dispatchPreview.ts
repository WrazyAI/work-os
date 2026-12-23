import type { AdminReadiness } from "@wrazy/work-os-shared/admin-readiness";
import { setDebugSession } from "../api";
import { adminPreviewConcernSummary } from "./adminFixtures";
import { scenarioData } from "./overviewPreviewData";
import type { AdminConcernSummary, AdminOverview, EvidenceRow, WorkOsReportRow } from "./types";

/** Dev-only backend for the production Overview.
 *
 * `?preview-admin&section=overview` mounts the shipped component unchanged and
 * answers its real reads from here, so loading, polling, failure and recovery
 * run through the same query code an installed companion uses. Every write is
 * refused. Only the development preview route loads this file; a packaged
 * build cannot reach that route. */

export const DISPATCH_SCENARIOS = {
  dense: "Several decisions waiting",
  evidence: "Disputed evidence only",
  reports: "Reports to review only",
  missing: "Missing reports only",
  concerns: "Employee concerns only",
  tasks: "Overdue tasks only",
  setup: "Setup blocked",
  connection: "Provider connection blocked",
  other: "An unfamiliar signal",
  clear: "No decisions waiting",
  empty: "No teammates yet",
  large: "180 people",
  zero: "Nobody on shift",
  unobserved: "Attendance not reporting",
  short: "Ten workdays from an older server",
  long: "Long names and large counts",
  resolved: "First issue handled on refresh",
  stale: "Refresh failing over a saved snapshot",
  degraded: "Setup and record reads failing",
  error: "First load failed, recovers on retry",
  loading: "Still loading",
} as const;
export type DispatchScenario = keyof typeof DISPATCH_SCENARIOS;

export function dispatchScenario(value: string | null): DispatchScenario | null {
  if (value === null) return "dense";
  return Object.hasOwn(DISPATCH_SCENARIOS, value) ? value as DispatchScenario : null;
}

const NOTHING: AdminConcernSummary = adminPreviewConcernSummary("empty");
const READY: AdminReadiness = { status: "ready", issues: [], checks: { people: { active: 8 }, organization: { activeTeams: 2 }, tasks: { open: 43 } } };

function keepOnly(data: AdminOverview, codes: string[]) {
  data.attention = data.attention.filter((item) => codes.includes(item.code));
  const has = (code: string) => codes.includes(code);
  if (!has("evidence_disputed")) data.counts.disputedEvidence = 0;
  if (!has("reports_pending_review")) { data.counts.reportsPendingReview = 0; data.counts.pendingReviewOldestAt = null; }
  if (!has("tasks_overdue")) data.counts.tasksOverdue = 0;
  if (!has("eod_outstanding")) {
    data.counts.eodOutstandingPeople = data.counts.eodOutstandingDays = 0;
    data.people.forEach((person) => { person.eodOutstanding = null; });
  }
}

function recount(data: AdminOverview) {
  const is = (state: string) => data.people.filter((person) => person.attendance.state === state).length;
  data.counts.people = data.people.length;
  data.counts.paused = is("paused");
  data.counts.onShift = is("active") + is("paused");
  data.counts.offShift = is("off_shift");
  data.counts.unknown = is("unknown");
}

/** One coherent snapshot. `load` counts successful refreshes, so a scenario
 * can move on the way live records do. */
export function previewOverview(scenario: DispatchScenario, load = 0): AdminOverview {
  const data = scenarioData(scenario === "empty" ? "empty" : "dense");
  // The study data is pinned to 09:42 UTC. The production page measures age
  // against the real clock, so shift the whole record to end just now.
  const now = Date.now();
  const shift = now - Date.parse(data.generatedAt) - (scenario === "stale" ? 34 * 60_000 : 0);
  const move = (value: string | null) => value ? new Date(Date.parse(value) + shift).toISOString() : value;
  data.generatedAt = move(data.generatedAt)!;
  data.counts.pendingReviewOldestAt = move(data.counts.pendingReviewOldestAt);
  data.recentActivity.forEach((item) => { item.at = move(item.at)!; });
  data.people.forEach((person, index) => {
    person.attendance.observedAt = person.attendance.observedAt ? new Date(Date.parse(data.generatedAt) - (person.attendance.freshness === "stale" ? 52 : 1 + index) * 60_000).toISOString() : null;
    person.attendance.clockedInAt = move(person.attendance.clockedInAt);
    if (person.eodOutstanding) person.eodOutstanding.latest = { date: data.series.at(-2)!.date };
  });
  for (const key of ["niftySyncedAt", "worktivityObservedAt", "githubLastEventAt", "lastPlanAt", "lastReportSubmittedAt"] as const) data.freshness[key] = move(data.freshness[key]);
  // The server counts people here and sends every signal as a warning.
  for (const item of data.attention) {
    item.severity = "warn";
    if (item.code === "eod_outstanding") item.count = data.people.filter((person) => person.eodOutstanding).length;
  }
  data.counts.eodOutstandingPeople = data.people.filter((person) => person.eodOutstanding).length;
  recount(data);
  if (scenario === "empty") return data;

  const extra = Array.from({ length: 18 }, (_, index) => {
    const sample = data.recentActivity[index % 6]!;
    return { ...sample, id: `${sample.id}-${index}`, at: new Date(Date.parse(sample.at) - (index + 2) * 11 * 60_000).toISOString() };
  });
  data.recentActivity = [...data.recentActivity, ...extra].sort((left, right) => right.at.localeCompare(left.at));

  if (scenario === "evidence") {
    keepOnly(data, ["evidence_disputed"]);
    data.attention[0]!.count = data.counts.disputedEvidence = 3;
  }
  if (scenario === "reports" || scenario === "degraded") keepOnly(data, ["reports_pending_review"]);
  if (scenario === "missing") keepOnly(data, ["eod_outstanding"]);
  if (scenario === "tasks") keepOnly(data, ["tasks_overdue"]);
  if (["clear", "setup", "connection", "concerns"].includes(scenario)) keepOnly(data, []);
  if (scenario === "other") {
    keepOnly(data, []);
    data.attention = [{ code: "schedule_conflict", severity: "info", count: 1, message: "1 schedule overlaps another", href: "/work-os/admin/people" }];
  }
  if (scenario === "resolved" && load > 0) keepOnly(data, ["eod_outstanding", "tasks_overdue"]);
  if (scenario === "short") { data.series = data.series.slice(-10); data.timeSeries = data.timeSeries.slice(-10); }
  if (scenario === "zero") data.people.forEach((person, index) => { person.attendance.state = index % 3 ? "off_shift" : "unknown"; });
  if (scenario === "unobserved") {
    data.freshness.worktivityObservedAt = null;
    data.timeSeries = data.timeSeries.slice(0, -1);
    data.people.forEach((person) => {
      person.attendance = { state: "unknown", source: "none", observedAt: null, freshness: "unknown", clockedInAt: null, clockedOutAt: null };
      person.session = null;
    });
  }
  if (scenario === "stale") data.people.forEach((person) => { if (person.attendance.observedAt) person.attendance.freshness = "stale"; });
  if (scenario === "large") {
    const given = ["Noor", "Kwame", "Ines", "Tomas", "Yuki", "Leila", "Mateo", "Aoife", "Dev", "Sanna", "Ravi", "Zuri"];
    const family = ["Adeyemi", "Bergström", "Castillo", "Dogan", "Eriksen", "Fofana", "Grieg", "Hashimoto", "Ivanova", "Jimenez", "Kaur", "Lindqvist", "Mbeki", "Novak", "Okonkwo"];
    data.people = Array.from({ length: 180 }, (_, index) => {
      const base = data.people[index % data.people.length]!;
      return { ...base, attendance: { ...base.attendance }, eodOutstanding: index < 8 ? base.eodOutstanding : null, personId: index < 8 ? base.personId : `p-${index + 1}`, displayName: index < 8 ? base.displayName : `${given[index % 12]} ${family[Math.floor(index / 12) % 15]}` };
    });
  }
  if (scenario === "long") {
    data.people[0]!.displayName = "Maximiliana Oluwaseun Featherstonehaugh-Villanueva";
    data.people[0]!.roleProfile = "Principal Customer Implementation and Platform Reliability Engineer";
    data.recentActivity[0]!.title = "Reconciled the regional billing webhook retry schedule with the archived finance exports and documented every exception";
    data.recentActivity[0]!.personName = data.people[0]!.displayName;
    for (const item of data.attention) if (item.code === "tasks_overdue") item.count = data.counts.tasksOverdue = 1284;
    data.counts.tasksOpen = 9310;
    data.series.forEach((day, index) => { day.evidence = 14_000 + index * 871; day.completed += 940; });
  }
  recount(data);
  return data;
}

export function previewConcerns(scenario: DispatchScenario) {
  return ["dense", "concerns", "large", "long"].includes(scenario) ? adminPreviewConcernSummary("dense") : NOTHING;
}

export function previewReadiness(scenario: DispatchScenario): AdminReadiness {
  if (scenario === "setup") return { ...READY, status: "blocked", issues: [{ code: "runtime.screenshot_encryption_missing", severity: "blocked", count: 1, message: "WORK_OS_SCREENSHOT_ENCRYPTION_KEY is required for retained screenshots." }, { code: "people.schedules_missing", severity: "needs_setup", count: 2, message: "2 people have no active schedule." }] };
  if (scenario === "connection") return { ...READY, status: "blocked", issues: [{ code: "runtime.provider_secret_missing", severity: "blocked", count: 1, message: "WORK_OS_PROVIDER_SECRET_KEY is required to decrypt stored provider credentials." }] };
  return READY;
}

function previewEvidence(data: AdminOverview): EvidenceRow[] {
  const titles = ["Observed research block", "Observed design session", "Observed review block"];
  return Array.from({ length: data.counts.disputedEvidence }, (_, index) => {
    const person = data.people[(3 + index * 2) % data.people.length]!;
    const at = new Date(Date.parse(data.generatedAt) - (index + 1) * 47 * 60_000).toISOString();
    return {
      id: `preview-dispute-${index}`, person_id: person.personId, task_id: null, evidence_date: data.date, source: "worktivity",
      title: titles[index % 3]!, summary: "A long browsing block; flagged for review", url: null, metrics: null, created_at: at, recorded_at: at,
      person: { id: person.personId, display_name: person.displayName },
      event: { correction_status: "disputed", evidence_class: "activity", metadata: {} },
    } as EvidenceRow;
  });
}

function previewReports(data: AdminOverview): WorkOsReportRow[] {
  return data.people.slice(0, data.counts.reportsPendingReview).map((person, index) => ({
    id: `preview-report-${index}`, person_id: person.personId, report_date: data.date, status: "pending_review", title: "EOD report",
    markdown: "Prepared the release checklist.", submitted_markdown: "Prepared the release checklist.", metrics: null, manager_notes: null,
    submitted_at: index ? data.freshness.lastReportSubmittedAt : data.counts.pendingReviewOldestAt, reviewed_at: null, created_at: data.generatedAt,
    person: { id: person.personId, display_name: person.displayName, email: person.email },
  }));
}

export interface PreviewRequest { method: string; path: string; at: number; status: number }
declare global { interface Window { __dispatchRequests?: PreviewRequest[] } }

/** Answers the companion's API calls until the returned function runs. The
 * request log lets a browser check count reads and prove nothing was written. */
export function installDispatchPreview(scenario: DispatchScenario) {
  const original = window.fetch;
  const log: PreviewRequest[] = window.__dispatchRequests = [];
  let overviews = 0;
  let readiness = 0;
  setDebugSession({ token: "preview-local", expiresAt: new Date(Date.now() + 86_400_000).toISOString(), organizationId: "org-preview", apiBase: location.origin });

  const answer = (url: URL): { status: number; body: unknown } | "never" => {
    const failure = { status: 503, body: { error: "The preview made this read fail." } };
    if (url.pathname === "/api/work-os/admin/overview") {
      const load = overviews++;
      if (scenario === "loading") return "never";
      if (scenario === "stale" && load > 0) return failure;
      if (scenario === "error" && load < 1) return failure;
      return { status: 200, body: previewOverview(scenario, load) };
    }
    const current = () => previewOverview(scenario, Math.max(0, overviews - 1));
    if (url.pathname === "/api/work-os/readiness") {
      if (scenario === "loading") return "never";
      return scenario === "degraded" && readiness++ < 1 ? failure : { status: 200, body: previewReadiness(scenario) };
    }
    if (url.pathname === "/api/work-os/evidence" && url.searchParams.get("correction") === "disputed") {
      return { status: 200, body: { evidence: url.searchParams.get("to") === current().date ? previewEvidence(current()) : [] } };
    }
    if (url.pathname === "/api/work-os/reports" && url.searchParams.get("status") === "pending_review") {
      if (scenario === "degraded") return failure;
      const reports = previewReports(current());
      return { status: 200, body: { reports, counts: { draft: 0, pending_review: reports.length, approved: 0, rejected: 0, total: reports.length } } };
    }
    return { status: 503, body: { error: "This preview has no answer for that read." } };
  };

  window.fetch = async (input, init) => {
    const request = input instanceof Request ? input : null;
    const url = new URL(request?.url ?? String(input), location.href);
    if (!url.pathname.startsWith("/api/work-os/")) return original(input, init);
    const method = init?.method ?? request?.method ?? "GET";
    const result = method === "GET" ? answer(url) : { status: 403, body: { error: "The preview refuses every write." } };
    log.push({ method, path: url.pathname + url.search, at: Date.now(), status: result === "never" ? 0 : result.status });
    if (result === "never") return new Promise<Response>(() => undefined);
    await new Promise((resolve) => window.setTimeout(resolve, 220));
    return new Response(JSON.stringify(result.body), { status: result.status, headers: { "Content-Type": "application/json" } });
  };
  return () => {
    window.fetch = original;
    setDebugSession(null);
  };
}
