import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { parseAdminRecordHref } from "../../adminOtto/recordLinks";
import { ApiRequestError } from "../../api";
import {
  ADMIN_DETAIL_STALE_MS, adminKeys, evidenceSourceLabel, fetchAdminEvidence, fetchAdminReports, fetchAdminTasks,
  fetchInsightRecords, fetchPersonDetail, type AdminTaskRow,
} from "../data";
import { shiftDay } from "../docketDates";
import type { AdminSection, AdminSectionFocus, EvidenceRow, WorkOsReportRow } from "../types";
import { hours, type Member } from "./model";

/** The records behind one figure: who, which days, and what kind. Everything
 * here is a read the administration API already offers, asked for only when a
 * record is opened. */

export type SourceKind = "tasks" | "time" | "checkins" | "reports" | "evidence" | "apps";
export interface SourceScope {
  personId: string;
  kind: SourceKind;
  from: string;
  to: string;
  /** The figure that opened it, for returning focus. */
  opener: string;
  /** The first row in view. */
  row?: number;
}
export interface Target { section: AdminSection; focus: AdminSectionFocus }
export type OpenSection = (section: AdminSection, focus?: AdminSectionFocus) => void;

export const SOURCES: ReadonlyArray<{ kind: SourceKind; label: string; owner: string }> = [
  { kind: "tasks", label: "Tasks completed", owner: "Tasks & Recaps" },
  { kind: "time", label: "Sessions", owner: "People" },
  { kind: "checkins", label: "Check-ins", owner: "People" },
  { kind: "reports", label: "Reports", owner: "EOD Review" },
  { kind: "evidence", label: "Evidence", owner: "Evidence" },
  { kind: "apps", label: "Apps & sites", owner: "Evidence" },
];

/** The page that owns these records, opened on the same person and days. */
export function ownerTarget({ kind, personId, from, to }: Omit<SourceScope, "opener">): Target {
  if (kind === "tasks") return { section: "tasks", focus: { personId, taskView: "completed" } };
  if (kind === "reports") return { section: "review", focus: { personId, reportsFrom: from, reportsTo: to } };
  if (kind === "evidence") return { section: "evidence", focus: { personId, evidenceDate: from, evidenceThrough: to } };
  if (kind === "apps") return { section: "evidence", focus: { personId, evidenceSource: "worktivity", evidenceDate: from, evidenceThrough: to } };
  return { section: "people", focus: { personId } };
}

export interface SourceRow {
  id: string;
  day: string;
  /** An instant, printed in the reader's own time. */
  at: string | null;
  title: string;
  detail: string | null;
  value: string | null;
  target: Target | null;
}

const cleanDay = (value: string) => value.slice(0, 10);
const byRecent = (a: SourceRow, b: SourceRow) => b.day.localeCompare(a.day) || (b.at ?? "").localeCompare(a.at ?? "");

/* Tasks and check-ins ------------------------------------------------------ */

const SPAN = 31;
/** The projection answers at most 31 days at a time. Newest first, matching
 * the order the rows are read in. */
export function recordWindows(from: string, to: string): Array<{ from: string; through: string }> {
  const windows: Array<{ from: string; through: string }> = [];
  for (let through = to; through >= from;) {
    const start = shiftDay(through, 1 - SPAN);
    const first = start < from ? from : start;
    windows.push({ from: first, through });
    through = shiftDay(first, -1);
  }
  return windows;
}

type ProjectedPage = { rows: SourceRow[]; next: { window: number; cursor?: string } | null };

/** Reads on until one page of matching rows is in hand, so an older server
 * that ignores `source` costs a few reads and never an empty screen. */
