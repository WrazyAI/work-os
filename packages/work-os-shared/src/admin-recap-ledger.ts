/** Pure record helpers for the administration Tasks & Recaps ledger.
 *
 * Both the web admin page and the desktop companion read the same admin
 * activity-interval payload. These helpers keep status vocabulary, grouping,
 * filtering, and evidence tallies identical across the two surfaces without
 * importing either surface's UI or server modules. */

export type AdminRecapStatusFilter = "all" | "awaiting" | "confirmed" | "amended" | "auto";

export type AdminRecapRecordedActivity = {
  description: string;
  relation: "performed" | "triggered";
  url: string | null;
  source?: "github" | "ghl";
  eventId?: string | null;
  /** Set when the list holds everything recorded in the window: when it
   * happened, and whether the recap cites it. */
  at?: string | null;
  used?: boolean;
};

export type AdminRecapFrame = {
  summaryId?: string | null;
  id?: string | null;
  capturedAt: string;
  visibleApp?: string | null;
  frameSummary?: string | null;
  summary?: string | null;
  usedInModel?: boolean;
  retained?: boolean;
  rawImageShown?: boolean;
  selectionReason?: string | null;
};

export type AdminRecapCoverage = {
  framesRecorded: number | null;
  framesAnalyzed: number | null;
} | null;

export type AdminRecapRow = {
  id: string;
  personId: string;
  personName: string | null;
  label: string;
  windowStart: string;
  windowEnd: string;
  localDate?: string | null;
  timezone?: string | null;
  generationStatus?: string;
  reviewStatus: "inferred" | "confirmed" | "amended";
  reviewSource?: "employee" | "admin" | "payroll_auto" | null;
  payrollDate?: string | null;
  headline: string | null;
  detail: string | null;
  activities?: string[];
  workflow?: string[];
  uncertainties?: string[];
  employeeFeedback?: string | null;
  recordedActivity?: AdminRecapRecordedActivity[];
  evidence?: AdminRecapFrame[];
  evidenceCount?: number;
  evidenceExpired?: boolean;
  coverage?: AdminRecapCoverage;
  generatedAt?: string | null;
  reviewedAt?: string | null;
  failureReason?: string | null;
};

export type AdminRecapFilters = {
  search?: string;
  personId?: string;
  status?: AdminRecapStatusFilter;
};

export type AdminRecapDayGroup<T extends AdminRecapRow = AdminRecapRow> = {
  date: string;
  items: T[];
};

export function adminRecapStatusKey(recap: Pick<AdminRecapRow, "reviewStatus" | "reviewSource">): Exclude<AdminRecapStatusFilter, "all"> {
  if (recap.reviewStatus === "inferred") return "awaiting";
  if (recap.reviewSource === "payroll_auto") return "auto";
  return recap.reviewStatus === "amended" ? "amended" : "confirmed";
}

/** Short, plain state words for the ledger. Provenance stays in the detail. */
export function adminRecapStatusLabel(recap: Pick<AdminRecapRow, "reviewStatus" | "reviewSource">): string {
  if (recap.reviewStatus === "inferred") return "Awaiting review";
  if (recap.reviewSource === "payroll_auto") return "Auto-approved";
  if (recap.reviewSource === "admin") return recap.reviewStatus === "amended" ? "Corrected by admin" : "Approved by admin";
  return recap.reviewStatus === "amended" ? "Corrected" : "Confirmed";
}

export function adminRecapMatches(recap: AdminRecapRow, filters: AdminRecapFilters): boolean {
  if (filters.personId && recap.personId !== filters.personId) return false;
  if (filters.status && filters.status !== "all" && adminRecapStatusKey(recap) !== filters.status) return false;
  const query = filters.search?.trim().toLowerCase();
  if (!query) return true;
  const haystack = [
    recap.personName ?? "",
    recap.headline ?? "",
    recap.detail ?? "",
    recap.employeeFeedback ?? "",
    ...(recap.activities ?? []),
    ...(recap.uncertainties ?? []),
    ...(recap.recordedActivity ?? []).map((entry) => entry.description),
  ].join(" ").toLowerCase();
  return haystack.includes(query);
}

export function adminRecapEvidenceCounts(recap: AdminRecapRow): { screenshots: number; github: number; ghl: number; total: number } {
  const frames = recap.evidence ?? [];
  const screenshots = frames.length
    ? frames.filter((frame) => frame.usedInModel !== false).length
    : Math.max(0, Number(recap.evidenceCount ?? 0));
  let github = 0;
  let ghl = 0;
  for (const entry of recap.recordedActivity ?? []) {
    if (entry.source === "ghl") ghl += 1;
    else github += 1;
  }
  return { screenshots, github, ghl, total: screenshots + github + ghl };
}

export function adminRecapCoverageLabel(coverage: AdminRecapCoverage | undefined): string | null {
  const analyzed = coverage?.framesAnalyzed;
  if (analyzed == null || analyzed < 0) return null;
  const recorded = coverage?.framesRecorded;
  if (recorded != null && recorded > analyzed) return `${analyzed} of ${recorded} frames analyzed`;
  return `${analyzed} frame${analyzed === 1 ? "" : "s"} analyzed`;
}

export function adminRecapDayKey(recap: Pick<AdminRecapRow, "localDate" | "windowStart">): string {
  const local = typeof recap.localDate === "string" ? recap.localDate.slice(0, 10) : "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(local)) return local;
  const iso = String(recap.windowStart ?? "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : "";
}

/** The ledger's one order: newest work window first. */
export function sortAdminRecaps<T extends AdminRecapRow>(recaps: readonly T[]): T[] {
  return [...recaps].sort((left, right) => {
    const end = String(right.windowEnd ?? "").localeCompare(String(left.windowEnd ?? ""));
    if (end) return end;
    const start = String(right.windowStart ?? "").localeCompare(String(left.windowStart ?? ""));
    if (start) return start;
    return String(left.id).localeCompare(String(right.id));
  });
}

/** One group per recorded day, newest day first. People in different timezones
 * can finish on different local days at the same moment, so days are collected
 * by key rather than by neighbouring rows; no day ever appears twice. */
export function groupAdminRecaps<T extends AdminRecapRow>(recaps: readonly T[]): AdminRecapDayGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const recap of sortAdminRecaps(recaps)) {
    const date = adminRecapDayKey(recap);
    const items = groups.get(date);
    if (items) items.push(recap);
    else groups.set(date, [recap]);
  }
  return [...groups].map(([date, items]) => ({ date, items })).sort((left, right) => right.date.localeCompare(left.date));
}

export function adminRecapDayLabel(date: string, today: string): string {
  const parsed = new Date(`${date}T12:00:00Z`);
  const full = Number.isFinite(parsed.getTime())
    ? new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(parsed)
    : date;
  if (!date) return "";
  if (date === today) return `Today · ${full}`;
  const yesterday = new Date(`${today}T12:00:00Z`);
  if (Number.isFinite(yesterday.getTime())) {
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    if (yesterday.toISOString().slice(0, 10) === date) return `Yesterday · ${full}`;
  }
  return full;
}
