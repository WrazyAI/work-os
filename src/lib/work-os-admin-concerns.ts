import type { Pool } from "pg";
import { getPool } from "@/lib/db/pool";
import { NO_ACTIVITY_THRESHOLD_MS } from "@/lib/work-os-inactivity";
import { addDaysIso } from "@/lib/work-os-dates";
import { holidaysMissing, loadHolidaysByOrganization, reconcileHolidayFlags } from "@/lib/work-os-holidays";
import { holidayOn, restOnHolidays } from "@wrazy/work-os-shared/holidays";
import { dateOnly, workOsActorUserId, type Json } from "@/lib/work-os-internal";
import { WorkOsNotFoundError, WorkOsValidationError, type WorkOsAccess } from "@/lib/work-os-api";
import {
  localDateForTimezone,
  resolveShiftWindowForDate,
  type WorkOsScheduleException,
  type WorkOsScheduleRule,
  type WorkOsShiftWindow,
} from "@/modules/work-os/companion";
import {
  CONCERN_KINDS,
  CONCERN_LABELS,
  concernDetail,
  concernKindLabel,
  concernLabel,
  concernNotificationSummary,
  concernTitle,
  isConcernKind,
  isConcernResolution,
  isConcernSeverity,
  isConcernStatus,
  normalizeConcernEvidence,
  type ConcernEvidence,
  type ConcernKind,
  type ConcernSeverity,
  type ConcernStatus,
} from "@wrazy/work-os-shared/admin-concerns";

const OPEN_SESSION_STATES = ["clocked_in", "active", "paused", "eod_due"] as const;

export const CONCERN_SWEEP_MAX = 200;
export const LATE_CLOCK_IN_MINUTES = 30;
export const NO_CLOCK_IN_2H_MINUTES = 120;
export const INACTIVITY_MINUTES = 15;
export const MISSED_SHIFT_GRACE_MINUTES = 15;
export const NO_RECAP_GRACE_MINUTES = 120;
export const EOD_LOOKBACK_DAYS = 7;
export const CONCERN_LIST_MAX = 500;
export const CONCERN_NOTE_MAX = 500;

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** A pool and a transaction client expose the same query seam. */
type QueryExecutor = Pick<Pool, "query">;

export interface ConcernRunResult {
  attempted: number;
  scanned: number;
  created: number;
  updated: number;
  superseded: number;
  cleared: number;
  skipped: number;
  failed: number;
}

export interface ConcernCandidate {
  kind: ConcernKind;
  concernDate: string;
  dedupeKey: string;
  timezone: string;
  severity: ConcernSeverity;
  occurredAt: string;
  clearedAt?: string | null;
  evidence: ConcernEvidence;
}

export interface ConcernSessionRow {
  id: string;
  organization_id: string;
  person_id: string;
  shift_date: unknown;
  state: string;
  timezone: string | null;
  scheduled_starts_at: unknown;
  scheduled_ends_at: unknown;
  clocked_in_at: unknown;
  clocked_out_at: unknown;
  attendance_status: string | null;
  attendance_observed_at: unknown;
  inferred_exit?: boolean;
  returned_at?: unknown;
}

export interface ConcernReportRow {
  id: string;
  organization_id?: string;
  person_id: string;
  report_date: unknown;
  kind?: string | null;
  status: string;
  submitted_at: unknown;
}

export interface ConcernRecapCount {
  ready: number;
  reviewed: number;
}

export interface ConcernPendingRow {
  id: string;
  organization_id: string;
  person_id: string;
  kind: ConcernKind;
  concern_date: unknown;
  dedupe_key: string;
  status: ConcernStatus;
  evidence: unknown;
}

export interface ConcernInactivityMarker {
  session_id: string;
  event_type: string;
  observed_at: unknown;
}

const INACTIVITY_CONCERN_AFTER_MARKER_MS = INACTIVITY_MINUTES * MINUTE_MS - NO_ACTIVITY_THRESHOLD_MS;

export interface AdminConcernRow {
  id: string;
  personId: string;
  personName: string;
  personEmail: string | null;
  kind: ConcernKind;
  kindLabel: string;
  severity: ConcernSeverity;
  tone: "clear" | "watch" | "alert";
  status: ConcernStatus;
  concernDate: string;
  timezone: string;
  occurredAt: string;
  detectedAt: string;
  conditionClearedAt: string | null;
  label: string;
  title: string;
  detail: string;
  evidence: Record<string, unknown>;
  resolvedAt: string | null;
  resolvedByName: string | null;
  resolution: "admin_resolved" | "superseded" | "condition_cleared" | "excluded" | "holiday" | null;
  resolutionNote: string | null;
  supersededById: string | null;
}

export interface AdminConcernSummary {
  generatedAt: string;
  counts: { pending: number; pendingPeople: number; resolvedLast30: number };
  pendingByKind: Record<ConcernKind, number>;
  oldestPendingAt: string | null;
  latestPendingAt: string | null;
  acknowledgedAt: string | null;
  unread: number;
  latest: AdminConcernRow | null;
  notification: { title: string; body: string } | null;
}

export interface AdminConcernList {
  generatedAt: string;
  status: ConcernStatus;
  from: string | null;
  to: string | null;
  counts: { pending: number; pendingPeople: number; resolved: number; filtered: number };
  pendingByKind: Record<ConcernKind, number>;
  concerns: AdminConcernRow[];
  truncated: boolean;
}

export interface AdminConcernFilters {
  status: ConcernStatus;
  kind: ConcernKind | null;
  personId: string | null;
  from: string | null;
  to: string | null;
  q: string | null;
  limit: number;
}

function instant(value: unknown): string | null {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : null;
  if (typeof value === "string" && value.trim()) {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
  }
  return null;
}

function dateKey(value: unknown): string | null {
  return dateOnly(value);
}

function minutesBetween(later: number, earlier: number): number {
  return Math.max(0, Math.floor((later - earlier) / MINUTE_MS));
}

function firstName(displayName: string): string {
  return displayName.trim().split(/\s+/).filter(Boolean)[0] ?? "A teammate";
}

function emptyKindCounts(): Record<ConcernKind, number> {
  return Object.fromEntries(CONCERN_KINDS.map((kind) => [kind, 0])) as Record<ConcernKind, number>;
}

function severityFor(kind: ConcernKind): ConcernSeverity {
  return CONCERN_LABELS[kind].severity;
}

function toneFor(severity: ConcernSeverity): AdminConcernRow["tone"] {
  return severity === "error" ? "alert" : "watch";
}

function submittedReport(report: ConcernReportRow | null | undefined): boolean {
  if (!report) return false;
  // A rejected report keeps the original submission timestamp. It was sent, but
  // the employee still owes a resubmission, so it must not clear the missing-EOD
  // concern. Drafts are likewise not submitted.
  if (report.status === "draft" || report.status === "rejected") return false;
  if (report.submitted_at) return true;
  return report.status === "pending_review" || report.status === "approved";
}

function scheduleEvidence(window: WorkOsShiftWindow, session: ConcernSessionRow | null = null): ConcernEvidence["schedule"] {
  return {
    // A session stamps the window it started with. That stamp is the employee-
    // facing fact when a later schedule edit would otherwise rewrite history.
    startsAt: instant(session?.scheduled_starts_at) ?? instant(window.startsAt),
    endsAt: instant(session?.scheduled_ends_at) ?? instant(window.endsAt),
    timezone: session?.timezone ?? window.timezone,
    scheduleId: window.scheduleId,
  };
}

function sessionEvidence(session: ConcernSessionRow | null): ConcernEvidence["session"] {
  if (!session) return null;
  return {
    id: session.id,
    state: session.state,
    clockedInAt: instant(session.clocked_in_at),
    clockedOutAt: instant(session.clocked_out_at),
  };
}