async function projectedPage(scope: SourceScope, start: { window: number; cursor?: string }): Promise<ProjectedPage> {
  const windows = recordWindows(scope.from, scope.to);
  const source = scope.kind === "tasks" ? "task" as const : "update" as const;
  const rows: SourceRow[] = [];
  let at: ProjectedPage["next"] = start;
  for (let reads = 0; at && reads < 6 && rows.length < 25; reads += 1) {
    const page = await fetchInsightRecords({ personId: scope.personId, ...windows[at.window]!, source, cursor: at.cursor });
    for (const item of page.items) {
      if (item.source !== source) continue;
      const done = source === "task" ? /^Completed: (.*)$/s.exec(item.text) : null;
      if (source === "task" && !done) continue;
      const target = source === "task" ? parseAdminRecordHref(item.recordUrl) : null;
      rows.push({ id: item.id, day: item.localDate, at: item.occurredAt, title: done?.[1] ?? item.text, detail: null, value: null, target });
    }
    at = page.nextCursor ? { window: at.window, cursor: page.nextCursor }
      : at.window + 1 < windows.length ? { window: at.window + 1 } : null;
  }
  return { rows, next: at };
}

/* Evidence and apps -------------------------------------------------------- */

const EVIDENCE_LIMIT = 500;
/** The evidence read stops at 500 rows. A full answer is split by date until
 * every part fits, so nothing at the far end of a long range goes missing. */
export async function readEvidence(personId: string, from: string, to: string, source = ""): Promise<{ rows: EvidenceRow[]; capped: boolean }> {
  const { evidence } = await fetchAdminEvidence({ personId, from, to, source, limit: String(EVIDENCE_LIMIT) });
  if (evidence.length < EVIDENCE_LIMIT) return { rows: evidence, capped: false };
  if (from >= to) return { rows: evidence, capped: true };
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
  const middle = shiftDay(from, Math.floor(days / 2));
  const [later, earlier] = await Promise.all([readEvidence(personId, shiftDay(middle, 1), to, source), readEvidence(personId, from, middle, source)]);
  return { rows: [...later.rows, ...earlier.rows], capped: later.capped || earlier.capped };
}

export interface AppUse { name: string; minutes: number }
const minutesOf = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;

/** The same sum the server makes for the team: named minutes per entry. Time
 * an entry recorded without naming an app stays in `other`. */
export function appUse(rows: readonly EvidenceRow[]): { apps: AppUse[]; other: number; total: number } {
  const apps = new Map<string, number>();
  let total = 0;
  for (const row of rows) {
    if (row.source !== "worktivity") continue;
    total += minutesOf(Number(row.metrics?.totalMinutes));
    const list = Array.isArray(row.metrics?.topApps) ? row.metrics.topApps as Array<{ name?: unknown; minutes?: unknown }> : [];
    for (const app of list) {
      const name = typeof app?.name === "string" ? app.name.trim() : "";
      const minutes = minutesOf(Number(app?.minutes));
      if (name && minutes) apps.set(name, (apps.get(name) ?? 0) + minutes);
    }
  }
  const named = [...apps].map(([name, minutes]) => ({ name, minutes: Math.round(minutes) })).filter((app) => app.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
  const rounded = Math.round(total);
  return { apps: named, total: rounded, other: Math.max(0, rounded - named.reduce((sum, app) => sum + app.minutes, 0)) };
}

export function useAppUse(personId: string, from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: adminKeys.insightRecords("apps", personId, from, to),
    queryFn: () => readEvidence(personId, from, to, "worktivity"),
    staleTime: ADMIN_DETAIL_STALE_MS,
    enabled,
  });
}

