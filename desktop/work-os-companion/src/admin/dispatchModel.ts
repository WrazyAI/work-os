import { CONCERN_KINDS, concernKindLabel } from "@wrazy/work-os-shared/admin-concerns";
import type { AdminReadiness } from "@wrazy/work-os-shared/admin-readiness";
import type {
  AdminConcernSummary,
  AdminOverview,
  AdminOverviewActivity,
  AdminOverviewPerson,
  AdminSection,
  AdminSectionFocus,
  AttendanceState,
  EvidenceRow,
  WorkOsReportRow,
} from "./types";

/** What Dispatch says about one overview snapshot.
 *
 * Everything here is derived from records the server already sent. A sentence
 * names a person only when the snapshot itself ties that person to the issue,
 * and counts from different categories are never added together: one missing
 * report can also be an employee concern. */

export type DecisionKind = "evidence" | "reports" | "missing" | "concerns" | "tasks" | "setup" | "connection" | "other";

export interface DispatchTarget {
  section: AdminSection;
  focus?: AdminSectionFocus;
}

export interface Decision {
  /** The server's code, kept as the stable selection key across refreshes. */
  code: string;
  kind: DecisionKind;
  severity: "info" | "warn" | "error";
  count: number;
  /** Queue row and lead headline. */
  title: string;
  /** What the count counts, e.g. "2 people". */
  countLabel: string;
  /** What happened, from the snapshot alone. */
  summary: string;
  /** Why someone should act. */
  reason: string;
  /** The period or scope the count covers. */
  scope: string;
  action: string;
  /** Null when the affected people live only in this snapshot, so the action
   * opens the details panel instead of a page that cannot filter to them. */
  target: DispatchTarget | null;
}

export function plural(value: number, singular: string, pluralForm = `${singular}s`) {
  return `${value.toLocaleString("en-US")} ${value === 1 ? singular : pluralForm}`;
}

/** "Ana", "Ana and Ben", "Ana, Ben and 3 others". */
export function nameList(names: string[], shown = 2) {
  if (names.length <= shown) return names.join(" and ");
  if (names.length === shown + 1 && shown < 3) return `${names.slice(0, shown).join(", ")} and ${names[shown]}`;
  return `${names.slice(0, shown).join(", ")} and ${names.length - shown} others`;
}

/** Calendar dates are workdays, not instants: format them in UTC so an
 * administrator west of Greenwich never reads the day before. */
export function workday(value: string | null | undefined, style: "short" | "long" | "weekday" = "short") {
  const parsed = Date.parse(`${value ?? ""}T12:00:00Z`);
  if (!Number.isFinite(parsed)) return "—";
  return new Date(parsed).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    ...(style === "long" ? { weekday: "long" } : style === "weekday" ? { weekday: "short" } : {}),
  });
}

export function duration(minutes: number) {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  if (!hours) return `${total}m`;
  return total % 60 ? `${hours}h ${total % 60}m` : `${hours}h`;
}

/** How long a report has waited, measured at the snapshot. */
export function waitingFor(since: string | null, at: string) {
  const elapsed = Date.parse(at) - Date.parse(since ?? "");
  if (!Number.isFinite(elapsed) || elapsed < 0) return null;
  const hours = Math.floor(elapsed / 3_600_000);
  if (hours < 1) return "less than an hour";
  return hours < 24 ? plural(hours, "hour") : plural(Math.floor(hours / 24), "day");
}

export function missingReportPeople(data: AdminOverview) {
  return data.people
    .flatMap((person) => {
      const days = person.eodOutstanding?.days ?? 0;
      if (days <= 0) return [];
      const latest = person.eodOutstanding?.latest as { date?: unknown } | null | undefined;
      return [{
        personId: person.personId,
        name: person.displayName,
        days,
        latest: typeof latest?.date === "string" ? latest.date.slice(0, 10) : null,
      }];
    })
    .sort((left, right) => right.days - left.days || left.name.localeCompare(right.name));
}

/** The overview and older cached snapshots spell two codes differently. */
function canonical(code: string) {
  if (code === "reports_pending") return "reports_pending_review";
  if (code === "disputed_evidence") return "evidence_disputed";
  return code;
}