export interface AttendanceConcernInput {
  now: Date;
  window: WorkOsShiftWindow;
  session: ConcernSessionRow | null;
}

/** The attendance ladder. A clock-in decides the stage from its lateness; a
 * missing clock-in advances 30m -> 2h -> missed shift at the shift end. The
 * newest stage is the one that stays pending; the scheduler supersedes the
 * earlier stages. */
export function evaluateAttendanceConcern(input: AttendanceConcernInput): ConcernCandidate | null {
  const now = input.now.getTime();
  const start = Date.parse(instant(input.session?.scheduled_starts_at) ?? input.window.startsAt);
  const end = Date.parse(instant(input.session?.scheduled_ends_at) ?? input.window.endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  if (now > end + DAY_MS) return null;
  const concernDate = dateKey(input.session?.shift_date) ?? input.window.shiftDate;
  const timezone = input.session?.timezone ?? input.window.timezone;
  const clockedIn = instant(input.session?.clocked_in_at);
  const evidenceBase: ConcernEvidence = {
    schedule: scheduleEvidence(input.window, input.session),
    session: sessionEvidence(input.session),
  };

  if (clockedIn) {
    const clockedMs = Date.parse(clockedIn);
    const lateMinutes = minutesBetween(clockedMs, start);
    if (lateMinutes >= NO_CLOCK_IN_2H_MINUTES) {
      return {
        kind: "no_clock_in_2h",
        concernDate,
        dedupeKey: `no_clock_in_2h:${concernDate}`,
        timezone,
        severity: severityFor("no_clock_in_2h"),
        occurredAt: clockedIn,
        evidence: { ...evidenceBase, lateMinutes },
      };
    }
    if (lateMinutes >= LATE_CLOCK_IN_MINUTES) {
      return {
        kind: "late_clock_in",
        concernDate,
        dedupeKey: `late_clock_in:${concernDate}`,
        timezone,
        severity: severityFor("late_clock_in"),
        occurredAt: clockedIn,
        evidence: { ...evidenceBase, lateMinutes },
      };
    }
    return null;
  }

  if (now >= end + MISSED_SHIFT_GRACE_MINUTES * MINUTE_MS) {
    return {
      kind: "no_clock_in",
      concernDate,
      dedupeKey: `no_clock_in:${concernDate}`,
      timezone,
      severity: severityFor("no_clock_in"),
      occurredAt: new Date(end).toISOString(),
      evidence: { ...evidenceBase, lateMinutes: null },
    };
  }

  const twoHourTrigger = start + NO_CLOCK_IN_2H_MINUTES * MINUTE_MS;
  if (twoHourTrigger <= end && now >= twoHourTrigger) {
    return {
      kind: "no_clock_in_2h",
      concernDate,
      dedupeKey: `no_clock_in_2h:${concernDate}`,
      timezone,
      severity: severityFor("no_clock_in_2h"),
      occurredAt: new Date(twoHourTrigger).toISOString(),
      evidence: { ...evidenceBase, lateMinutes: minutesBetween(now, start) },
    };
  }

  if (now >= start + LATE_CLOCK_IN_MINUTES * MINUTE_MS) {
    return {
      kind: "late_clock_in",
      concernDate,
      dedupeKey: `late_clock_in:${concernDate}`,
      timezone,
      severity: severityFor("late_clock_in"),
      occurredAt: new Date(start + LATE_CLOCK_IN_MINUTES * MINUTE_MS).toISOString(),
      evidence: { ...evidenceBase, lateMinutes: minutesBetween(now, start) },
    };
  }

  return null;
}

/** A no-activity gap written by the attendance sync on a successfully read,
 * genuinely active session. The marker is the durable provider fact: a failed
 * poll cannot fabricate a clearance, because it does not write a marker.
 *
 * The existing timebot marker opens at five quiet minutes. The administration
 * concern waits until fifteen, so the marker is only a candidate after ten more
 * minutes. */
export function evaluateInactivityConcern(input: {
  now: Date;
  session: ConcernSessionRow;
  marker: ConcernInactivityMarker | null;
}): ConcernCandidate | null {
  const session = input.session;
  if (!OPEN_SESSION_STATES.includes(session.state as (typeof OPEN_SESSION_STATES)[number])) return null;
  if (!input.marker || input.marker.event_type !== "no_activity") return null;
  const quietFrom = instant(input.marker.observed_at);
  if (!quietFrom) return null;
  const quietFromMs = Date.parse(quietFrom);
  if (input.now.getTime() < quietFromMs + INACTIVITY_CONCERN_AFTER_MARKER_MS) return null;
  const concernDate = dateKey(session.shift_date);
  if (!concernDate) return null;
  const lastActivityAt = quietFromMs - NO_ACTIVITY_THRESHOLD_MS;
  return {
    kind: "inactivity",
    concernDate,
    dedupeKey: `inactivity:${session.id}:${quietFrom}`,
    timezone: session.timezone ?? "UTC",
    severity: severityFor("inactivity"),
    occurredAt: new Date(quietFromMs + INACTIVITY_CONCERN_AFTER_MARKER_MS).toISOString(),
    evidence: {
      schedule: null,
      session: sessionEvidence(session),
      attendance: { status: session.attendance_status, observedAt: new Date(lastActivityAt).toISOString() },
      quietMinutes: minutesBetween(input.now.getTime(), lastActivityAt),
    },
  };
}

// A provider reset can close a session without a punch. Keep attendance intact:
// the next clock-in *event* marks the return even if its session later adopts
// the original start time. Scheduled breaks interrupt the inactivity timer.
function inferredExitConcerns(
  session: ConcernSessionRow,
  window: WorkOsShiftWindow,
  now: Date,
  marker: ConcernInactivityMarker | undefined,
): ConcernCandidate[] {
  const exit = instant(session.clocked_out_at);
  if (!exit || !session.inferred_exit || session.state !== "clocked_out") return [];
  const exitMs = Date.parse(exit);
  const shiftStart = Date.parse(instant(session.scheduled_starts_at) ?? window.startsAt);
  const end = Date.parse(instant(session.scheduled_ends_at) ?? window.endsAt);
  if (exitMs < shiftStart || exitMs >= end) return [];
  // A frozen sample may already have opened a gap before the reset. Keep
  // its original five-minute marker key so a single absence stays one row.
  const markerAt = marker?.event_type === "no_activity" ? instant(marker.observed_at) : null;
  const continuing = markerAt && Date.parse(markerAt) <= exitMs ? markerAt : null;
  const originalStart = continuing ? Date.parse(continuing) - NO_ACTIVITY_THRESHOLD_MS : exitMs;
  let start = originalStart;
  const returned = instant(session.returned_at);
  const stop = Math.min(end, returned ? Date.parse(returned) : Infinity);
  const gaps: ConcernCandidate[] = [];
  const addGap = (until: number) => {
    const observed = Math.min(now.getTime(), until);
    const due = start + INACTIVITY_MINUTES * MINUTE_MS;
    if (observed < due) return;
    const since = new Date(start).toISOString();
    gaps.push({
      kind: "inactivity", concernDate: window.shiftDate,
      dedupeKey: `inactivity:${session.id}:${continuing && start === originalStart ? continuing : since}`,
      timezone: session.timezone ?? window.timezone, severity: severityFor("inactivity"),
      occurredAt: new Date(due).toISOString(),
      clearedAt: until <= now.getTime() ? new Date(until).toISOString() : null,
      evidence: {
        schedule: scheduleEvidence(window, session), session: sessionEvidence(session),
        attendance: { status: "inferred_clock_out", observedAt: since },
        quietMinutes: minutesBetween(observed, start),
      },
    });
  };
  for (const pause of [...window.breaks].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
    if (Date.parse(pause.startsAt) >= stop) break;
    addGap(Date.parse(pause.startsAt));
    start = Math.max(start, Date.parse(pause.endsAt));
  }
  addGap(stop);
  return gaps;
}

export function evaluateNoRecapConcern(input: {
  now: Date;
  window: WorkOsShiftWindow;
  session: ConcernSessionRow | null;
  counts: ConcernRecapCount;
}): ConcernCandidate | null {
  const session = input.session;
  if (!session?.clocked_in_at) return null;
  const schedule = scheduleEvidence(input.window, session);
  const end = Date.parse(schedule?.endsAt ?? input.window.endsAt);
  if (!Number.isFinite(end)) return null;
  const now = input.now.getTime();
  if (now < end + NO_RECAP_GRACE_MINUTES * MINUTE_MS) return null;
  if (now > end + DAY_MS) return null;
  if (input.counts.ready <= 0 || input.counts.reviewed > 0) return null;
  const concernDate = dateKey(session.shift_date) ?? input.window.shiftDate;
  return {
    kind: "no_recap",
    concernDate,
    dedupeKey: `no_recap:${concernDate}`,
    timezone: schedule?.timezone ?? input.window.timezone,
    severity: severityFor("no_recap"),
    occurredAt: new Date(end + NO_RECAP_GRACE_MINUTES * MINUTE_MS).toISOString(),
    evidence: {
      schedule,
      session: sessionEvidence(session),
      readyRecaps: input.counts.ready,
      reviewedRecaps: input.counts.reviewed,
    },
  };
}

export function evaluateEodMissingConcern(input: {
  now: Date;
  todayWindow: WorkOsShiftWindow;
  prior: { date: string; window: WorkOsShiftWindow; session: ConcernSessionRow | null; plan: boolean };
  report: ConcernReportRow | null;
}): ConcernCandidate | null {
  if (input.now.getTime() < Date.parse(input.todayWindow.startsAt)) return null;
  if (!input.prior.session?.clocked_in_at && !input.prior.plan) return null;
  if (submittedReport(input.report)) return null;
  return {
    kind: "eod_missing",
    concernDate: input.prior.date,
    dedupeKey: `eod_missing:${input.prior.date}`,
    timezone: input.prior.window.timezone,
    severity: severityFor("eod_missing"),
    occurredAt: input.todayWindow.startsAt,
    evidence: {
      schedule: scheduleEvidence(input.prior.window, input.prior.session),
      session: sessionEvidence(input.prior.session),
      report: input.report ? {
        id: input.report.id,
        date: dateKey(input.report.report_date),
        status: input.report.status,
        submittedAt: instant(input.report.submitted_at),
      } : { id: null, date: input.prior.date, status: null, submittedAt: null },
      priorWorkday: input.prior.date,
    },
  };
}

export function selectPriorWorkday(input: {
  today: string;
  rules: WorkOsScheduleRule[];
  exceptions: WorkOsScheduleException[];
  workedDates: ReadonlySet<string>;
  lookback?: number;
}): { date: string; window: WorkOsShiftWindow } | null {
  const lookback = Math.min(EOD_LOOKBACK_DAYS, Math.max(1, input.lookback ?? EOD_LOOKBACK_DAYS));
  for (let offset = 1; offset <= lookback; offset += 1) {
    const date = addDaysIso(input.today, -offset);
    if (!input.workedDates.has(date)) continue;
    const window = resolveShiftWindowForDate(input.rules, input.exceptions, date);
    if (window) return { date, window };
  }
  return null;
}

export interface ConcernEvaluationInput {
  now: Date;
  person: { id: string; organization_id: string; display_name: string; email: string | null };
  today: string;
  rules: WorkOsScheduleRule[];
  exceptions: WorkOsScheduleException[];
  todayWindow: WorkOsShiftWindow | null;
  yesterdayWindow: WorkOsShiftWindow | null;
  sessions: ConcernSessionRow[];
  reports: ConcernReportRow[];
  recapCounts: Map<string, ConcernRecapCount>;
  planDates: ReadonlySet<string>;
  pending: ConcernPendingRow[];
  latestMarkers: ReadonlyMap<string, ConcernInactivityMarker>;
}

export interface ConcernEvaluation {
  candidates: ConcernCandidate[];
  clearIds: string[];
}

/** Pure per-person evaluation, separated from the batch reads so the rules are
 * testable without a database. */
export function evaluatePersonConcerns(input: ConcernEvaluationInput): ConcernEvaluation {
  const candidates: ConcernCandidate[] = [];
  const clearIds: string[] = [];
  const sessionsByDate = new Map<string, ConcernSessionRow[]>();
  for (const session of input.sessions) {
    const date = dateKey(session.shift_date);
    if (!date) continue;
    const rows = sessionsByDate.get(date) ?? [];
    rows.push(session);
    sessionsByDate.set(date, rows);
  }
  const openSession = input.sessions.find((session) =>
    !session.clocked_out_at && OPEN_SESSION_STATES.includes(session.state as (typeof OPEN_SESSION_STATES)[number])
  ) ?? null;

  const windows = [input.todayWindow, input.yesterdayWindow].filter((window): window is WorkOsShiftWindow => Boolean(window));
  const seenWindows = new Set<string>();
  for (const window of windows) {
    if (seenWindows.has(window.shiftDate)) continue;
    seenWindows.add(window.shiftDate);
    const windowEnd = Date.parse(window.endsAt);
    if (!Number.isFinite(windowEnd) || input.now.getTime() > windowEnd + DAY_MS) continue;
    const dateSessions = sessionsByDate.get(window.shiftDate) ?? [];
    for (const row of dateSessions) {
      candidates.push(...inferredExitConcerns(row, window, input.now, input.latestMarkers.get(row.id)));
    }
    const session = dateSessions.find((row) => Boolean(row.clocked_in_at)) ?? dateSessions[0] ?? null;
    const attendance = evaluateAttendanceConcern({ now: input.now, window, session });
    if (attendance) candidates.push(attendance);
    // The evaluator applies the two-hour grace to the stamped session end; an
    // outer gate on the current schedule end would skip a restamped session.
    const recap = evaluateNoRecapConcern({
      now: input.now,
      window,
      session,
      counts: input.recapCounts.get(window.shiftDate) ?? { ready: 0, reviewed: 0 },
    });
    if (recap) candidates.push(recap);
  }

  if (openSession) {
    const inactivity = evaluateInactivityConcern({
      now: input.now,
      session: openSession,
      marker: input.latestMarkers.get(openSession.id) ?? null,
    });
    if (inactivity) candidates.push(inactivity);
  }

  if (input.todayWindow) {
    const workedDates = new Set<string>();
    for (const session of input.sessions) {
      const date = dateKey(session.shift_date);
      if (date && session.clocked_in_at) workedDates.add(date);
    }
    for (const date of input.planDates) workedDates.add(date);
    const prior = selectPriorWorkday({
      today: input.today,
      rules: input.rules,
      exceptions: input.exceptions,
      workedDates,
    });
    if (prior) {
      const priorSessions = sessionsByDate.get(prior.date) ?? [];
      const priorSession = priorSessions.find((row) => Boolean(row.clocked_in_at)) ?? priorSessions[0] ?? null;
      const report = input.reports.find((row) => dateKey(row.report_date) === prior.date) ?? null;
      const eod = evaluateEodMissingConcern({
        now: input.now,
        todayWindow: input.todayWindow,
        prior: { date: prior.date, window: prior.window, session: priorSession, plan: input.planDates.has(prior.date) },
        report,
      });
      if (eod) candidates.push(eod);
    }
  }

  for (const pending of input.pending) {
    if (pending.kind === "inactivity") {
      if (candidates.some((candidate) => candidate.dedupeKey === pending.dedupe_key)) continue;
      const parts = pending.dedupe_key.split(":");
      const sessionId = parts[1] ?? "";
      const gapStart = instant(parts.slice(2).join(":"));
      if (!openSession || openSession.id !== sessionId) {
        clearIds.push(pending.id);
        continue;
      }
      const marker = input.latestMarkers.get(sessionId) ?? null;
      const markerAt = marker ? instant(marker.observed_at) : null;
      // A confirmed return closes the gap. A newer no-activity marker is a new
      // gap, so the earlier concern is stale. A missing marker is not
      // evidence of recovery; keep the concern rather than invent a clearance.
      if (marker?.event_type === "activity_resumed"
        || (marker?.event_type === "no_activity" && gapStart && markerAt && markerAt !== gapStart)) {
        clearIds.push(pending.id);
      }
      continue;
    }
    if (pending.kind === "no_recap") {
      const date = dateKey(pending.concern_date);
      const counts = date ? input.recapCounts.get(date) : null;
      if (counts && counts.reviewed > 0) clearIds.push(pending.id);
      continue;
    }
    if (pending.kind === "eod_missing") {
      const date = dateKey(pending.concern_date);
      const report = date ? input.reports.find((row) => dateKey(row.report_date) === date) : null;
      if (submittedReport(report)) clearIds.push(pending.id);
    }
  }

  return { candidates, clearIds: [...new Set(clearIds)] };
}

function concernView(row: Json, person: { display_name: string; email: string | null }): AdminConcernRow | null {
  const kind = row.kind;
  if (!isConcernKind(kind)) return null;
  const concernDate = dateKey(row.concern_date);
  if (!concernDate) return null;
  const evidence = normalizeConcernEvidence(row.evidence);
  const severity = isConcernSeverity(row.severity) ? row.severity : severityFor(kind);
  const status = isConcernStatus(row.status) ? row.status : "pending";
  const resolution = isConcernResolution(row.resolution) ? row.resolution : null;
  return {
    id: String(row.id ?? ""),
    personId: String(row.person_id ?? ""),
    personName: person.display_name,
    personEmail: person.email,
    kind,
    kindLabel: concernKindLabel(kind),
    severity,
    tone: toneFor(severity),
    status,
    concernDate,
    timezone: typeof row.timezone === "string" && row.timezone.trim() ? row.timezone : "UTC",
    occurredAt: instant(row.occurred_at) ?? new Date(0).toISOString(),
    detectedAt: instant(row.detected_at) ?? new Date(0).toISOString(),
    conditionClearedAt: instant(row.condition_cleared_at),
    label: concernLabel(kind, evidence),
    title: concernTitle(firstName(person.display_name), kind, evidence, concernDate),
    detail: concernDetail(kind, evidence, concernDate),
    evidence: evidence as Record<string, unknown>,
    resolvedAt: instant(row.resolved_at),
    resolvedByName: typeof row.resolved_by_name === "string" && row.resolved_by_name.trim() ? row.resolved_by_name : null,
    resolution,
    resolutionNote: typeof row.resolution_note === "string" && row.resolution_note.trim() ? row.resolution_note : null,
    supersededById: typeof row.superseded_by_id === "string" ? row.superseded_by_id : null,
  };
}

export async function loadAdminConcernCounts(access: WorkOsAccess): Promise<{
  pending: number;
  pendingPeople: number;
  resolvedLast30: number;
  pendingByKind: Record<ConcernKind, number>;
  oldestPendingAt: string | null;
  latestPendingAt: string | null;
}> {
  const { rows } = await getPool().query<{
    pending: number | string;
    pending_people: number | string;
    resolved_last30: number | string;
    oldest_pending_at: unknown;
    latest_pending_at: unknown;
    late_clock_in: number | string;
    no_clock_in_2h: number | string;
    no_clock_in: number | string;
    inactivity: number | string;
    no_recap: number | string;
    eod_missing: number | string;
  }>(`
    select
      count(*) filter (where status = 'pending')::int as pending,
      count(distinct person_id) filter (where status = 'pending')::int as pending_people,
      count(*) filter (where status = 'resolved' and resolved_at >= now() - interval '30 days')::int as resolved_last30,
      min(occurred_at) filter (where status = 'pending') as oldest_pending_at,
      max(detected_at) filter (where status = 'pending') as latest_pending_at,
      count(*) filter (where status = 'pending' and kind = 'late_clock_in')::int as late_clock_in,
      count(*) filter (where status = 'pending' and kind = 'no_clock_in_2h')::int as no_clock_in_2h,
      count(*) filter (where status = 'pending' and kind = 'no_clock_in')::int as no_clock_in,
      count(*) filter (where status = 'pending' and kind = 'inactivity')::int as inactivity,
      count(*) filter (where status = 'pending' and kind = 'no_recap')::int as no_recap,
      count(*) filter (where status = 'pending' and kind = 'eod_missing')::int as eod_missing
    from work_admin_concerns
    where organization_id = $1
  `, [access.organizationId]);
  const row = rows[0];
  const pendingByKind = emptyKindCounts();
  for (const kind of CONCERN_KINDS) {
    pendingByKind[kind] = Math.max(0, Number(row?.[kind] ?? 0));
  }
  return {
    pending: Number(row?.pending ?? 0),
    pendingPeople: Number(row?.pending_people ?? 0),
    resolvedLast30: Number(row?.resolved_last30 ?? 0),
    pendingByKind,
    oldestPendingAt: instant(row?.oldest_pending_at),
    latestPendingAt: instant(row?.latest_pending_at),
  };
}

export async function loadAdminConcernSummary(access: WorkOsAccess): Promise<AdminConcernSummary> {
  // Counts, the latest row, the acknowledgement, and the unread comparison come
  // from one statement so a concurrent resolve cannot return "one pending" with
  // no latest row. The unread comparison runs in SQL to keep the full timestamp
  // precision that JavaScript's millisecond Date would lose.
  const { rows } = await getPool().query<{
    pending: number | string;
    pending_people: number | string;
    resolved_last30: number | string;
    oldest_pending_at: unknown;
    latest_pending_at: unknown;
    late_clock_in: number | string;
    no_clock_in_2h: number | string;
    no_clock_in: number | string;
    inactivity: number | string;
    no_recap: number | string;
    eod_missing: number | string;
    latest: Json | null;
    acknowledged_at: unknown;
    has_unread: boolean;
  }>(`
    with counts as (
      select
        count(*) filter (where status = 'pending')::int as pending,
        count(distinct person_id) filter (where status = 'pending')::int as pending_people,
        count(*) filter (where status = 'resolved' and resolved_at >= now() - interval '30 days')::int as resolved_last30,
        min(occurred_at) filter (where status = 'pending') as oldest_pending_at,
        max(detected_at) filter (where status = 'pending') as latest_pending_at,
        count(*) filter (where status = 'pending' and kind = 'late_clock_in')::int as late_clock_in,
        count(*) filter (where status = 'pending' and kind = 'no_clock_in_2h')::int as no_clock_in_2h,
        count(*) filter (where status = 'pending' and kind = 'no_clock_in')::int as no_clock_in,
        count(*) filter (where status = 'pending' and kind = 'inactivity')::int as inactivity,
        count(*) filter (where status = 'pending' and kind = 'no_recap')::int as no_recap,
        count(*) filter (where status = 'pending' and kind = 'eod_missing')::int as eod_missing
      from work_admin_concerns
      where organization_id = $1
    ), ack as (
      select acknowledged_at from work_admin_concern_acknowledgements
      where organization_id = $1 and user_id = $2
    ), latest as (
      select c.*, p.display_name, p.email
      from work_admin_concerns c
      join work_people p on p.id = c.person_id and p.organization_id = c.organization_id
      where c.organization_id = $1 and c.status = 'pending'
      order by c.detected_at desc, c.created_at desc
      limit 1
    )
    select counts.*,
      (select row_to_json(latest) from latest) as latest,
      (select acknowledged_at from ack) as acknowledged_at,
      exists(
        select 1 from work_admin_concerns c
        where c.organization_id = $1 and c.status = 'pending'
          and c.detected_at > coalesce((select acknowledged_at from ack), '-infinity'::timestamptz)
      ) as has_unread
    from counts
  `, [access.organizationId, access.ctx.user.id]);
  const row = rows[0];
  const pendingByKind = emptyKindCounts();
  for (const kind of CONCERN_KINDS) {
    pendingByKind[kind] = Math.max(0, Number(row?.[kind] ?? 0));
  }
  const pending = Number(row?.pending ?? 0);
  const pendingPeople = Number(row?.pending_people ?? 0);
  const latestRaw = row?.latest ?? null;
  const latest = latestRaw ? concernView(latestRaw, {
    display_name: String(latestRaw.display_name ?? "A teammate"),
    email: typeof latestRaw.email === "string" ? latestRaw.email : null,
  }) : null;
  const acknowledgedAt = instant(row?.acknowledged_at);
  const unread = row?.has_unread && pending > 0 ? pending : 0;
  return {
    generatedAt: new Date().toISOString(),
    counts: {
      pending,
      pendingPeople,
      resolvedLast30: Number(row?.resolved_last30 ?? 0),
    },
    pendingByKind,
    oldestPendingAt: instant(row?.oldest_pending_at),
    latestPendingAt: instant(row?.latest_pending_at),
    acknowledgedAt,
    unread,
    latest,
    notification: concernNotificationSummary({
      pending,
      pendingPeople,
      pendingByKind,
      latest: latest ? { title: latest.title, detail: latest.detail } : null,
    }),
  };
}

export function normalizeAdminConcernFilters(value: {
  status?: unknown;
  kind?: unknown;
  personId?: unknown;
  from?: unknown;
  to?: unknown;
  q?: unknown;
  limit?: unknown;
}): AdminConcernFilters {
  const status = value.status === undefined || value.status === null || value.status === "" ? "pending" : String(value.status);
  if (!isConcernStatus(status)) throw new WorkOsValidationError("status must be pending or resolved");
  const kindRaw = typeof value.kind === "string" ? value.kind.trim() : "";
  if (kindRaw && !isConcernKind(kindRaw)) throw new WorkOsValidationError("kind is not a recognized concern kind");
  const kind = kindRaw && isConcernKind(kindRaw) ? kindRaw : null;
  const personId = typeof value.personId === "string" && value.personId.trim() ? value.personId.trim() : null;
  if (personId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(personId)) {
    throw new WorkOsValidationError("personId must be a person id");
  }
  const date = (raw: unknown, label: string): string | null => {
    if (raw === undefined || raw === null || raw === "") return null;
    const text = String(raw);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || dateOnly(text) !== text) throw new WorkOsValidationError(`${label} must be a calendar date`);
    return text;
  };
  const from = date(value.from, "from");
  const to = date(value.to, "to");
  if (from && to && from > to) throw new WorkOsValidationError("from must not be after to");
  const q = typeof value.q === "string" ? value.q.trim().slice(0, 80) : "";
  const limit = Math.min(CONCERN_LIST_MAX, Math.max(1, Math.trunc(Number(value.limit) || 200)));
  return { status, kind, personId, from, to, q: q || null, limit };
}

