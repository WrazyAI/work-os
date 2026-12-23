import { setDebugSession } from "../api";
import { adminPreviewConcerns, PEOPLE, reportsResponse } from "./adminFixtures";
import { todayIso } from "./data";
import { shiftDay } from "./docketDates";
import { reviewSamples, sampleRecaps } from "./reviewSamples";
import type { WorkOsReportRow } from "./types";

/** The scripted backend behind `?preview-admin&section=review`.
 *
 * The shipped page runs against it unchanged: the same reads, decisions, drafts
 * and refusals as the real API, held in memory and discarded on reload.
 * Development only; nothing here reaches a real record. */

const SCENARIOS = {
  dense: "Twelve reports over two weeks",
  sparse: "One old report with almost nothing in it",
  empty: "Nothing recorded",
  loading: "Reads that never answer",
  error: "The first reads fail, with their automatic retry",
  stale: "Every read after the first fails",
  readonly: "The server refuses every write",
  large: "More reports than one read returns",
  long: "Very long text, links and unfamiliar formats",
  slow: "Every answer takes two seconds",
} as const;
export type DaybookScenario = keyof typeof SCENARIOS;

export function daybookScenario(value: string | null): DaybookScenario {
  return value !== null && Object.hasOwn(SCENARIOS, value) ? value as DaybookScenario : "dense";
}

interface PreviewRequest { method: string; path: string; status: number; body?: unknown }
declare global { interface Window { __daybookRequests?: PreviewRequest[] } }

const PARAGRAPH = "Followed the renewal from the first call through to the signed agreement, then checked the invoice schedule against the contract, corrected two billing contacts and wrote up the remaining questions for the finance team so that nothing depends on one person’s memory.";

export function daybookReports(scenario: DaybookScenario): WorkOsReportRow[] {
  if (scenario === "empty") return [];
  const samples = reviewSamples();
  if (scenario === "sparse") {
    return [{ ...samples[0]!, id: "s-1", title: "", person_id: null, person: null, markdown: "", submitted_markdown: null, structured_report: null, metrics: null, submitted_at: null, versions: [], report_date: shiftDay(todayIso(), -6) }];
  }
  if (scenario === "large") {
    return Array.from({ length: 262 }, (_, index) => {
      const base = samples[index % samples.length]!;
      const person = PEOPLE[index % PEOPLE.length]!;
      const status = (["pending_review", "pending_review", "approved", "approved", "rejected", "draft"] as const)[index % 6]!;
      const day = shiftDay(todayIso(), -Math.floor(index / 8));
      return { ...base, id: `l-${String(index).padStart(3, "0")}`, person_id: person.id, person: { id: person.id, display_name: person.name, email: person.email }, status, report_date: day, submitted_at: status === "draft" ? null : `${day}T${String(8 + index % 9).padStart(2, "0")}:20:00.000Z`, reviewed_at: status === "approved" || status === "rejected" ? `${day}T18:00:00.000Z` : null, manager_notes: null };
    });
  }
  const legacy = reportsResponse("").reports;
  const text = (id: string) => legacy.find((row) => row.id === id)!.markdown;
  const rows = samples.map((row) => {
    // One older Markdown report, and one written in a format nobody parses.
    if (row.id === "r-6") return { ...row, markdown: text("r-6"), submitted_markdown: text("r-6"), structured_report: null };
    if (row.id === "r-7") return { ...row, markdown: "spoke with support about the menu\n* revised screens are at https://example.com/account-menu.\n* keyboard order still to check", submitted_markdown: "spoke with support about the menu\n* revised screens are at https://example.com/account-menu.\n* keyboard order still to check", structured_report: { version: 9, blocks: [] } };
    if (row.id === "r-3") return { ...row, markdown: `${row.markdown}\n\nManager addition: retry limits are documented in the runbook.`, versions: [...(row.versions ?? []), { id: "r-3-edit", version_kind: "manager_edit", created_at: row.reviewed_at! }], manager_notes: "Clear write-up. I added the runbook link." };
    if (row.id === "r-1") return { ...row, metrics: { completed: 2, progressed: 3, unplanned: 4 }, markdown: `${row.markdown}\n\n${text("r-1").slice(text("r-1").indexOf("## Full record"))}`, submitted_markdown: `Role profile: Engineering\nSession: 9:00 AM – 5:00 PM\n\n${row.markdown}\n\n${text("r-1").slice(text("r-1").indexOf("## Full record"))}` };
    return row;
  });
  if (scenario !== "long") return rows;
  return rows.map((row, index) => index > 2 ? row : {
    ...row,
    person: { ...row.person!, display_name: index === 0 ? "Maximiliana Konstantinopoulou-Featherstonehaugh" : row.person!.display_name },
    structured_report: {
      ...(row.structured_report as object),
      summary: `${PARAGRAPH} ${PARAGRAPH}\n\nThe folder is at https://example.com/clients/renewals/2026/${"a-very-long-folder-name-".repeat(6)}final.`,
      completed: Array.from({ length: 14 }, (_, line) => line % 4 === 1 ? `${PARAGRAPH} See https://example.com/notes/${line}.` : `Closed renewal question ${line + 1}`),
      inProgress: [PARAGRAPH, "Supercalifragilisticexpialidocious_".repeat(7)],
    },
  });
}