function evidenceRows(rows: readonly EvidenceRow[], apps: boolean): SourceRow[] {
  return rows.map((row) => {
    const minutes = minutesOf(Number(row.metrics?.totalMinutes));
    const names = Array.isArray(row.metrics?.topApps)
      ? (row.metrics.topApps as Array<{ name?: unknown }>).map((app) => app?.name).filter((name): name is string => typeof name === "string" && !!name.trim()) : [];
    const day = cleanDay(row.evidence_date);
    return {
      id: row.id,
      day,
      at: row.recorded_at ?? row.created_at,
      title: row.title,
      detail: [apps ? names.slice(0, 4).join(", ") : evidenceSourceLabel(row.source), apps ? "" : row.summary].filter(Boolean).join(" · ") || null,
      value: row.source === "worktivity" && minutes ? hours(minutes) : null,
      target: { section: "evidence" as const, focus: { personId: row.person_id ?? undefined, evidenceSource: row.source, evidenceDate: day } },
    };
  }).sort(byRecent);
}

/* Reports ------------------------------------------------------------------ */

export const REPORT_STATE: Record<WorkOsReportRow["status"], string> = { draft: "Draft", pending_review: "Awaiting review", approved: "Approved", rejected: "Returned" };

function reportRows(rows: readonly WorkOsReportRow[]): SourceRow[] {
  return rows.filter((row) => row.status !== "draft").map((row) => ({
    id: row.id,
    day: cleanDay(row.report_date),
    at: row.submitted_at,
    title: row.title || "End-of-day report",
    detail: REPORT_STATE[row.status],
    value: null,
    target: { section: "review" as const, focus: { reportId: row.id, personId: row.person_id ?? undefined, reportsFrom: cleanDay(row.report_date) } },
  })).sort(byRecent);
}

/* Sessions ----------------------------------------------------------------- */

const text = (value: unknown) => typeof value === "string" && value ? value : null;
/** Insights keeps each workday's session total for the whole range. Clock
 * times come from the person's record, which goes back two weeks. */
export function sessionRows(member: Pick<Member, "id" | "days">, scope: Pick<SourceScope, "from" | "to">, sessions: ReadonlyArray<Record<string, unknown>>): SourceRow[] {
  // Insights totals session time over workdays, so a weekend session is not
  // one of the records behind it.
  const within = (day: string) => day >= scope.from && day <= scope.to && ![0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());
  const rows: SourceRow[] = [];
  const timed = new Set<string>();
  for (const session of sessions) {
    const day = cleanDay(text(session.shift_date) ?? "");
    const start = text(session.clocked_in_at);
    if (!within(day) || !start) continue;
    const end = text(session.clocked_out_at);
    const pausedSeconds = Number(session.paused_seconds) || 0;
    const paused = Math.round(pausedSeconds / 60);
    // The server's own net time, rounded once, as the Insights total is.
    const net = typeof session.observed_seconds === "number" ? session.observed_seconds
      : (end ? Date.parse(end) : Date.now()) / 1000 - Date.parse(start) / 1000 - pausedSeconds;
    const minutes = Math.round(net / 60);
    timed.add(day);
    rows.push({
      id: text(session.id) ?? `${day}-${start}`,
      day,
      at: null,
      title: `${clock(start)} – ${end ? clock(end) : "still open"}`,
      detail: [paused ? `${hours(paused)} paused` : "No pauses", session.correction_status === "needs_correction" ? "Needs a correction" : ""].filter(Boolean).join(" · "),
      value: hours(Math.max(0, minutes)),
      target: { section: "people", focus: { personId: member.id } },
    });
  }
  for (const day of member.days ?? []) {
    if (!day.observedMinutes || timed.has(day.date) || !within(day.date)) continue;
    rows.push({ id: day.date, day: day.date, at: null, title: "Session time for the day", detail: null, value: hours(day.observedMinutes), target: { section: "people", focus: { personId: member.id } } });
  }
  return rows.sort((a, b) => b.day.localeCompare(a.day) || a.title.localeCompare(b.title));
}

const clockFormat = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });
export const clock = (value: string) => Number.isFinite(Date.parse(value)) ? clockFormat.format(new Date(value)) : "—";

/* One hook for the source view --------------------------------------------- */