export async function listAdminConcerns(access: WorkOsAccess, filters: AdminConcernFilters): Promise<AdminConcernList> {
  const counts = await loadAdminConcernCounts(access);
  const effectiveFrom = filters.from ?? (filters.status === "resolved" ? addDaysIso(new Date().toISOString().slice(0, 10), -29) : null);
  const rangeParams: unknown[] = [access.organizationId, filters.status];
  const rangeClauses = ["c.organization_id = $1", "c.status = $2"];
  if (effectiveFrom) {
    rangeParams.push(effectiveFrom);
    rangeClauses.push(`c.concern_date >= $${rangeParams.length}`);
  }
  if (filters.to) {
    rangeParams.push(filters.to);
    rangeClauses.push(`c.concern_date <= $${rangeParams.length}`);
  }
  const params = [...rangeParams];
  const clauses = [...rangeClauses];
  if (filters.kind) {
    params.push(filters.kind);
    clauses.push(`c.kind = $${params.length}`);
  }
  if (filters.personId) {
    params.push(filters.personId);
    clauses.push(`c.person_id = $${params.length}`);
  }
  if (filters.q) {
    params.push(`%${filters.q}%`);
    const index = params.length;
    clauses.push(`(p.display_name ilike $${index} or coalesce(p.email, '') ilike $${index})`);
  }
  const where = clauses.join(" and ");
  const fromSql = "from work_admin_concerns c join work_people p on p.id = c.person_id and p.organization_id = c.organization_id";
  const [{ rows }, filteredCount, statusCount] = await Promise.all([
    getPool().query<Json>(`
      select c.*, p.display_name, p.email
      ${fromSql}
      where ${where}
      order by c.concern_date desc, c.occurred_at desc, c.id desc
      limit $${params.length + 1}
    `, [...params, filters.limit]),
    getPool().query<{ total: number | string }>(`select count(*)::int as total ${fromSql} where ${where}`, params),
    getPool().query<{ total: number | string }>(`
      select count(*)::int as total from work_admin_concerns c where ${rangeClauses.join(" and ")}
    `, rangeParams),
  ]);
  const concerns = rows
    .map((row) => concernView(row, {
      display_name: String(row.display_name ?? "A teammate"),
      email: typeof row.email === "string" ? row.email : null,
    }))
    .filter((row): row is AdminConcernRow => Boolean(row));
  const filtered = Number(filteredCount.rows[0]?.total ?? concerns.length);
  const statusTotal = Number(statusCount.rows[0]?.total ?? filtered);
  return {
    generatedAt: new Date().toISOString(),
    status: filters.status,
    from: effectiveFrom,
    to: filters.to,
    counts: {
      pending: counts.pending,
      pendingPeople: counts.pendingPeople,
      resolved: filters.status === "resolved" ? statusTotal : counts.resolvedLast30,
      filtered,
    },
    pendingByKind: counts.pendingByKind,
    concerns,
    truncated: filtered > concerns.length,
  };
}