function evidenceFor(person: string, day: string) {
  const at = (hour: number, minute: number) => `${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00.000Z`;
  const row = (id: string, source: string, title: string, summary: string, hour: number, extra: object = {}) => ({ id: `${person}-${day}-${id}`, person_id: person, task_id: null, evidence_date: day, source, title, summary, url: null, metrics: null, created_at: at(hour, 12), recorded_at: at(hour, 12), ...extra });
  const shot = (id: string) => ({ event: { correction_status: "none", evidence_class: "activity", metadata: {}, screenshot: [{ id, deleted_at: null }] } });
  return [
    row("w1", "worktivity", "Staging dashboard open", "The delivery log beside the retry settings.", 9, shot(`frame-${person}`)),
    row("w2", "worktivity", "Editor and terminal", "A test run in progress.", 10, shot(`private-${person}`)),
    row("w3", "worktivity", "Long browsing block", "Flagged for review.", 11, { event: { correction_status: "disputed", evidence_class: "activity", metadata: {} } }),
    row("g1", "github", "Opened a pull request to retry billing webhooks", "3 files changed.", 11, { url: "https://github.com/" }),
    row("g2", "github", "Checks passed on the pull request", "", 11),
    row("c1", "ghl", "Logged a call with the client", "The call lasted eleven minutes.", 13, { ghl: { actorLabel: "Recorded for the employee", relation: "performed" } }),
  ];
}