export interface SourceResult {
  rows: SourceRow[];
  status: "loading" | "error" | "denied" | "ready";
  /** More exist on the server than are loaded. */
  more: boolean;
  loadingMore: boolean;
  loadMore: () => void;
  retry: () => void;
  refreshFailed: boolean;
  capped: boolean;
}

export function useSourceRecords(scope: SourceScope, member: Member): SourceResult {
  const { kind, personId, from, to } = scope;
  const projected = kind === "tasks" || kind === "checkins";
  // Each read owns its key. A read that is switched off parks on a key of its
  // own, so it can never hand its fetcher to the one that is running.
  const keyFor = (on: boolean, slot: string) => on ? adminKeys.insightRecords(kind, personId, from, to) : adminKeys.insightRecords(`idle-${slot}`, "", "", "");
  const paged = useInfiniteQuery({
    queryKey: keyFor(projected, "paged"),
    queryFn: ({ pageParam }) => projectedPage(scope, pageParam),
    initialPageParam: { window: 0 } as { window: number; cursor?: string },
    getNextPageParam: (last) => last.next,
    staleTime: ADMIN_DETAIL_STALE_MS,
    enabled: projected,
  });
  const evidence = useQuery({
    queryKey: keyFor(kind === "evidence" || kind === "apps", "evidence"),
    queryFn: () => readEvidence(personId, from, to, kind === "apps" ? "worktivity" : ""),
    staleTime: ADMIN_DETAIL_STALE_MS,
    enabled: kind === "evidence" || kind === "apps",
  });
  const reports = useQuery({
    queryKey: keyFor(kind === "reports", "reports"),
    queryFn: () => fetchAdminReports({ personId, from, to, limit: "300" }),
    staleTime: ADMIN_DETAIL_STALE_MS,
    enabled: kind === "reports",
  });
  const person = useQuery({
    // One record per person, whatever days are open.
    queryKey: adminKeys.insightRecords("person", personId, "", ""),
    queryFn: () => fetchPersonDetail(personId),
    staleTime: ADMIN_DETAIL_STALE_MS,
    enabled: kind === "time",
  });
  const query = projected ? paged : kind === "reports" ? reports : kind === "time" ? person : evidence;
  const rows = projected ? (paged.data?.pages.flatMap((page) => page.rows) ?? [])
    : kind === "reports" ? reportRows(reports.data?.reports ?? [])
      : kind === "time" ? (person.data || person.isError ? sessionRows(member, scope, person.data?.sessions ?? []) : [])
        : evidenceRows(evidence.data?.rows ?? [], kind === "apps");
  const denied = query.error instanceof ApiRequestError && (query.error.status === 403 || query.error.status === 401);
  return {
    rows,
    // Daily totals still answer when the clock times behind them do not.
    status: query.data || (kind === "time" && query.isError && rows.length) ? "ready" : query.isError ? denied ? "denied" : "error" : "loading",
    more: projected && paged.hasNextPage,
    loadingMore: paged.isFetchingNextPage,
    loadMore: () => void paged.fetchNextPage({ cancelRefetch: false }),
    retry: () => void query.refetch(),
    refreshFailed: query.isError && (!!query.data || kind === "time"),
    capped: !projected && (kind === "evidence" || kind === "apps") && !!evidence.data?.capped,
  };
}

/* Overdue tasks ------------------------------------------------------------ */

/** Open tasks past a recorded due date: the rule the Insights count uses. */
export const isPastDue = (task: AdminTaskRow, today: string) => !!task.due_date && cleanDay(String(task.due_date)) < today;

export function useOverdueTasks(personId: string, today: string, enabled: boolean) {
  return useQuery({
    queryKey: adminKeys.insightRecords("overdue", personId, today, ""),
    queryFn: () => fetchAdminTasks({ overdue: "true", personId, date: today, limit: "50" }),
    staleTime: ADMIN_DETAIL_STALE_MS,
    placeholderData: keepPreviousData,
    enabled,
  });
}