export async function resolveAdminConcern(access: WorkOsAccess, concernId: string, note?: unknown): Promise<AdminConcernRow> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(concernId)) {
    throw new WorkOsValidationError("concernId must be a concern id");
  }
  const noteText = typeof note === "string" ? note.trim() : "";
  if (noteText.length > CONCERN_NOTE_MAX) throw new WorkOsValidationError(`resolution note must be ${CONCERN_NOTE_MAX} characters or fewer`);
  const resolvedByName = access.ctx.profile.displayName?.trim() || access.ctx.profile.email?.trim() || "An administrator";
  const client = await getPool().connect();
  let row: Json | null = null;
  let changed = false;
  try {
    // The decision and its required audit action are one transaction. If the
    // audit cannot be written, the concern stays pending for a clean retry.
    await client.query("begin");
    const updated = await client.query<Json>(`
      update work_admin_concerns
         set status = 'resolved',
             resolved_at = now(),
             resolved_by = $3,
             resolved_by_name = $4,
             resolution = 'admin_resolved',
             resolution_note = $5,
             updated_at = now()
       where organization_id = $1 and id = $2 and status = 'pending'
       returning *
    `, [access.organizationId, concernId, access.ctx.user.id, resolvedByName, noteText || null]);
    row = updated.rows[0] ?? null;
    changed = Boolean(row);
    if (!row) {
      const existing = await client.query<Json>(`
        select * from work_admin_concerns where organization_id = $1 and id = $2 limit 1
      `, [access.organizationId, concernId]);
      row = existing.rows[0] ?? null;
      if (!row) throw new WorkOsNotFoundError("Concern not found");
    }
    if (changed) {
      await client.query(`
        insert into work_audit_log
          (organization_id, actor_user_id, action, target_type, target_id, metadata)
        values ($1, $2, 'admin_concern.resolved', 'work_admin_concern', $3, $4::jsonb)
      `, [
        access.organizationId,
        workOsActorUserId(access),
        concernId,
        JSON.stringify({
          kind: String(row.kind ?? ""),
          concernDate: dateKey(row.concern_date),
          resolution: String(row.resolution ?? ""),
        }),
      ]);
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  if (!row) throw new WorkOsNotFoundError("Concern not found");
  const person = await getPool().query<{ display_name: string; email: string | null }>(`
    select display_name, email from work_people where organization_id = $1 and id = $2 limit 1
  `, [access.organizationId, String(row.person_id ?? "")]);
  if (!person.rows[0]) throw new WorkOsNotFoundError("Concern person not found");
  const view = concernView(row, person.rows[0]);
  if (!view) throw new WorkOsNotFoundError("Concern not found");
  return view;
}

/** Stop or restart concern detection for one person. Excluding resolves the
 * person's pending concerns with an explicit `excluded` resolution in the same
 * transaction, so every active count and notification drops immediately while
 * the Resolved history remains. Re-including clears only the flag; it never
 * reopens a previous concern. */
export async function setAdminConcernExclusion(
  access: WorkOsAccess,
  personId: string,
  excluded: boolean,
): Promise<{
  person: {
    id: string;
    display_name: string;
    email: string | null;
    excluded_from_concerns: boolean;
    concerns_excluded_at: string | null;
    concerns_excluded_by_name: string | null;
  };
  resolvedPending: number;
}> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(personId)) {
    throw new WorkOsValidationError("personId must be a person id");
  }
  const actorName = access.ctx.profile.displayName?.trim() || access.ctx.profile.email?.trim() || "An administrator";
  const client = await getPool().connect();
  let person: Json | null = null;
  let resolvedPending = 0;
  try {
    await client.query("begin");
    const updated = await client.query<Json>(`
      update work_people
         set excluded_from_concerns = $3,
             concerns_excluded_at = case when $3 then coalesce(concerns_excluded_at, now()) else null end,
             concerns_excluded_by_name = case when $3 then coalesce(concerns_excluded_by_name, $4) else null end,
             updated_at = now()
       where organization_id = $1 and id = $2
       returning id, display_name, email, excluded_from_concerns,
                 concerns_excluded_at, concerns_excluded_by_name
    `, [access.organizationId, personId, excluded, actorName]);
    person = updated.rows[0] ?? null;
    if (!person) throw new WorkOsNotFoundError("Person not found");
    if (excluded) {
      const resolved = await client.query(`
        update work_admin_concerns
           set status = 'resolved',
               resolved_at = now(),
               resolved_by = $3,
               resolved_by_name = $4,
               resolution = 'excluded',
               resolution_note = 'Excluded from employee concern detection',
               updated_at = now()
         where organization_id = $1 and person_id = $2 and status = 'pending'
      `, [access.organizationId, personId, access.ctx.user.id, actorName]);
      resolvedPending = resolved.rowCount ?? 0;
    }
    await client.query(`
      insert into work_audit_log
        (organization_id, actor_user_id, action, target_type, target_id, metadata)
      values ($1, $2, 'admin_concern.exclusion_changed', 'person', $3, $4::jsonb)
    `, [
      access.organizationId,
      workOsActorUserId(access),
      personId,
      JSON.stringify({ excluded, resolvedPending }),
    ]);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  return {
    person: {
      id: String(person.id),
      display_name: String(person.display_name ?? "A teammate"),
      email: typeof person.email === "string" ? person.email : null,
      excluded_from_concerns: person.excluded_from_concerns === true,
      concerns_excluded_at: instant(person.concerns_excluded_at),
      concerns_excluded_by_name: typeof person.concerns_excluded_by_name === "string" ? person.concerns_excluded_by_name : null,
    },
    resolvedPending,
  };
}