const KIND: Record<string, DecisionKind> = {
  readiness_blocked: "setup",
  evidence_disputed: "evidence",
  reports_pending_review: "reports",
  eod_outstanding: "missing",
  employee_concerns: "concerns",
  tasks_overdue: "tasks",
};

/** Severity comes from the server. Within one severity the order is fixed, so
 * Previous and Next never reshuffle because a count moved between two polls. */
const ORDER: DecisionKind[] = ["setup", "connection", "evidence", "reports", "missing", "concerns", "tasks", "other"];
const SEVERITY = { error: 0, warn: 1, info: 2 } as const;

/** A signal this build doesn't know keeps its own name instead of a guess. */
function label(code: string) {
  const text = code.replaceAll("_", " ").replaceAll(".", " ").trim();
  return text ? text[0]!.toUpperCase() + text.slice(1) : "Needs a decision";
}

function sectionFromHref(href: string | null): AdminSection {
  const tail = href?.replace(/\/$/, "").split("/").pop();
  const known: AdminSection[] = ["people", "tasks", "review", "insights", "evidence", "settings"];
  return known.find((section) => section === tail) ?? "people";
}

/** Settings has one page per concern; a missing provider secret belongs with
 * Connections, a switched-off capability with Features. */
function setupPage(issues: AdminReadiness["issues"]) {
  const codes = issues.filter((issue) => issue.severity === "blocked").map((issue) => issue.code);
  if (codes.length && codes.every((code) => code.startsWith("feature."))) return "features";
  if (codes.length && codes.every((code) => /provider|connection/.test(code))) return "connections";
  return "workspace-status";
}

