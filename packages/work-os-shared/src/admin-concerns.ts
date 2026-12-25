/** Administration employee-concern vocabulary.
 *
 * This module is deliberately free of server-only imports: the web routes,
 * the companion notification panel, and the People ledger all read the same
 * labels, tones, and copy. The server owns detection and persistence; the
 * client only renders the normalized record.
 */

export const CONCERN_KINDS = [
  "late_clock_in",
  "no_clock_in_2h",
  "no_clock_in",
  "inactivity",
  "no_recap",
  "eod_missing",
] as const;

export type ConcernKind = (typeof CONCERN_KINDS)[number];

export const CONCERN_STATUSES = ["pending", "resolved"] as const;
export type ConcernStatus = (typeof CONCERN_STATUSES)[number];

export const CONCERN_SEVERITIES = ["info", "warn", "error"] as const;
export type ConcernSeverity = (typeof CONCERN_SEVERITIES)[number];

export const CONCERN_TONES = ["clear", "watch", "alert"] as const;
export type ConcernTone = (typeof CONCERN_TONES)[number];

export const CONCERN_RESOLUTIONS = ["admin_resolved", "superseded", "condition_cleared", "excluded", "holiday"] as const;
export type ConcernResolution = (typeof CONCERN_RESOLUTIONS)[number];

const KIND_SET = new Set<string>(CONCERN_KINDS);
const STATUS_SET = new Set<string>(CONCERN_STATUSES);
const SEVERITY_SET = new Set<string>(CONCERN_SEVERITIES);
const RESOLUTION_SET = new Set<string>(CONCERN_RESOLUTIONS);

export function isConcernKind(value: unknown): value is ConcernKind {
  return typeof value === "string" && KIND_SET.has(value);
}

export function isConcernStatus(value: unknown): value is ConcernStatus {
  return typeof value === "string" && STATUS_SET.has(value);
}

export function isConcernSeverity(value: unknown): value is ConcernSeverity {
  return typeof value === "string" && SEVERITY_SET.has(value);
}

export function isConcernResolution(value: unknown): value is ConcernResolution {
  return typeof value === "string" && RESOLUTION_SET.has(value);
}

export interface ConcernScheduleEvidence {
  startsAt: string | null;
  endsAt: string | null;
  timezone: string | null;
  scheduleId: string | null;
}

export interface ConcernSessionEvidence {
  id: string;
  state: string | null;
  clockedInAt: string | null;
  clockedOutAt: string | null;
}

export interface ConcernAttendanceEvidence {
  status: string | null;
  observedAt: string | null;
}

export interface ConcernReportEvidence {
  id: string | null;
  date: string | null;
  status: string | null;
  submittedAt: string | null;
}

/** Facts captured at detection time. The row's display copy is generated from
 * these facts against the current person name, so a rename never leaves a
 * stale sentence in the bell. */
export interface ConcernEvidence {
  schedule?: ConcernScheduleEvidence | null;
  session?: ConcernSessionEvidence | null;
  attendance?: ConcernAttendanceEvidence | null;
  report?: ConcernReportEvidence | null;
  lateMinutes?: number | null;
  quietMinutes?: number | null;
  readyRecaps?: number | null;
  reviewedRecaps?: number | null;
  priorWorkday?: string | null;
  note?: string | null;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function instantOrNull(value: unknown): string | null {
  const text = textOrNull(value);
  if (!text) return null;
  const parsed = new Date(text);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
}

function integerOrNull(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, Math.trunc(value));
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.max(0, Math.trunc(parsed));
  }
  return null;
}

/** Normalize one stored evidence object without trusting its shape. Unknown
 * keys are dropped; the API only ever returns the facts a row can cite. */
export function normalizeConcernEvidence(value: unknown): ConcernEvidence {
  const source = record(value);
  if (!source) return {};
  const schedule = record(source.schedule);
  const session = record(source.session);
  const attendance = record(source.attendance);
  const report = record(source.report);
  return {
    ...(schedule ? {
      schedule: {
        startsAt: instantOrNull(schedule.startsAt),
        endsAt: instantOrNull(schedule.endsAt),
        timezone: textOrNull(schedule.timezone),
        scheduleId: textOrNull(schedule.scheduleId),
      },
    } : {}),
    ...(session ? {
      session: {
        id: textOrNull(session.id) ?? "",
        state: textOrNull(session.state),
        clockedInAt: instantOrNull(session.clockedInAt),
        clockedOutAt: instantOrNull(session.clockedOutAt),
      },
    } : {}),
    ...(attendance ? {
      attendance: {
        status: textOrNull(attendance.status),
        observedAt: instantOrNull(attendance.observedAt),
      },
    } : {}),
    ...(report ? {
      report: {
        id: textOrNull(report.id),
        date: textOrNull(report.date),
        status: textOrNull(report.status),
        submittedAt: instantOrNull(report.submittedAt),
      },
    } : {}),
    lateMinutes: integerOrNull(source.lateMinutes),
    quietMinutes: integerOrNull(source.quietMinutes),
    readyRecaps: integerOrNull(source.readyRecaps),
    reviewedRecaps: integerOrNull(source.reviewedRecaps),
    priorWorkday: textOrNull(source.priorWorkday),
    note: textOrNull(source.note),
  };
}