/** Acknowledge the aggregate notification through the batch marker the
 * administrator actually saw. Passing a null marker keeps the older callers
 * working, but the companion always supplies the summary's latest detection so
 * a concern that arrives during the click stays unread. */
export async function acknowledgeAdminConcerns(access: WorkOsAccess, through?: unknown): Promise<{ acknowledgedAt: string }> {
  const hasMarker = through !== undefined && through !== null && through !== "";
  const marker = hasMarker ? instant(through) : null;
  if (hasMarker && !marker) throw new WorkOsValidationError("through must be a timestamp");
  const { rows } = await getPool().query<{ acknowledged_at: unknown }>(`
    insert into work_admin_concern_acknowledgements (organization_id, user_id, acknowledged_at)
    values ($1, $2, coalesce($3::timestamptz, now()))
    on conflict (organization_id, user_id) do update
      set acknowledged_at = greatest(work_admin_concern_acknowledgements.acknowledged_at, excluded.acknowledged_at)
    returning acknowledged_at
  `, [access.organizationId, access.ctx.user.id, marker]);
  return { acknowledgedAt: instant(rows[0]?.acknowledged_at) ?? new Date().toISOString() };
}

async function updatePendingConcern(
  candidate: ConcernCandidate,
  personId: string,
  organizationId: string,
  db: QueryExecutor = getPool(),
): Promise<void> {
  await db.query(`
    update work_admin_concerns
       set severity = $4,
           occurred_at = least(occurred_at, $5::timestamptz),
           evidence = $6::jsonb,
           condition_cleared_at = coalesce(condition_cleared_at, $7::timestamptz),
           updated_at = now()
     where organization_id = $1 and person_id = $2 and dedupe_key = $3 and status = 'pending'
       and (kind <> 'inactivity' or condition_cleared_at is null)
  `, [
    organizationId, personId, candidate.dedupeKey, candidate.severity,
    candidate.occurredAt, JSON.stringify(candidate.evidence), candidate.clearedAt ?? null,
  ]);
}