export function buildDecisions(
  data: AdminOverview,
  attention: AdminOverview["attention"],
  extra: { issues?: AdminReadiness["issues"]; concerns?: AdminConcernSummary | null } = {},
): Decision[] {
  const { counts } = data;
  const day = workday(data.date);
  const items = attention.filter((item) => item.count > 0);
  const pending = extra.concerns?.counts.pending ?? 0;
  if (pending > 0) {
    items.push({ code: "employee_concerns", severity: "warn", count: pending, message: "", href: null });
  }

  const decisions = items.map((item): Decision => {
    const code = canonical(item.code);
    const kind = KIND[code] ?? "other";
    const base = { code, kind, severity: item.severity, count: item.count };
    if (kind === "evidence") {
      return {
        ...base,
        title: "Disputed evidence",
        countLabel: plural(item.count, "record"),
        summary: `${plural(item.count, "evidence record")} from ${day} ${item.count === 1 ? "has" : "have"} been disputed.`,
        reason: "The record stays disputed until someone checks it against its source.",
        scope: `Evidence dated ${day}`,
        action: "Review evidence",
        target: { section: "evidence", focus: { evidenceCorrection: "disputed", evidenceDate: data.date } },
      };
    }
    if (kind === "reports") {
      const waiting = waitingFor(counts.pendingReviewOldestAt, data.generatedAt);
      return {
        ...base,
        title: "Reports to review",
        countLabel: plural(item.count, "report"),
        summary: waiting
          ? `${plural(item.count, "EOD report")} submitted. ${item.count === 1 ? "It has" : "The oldest has"} waited ${waiting}.`
          : `${plural(item.count, "EOD report")} submitted and waiting for you.`,
        reason: "A submitted report stays open until an administrator approves it or asks for changes.",
        scope: "Every submitted report still waiting, whatever its date",
        action: "Review reports",
        target: { section: "review", focus: { reportsFrom: reportsFrom(data) } },
      };
    }
    if (kind === "missing") {
      const people = missingReportPeople(data);
      const days = counts.eodOutstandingDays;
      const span = days > 0 ? ` for ${plural(days, "workday")}${people.length > 1 ? " in total" : ""}` : "";
      return {
        ...base,
        title: "Missing reports",
        count: people.length || item.count,
        countLabel: plural(people.length || item.count, "person", "people"),
        summary: people.length
          ? `${nameList(people.map((person) => person.name))} ${people.length === 1 ? "is" : "are"} missing reports${span}.`
          : `${plural(item.count, "person", "people")} ${item.count === 1 ? "is" : "are"} missing reports${span}.`,
        reason: "These workdays have recorded work or a plan, but no submitted EOD report.",
        scope: "The seven days before today",
        action: "See who’s missing",
        target: null,
      };
    }
    if (kind === "tasks") {
      return {
        ...base,
        title: "Overdue tasks",
        countLabel: plural(item.count, "task"),
        summary: `${item.count.toLocaleString("en-US")} of ${plural(Math.max(counts.tasksOpen, item.count), "open task")} ${item.count === 1 ? "is" : "are"} past the due date.`,
        reason: "Each one needs to be finished, reassigned or given a new date.",
        scope: `Open tasks due before ${day}`,
        action: "Open overdue tasks",
        target: { section: "tasks", focus: { taskView: "open", taskSort: "overdue" } },
      };
    }
    if (kind === "concerns") {
      const people = extra.concerns?.counts.pendingPeople ?? 0;
      return {
        ...base,
        title: "Employee concerns",
        countLabel: plural(item.count, "concern"),
        summary: `${plural(item.count, "concern")}${people > 0 ? ` across ${plural(people, "person", "people")}` : ""} ${item.count === 1 ? "is" : "are"} still open.`,
        reason: "A concern stays open until its condition clears or an administrator resolves it.",
        scope: "All unresolved concerns",
        action: "Open concerns",
        target: {
          section: "people",
          focus: {
            peopleView: "concerns",
            ...(item.count === 1 && extra.concerns?.latest ? { concernId: extra.concerns.latest.id } : {}),
          },
        },
      };
    }
    if (kind === "setup") {
      const page = setupPage(extra.issues ?? []);
      const connection = page === "connections";
      return {
        ...base,
        kind: connection ? "connection" : "setup",
        title: connection ? "Connection is blocked" : "Setup is blocked",
        countLabel: plural(item.count, "blocker"),
        summary: `${plural(item.count, connection ? "connection setting" : "setting")} ${item.count === 1 ? "is" : "are"} stopping the full employee workflow.`,
        reason: "Employees can’t use the affected features until this is fixed.",
        scope: "Workspace configuration",
        action: connection ? "Open connections" : "Open settings",
        target: { section: "settings", focus: { settingsPage: page } },
      };
    }
    const section = sectionFromHref(item.href);
    return {
      ...base,
      title: label(code),
      countLabel: plural(item.count, "record"),
      summary: item.message || "The workspace flagged this without a description.",
      reason: "The workspace flagged this for an administrator.",
      scope: "As of the last update",
      action: "Open record",
      target: { section, focus: { fresh: true } },
    };
  });
  return decisions.sort((left, right) =>
    (SEVERITY[left.severity] ?? 3) - (SEVERITY[right.severity] ?? 3)
    || ORDER.indexOf(left.kind) - ORDER.indexOf(right.kind)
    || left.code.localeCompare(right.code));
}

/** Review normally looks back thirty days of report dates. The count here has no
 * such limit, and the snapshot says only when the oldest report was submitted,
 * not which workday it is for. A year before that covers a report submitted
 * late, so nothing counted here is missing there. */
export function reportsFrom(data: AdminOverview) {
  const today = Date.parse(`${data.date}T00:00:00Z`);
  const oldest = Date.parse(data.counts.pendingReviewOldestAt ?? "");
  const start = Number.isFinite(oldest) ? Math.min(oldest, today) : today;
  return new Date(start - 365 * 86_400_000).toISOString().slice(0, 10);
}

/** Names the people behind a count, but only when the records account for all
 * of it. A partial read keeps the general sentence instead of blaming whoever
 * happened to load. */
