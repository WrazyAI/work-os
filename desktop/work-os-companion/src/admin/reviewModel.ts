import type { QueryClient } from "@tanstack/react-query";
import { formatWorkOsFullDate, formatWorkOsTime } from "../dateFormat";
import { eodStructuredFromReport } from "../eodStructured";
import { statusLabel, todayIso } from "./data";
import { formatDay } from "./docketDates";
import { eodSnippet } from "./eod";
import type { ReportsResponse, WorkOsReportRow } from "./types";

export type ReportStatus = WorkOsReportRow["status"];
export type StatusFilter = "all" | ReportStatus;
export type Decision = "approved" | "rejected";
export type ReportFilters = { status: string; personId: string; from: string; to: string };

/** The reports read stops here (see `fetchAdminReports`). */
export const REPORT_LIMIT = 200;
/** The day a report with no usable date is filed under. */
export const NO_DAY = "undated";

/** The report's own calendar day. It is a date, never an instant, so it is read
 * as written and cannot move with the reader's timezone. */
export function reportDay(report: Pick<WorkOsReportRow, "report_date">): string | null {
  const day = String(report.report_date ?? "").trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

/** The queue reads newest report day first. A report describes a day, so that
 * day is the queue's clock: a late submission for yesterday belongs below
 * today's report, not above it. Same-day reports break by submission time
 * (drafts without one after submitted rows), then by id so the order never
 * jitters. Rows without a usable report date stay last. */
export function sortReportsNewestFirst(reports: WorkOsReportRow[]): WorkOsReportRow[] {
  const submittedAt = (report: WorkOsReportRow): number | null => {
    const at = report.submitted_at ? Date.parse(report.submitted_at) : NaN;
    return Number.isFinite(at) ? at : null;
  };
  return [...reports].sort((a, b) => {
    const [aDay, bDay] = [reportDay(a), reportDay(b)];
    if (aDay !== bDay) {
      if (aDay === null) return 1;
      if (bDay === null) return -1;
      return aDay < bDay ? 1 : -1;
    }
    const [aSubmitted, bSubmitted] = [submittedAt(a), submittedAt(b)];
    if (aSubmitted !== bSubmitted) {
      if (aSubmitted === null) return 1;
      if (bSubmitted === null) return -1;
      return bSubmitted - aSubmitted;
    }
    return a.id.localeCompare(b.id);
  });
}

/** One entry per report day, in the order the sorted queue meets them. */
export function countDays(sorted: WorkOsReportRow[]): Array<{ day: string; count: number }> {
  const days = new Map<string, number>();
  for (const report of sorted) {
    const day = reportDay(report) ?? NO_DAY;
    days.set(day, (days.get(day) ?? 0) + 1);
  }
  return Array.from(days, ([day, count]) => ({ day, count }));
}

export function dayLabel(day: string, today = todayIso()): string {
  if (day === NO_DAY) return "No date";
  return formatDay(day, { weekday: "short", month: "short", day: "numeric", ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) });
}

/** Where a decision leads when the decided report drops out of the view: the
 * report that takes its place, or the one before it at the end of the queue. */
export function neighbourOf(visible: WorkOsReportRow[], id: string): string | null {
  const index = visible.findIndex((report) => report.id === id);
  return index < 0 ? null : (visible[index + 1] ?? visible[index - 1])?.id ?? null;
}

const STATUS_TEXT: Record<ReportStatus, string> = {
  pending_review: "Awaiting review",
  draft: "Draft",
  rejected: "Changes requested",
  approved: "Approved",
};
export const reportStatusText = (status: string) => STATUS_TEXT[status as ReportStatus] ?? statusLabel(status);

export const personNameOf = (report: WorkOsReportRow) => report.person?.display_name || "Unmapped person";
export const personIdOf = (report: WorkOsReportRow) => report.person_id ?? report.person?.id ?? null;
/** The employee's filed words when there are any, otherwise the working copy. */
export const filedText = (report: WorkOsReportRow) => report.submitted_markdown ?? report.markdown ?? "";

/** A decision may carry the manager's own text. The employee's submission is
 * never replaced by it, so both are kept and each is named. */
export function managerVersion(report: WorkOsReportRow): string | null {
  const edited = report.versions?.some((version) => version.version_kind === "manager_edit");
  return edited && report.submitted_markdown && report.markdown !== report.submitted_markdown ? report.markdown : null;
}