async function upsertConcern(
  candidate: ConcernCandidate,
  personId: string,
  organizationId: string,
  db: QueryExecutor = getPool(),
): Promise<{ id: string; created: boolean; updated: boolean } | null> {
  const existing = await db.query<{ id: string; status: string }>(`
    select id, status from work_admin_concerns
    where organization_id = $1 and person_id = $2 and dedupe_key = $3
    limit 1
  `, [organizationId, personId, candidate.dedupeKey]);
  if (existing.rows[0]) {
    const updated = existing.rows[0].status === "pending";
    if (updated) await updatePendingConcern(candidate, personId, organizationId, db);
    return { id: existing.rows[0].id, created: false, updated };
  }
  // Serialize a new concern against the exclusion write in one statement. The
  // CTE locks the same work_people row the exclusion transaction updates: if
  // exclusion wins, this insert sees the committed flag and inserts nothing;
  // if detection wins, the exclusion transaction waits and then resolves the
  // concern this statement committed. A separate lock query would release the
  // lock before the insert on an autocommit connection.
  const inserted = await db.query<{ id: string }>(`
    with person as (
      select id, excluded_from_concerns from work_people
      where organization_id = $1 and id = $2
      for update
    )
    insert into work_admin_concerns
      (organization_id, person_id, kind, concern_date, dedupe_key, timezone, severity, occurred_at, evidence, condition_cleared_at)
    select $1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::timestamptz
    from person
    where person.excluded_from_concerns = false
    on conflict (organization_id, person_id, dedupe_key) do nothing
    returning id
  `, [
    organizationId, personId, candidate.kind, candidate.concernDate,
    candidate.dedupeKey, candidate.timezone, candidate.severity, candidate.occurredAt, JSON.stringify(candidate.evidence), candidate.clearedAt ?? null,
  ]);
  if (inserted.rows[0]?.id) return { id: inserted.rows[0].id, created: true, updated: false };
  const raced = await db.query<{ id: string; status: string }>(`
    select id, status from work_admin_concerns
    where organization_id = $1 and person_id = $2 and dedupe_key = $3
    limit 1
  `, [organizationId, personId, candidate.dedupeKey]);
  if (!raced.rows[0]?.id) {
    const person = await db.query<{ excluded_from_concerns: boolean }>(`
      select excluded_from_concerns from work_people
      where organization_id = $1 and id = $2 limit 1
    `, [organizationId, personId]);
    if (person.rows[0]?.excluded_from_concerns === true) return null;
    throw new Error("concern upsert returned no row");
  }
  const updated = raced.rows[0].status === "pending";
  if (updated) await updatePendingConcern(candidate, personId, organizationId, db);
  return { id: raced.rows[0].id, created: false, updated };
}