export function evidenceSummary(rows: EvidenceRow[], count: number, day: string, source: (value: string) => string) {
  const names = [...new Set(rows.map((row) => row.person?.display_name).filter((name): name is string => !!name))];
  if (rows.length !== count || !names.length || rows.some((row) => !row.person?.display_name)) return null;
  const sources = [...new Set(rows.map((row) => source(row.source)))];
  const label = sources.length === 1 ? `${sources[0]} record${count === 1 ? "" : "s"}` : "records";
  return count === 1
    ? `${names[0]}’s ${label} from ${day} has been disputed.`
    : `${count} ${label} from ${day} have been disputed: ${nameList(names)}.`;
}

export function reportSummary(rows: WorkOsReportRow[], count: number, waiting: string | null) {
  const names = [...new Set(rows.map((row) => row.person?.display_name).filter((name): name is string => !!name))];
  if (rows.length !== count || !names.length || rows.some((row) => !row.person?.display_name)) return null;
  const lead = `${nameList(names)} submitted ${count === 1 ? "an EOD report" : plural(count, "EOD report")}.`;
  return waiting ? `${lead} ${count === 1 ? "It has" : "The oldest has"} waited ${waiting}.` : lead;
}

export function concernKinds(concerns: AdminConcernSummary | null) {
  if (!concerns) return [];
  return CONCERN_KINDS
    .map((kind) => ({ kind, count: concerns.pendingByKind[kind] ?? 0 }))
    .filter((entry) => entry.count > 0)
    .sort((left, right) => right.count - left.count)
    .map((entry) => ({ ...entry, label: concernKindLabel(entry.kind) }));
}

export interface Selection { code: string | null; index: number }

/** The selected issue after any refresh. A record that was dealt with leaves
 * the queue, so the desk moves to whatever now holds its place. */
export function resolveSelection(decisions: Decision[], selection: Selection): number {
  if (!decisions.length) return -1;
  const found = decisions.findIndex((decision) => decision.code === selection.code);
  return found >= 0 ? found : Math.min(Math.max(selection.index, 0), decisions.length - 1);
}

/* Team ------------------------------------------------------------------- */

export type TeamFilter = "all" | "on_shift" | "paused" | "off_shift" | "unknown";
export const TEAM_FILTERS: Array<{ id: TeamFilter; label: string }> = [
  { id: "all", label: "Everyone" },
  { id: "on_shift", label: "On shift" },
  { id: "paused", label: "Paused" },
  { id: "off_shift", label: "Off shift" },
  { id: "unknown", label: "Not observed" },
];

/** Every group is exclusive, as on People: a paused person is counted under
 * Paused and never under On shift as well. */
export function inTeamFilter(state: AttendanceState, filter: TeamFilter) {
  if (filter === "all") return true;
  return state === (filter === "on_shift" ? "active" : filter);
}

/** The server's on-shift total also counts paused people. Every page states
 * them apart: "4 on shift, 1 paused". */
export function onShiftNow(counts: { onShift: number; paused: number }) {
  return Math.max(0, counts.onShift - counts.paused);
}

const STATE_ORDER: AttendanceState[] = ["active", "paused", "off_shift", "unknown"];

export function teamNow(people: AdminOverviewPerson[]) {
  const sorted = [...people].sort((left, right) =>
    STATE_ORDER.indexOf(left.attendance.state) - STATE_ORDER.indexOf(right.attendance.state)
    || left.displayName.localeCompare(right.displayName));
  const count = (filter: TeamFilter) => people.filter((person) => inTeamFilter(person.attendance.state, filter)).length;
  return {
    people: sorted,
    total: people.length,
    counts: { all: people.length, on_shift: count("on_shift"), paused: count("paused"), off_shift: count("off_shift"), unknown: count("unknown") } satisfies Record<TeamFilter, number>,
    onShift: sorted.filter((person) => inTeamFilter(person.attendance.state, "on_shift")),
    /** On-shift people whose last observation is older than ten minutes. */
    lastKnown: sorted.filter((person) => inTeamFilter(person.attendance.state, "on_shift") && person.attendance.freshness !== "fresh").length,
  };
}

/** The person's own schedule in their own timezone, or a plain statement that
 * none is recorded. Off shift is never inferred from it. */
