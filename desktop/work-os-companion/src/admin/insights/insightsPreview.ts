import { setDebugSession } from "../../api";
import { PEOPLE } from "../adminFixtures";
import { todayIso } from "../data";
import { shiftDay } from "../docketDates";

/** The scripted backend behind `?preview-admin&section=insights`.
 *
 * One set of dated records answers every read: the totals, the daily series,
 * and the lists behind them are all counted from the same rows, with the
 * server's rules. A figure on the page that disagrees with its records is a
 * fault in the page. Development only; nothing here reaches a real record. */

const SCENARIOS = {
  dense: "Eight people over seven months",
  sparse: "Two people and a handful of records",
  empty: "Nothing recorded",
  first: "This is the first period with any record",
  partial: "A payload without daily series, as an older server sends",
  loading: "Reads that never answer",
  error: "The first read fails, with its automatic retry",
  stale: "Every Insights read after the first fails",
  denied: "A role that cannot list tasks or check-ins",
  large: "Sixty-four people",
  long: "Long names and very large values",
  slow: "Every answer takes two seconds",
} as const;
export type InsightsScenario = keyof typeof SCENARIOS;
export function insightsScenario(value: string | null): InsightsScenario {
  return value !== null && Object.hasOwn(SCENARIOS, value) ? value as InsightsScenario : "dense";
}

interface PreviewRequest { method: string; path: string; status: number }
declare global { interface Window { __insightsRequests?: PreviewRequest[]; __insightsFail?: string } }

interface Person { id: string; name: string; role: string | null; tracked: boolean; pace: number }
interface Base { id: string; personId: string; date: string }
interface Done extends Base { title: string; late: boolean }
interface CheckIn extends Base { text: string; kind: string; substantive: boolean }
interface Report extends Base { status: "pending_review" | "approved" | "rejected" | "draft" }
interface Evidence extends Base { source: string; title: string; summary: string; minutes: number; apps: Array<{ name: string; minutes: number }> }
interface Session extends Base { minutes: number; paused: number; correction: boolean }
interface Plan extends Base { planned: number; done: number }
export interface InsightRecords {
  today: string;
  people: Person[];
  done: Done[]; checkIns: CheckIn[]; reports: Report[]; evidence: Evidence[]; sessions: Session[]; plans: Plan[];
  overdue: Array<{ id: string; personId: string; title: string; due: string }>;
}

const TASKS = ["Confirm the onboarding checklist", "Retry failed billing webhooks", "Rewrite the pricing headline", "Reconcile contractor hours", "Audit broken location links", "Prepare the January client review", "Update the brand kit download", "Test the installer on a clean profile"];
const NOTES = ["Finished the first pass and sent it for review.", "Waiting on the client for two answers.", "Moved the remaining work to tomorrow morning.", "The staging run passed. Writing it up next."];
const APPS = ["Visual Studio Code", "Figma", "Google Chrome", "Slack", "GoHighLevel", "GitHub", "Notion", "Terminal", "Loom", "Google Sheets"];
const KINDS = ["progress", "completion_claim", "plan_confirmation", "blocker", "unclassified"];
const weekend = (day: string) => [0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay());

/** A repeatable number in [0, 1) for a string, so every reload agrees. */
function chance(seed: string) {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) hash = Math.imul(hash ^ seed.charCodeAt(index), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
}