export function installDaybookPreview(scenario: DaybookScenario) {
  const passthrough = window.fetch;
  const log: PreviewRequest[] = window.__daybookRequests = [];
  let reports = daybookReports(scenario);
  const reads = new Map<string, number>();
  setDebugSession({ token: "preview-local", expiresAt: new Date(Date.now() + 86_400_000).toISOString(), organizationId: "org-preview", apiBase: location.origin });
  const ok = (body: unknown) => ({ status: 200, body });
  const refuse = (status: number, error: string) => ({ status, body: { error } });

  const read = (url: URL) => {
    const params = url.searchParams;
    const person = params.get("personId") ?? "";
    if (url.pathname === "/api/work-os/people") return ok({ people: scenario === "empty" ? [] : PEOPLE.map((entry) => ({ id: entry.id, display_name: entry.name, email: entry.email, active: true })), roleProfiles: [] });
    if (url.pathname === "/api/work-os/reports") {
      const [from, to, status] = [params.get("from") ?? "", params.get("to") ?? "", params.get("status")];
      const scope = reports.filter((row) => (!person || row.person_id === person) && row.report_date >= from && row.report_date <= to);
      const count = (value: string) => scope.filter((row) => row.status === value).length;
      const rows = scope.filter((row) => !status || row.status === status).sort((a, b) => b.report_date.localeCompare(a.report_date));
      return ok({ reports: rows.slice(0, Number(params.get("limit") ?? 200)), counts: { draft: count("draft"), pending_review: count("pending_review"), approved: count("approved"), rejected: count("rejected"), total: scope.length } });
    }
    if (url.pathname === "/api/work-os/evidence") return ok({ evidence: person && person !== "p-6" ? evidenceFor(person, params.get("date") ?? "") : [] });
    if (url.pathname === "/api/work-os/admin/activity-intervals") {
      const rows = reports.filter((row) => row.person_id === person && row.report_date === params.get("from"));
      return ok({ intervals: rows.flatMap(sampleRecaps) });
    }
    if (url.pathname === "/api/work-os/admin/concerns") {
      const list = adminPreviewConcerns(scenario === "empty" || scenario === "sparse" ? "empty" : "dense", "pending");
      const [from, to] = [params.get("from"), params.get("to")];
      const concerns = list.concerns.filter((row) => (!person || row.personId === person) && (!from || row.concernDate >= from) && (!to || row.concernDate <= to));
      return ok({ ...list, counts: { ...list.counts, filtered: concerns.length }, concerns: concerns.slice(0, Number(params.get("limit") ?? 500)) });
    }
    return refuse(503, "This preview has no answer for that read.");
  };

  const write = (method: string, url: URL, body: Record<string, any>) => {
    if (scenario === "readonly") return refuse(503, "The record is not accepting changes right now.");
    const id = /^\/api\/work-os\/reports\/([^/]+)\/review$/.exec(url.pathname)?.[1];
    const now = new Date().toISOString();
    if (method === "PATCH" && id) {
      const report = reports.find((row) => row.id === decodeURIComponent(id));
      if (!report) return refuse(404, "This report no longer exists.");
      if (report.status !== "pending_review") return refuse(400, "only pending reports can be reviewed");
      // The signed-in reviewer of this preview is Hugo.
      if (report.person_id === "p-8") return refuse(400, "You cannot review your own EOD report. Ask another manager to review it.");
      const edited = typeof body.markdown === "string" && body.markdown !== report.markdown;
      Object.assign(report, { status: body.status, reviewed_at: now }, edited ? { markdown: body.markdown } : {}, typeof body.manager_notes === "string" ? { manager_notes: body.manager_notes } : {});
      if (edited) report.versions = [...(report.versions ?? []), { id: `${report.id}-edit`, version_kind: "manager_edit", created_at: now }];
      const { versions: _versions, person: _person, ...saved } = report;
      return ok({ report: saved });
    }
    if (method === "POST" && url.pathname === "/api/work-os/reports/eod") {
      const existing = reports.find((row) => row.person_id === body.person_id && row.report_date === body.date);
      if (existing && existing.status !== "draft" && existing.status !== "rejected") return refuse(409, "This day already has a submitted report.");
      if (existing) { existing.status = "draft"; return ok({ report: existing }); }
      const person = PEOPLE.find((entry) => entry.id === body.person_id)!;
      const created: WorkOsReportRow = { ...reviewSamples()[8]!, id: `new-${reports.length}`, title: "EOD report", status: "draft", person_id: person.id, person: { id: person.id, display_name: person.name, email: person.email }, report_date: body.date, submitted_at: null, submitted_markdown: null, reviewed_at: null, manager_notes: null, created_at: now, versions: [{ id: `new-${reports.length}-v`, version_kind: "draft", created_at: now }] };
      reports = [...reports, created];
      return ok({ report: created });
    }
    return refuse(403, "The preview refuses that write.");
  };

  window.fetch = async (input, init) => {
    const request = input instanceof Request ? input : null;
    const url = new URL(request?.url ?? String(input), location.href);
    if (!url.pathname.startsWith("/api/work-os/")) return passthrough(input, init);
    const method = init?.method ?? request?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, any> : undefined;
    const path = url.pathname + url.search;
    await new Promise((resolve) => window.setTimeout(resolve, scenario === "slow" ? 2_000 : 180));
    if (url.pathname.startsWith("/api/work-os/evidence/screenshots/")) {
      const hidden = url.pathname.includes("/private-");
      log.push({ method, path, status: hidden ? 403 : 200 });
      if (hidden) return new Response(JSON.stringify({ error: "Not available." }), { status: 403, headers: { "Content-Type": "application/json" } });
      return new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" fill="#e6e8f7"/><rect x="28" y="28" width="180" height="304" rx="10" fill="#324ce0"/><rect x="230" y="28" width="382" height="120" rx="10" fill="#fff"/><rect x="230" y="168" width="382" height="164" rx="10" fill="#d4fc69"/></svg>', { headers: { "Content-Type": "image/svg+xml" } });
    }
    let answer: { status: number; body: unknown };
    if (method === "GET") {
      const load = reads.get(url.pathname) ?? 0;
      reads.set(url.pathname, load + 1);
      const support = /\/(people|concerns)$/.test(url.pathname);
      if (scenario === "loading" && !support) { log.push({ method, path, status: 0 }); return new Promise<Response>(() => undefined); }
      answer = !support && ((scenario === "error" && load < 2) || (scenario === "stale" && load > 0)) ? refuse(503, "The record did not answer.") : read(url);
    } else answer = write(method, url, body ?? {});
    log.push({ method, path, status: answer.status, ...(body ? { body } : {}) });
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { "Content-Type": "application/json" } });
  };
  return () => {
    window.fetch = passthrough;
    setDebugSession(null);
  };
}