async function supersedeAttendanceStages(input: {
  organizationId: string;
  personId: string;
  concernDate: string;
  higherId: string;
  higherKind: ConcernKind;
  db?: QueryExecutor;
}): Promise<number> {
  const lower = input.higherKind === "no_clock_in"
    ? ["late_clock_in", "no_clock_in_2h"]
    : input.higherKind === "no_clock_in_2h"
      ? ["late_clock_in"]
      : [];
  if (!lower.length) return 0;
  const { rowCount } = await (input.db ?? getPool()).query(`
    update work_admin_concerns
       set status = 'resolved',
           resolved_at = now(),
           resolution = 'superseded',
           superseded_by_id = $4,
           updated_at = now()
     where organization_id = $1 and person_id = $2 and concern_date = $3
       and status = 'pending' and kind = any($5::text[]) and id <> $4
  `, [input.organizationId, input.personId, input.concernDate, input.higherId, lower]);
  return rowCount ?? 0;
}

let scheduledRun: Promise<ConcernRunResult> | null = null;
let candidateOffset = 0;

/** Bounded scheduler work. The five-minute attendance timer calls this after it
 * syncs provider state; the dedicated cron route is for operations and a
 * future platform timer. No personal data is returned to the caller. */
export async function runScheduledConcernDetection(limit = CONCERN_SWEEP_MAX, at = new Date()): Promise<ConcernRunResult> {
  if (!process.env.CRON_SECRET) {
    throw new Error("scheduled concern detection is not ready: CRON_SECRET is required");
  }
  if (scheduledRun) return scheduledRun;
  const run = (async (): Promise<ConcernRunResult> => {
    const pool = getPool();
    const bounded = Math.min(CONCERN_SWEEP_MAX, Math.max(1, Math.trunc(limit)));
    const result: ConcernRunResult = { attempted: 0, scanned: 0, created: 0, updated: 0, superseded: 0, cleared: 0, skipped: 0, failed: 0 };
    const totalRows = await pool.query<{ total: number | string }>(`
      select count(*)::int as total
      from work_people
      where active = true and excluded_from_concerns = false
    `);
    const total = Number(totalRows.rows[0]?.total ?? 0);
    if (!total) return result;
    const offset = total > bounded ? candidateOffset % total : 0;
    const people = await pool.query<{ id: string; organization_id: string; display_name: string; email: string | null }>(`
      select id, organization_id, display_name, email
      from work_people
      where active = true and excluded_from_concerns = false
      order by organization_id, id
      limit $1 offset $2
    `, [bounded, offset]);
    // Advance by the rows actually returned. A final short page would otherwise
    // skip past the start when the cursor advanced by the full page size.
    if (total > bounded) candidateOffset = people.rows.length ? (offset + people.rows.length) % total : 0;
    if (!people.rows.length) return result;
    result.attempted = people.rows.length;
    const personIds = people.rows.map((person) => person.id);
    const organizationIds = [...new Set(people.rows.map((person) => person.organization_id))];
    // A flag that raced a holiday save settles here, before anything new is
    // evaluated. The table is absent until migration 0097.
    await reconcileHolidayFlags(organizationIds, pool).catch((error) => {
      if (!holidaysMissing(error)) throw error;
    });
    const utcToday = at.toISOString().slice(0, 10);
    const from = addDaysIso(utcToday, -(EOD_LOOKBACK_DAYS + 2));
    const to = addDaysIso(utcToday, 2);
    const [schedulesResult, exceptionsResult, sessionsResult, reportsResult, recapsResult, plansResult, pendingResult, markersResult, holidaysByOrganization] = await Promise.all([
      pool.query<Json>(`
        select * from work_schedules
        where organization_id = any($1::uuid[]) and person_id = any($2::uuid[])
          and active = true and (effective_to is null or effective_to >= $3::date)
      `, [organizationIds, personIds, from]),
      pool.query<Json>(`
        select * from work_schedule_exceptions
        where organization_id = any($1::uuid[]) and person_id = any($2::uuid[])
          and exception_date between $3::date and $4::date
      `, [organizationIds, personIds, from, to]),
      pool.query<ConcernSessionRow>(`
        select id, organization_id, person_id, shift_date, state, timezone,
               scheduled_starts_at, scheduled_ends_at, clocked_in_at, clocked_out_at,
               attendance_status, attendance_observed_at,
               gap.inferred_exit, gap.returned_at
        from work_sessions s
        left join lateral (
          select true as inferred_exit, (
            select min(r.observed_at) from work_session_events r
            where r.organization_id = s.organization_id and r.person_id = s.person_id
              and r.event_type = 'clock_in' and r.observed_at > e.observed_at
          ) as returned_at
          from work_session_events e
          where e.organization_id = s.organization_id and e.person_id = s.person_id
            and e.session_id = s.id and e.event_type = 'clock_out'
            and e.observed_at = s.clocked_out_at and e.source = 'worktivity'
            and e.from_state in ('active', 'clocked_in')
            and e.metadata->>'providerBoundaryInferred' = 'true'
            and e.metadata->>'providerStatus' = 'yet_to_start'
          limit 1
        ) gap on true
        where organization_id = any($1::uuid[]) and person_id = any($2::uuid[])
          and shift_date between $3::date and $4::date
      `, [organizationIds, personIds, from, to]),
      pool.query<ConcernReportRow>(`
        select id, organization_id, person_id, report_date, kind, status, submitted_at
        from work_reports
        where organization_id = any($1::uuid[]) and person_id = any($2::uuid[])
          and report_date between $3::date and $4::date
          and kind = 'eod'
      `, [organizationIds, personIds, from, to]),
      pool.query<{ person_id: string; local_date: unknown; ready: number | string; reviewed: number | string }>(`
        select person_id, local_date,
               count(*) filter (where generation_status = 'ready')::int as ready,
               count(*) filter (where generation_status = 'ready'
                 and review_status in ('confirmed', 'amended')
                 and coalesce(review_source, 'employee') = 'employee')::int as reviewed
        from work_activity_intervals
        where organization_id = any($1::uuid[]) and person_id = any($2::uuid[])
          and local_date between $3::date and $4::date
        group by person_id, local_date
      `, [organizationIds, personIds, from, to]),
      pool.query<{ person_id: string; shift_date: unknown }>(`
        select person_id, shift_date from work_daily_plans
        where organization_id = any($1::uuid[]) and person_id = any($2::uuid[])
          and shift_date between $3::date and $4::date
      `, [organizationIds, personIds, from, to]),
      pool.query<ConcernPendingRow>(`
        select id, organization_id, person_id, kind, concern_date, dedupe_key, status, evidence
        from work_admin_concerns
        where organization_id = any($1::uuid[]) and person_id = any($2::uuid[]) and status = 'pending'
      `, [organizationIds, personIds]),
      pool.query<ConcernInactivityMarker>(`
        select session_id, event_type, observed_at
        from work_session_events
        where organization_id = any($1::uuid[]) and person_id = any($2::uuid[])
          and event_type in ('no_activity', 'activity_resumed')
          and session_id is not null
          and observed_at >= $3::timestamptz
        order by observed_at desc
      `, [organizationIds, personIds, new Date(at.getTime() - 7 * DAY_MS).toISOString()]),
      loadHolidaysByOrganization(organizationIds, { from, through: to }, pool),
    ]);

    const schedulesByPerson = new Map<string, WorkOsScheduleRule[]>();
    for (const row of schedulesResult.rows) {
      const personId = String(row.person_id ?? "");
      const list = schedulesByPerson.get(personId) ?? [];
      list.push(row as unknown as WorkOsScheduleRule);
      schedulesByPerson.set(personId, list);
    }
    for (const list of schedulesByPerson.values()) {
      list.sort((left, right) => (dateKey(right.effective_from) ?? "").localeCompare(dateKey(left.effective_from) ?? ""));
    }
    const exceptionsByPerson = new Map<string, WorkOsScheduleException[]>();
    for (const row of exceptionsResult.rows) {
      const personId = String(row.person_id ?? "");
      const list = exceptionsByPerson.get(personId) ?? [];
      list.push(row as unknown as WorkOsScheduleException);
      exceptionsByPerson.set(personId, list);
    }
    const sessionsByPerson = new Map<string, ConcernSessionRow[]>();
    for (const row of sessionsResult.rows) {
      const list = sessionsByPerson.get(row.person_id) ?? [];
      list.push(row);
      sessionsByPerson.set(row.person_id, list);
    }
    const reportsByPerson = new Map<string, ConcernReportRow[]>();
    for (const row of reportsResult.rows) {
      const list = reportsByPerson.get(row.person_id) ?? [];
      list.push(row);
      reportsByPerson.set(row.person_id, list);
    }
    const recapsByPerson = new Map<string, Map<string, ConcernRecapCount>>();
    for (const row of recapsResult.rows) {
      const date = dateKey(row.local_date);
      if (!date) continue;
      const map = recapsByPerson.get(row.person_id) ?? new Map<string, ConcernRecapCount>();
      map.set(date, { ready: Number(row.ready ?? 0), reviewed: Number(row.reviewed ?? 0) });
      recapsByPerson.set(row.person_id, map);
    }
    const planDatesByPerson = new Map<string, Set<string>>();
    for (const row of plansResult.rows) {
      const date = dateKey(row.shift_date);
      if (!date) continue;
      const set = planDatesByPerson.get(row.person_id) ?? new Set<string>();
      set.add(date);
      planDatesByPerson.set(row.person_id, set);
    }
    const pendingByPerson = new Map<string, ConcernPendingRow[]>();
    for (const row of pendingResult.rows) {
      const list = pendingByPerson.get(row.person_id) ?? [];
      list.push(row);
      pendingByPerson.set(row.person_id, list);
    }
    const latestMarkersBySession = new Map<string, ConcernInactivityMarker>();
    for (const row of markersResult.rows) {
      if (row.session_id && !latestMarkersBySession.has(row.session_id)) {
        latestMarkersBySession.set(row.session_id, row);
      }
    }

    for (const person of people.rows) {
      try {
        const rules = schedulesByPerson.get(person.id) ?? [];
        if (!rules.length) { result.skipped += 1; continue; }
        const timezone = rules[0]?.timezone;
        if (!timezone) { result.skipped += 1; continue; }
        const today = localDateForTimezone(at, timezone);
        const yesterday = addDaysIso(today, -1);
        const holidays = holidaysByOrganization.get(person.organization_id) ?? [];
        const exceptions = restOnHolidays(exceptionsByPerson.get(person.id) ?? [], holidays);
        const todayWindow = resolveShiftWindowForDate(rules, exceptions, today);
        const yesterdayWindow = resolveShiftWindowForDate(rules, exceptions, yesterday);
        // No scheduled window is not a reason to skip an existing concern's
        // recovery. Detection stays window-based; clearance still runs.
        const evaluation = evaluatePersonConcerns({
          now: at,
          person,
          today,
          rules,
          exceptions,
          todayWindow,
          yesterdayWindow,
          sessions: sessionsByPerson.get(person.id) ?? [],
          reports: reportsByPerson.get(person.id) ?? [],
          recapCounts: recapsByPerson.get(person.id) ?? new Map(),
          planDates: planDatesByPerson.get(person.id) ?? new Set(),
          pending: pendingByPerson.get(person.id) ?? [],
          latestMarkers: latestMarkersBySession,
        });
        result.scanned += 1;
        for (const candidate of evaluation.candidates) {
          if (holidayOn(holidays, candidate.concernDate)) continue;
          const escalates = candidate.kind === "no_clock_in_2h" || candidate.kind === "no_clock_in";
          if (!escalates) {
            const upserted = await upsertConcern(candidate, person.id, person.organization_id);
            if (!upserted) { result.skipped += 1; continue; }
            if (upserted.created) result.created += 1;
            else if (upserted.updated) result.updated += 1;
            continue;
          }
          // The higher attendance stage and the lower-stage supersede are one
          // operation. A failed write leaves the lower stage pending and is
          // retried by the next sweep instead of leaving both stages open.
          const client = await pool.connect();
          let upserted: { id: string; created: boolean; updated: boolean } | null = null;
          let superseded = 0;
          try {
            await client.query("begin");
            upserted = await upsertConcern(candidate, person.id, person.organization_id, client);
            if (upserted) {
              superseded = await supersedeAttendanceStages({
                organizationId: person.organization_id,
                personId: person.id,
                concernDate: candidate.concernDate,
                higherId: upserted.id,
                higherKind: candidate.kind,
                db: client,
              });
            }
            await client.query("commit");
          } catch (error) {
            await client.query("rollback").catch(() => undefined);
            throw error;
          } finally {
            client.release();
          }
          if (upserted) {
            if (upserted.created) result.created += 1;
            else if (upserted.updated) result.updated += 1;
          } else {
            result.skipped += 1;
          }
          result.superseded += superseded;
        }
        for (const clearId of evaluation.clearIds) {
          const cleared = await pool.query(`
            update work_admin_concerns
               set condition_cleared_at = now(), updated_at = now()
             where organization_id = $1 and id = $2 and status = 'pending'
               and condition_cleared_at is null
          `, [person.organization_id, clearId]);
          result.cleared += cleared.rowCount ?? 0;
        }
      } catch (error) {
        result.failed += 1;
        console.error("[work-os] concern detection failed for one person", {
          organizationId: person.organization_id,
          personId: person.id,
          message: error instanceof Error ? error.message : "unknown",
        });
      }
    }
    return result;
  })();
  scheduledRun = run;
  try {
    return await run;
  } finally {
    scheduledRun = null;
  }
}

/** Exposed for the scheduler's source-level static check: the sweep must keep
 * the employee-facing tables read-only. */
export function concernEscalationTargets(kind: ConcernKind): ConcernKind[] {
  if (kind === "no_clock_in") return ["late_clock_in", "no_clock_in_2h"];
  if (kind === "no_clock_in_2h") return ["late_clock_in"];
  return [];
}

export function concernSeverityFor(kind: ConcernKind): ConcernSeverity {
  return severityFor(kind);
}

export function concernKinds(): readonly ConcernKind[] {
  return CONCERN_KINDS;
}