export function insightRecords(scenario: InsightsScenario, today = todayIso()): InsightRecords {
  const known: Person[] = PEOPLE.map((person, index) => ({ id: person.id, name: person.name, role: person.role, tracked: index !== 7, pace: 0.55 + index % 4 * 0.2 }));
  const people = scenario === "sparse" ? known.slice(0, 2)
    : scenario === "large" ? Array.from({ length: 64 }, (_, index) => ({ ...known[index % 8]!, id: `p-${index + 1}`, name: index < 8 ? known[index]!.name : `${known[index % 8]!.name.split(" ")[0]} ${["Adeyemi", "Novak", "Silva", "Petrov", "Nakamura", "Dubois", "Mensah"][Math.floor(index / 8) - 1]}` }))
      : scenario === "long" ? known.map((person, index) => index === 0 ? { ...person, name: "Maximiliana Konstantinopoulou-Featherstonehaugh", role: "Client onboarding and renewals coordination" } : person)
        : known;
  const records: InsightRecords = { today, people, done: [], checkIns: [], reports: [], evidence: [], sessions: [], plans: [], overdue: [] };
  if (scenario === "empty") return records;
  const reach = scenario === "first" ? 5 : 200;
  const boost = scenario === "long" ? 40 : 1;
  for (const person of people) {
    for (let back = 0; back < reach; back += 1) {
      const date = shiftDay(today, -back);
      const key = `${person.id}:${date}`;
      const off = weekend(date);
      const roll = (name: string) => chance(`${name}:${key}`);
      if (scenario === "sparse" ? roll("off") < 0.8 : off ? roll("off") < 0.93 : roll("off") < 0.09) continue;
      const base = (kind: string, index: number) => ({ id: `${kind}-${person.id}-${date}-${index}`, personId: person.id, date });
      const count = (name: string, most: number) => Math.floor(roll(name) * (most + 1) * person.pace) * boost;
      for (let index = 0; index < count("done", 3); index += 1) records.done.push({ ...base("done", index), title: `${TASKS[Math.floor(roll(`title${index}`) * TASKS.length)]}`, late: roll(`late${index}`) < 0.12 });
      for (let index = 0; index < count("check", 4); index += 1) records.checkIns.push({ ...base("check", index), text: NOTES[Math.floor(roll(`note${index}`) * NOTES.length)]!, kind: KINDS[Math.floor(roll(`kind${index}`) ** 1.6 * KINDS.length)]!, substantive: roll(`sub${index}`) < 0.6 });
      if (off) continue;
      const minutes = Math.round((330 + roll("time") * 190) * (scenario === "long" ? 2.6 : 1));
      records.sessions.push({ ...base("session", 0), minutes: back === 0 ? Math.round(minutes * 0.6) : minutes, paused: Math.round(roll("pause") * 50), correction: roll("correct") < 0.012 });
      const status = roll("report");
      if (back > 0 && status > 0.1) records.reports.push({ ...base("report", 0), status: status < 0.17 ? "rejected" : back < 4 ? "pending_review" : "approved" });
      else if (back === 0) records.reports.push({ ...base("report", 0), status: "draft" });
      const planned = 1 + Math.floor(roll("plan") * 4);
      records.plans.push({ ...base("plan", 0), planned, done: Math.min(planned, Math.round(planned * (0.4 + roll("plan-done") * 0.6))) });
      if (person.tracked) for (let index = 0; index < 2 * (scenario === "large" ? 1 : 2); index += 1) {
        const total = 40 + Math.round(roll(`app${index}`) * 70);
        const first = Math.floor(roll(`name${index}`) * APPS.length);
        const split = Math.round(total * 0.6);
        records.evidence.push({ ...base("worktivity", index), source: "worktivity", title: "Activity block", summary: "", minutes: total, apps: [{ name: APPS[first]!, minutes: split }, { name: APPS[(first + 3) % APPS.length]!, minutes: Math.round(total * 0.25) }] });
      }
      for (let index = 0; index < Math.floor(roll("proof") * 3); index += 1) records.evidence.push({ ...base("github", index), source: index ? "ghl" : "github", title: index ? "Logged a call with the client" : "Pushed to the billing branch", summary: index ? "The call lasted eleven minutes." : "3 files changed.", minutes: 0, apps: [] });
    }
    if (scenario !== "sparse" && chance(`overdue:${person.id}`) > 0.45) for (let index = 0; index < 2; index += 1) records.overdue.push({ id: `overdue-${person.id}-${index}`, personId: person.id, title: TASKS[(index * 3 + person.id.length) % TASKS.length]!, due: shiftDay(today, -2 - index * 4) });
  }
  return records;
}