export const CONCERN_LABELS: Record<ConcernKind, {
  label: string;
  short: string;
  severity: ConcernSeverity;
}> = {
  late_clock_in: { label: "Late clock-in", short: "Late", severity: "warn" },
  no_clock_in_2h: { label: "No clock-in after 2 hours", short: "2h late", severity: "error" },
  no_clock_in: { label: "Missed shift", short: "Missed", severity: "error" },
  inactivity: { label: "Inactivity", short: "Inactive", severity: "warn" },
  no_recap: { label: "No recap review", short: "No recap", severity: "warn" },
  eod_missing: { label: "Missing EOD", short: "EOD", severity: "warn" },
};

/** The aggregate nouns used in the notification's one-line breakdown. */
export const CONCERN_NOUNS: Record<ConcernKind, readonly [string, string]> = {
  late_clock_in: ["late clock-in", "late clock-ins"],
  no_clock_in_2h: ["2-hour late clock-in", "2-hour late clock-ins"],
  no_clock_in: ["missed shift", "missed shifts"],
  inactivity: ["inactivity gap", "inactivity gaps"],
  no_recap: ["missing recap review", "missing recap reviews"],
  eod_missing: ["missing EOD", "missing EODs"],
};

export function concernKindLabel(kind: ConcernKind): string {
  return CONCERN_LABELS[kind].label;
}

/** The one color decision the masthead, rail badge, report flag, and person
 * flag read. 0 is calm, 1-9 is a watch state, 10+ is an alert. The count is
 * text, so color is never the only signal. */
export function concernTone(count: number): ConcernTone {
  const value = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0;
  if (value <= 0) return "clear";
  if (value < 10) return "watch";
  return "alert";
}

export function concernCountLabel(count: number): string {
  const value = Math.max(0, Math.trunc(Number.isFinite(count) ? count : 0));
  if (value === 0) return "No unresolved concerns";
  return `${value} unresolved concern${value === 1 ? "" : "s"}`;
}

export function concernButtonLabel(count: number): string {
  const value = Math.max(0, Math.trunc(Number.isFinite(count) ? count : 0));
  if (value === 0) return "Concerns";
  return `${value} concern${value === 1 ? "" : "s"}`;
}

/** A stable, locale-safe date-only label. `includeYear` is reserved for the
 * day header; notification copy uses the short form. */
export function formatConcernDate(value: string | null | undefined, includeYear = false): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "that day";
  const date = new Date(`${value}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return "that day";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      month: "short",
      day: "numeric",
      ...(includeYear ? { year: "numeric" as const } : {}),
    }).format(date);
  } catch {
    return "that day";
  }
}

export function formatConcernTime(value: string | null | undefined, timezone?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("en-US", {
      ...(timezone ? { timeZone: timezone } : {}),
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(date);
  }
}

export function formatConcernWindow(schedule: ConcernScheduleEvidence | null | undefined): string {
  if (!schedule?.startsAt || !schedule.endsAt) return "";
  const start = formatConcernTime(schedule.startsAt, schedule.timezone);
  const end = formatConcernTime(schedule.endsAt, schedule.timezone);
  return start && end ? `${start}–${end}` : "";
}

function firstNameOf(displayName: string): string {
  const first = displayName.trim().split(/\s+/).filter(Boolean)[0] ?? "";
  return first || "A teammate";
}

export function formatConcernDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  const remainder = minutes % 60;
  return `${Math.floor(minutes / 60)}h${remainder ? `${remainder}m` : ""}`;
}

/** The table's name-free label. */
export function concernLabel(kind: ConcernKind, evidence: ConcernEvidence): string {
  const late = evidence.lateMinutes;
  if (kind === "late_clock_in") {
    if (evidence.session?.clockedInAt && late != null) return `Clocked in ${formatConcernDuration(late)} late`;
    if (late != null) return `${formatConcernDuration(late)} late and not clocked in`;
    return "30 minutes late and not clocked in";
  }
  if (kind === "no_clock_in_2h") {
    if (evidence.session?.clockedInAt) return "Clocked in at least 2 hours late";
    return "No clock-in after 2 hours";
  }
  if (kind === "no_clock_in") return "Didn't clock in";
  if (kind === "inactivity") {
    const quiet = evidence.quietMinutes;
    return quiet != null ? `${formatConcernDuration(quiet)} without activity` : "No activity for a while";
  }
  if (kind === "no_recap") return "No recaps reviewed";
  return "EOD not submitted";
}

/** The bell/Otto headline. It names the teammate with the current display
 * name; the stored row carries facts only. */
export function concernTitle(firstName: string, kind: ConcernKind, evidence: ConcernEvidence, concernDate: string): string {
  const name = firstNameOf(firstName);
  const late = evidence.lateMinutes;
  if (kind === "late_clock_in") {
    if (evidence.session?.clockedInAt && late != null) return `${name} clocked in ${formatConcernDuration(late)} late`;
    if (late != null) return `${name} is ${formatConcernDuration(late)} late`;
    return `${name} is 30 minutes late`;
  }
  if (kind === "no_clock_in_2h") {
    if (evidence.session?.clockedInAt) return `${name} clocked in at least 2 hours late`;
    return `${name} is 2 hours late`;
  }
  if (kind === "no_clock_in") return `${name} didn't clock in on ${formatConcernDate(concernDate)}`;
  if (kind === "inactivity") {
    const quiet = evidence.quietMinutes;
    return quiet != null
      ? `${name} has been inactive for ${formatConcernDuration(quiet)}`
      : `${name} has been inactive for a while`;
  }
  if (kind === "no_recap") return `${name} didn't review any recaps for ${formatConcernDate(concernDate)}`;
  return `${name} didn't submit EOD for ${formatConcernDate(concernDate)}`;
}