export function reportExcerpt(report: WorkOsReportRow): string {
  const structured = eodStructuredFromReport(report);
  const line = structured?.summary || structured?.completed[0] || structured?.inProgress[0] || eodSnippet(filedText(report))
    // An unfamiliar format still has words worth showing.
    || filedText(report).split("\n").find((text) => text.trim() && !text.startsWith("#"));
  return line?.replace(/\s+/g, " ").trim() || "No facts recorded";
}

/** "Submitted 11:40 AM" on the report's own day; the date joins it when the
 * report came in on another one, so a late submission is never disguised. */
export function submittedLabel(report: WorkOsReportRow): string {
  if (!report.submitted_at || !Number.isFinite(Date.parse(report.submitted_at))) return "Not submitted";
  const sameDay = todayIso(new Date(report.submitted_at)) === reportDay(report);
  const time = formatWorkOsTime(report.submitted_at);
  return `Submitted ${sameDay ? time : `${formatWorkOsFullDate(report.submitted_at)}, ${time}`}`;
}

const VERSION_TEXT: Record<string, string> = {
  draft: "Draft prepared",
  employee_submission: "Submitted by the employee",
  manager_edit: "Manager version saved",
};
export const versionText = (kind: string) => VERSION_TEXT[kind] ?? statusLabel(kind);

const REPORTS_KEY = ["work-os", "admin", "reports"] as const;

/** Any answer already read for this person and range. Its counts ignore the
 * status view, so they stay on screen while another view loads. */
export function cachedScope(client: QueryClient, filters: ReportFilters, status?: string): ReportsResponse | undefined {
  for (const [key, data] of client.getQueriesData<ReportsResponse>({ queryKey: REPORTS_KEY })) {
    const read = key[3] as ReportFilters | undefined;
    if (data?.counts && read && read.personId === filters.personId && read.from === filters.from && read.to === filters.to
      && (status === undefined || read.status === status)) return data;
  }
}

/** A view that has not been read yet can start from a complete "All" answer for
 * the same scope: the same rows, filtered by the same rule as the server. */
export function placeholderReports(client: QueryClient, filters: ReportFilters): ReportsResponse | undefined {
  const all = filters.status ? cachedScope(client, filters, "") : undefined;
  if (!all || all.reports.length < all.counts.total) return undefined;
  return { ...all, reports: all.reports.filter((report) => report.status === filters.status) };
}

/** Writes a saved decision into every cached list whose person and range hold
 * the report, so the queue and its counts move at once instead of after the
 * refresh that follows. */
export function applyDecision(client: QueryClient, report: WorkOsReportRow, saved: Partial<WorkOsReportRow> & { status: ReportStatus }) {
  // The answer carries no version list, so a saved manager text is named here;
  // the refresh that follows brings the real record.
  const versions = saved.versions ?? (saved.markdown !== undefined && saved.markdown !== report.markdown
    ? [...(report.versions ?? []), { id: `${report.id}-manager-edit`, version_kind: "manager_edit", created_at: saved.reviewed_at ?? new Date().toISOString() }]
    : report.versions);
  const decided: WorkOsReportRow = { ...report, ...saved, id: report.id, person: report.person, versions };
  const day = reportDay(report);
  for (const [key, data] of client.getQueriesData<ReportsResponse>({ queryKey: REPORTS_KEY })) {
    const read = key[3] as ReportFilters | undefined;
    if (!data?.counts || !read || !day || day < read.from || day > read.to) continue;
    if (read.personId && read.personId !== personIdOf(report)) continue;
    // A refresh may have brought the decision already. Counts move only when this
    // list shows they have not; otherwise they wait for the next read.
    const held = data.reports.find((row) => row.id === report.id);
    const complete = data.reports.length >= (read.status ? data.counts[read.status as ReportStatus] : data.counts.total);
    const before = held?.status ?? (complete && read.status === decided.status ? report.status : null);
    const reports = data.reports.filter((row) => row.id !== report.id);
    if (!read.status || read.status === decided.status) reports.push(decided);
    const counts = { ...data.counts };
    if (before && before !== decided.status) {
      counts[before] = Math.max(0, counts[before] - 1);
      counts[decided.status] += 1;
    }
    client.setQueryData<ReportsResponse>(key, { ...data, reports, counts });
  }
}