/** The Insights payload, counted from the records with the server's rules:
 * totals cover every day, the daily series cover workdays. */
export function insightsPayload(records: InsightRecords, range: "7d" | "30d" | "90d", personId = "", through = records.today) {
  const size = Number.parseInt(range, 10);
  const from = shiftDay(through, 1 - size);
  const before = { from: shiftDay(from, -size), through: shiftDay(from, -1) };
  const within = <T extends Base>(rows: T[], window = { from, through }, who = personId) => rows.filter((row) => row.date >= window.from && row.date <= window.through && (!who || row.personId === who));
  const sum = <T,>(rows: T[], pick: (row: T) => number) => rows.reduce((total, row) => total + pick(row), 0);
  const isActivity = (row: Evidence) => row.source === "worktivity";
  const facts = (window: { from: string; through: string }, who: string) => {
    const [done, checkIns, reports, evidence, plans] = [within(records.done, window, who), within(records.checkIns, window, who), within(records.reports, window, who), within(records.evidence, window, who), within(records.plans, window, who)];
    const state = (value: Report["status"]) => reports.filter((row) => row.status === value).length;
    return {
      outcomesCompleted: done.length, outcomesLate: done.filter((row) => row.late).length, outcomesOnTime: done.filter((row) => !row.late).length,
      updates: checkIns.length, substantiveUpdates: checkIns.filter((row) => row.substantive).length,
      eodSubmitted: state("pending_review") + state("approved"), eodApproved: state("approved"), eodRejected: state("rejected"),
      planned: sum(plans, (row) => row.planned), plannedCompleted: sum(plans, (row) => row.done),
      trackedMinutes: sum(evidence, (row) => row.minutes), evidenceActivity: evidence.filter(isActivity).length, evidenceOutput: evidence.filter((row) => !isActivity(row)).length,
      sessionsNeedingCorrection: within(records.sessions, window, who).filter((row) => row.correction).length,
    };
  };
  const days = Array.from({ length: size }, (_, index) => shiftDay(from, index)).filter((day) => !weekend(day));
  const day = (date: string, who: string) => {
    const one = { from: date, through: date };
    const { outcomesCompleted, updates, substantiveUpdates, eodSubmitted, evidenceActivity, evidenceOutput, trackedMinutes } = facts(one, who);
    return { date, outcomesCompleted, updates, substantiveUpdates, eodSubmitted, evidenceActivity, evidenceOutput, trackedMinutes, observedMinutes: sum(within(records.sessions, one, who), (row) => row.minutes) };
  };
  const rows = records.people.map((person) => ({ personId: person.id, displayName: person.name, roleProfile: person.role, ...facts({ from, through }, person.id), lastActivityAt: records.sessions.find((row) => row.personId === person.id)?.date.concat("T15:00:00.000Z") ?? null, commitmentRate: null }));
  const shown = rows.filter((row) => !personId || row.personId === personId);
  const totals = facts({ from, through }, personId);
  const kinds = new Map<string, number>();
  for (const row of within(records.checkIns)) kinds.set(row.kind, (kinds.get(row.kind) ?? 0) + 1);
  const apps = new Map<string, number>();
  for (const row of within(records.evidence)) for (const app of row.apps) apps.set(app.name, (apps.get(app.name) ?? 0) + app.minutes);
  const overdue = records.overdue.filter((row) => !personId || row.personId === personId).length;
  return {
    range, from, through,
    totals: { ...totals, activePeople: shown.filter((row) => row.outcomesCompleted || row.updates || row.eodSubmitted).length },
    previous: { ...facts(before, personId), activePeople: 0 },
    people: rows,
    series: days.map((date) => day(date, personId)),
    timeSeries: days.map((date) => {
      const each = records.people.filter((person) => !personId || person.id === personId).map((person) => ({ personId: person.id, displayName: person.name, minutes: sum(within(records.sessions, { from: date, through: date }, person.id), (row) => row.minutes) }));
      return { date, totalMinutes: sum(each, (row) => row.minutes), people: each.filter((row) => row.minutes) };
    }),
    peopleSeries: records.people.map((person) => ({ personId: person.id, days: days.map((date) => !personId || personId === person.id ? day(date, person.id) : day("", person.id)).map((entry, index) => ({ ...entry, date: days[index]! })) })),
    updateKinds: [...kinds].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count),
    topApps: [...apps].map(([name, minutes]) => ({ name, minutes })).sort((a, b) => b.minutes - a.minutes).slice(0, 6),
    overdueOpen: overdue,
    notes: {
      summary: "", wins: [],
      attention: [...(totals.outcomesLate ? [`${totals.outcomesLate} completed tasks landed after the recorded due date.`] : []), ...(personId || !totals.updates ? [] : ["2 workdays in the last seven days still have an unsubmitted EOD report."])],
      nextFocus: overdue ? ["Rebalance or close the overdue backlog."] : ["Keep the review queue clear and confirm the week's completed tasks."],
    },
    freshness: { generatedAt: new Date().toISOString() },
  };
}