/** The supporting sentence under the headline and in the ledger row. */
export function concernDetail(kind: ConcernKind, evidence: ConcernEvidence, concernDate: string): string {
  const window = formatConcernWindow(evidence.schedule);
  const windowText = window ? `Scheduled ${window}.` : "Scheduled shift.";
  const clockedIn = formatConcernTime(evidence.session?.clockedInAt, evidence.schedule?.timezone);
  const ended = formatConcernTime(evidence.schedule?.endsAt, evidence.schedule?.timezone);
  const observed = formatConcernTime(evidence.attendance?.observedAt, evidence.schedule?.timezone);
  const late = evidence.lateMinutes;
  if (kind === "late_clock_in") {
    if (clockedIn && late != null) return `${windowText} Clocked in at ${clockedIn} (${formatConcernDuration(late)} late).`;
    return `${windowText} No clock-in recorded.`;
  }
  if (kind === "no_clock_in_2h") {
    if (clockedIn && late != null) return `${windowText} Clocked in at ${clockedIn} (${formatConcernDuration(late)} late).`;
    return `${windowText} No clock-in recorded after 2 hours.`;
  }
  if (kind === "no_clock_in") {
    return ended ? `${windowText} The shift ended at ${ended} with no clock-in.` : `${windowText} The shift ended with no clock-in.`;
  }
  if (kind === "inactivity") {
    const quiet = evidence.quietMinutes;
    return [
      observed ? `Last Worktivity sample at ${observed}.` : "No fresh Worktivity sample.",
      quiet != null ? `${formatConcernDuration(quiet)} without activity.` : "No activity for a while.",
    ].join(" ");
  }
  if (kind === "no_recap") {
    const ready = evidence.readyRecaps ?? 0;
    const reviewed = evidence.reviewedRecaps ?? 0;
    return `${ready} recap${ready === 1 ? "" : "s"} ready; ${reviewed} reviewed.`;
  }
  const report = evidence.report;
  const due = formatConcernDate(report?.date ?? concernDate);
  if (!report || !report.status) return `No EOD was submitted for ${due}.`;
  if (report.status === "draft") return `EOD for ${due} is still a draft.`;
  if (report.status === "rejected") return `EOD for ${due} was returned for changes.`;
  return `No submitted EOD for ${due}.`;
}

export interface ConcernNotificationSummary {
  title: string;
  body: string;
}

/** One aggregate notification for the whole pending batch. A single concern
 * keeps its specific headline; multiple concerns become one counted row with
 * a short type breakdown. */
export function concernNotificationSummary(input: {
  pending: number;
  pendingPeople: number;
  pendingByKind: Partial<Record<ConcernKind, number>>;
  latest: { title: string; detail: string } | null;
}): ConcernNotificationSummary | null {
  const pending = Math.max(0, Math.trunc(input.pending));
  if (pending <= 0) return null;
  if (pending === 1 && input.latest) return { title: input.latest.title, body: input.latest.detail };
  const entries = CONCERN_KINDS
    .map((kind) => ({ kind, count: Math.max(0, Math.trunc(input.pendingByKind[kind] ?? 0)) }))
    .filter((entry) => entry.count > 0);
  const shown = entries.slice(0, 3).map((entry) => {
    const noun = CONCERN_NOUNS[entry.kind][entry.count === 1 ? 0 : 1];
    return `${entry.count} ${noun}`;
  });
  const more = entries.length - shown.length;
  const people = input.pendingPeople === 1 ? "1 teammate" : `${input.pendingPeople} teammates`;
  return {
    title: `${pending} unresolved employee concern${pending === 1 ? "" : "s"}`,
    body: [people, shown.join(" · "), more > 0 ? `and ${more} more type${more === 1 ? "" : "s"}` : null]
      .filter((part): part is string => Boolean(part))
      .join(" · "),
  };
}

export function concernResolutionLabel(resolution: ConcernResolution | null | undefined, resolvedByName?: string | null): string {
  if (resolution === "superseded") return "Superseded by a newer stage";
  if (resolution === "condition_cleared") return "Condition cleared";
  if (resolution === "excluded") return "Excluded from concern detection";
  if (resolution === "holiday") return "Company holiday";
  if (resolvedByName) return `Resolved by ${resolvedByName}`;
  return "Resolved";
}