export function scheduleLabel(person: AdminOverviewPerson) {
  const schedule = person.schedule;
  if (!schedule) return "No schedule recorded";
  const zone = schedule.timezone.split("/").pop()?.replaceAll("_", " ") ?? schedule.timezone;
  if (schedule.arrangement === "flexible" || !schedule.start || !schedule.end) return `Flexible hours, ${zone}`;
  return `${schedule.start}–${schedule.end}, ${zone}`;
}

/* Workdays --------------------------------------------------------------- */

export type MetricKey = "completed" | "updates" | "recaps" | "evidence";

export interface MetricInfo {
  id: MetricKey;
  label: string;
  one: string;
  many: string;
  definition: string;
  action: string;
}

export const METRICS: MetricInfo[] = [
  { id: "completed", label: "Tasks completed", one: "task completed", many: "tasks completed", definition: "Completion events in the task record, on the day they happened.", action: "Open completed tasks" },
  { id: "updates", label: "Check-ins", one: "check-in", many: "check-ins", definition: "Every check-in an employee sent, including short ones.", action: "Open People" },
  { id: "recaps", label: "Recaps", one: "recap", many: "recaps", definition: "Activity recaps that finished generating, reviewed or not.", action: "Open recaps" },
  { id: "evidence", label: "Evidence records", one: "evidence record", many: "evidence records", definition: "Records from connected sources, including Worktivity activity.", action: "Open Evidence" },
];

export interface Workday {
  date: string;
  completed: number;
  updates: number;
  recaps: number;
  evidence: number;
  /** Null when the snapshot carries no session record for this workday. */
  minutes: number | null;
  /** The snapshot's own date, still in progress. */
  today: boolean;
}

export interface MetricTrend {
  total: number;
  average: number;
  priorTotal: number;
  priorAverage: number | null;
  /** Change in the daily average, null when there is nothing to compare. */
  change: number | null;
  best: Workday | null;
  above: number;
}

export interface WorkdayTrends {
  days: Workday[];
  recent: Workday[];
  prior: Workday[];
  metrics: Record<MetricKey, MetricTrend>;
  minutes: { total: number; prior: number; priorDays: number };
}

const mean = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

/** The last seven workdays against up to seven before them. An older server
 * sends ten workdays, so the two periods can differ in length; comparing daily
 * averages stays fair either way, and the copy names the real length. */
export function workdayTrends(data: AdminOverview): WorkdayTrends {
  const minutes = new Map(data.timeSeries.map((point) => [point.date, point.totalMinutes]));
  const days = data.series.map((point): Workday => ({
    ...point,
    minutes: minutes.get(point.date) ?? null,
    today: point.date === data.date,
  }));
  const recent = days.slice(-7);
  const prior = days.slice(0, -7).slice(-7);
  const trend = (key: MetricKey): MetricTrend => {
    const values = recent.map((day) => day[key]);
    const priorValues = prior.map((day) => day[key]);
    const average = mean(values);
    const priorAverage = prior.length ? mean(priorValues) : null;
    const high = Math.max(0, ...values);
    return {
      total: values.reduce((sum, value) => sum + value, 0),
      average,
      priorTotal: priorValues.reduce((sum, value) => sum + value, 0),
      priorAverage,
      change: priorAverage ? Math.round(((average - priorAverage) / priorAverage) * 100) : null,
      best: high > 0 ? [...recent].reverse().find((day) => day[key] === high) ?? null : null,
      above: values.filter((value) => value > average).length,
    };
  };
  const sum = (list: Workday[]) => list.reduce((total, day) => total + (day.minutes ?? 0), 0);
  return {
    days,
    recent,
    prior,
    metrics: { completed: trend("completed"), updates: trend("updates"), recaps: trend("recaps"), evidence: trend("evidence") },
    minutes: { total: sum(recent), prior: sum(prior), priorDays: prior.length },
  };
}

export function changeLabel(trend: MetricTrend, priorDays: number) {
  if (!priorDays) return "No earlier workdays to compare";
  if (trend.change === null) return `None in the ${plural(priorDays, "workday")} before`;
  if (trend.change === 0) return `Same daily average as the ${plural(priorDays, "workday")} before`;
  return `${Math.abs(trend.change)}% ${trend.change > 0 ? "more" : "fewer"} per day than the ${plural(priorDays, "workday")} before`;
}