/** Everything counted by day once: the payload for sixty people over ninety
 * days would otherwise filter the same rows thousands of times. */
function indexed(records: InsightRecords): (range: "7d" | "30d" | "90d", personId: string, through?: string) => ReturnType<typeof insightsPayload> {
  const answers = new Map<string, ReturnType<typeof insightsPayload>>();
  return (range, personId, through = records.today) => {
    const key = `${range}:${personId}:${through}`;
    const size = Number.parseInt(range, 10);
    const start = shiftDay(through, 1 - 2 * size);
    const near = <T extends Base>(rows: T[]) => rows.filter((row) => row.date >= start && row.date <= through);
    const answer = answers.get(key) ?? insightsPayload({ ...records, done: near(records.done), checkIns: near(records.checkIns), reports: near(records.reports), evidence: near(records.evidence), plans: near(records.plans), sessions: near(records.sessions) }, range, personId, through);
    answers.set(key, answer);
    return { ...answer, freshness: { generatedAt: new Date().toISOString() } };
  };
}

export function installInsightsPreview(scenario: InsightsScenario): () => void {
  // Everything below, and the records it scripts, is dropped from a release.
  if (!import.meta.env.DEV) return () => undefined;
  const passthrough = window.fetch;
  const log: PreviewRequest[] = window.__insightsRequests = [];
  const records = insightRecords(scenario);
  const payload = indexed(records);
  const reads = new Map<string, number>();
  setDebugSession({ token: "preview-local", expiresAt: new Date(Date.now() + 86_400_000).toISOString(), organizationId: "org-preview", apiBase: location.origin });
  const ok = (body: unknown) => ({ status: 200, body });
  const refuse = (status: number, error: string) => ({ status, body: { error } });
  const name = (id: string) => records.people.find((person) => person.id === id)?.name ?? "";
  const at = (date: string, hour: number) => new Date(`${date}T${String(hour).padStart(2, "0")}:10:00`).toISOString();

  const reportRow = (row: (typeof records.reports)[number]) => ({ id: row.id, person_id: row.personId, person: { id: row.personId, display_name: name(row.personId), email: "" }, report_date: row.date, status: row.status, title: "End-of-day report", markdown: "The preview keeps report states, not their text.", submitted_markdown: null, structured_report: null, metrics: null, submitted_at: row.status === "draft" ? null : at(row.date, 17), reviewed_at: null, manager_notes: null, created_at: at(row.date, 17), versions: [] });

  const read = (url: URL) => {
    const params = url.searchParams;
    const person = params.get("personId") ?? "";
    const limit = Number(params.get("limit") ?? 50);
    const from = params.get("date") ?? params.get("from") ?? "";
    const to = params.get("date") ?? params.get("to") ?? params.get("through") ?? "9999";
    const within = <T extends Base>(rows: T[]) => rows.filter((row) => (!person || row.personId === person) && row.date >= from && row.date <= to).sort((a, b) => b.date.localeCompare(a.date));
    if (url.pathname === "/api/work-os/admin/insights") {
      const answer = payload((params.get("range") ?? "7d") as "7d", person, params.get("through") ?? undefined);
      return ok(scenario === "partial" ? { ...answer, series: undefined, timeSeries: undefined, peopleSeries: undefined, overdueOpen: null, totals: { ...answer.totals, outcomesOnTime: undefined } } : answer);
    }
    if (url.pathname === "/api/work-os/admin/otto/records") {
      if (scenario === "denied") return refuse(403, "This needs an administrator.");
      const who = params.get("personIds");
      if ((Date.parse(to) - Date.parse(from)) / 86_400_000 > 30) return refuse(400, "record windows are limited to 31 local days");
      const source = params.get("source");
      const rows = [
        ...records.done.map((row) => ({ id: row.id, personId: row.personId, source: "task", date: row.date, text: `Completed: ${row.title}`, recordUrl: `/work-os/admin/tasks?task=${row.id}` })),
        ...records.checkIns.map((row) => ({ id: row.id, personId: row.personId, source: "update", date: row.date, text: row.text, recordUrl: `/work-os/admin/people/${row.personId}?update=${row.id}` })),
      ].filter((row) => row.personId === who && row.source === source && row.date >= from && row.date <= to).sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
      const offset = Number(params.get("cursor") ?? 0);
      return ok({ items: rows.slice(offset, offset + 50).map(({ date, ...row }, index) => ({ ...row, localDate: date, occurredAt: at(date, 10 + index % 6) })), nextCursor: rows.length > offset + 50 ? String(offset + 50) : null, total: rows.length });
    }
    if (url.pathname === "/api/work-os/evidence") {
      const rows = within(records.evidence).filter((row) => !params.get("source") || row.source === params.get("source"));
      return ok({ evidence: rows.slice(0, limit).map((row, index) => ({
        id: row.id, person_id: row.personId, task_id: null, evidence_date: row.date, source: row.source, title: row.title, summary: row.summary, url: null,
        metrics: row.source === "worktivity" ? { totalMinutes: row.minutes, topApps: row.apps } : null, created_at: at(row.date, 9 + index % 8), person: { id: row.personId, display_name: name(row.personId) },
      })) });
    }
    if (url.pathname === "/api/work-os/reports") {
      const scope = within(records.reports);
      const count = (value: string) => scope.filter((row) => row.status === value).length;
      const status = params.get("status");
      return ok({
        reports: scope.filter((row) => !status || row.status === status).slice(0, limit).map(reportRow),
        counts: { draft: count("draft"), pending_review: count("pending_review"), approved: count("approved"), rejected: count("rejected"), total: scope.length },
      });
    }
    if (url.pathname === "/api/work-os/people") return ok({ people: records.people.map((entry) => ({ id: entry.id, display_name: entry.name, email: "", active: true })), roleProfiles: [] });
    const detail = /^\/api\/work-os\/admin\/people\/([^/]+)$/.exec(url.pathname)?.[1];
    if (detail) {
      const entry = records.people.find((row) => row.id === detail);
      if (!entry) return refuse(404, "This person no longer exists.");
      return ok({ person: { id: entry.id, display_name: entry.name, email: "", active: true }, reports: records.reports.filter((row) => row.personId === detail).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14).map(reportRow), sessions: records.sessions.filter((row) => row.personId === detail && row.date > shiftDay(records.today, -14)).map((row) => {
        const start = Date.parse(at(row.date, 9));
        return { id: row.id, shift_date: row.date, state: "closed", clocked_in_at: new Date(start).toISOString(), clocked_out_at: new Date(start + (row.minutes + row.paused) * 60_000).toISOString(), paused_seconds: row.paused * 60, correction_status: row.correction ? "needs_correction" : "none" };
      }) });
    }
    if (url.pathname === "/api/work-os/tasks") {
      const late = params.get("overdue") === "true";
      const mine = (row: { personId: string }) => !person || row.personId === person;
      const rows = [
        ...(params.get("completed") === "true" ? [] : records.overdue.filter(mine).map((row) => ({ id: row.id, title: row.title, completed: false, due_date: row.due, date: row.due, personId: row.personId }))),
        ...(late || params.get("completed") === "false" ? [] : records.done.filter(mine).map((row) => ({ id: row.id, title: row.title, completed: true, due_date: row.date, date: row.date, personId: row.personId }))),
      ].sort((a, b) => b.date.localeCompare(a.date));
      const offset = Number(params.get("offset") ?? 0);
      const open = records.overdue.filter(mine).length;
      return ok({ tasks: rows.slice(offset, offset + limit).map((row) => ({ id: row.id, title: row.title, completed: row.completed, completed_at: row.completed ? at(row.date, 15) : null, due_date: row.due_date, workflow_status: "pending", labels: [], assignee_person_ids: [row.personId], created_at: at(shiftDay(row.date, -3), 9), completion_evidence: [], capabilities: {} })), nextOffset: rows.length > offset + limit ? offset + limit : null, summary: { open, overdue: open, overdueRecorded: open, completed: records.done.filter(mine).length, completedWeek: 0 } });
    }
    const task = /^\/api\/work-os\/tasks\/([^/]+)$/.exec(url.pathname)?.[1];
    if (task) {
      const row = [...records.done.map((entry) => ({ ...entry, due: entry.date, completed: true })), ...records.overdue.map((entry) => ({ ...entry, date: entry.due, completed: false }))].find((entry) => entry.id === decodeURIComponent(task));
      return row ? ok({ task: { id: row.id, title: row.title, completed: row.completed, completed_at: row.completed ? at(row.date, 15) : null, due_date: row.due, workflow_status: "pending", labels: [], assignee_person_ids: [row.personId], created_at: at(shiftDay(row.date, -3), 9), completion_evidence: [], capabilities: {} }, subtasks: [], assignee_ghl: [] }) : refuse(404, "This task no longer exists.");
    }
    if (url.pathname === "/api/work-os/admin/activity-intervals") return ok({ intervals: [] });
    if (url.pathname === "/api/work-os/admin/tasks/calendar") return ok({ from: params.get("from"), to: params.get("to"), days: [] });
    return refuse(503, "This preview has no answer for that read.");
  };

  window.fetch = async (input, init) => {
    const request = input instanceof Request ? input : null;
    const url = new URL(request?.url ?? String(input), location.href);
    if (!url.pathname.startsWith("/api/work-os/")) return passthrough(input, init);
    const method = init?.method ?? request?.method ?? "GET";
    const path = url.pathname + url.search;
    await new Promise((resolve) => window.setTimeout(resolve, scenario === "slow" ? 2_000 : 160));
    const primary = url.pathname === "/api/work-os/admin/insights";
    const load = reads.get(url.pathname) ?? 0;
    reads.set(url.pathname, load + 1);
    if (scenario === "loading" && primary) { log.push({ method, path, status: 0 }); return new Promise<Response>(() => undefined); }
    const failing = window.__insightsFail ? url.pathname.includes(window.__insightsFail) : primary && ((scenario === "error" && load < 2) || (scenario === "stale" && load > 0));
    const answer = method !== "GET" ? refuse(403, "The preview refuses every write.") : failing ? refuse(503, "The record did not answer.") : read(url);
    log.push({ method, path, status: answer.status });
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { "Content-Type": "application/json" } });
  };
  return () => {
    window.fetch = passthrough;
    setDebugSession(null);
  };
}