export const oneDecimal = (value: number) => (Math.round(value * 10) / 10).toLocaleString("en-US");

/** Session minutes per teammate over the given workdays, largest first. */
export function observedByPerson(data: AdminOverview, dates: string[]) {
  const wanted = new Set(dates);
  const totals = new Map<string, { personId: string; name: string; minutes: number }>();
  for (const point of data.timeSeries) {
    if (!wanted.has(point.date)) continue;
    for (const person of point.people) {
      const entry = totals.get(person.personId) ?? { personId: person.personId, name: person.name, minutes: 0 };
      entry.minutes += person.minutes;
      totals.set(person.personId, entry);
    }
  }
  return [...totals.values()].sort((left, right) => right.minutes - left.minutes || left.name.localeCompare(right.name));
}

/* Activity --------------------------------------------------------------- */

export const ACTIVITY_LABEL: Record<AdminOverviewActivity["kind"], string> = {
  update: "Check-in",
  recap: "Recap",
  task_completed: "Task completed",
  evidence: "Evidence",
  eod_submitted: "EOD report",
};

/** The record behind one entry. The server prefixes each id with its own
 * record type, so a report or recap opens itself rather than a list. */
export function activityDestination(item: AdminOverviewActivity): DispatchTarget & { label: string } {
  const personId = item.personId ?? undefined;
  const recordId = /^(?:report|recap):(.+)$/.exec(item.id)?.[1];
  const person = personId ? { personId } : undefined;
  if (item.kind === "eod_submitted") {
    return { section: "review", focus: recordId ? { reportId: recordId, ...person } : person, label: "Open report" };
  }
  if (item.kind === "recap" && recordId) {
    return { section: "tasks", focus: { taskRecordView: "recaps", recapId: recordId }, label: "Open recap" };
  }
  if (item.kind === "task_completed") {
    return { section: "tasks", focus: { ...person, taskView: "completed" }, label: "Open completed tasks" };
  }
  if (item.kind === "evidence") return { section: "evidence", focus: person, label: "Open evidence" };
  return { section: "people", focus: person, label: person ? "Open person" : "Open People" };
}

/* Today and sources ------------------------------------------------------- */

const SUBMITTED = new Set(["submitted", "pending_review", "approved"]);

export function dayClose(data: AdminOverview) {
  const submitted = data.people.filter((person) => SUBMITTED.has(person.eodToday ?? ""));
  return {
    submitted: submitted.length,
    total: data.people.length,
    drafted: data.counts.reportsDraftedToday,
    rows: [...data.people].sort((left, right) =>
      Number(SUBMITTED.has(left.eodToday ?? "")) - Number(SUBMITTED.has(right.eodToday ?? ""))
      || left.displayName.localeCompare(right.displayName)),
  };
}

export function eodLabel(status: string | null) {
  if (status === "approved") return "Approved";
  if (status === "submitted" || status === "pending_review") return "Waiting for review";
  if (status === "draft") return "Draft";
  if (status === "rejected") return "Changes requested";
  return "Not submitted";
}

export interface SourceRow { id: string; label: string; at: string | null; detail: string }

export function sourceRows(data: AdminOverview): SourceRow[] {
  const { freshness, counts } = data;
  return [
    { id: "tasks", label: "Tasks", at: freshness.niftySyncedAt, detail: `${plural(counts.tasksOpen, "open task")}, ${freshness.niftyTasksToday} created today` },
    { id: "worktivity", label: "Worktivity", at: freshness.worktivityObservedAt, detail: `${plural(counts.evidenceActivityToday, "activity record")} today` },
    { id: "github", label: "GitHub", at: freshness.githubLastEventAt, detail: `${plural(freshness.githubEventsToday, "event")} today` },
    { id: "plans", label: "Daily plans", at: freshness.lastPlanAt, detail: "Latest saved plan" },
    { id: "eod", label: "EOD reports", at: freshness.lastReportSubmittedAt, detail: `${plural(counts.reportsSubmittedToday, "report")} submitted today` },
  ];
}
