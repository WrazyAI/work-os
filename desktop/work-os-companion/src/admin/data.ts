import { parseHoliday, type CompanyHoliday } from "@wrazy/work-os-shared/holidays";
import { apiRequest } from "../api";
import { shiftWorkOsDate } from "../dateFormat";
import { workOsQueryClient } from "../queryClient";
import { readinessQueryOptions, type AdminReadiness } from "@wrazy/work-os-shared/admin-readiness";
import type {
  AdminConcernList,
  AdminConcernRow,
  AdminConcernSummary,
  AdminInsights,
  AdminInsightRange,
  AdminInsightTotals,
  AdminOverview,
  AdminOverviewPerson,
  AdminTaskAssigneeGhl,
  AdminTimeSeriesPoint,
  ActivityIntervalView,
  ConnectionsResponse,
  EvidenceResponse,
  EvidenceRow,
  GhlIntegrationActorsResponse,
  GhlIntegrationStatusResponse,
  GhlIntegrationUsersResponse,
  GithubIntegrationActorsResponse,
  GithubIntegrationReposResponse,
  MemberPasswordResetResponse,
  OrganizationResponse,
  PeopleResponse,
  PersonDetailResponse,
  PersonEngagementResponse,
  PlanOriginCategory,
  PromptEngagementSummary,
  ReportsResponse,
  SessionResponse,
  SystemStatusResponse,
  WorkOsReportRow,
} from "./types";
import type { TaskCapabilities } from "@wrazy/work-os-shared/task-permissions";
import type { TaskEvidenceRecord } from "@wrazy/work-os-shared/completion-evidence";
import type { EvidenceKind } from "@wrazy/work-os-shared/evidence-kinds";
import {
  CONCERN_KINDS,
  CONCERN_LABELS,
  CONCERN_RESOLUTIONS,
  CONCERN_SEVERITIES,
  CONCERN_STATUSES,
  CONCERN_TONES,
  type ConcernKind,
  type ConcernResolution,
  type ConcernSeverity,
  type ConcernStatus,
  type ConcernTone,
} from "@wrazy/work-os-shared/admin-concerns";

/** Response contracts the desktop shares with the web admin module. */
export type {
  AdminConcernList,
  AdminConcernRow,
  AdminConcernSummary,
  AdminInsights,
  AdminInsightRange,
  AdminInsightTotals,
  AdminOverview,
  AdminOverviewPerson,
  AdminTaskAssigneeGhl,
  AdminTimeSeriesPoint,
  ActivityIntervalView,
  ConnectionsResponse,
  EvidenceResponse,
  EvidenceRow,
  GhlIntegrationActorsResponse,
  GhlIntegrationStatusResponse,
  GhlIntegrationUsersResponse,
  GithubIntegrationActorsResponse,
  GithubIntegrationReposResponse,
  MemberPasswordResetResponse,
  OrganizationResponse,
  PeopleResponse,
  PersonDetailResponse,
  PersonEngagementResponse,
  PlanOriginCategory,
  PromptEngagementSummary,
  ReportsResponse,
  SessionResponse,
  SystemStatusResponse,
  WorkOsReportRow,
};export interface BlueprintsResponse {
  blueprints: Array<Record<string, any>>;
}
/** A `work_tasks` row as the admin task APIs return it. The database column is
 * `title`; `name` survives only on provider-shaped payloads, so the pages keep
 * a title-first fallback. Project and assignee embeds are attached by the API. */
export interface AdminTaskRow {
  id?: string;
  title?: string | null;
  name?: string | null;
  completed?: boolean | null;
  due_date?: string | null;
  description?: string | null;
  priority?: string | null;
  status?: string | null;
  /** The manual workflow status; `Overdue` is always derived from the due date
   * and never stored. A payload from an older build states none, which reads as
   * Pending. */
  workflow_status?: string | null;
  /** Who assigned the task, so the drawer can name the assigner instead of
   * guessing it from the assignee list. */
  assigned_by_person_id?: string | null;
  /** The permission payload every administration task read attaches. Absent on
   * a cached or older-build record, which advertises no action rather than one
   * the server would refuse. */
  capabilities?: TaskCapabilities;
  labels?: string[] | null;
  updated_at?: string | null;
  /** The record's own creation stamp; `provider_created_at` (Nifty's mirror)
   * wins when both are present, matching the employee task detail. */
  created_at?: string | null;
  provider_created_at?: string | null;
  project?: { id?: string; name?: string | null } | null;
  assignees?: Array<Record<string, any>> | null;
  /** Employee-attached completion evidence for this task. Empty or absent on
   * older payloads and on tasks completed without a file. */
  completion_evidence?: TaskEvidenceRecord[];
  [key: string]: any;
}

/** Administration reads are revalidated on a short cadence; the roster and the
 * record can move while the operator watches them. */
export const ADMIN_STALE_MS = 45_000;
export const ADMIN_DETAIL_STALE_MS = 60_000;

export const adminKeys = {
  session: () => ["work-os", "session"] as const,
  overview: (date: string) => ["work-os", "admin", "overview", date] as const,
  concernSummary: () => ["work-os", "admin", "concerns", "summary"] as const,
  concerns: (filters: Record<string, string>) => ["work-os", "admin", "concerns", "list", filters] as const,
  insights: (range: AdminInsightRange, personId: string, through?: string) =>
    ["work-os", "admin", "insights", range, personId, ...(through ? [through] : [])] as const,
  /** Records opened from Insights. Nested under it so the page's own refresh
   * covers the records on screen as well as the totals. */
  insightRecords: (kind: string, personId: string, from: string, to: string) =>
    ["work-os", "admin", "insights", "records", kind, personId, from, to] as const,
  people: () => ["work-os", "admin", "people"] as const,
  projects: () => ["work-os", "admin", "projects"] as const,
  person: (personId: string) => ["work-os", "admin", "person", personId] as const,
  /** Nested under `person` so the drawer's record refresh invalidates the
   * engagement read with the rest of that person's record. */
  engagement: (personId: string, from: string, to: string) => ["work-os", "admin", "person", personId, "engagement", from, to] as const,
  tasks: (filters: Record<string, string>) => ["work-os", "admin", "tasks", filters] as const,
  taskCalendar: (filters: Record<string, string>) => ["work-os", "admin", "tasks", "calendar", filters] as const,
  taskDetails: (taskId: string) => ["work-os", "admin", "task", taskId] as const,
  reports: (filters: Record<string, string>) => ["work-os", "admin", "reports", filters] as const,
  reportEvidence: (personId: string, date: string) => ["work-os", "admin", "report-evidence", personId, date] as const,
  reportIntervals: (personId: string, date: string) => ["work-os", "admin", "report-intervals", personId, date] as const,
  evidence: (filters: Record<string, string>) => ["work-os", "admin", "evidence", filters] as const,
  intervals: (filters: Record<string, string>) => ["work-os", "admin", "intervals", filters] as const,
  recap: (intervalId: string) => ["work-os", "admin", "recap", intervalId] as const,
  screenshots: (summaryId: string) => ["work-os", "admin", "screenshot", summaryId] as const,
  githubActors: () => ["work-os", "admin", "github", "actors"] as const,
  ghlActors: () => ["work-os", "admin", "ghl", "actors"] as const,
  ghlUsers: () => ["work-os", "admin", "ghl", "users"] as const,
  ghlStatus: () => ["work-os", "admin", "ghl", "status"] as const,
  githubRepos: () => ["work-os", "admin", "github", "repos"] as const,
  organization: () => ["work-os", "admin", "organization"] as const,
  connections: () => ["work-os", "admin", "connections"] as const,
  blueprints: () => ["work-os", "admin", "blueprints"] as const,
  holidays: () => ["work-os", "admin", "holidays"] as const,
  schedules: (personId: string) => ["work-os", "admin", "schedules", personId] as const,
  status: () => ["work-os", "admin", "status"] as const,
};

export function buildQuery(params: Record<string, string | null | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
  const text = search.toString();
  return text ? `?${text}` : "";
}

async function get<T>(path: string): Promise<T> {
  return apiRequest<T>(path);
}

async function send<T>(path: string, method: "POST" | "PATCH" | "PUT" | "DELETE", body?: unknown): Promise<T> {
  const result = await apiRequest<T>(path, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  // Invalidate only after an authoritative successful setup/task write. An
  // inactive Overview is marked stale, not fetched in the background.
  if (/^\/api\/work-os\/(organization|people|tasks|integrations)(\/|\?|$)/.test(path)
    || path.startsWith("/api/work-os/admin/integrations/")) {
    void workOsQueryClient.invalidateQueries({ queryKey: adminReadinessQueryOptions().queryKey });
  }
  return result;
}

/** Every administration read is normalized before it reaches a page: the same
 * seam the employee `normalizeDay` uses. A fetcher returns the normalized
 * shape, so the pages and the persisted query cache only ever hold complete
 * records. */
async function getNormalized<T>(path: string, normalize: (raw: unknown) => T): Promise<T> {
  return normalize(await get<unknown>(path));
}

export const fetchSession = () => get<SessionResponse>("/api/work-os/session");
export const fetchAdminOverview = (date?: string) => getNormalized(`/api/work-os/admin/overview${buildQuery({ date })}`, normalizeAdminOverview);
export const fetchAdminReadiness = () => get<AdminReadiness>("/api/work-os/readiness");
export const adminReadinessQueryOptions = () => readinessQueryOptions(fetchAdminReadiness);
export const fetchAdminInsights = (range: AdminInsightRange, personId: string, through?: string) =>
  getNormalized(`/api/work-os/admin/insights${buildQuery({ range, personId, through })}`, normalizeAdminInsights);
/** One page of the read-only record projection. A server that does not know
 * `source` yet returns every kind, so the caller still filters. */
export const fetchInsightRecords = (input: { personId: string; from: string; through: string; source: "task" | "update"; cursor?: string }) =>
  getNormalized(`/api/work-os/admin/otto/records${buildQuery({ personIds: input.personId, from: input.from, through: input.through, source: input.source, cursor: input.cursor })}`, normalizeInsightRecords);
export const fetchPeople = () => getNormalized("/api/work-os/people", normalizePeople);
export const fetchAdminConcernSummary = () =>
  getNormalized("/api/work-os/admin/concerns/summary", normalizeAdminConcernSummary);
export const fetchAdminConcerns = (filters: Record<string, string>) =>
  getNormalized(`/api/work-os/admin/concerns${buildQuery(filters)}`, normalizeAdminConcernList);
export const resolveAdminConcern = (concernId: string, note?: string) =>
  send<{ concern: AdminConcernRow }>(`/api/work-os/admin/concerns/${encodeURIComponent(concernId)}/resolve`, "POST", note ? { note } : {});
export const acknowledgeAdminConcerns = (through?: string | null) =>
  send<{ acknowledgedAt: string }>("/api/work-os/admin/concerns/acknowledge", "POST", { through: through ?? null });
export const fetchProjects = () => getNormalized("/api/work-os/projects", normalizeProjects);
export const fetchPersonDetail = (personId: string) => getNormalized(`/api/work-os/admin/people/${encodeURIComponent(personId)}`, normalizePersonDetail);
export const fetchPersonEngagement = (personId: string, from: string, to: string) =>
  getNormalized(`/api/work-os/admin/people/${encodeURIComponent(personId)}/engagement${buildQuery({ from, to })}`, normalizePersonEngagement);
export const fetchAdminTasks = (filters: Record<string, string>) => getNormalized(`/api/work-os/tasks${buildQuery(filters)}`, normalizeAdminTaskList);
export const fetchAdminTaskCalendar = (filters: Record<string, string>) => getNormalized(`/api/work-os/admin/tasks/calendar${buildQuery(filters)}`, normalizeAdminTaskCalendar);
export const fetchAdminTaskDetails = (taskId: string) => getNormalized(`/api/work-os/tasks/${encodeURIComponent(taskId)}`, normalizeAdminTaskDetails);
export const fetchAdminReports = (filters: Record<string, string>) => getNormalized(`/api/work-os/reports${buildQuery({ ...filters, limit: filters.limit ?? "200" })}`, normalizeReports);
export const fetchReportEvidence = (personId: string, date: string) => getNormalized(`/api/work-os/evidence${buildQuery({ personId, date, limit: "100" })}`, normalizeEvidence);
export const fetchReportIntervals = (personId: string, date: string) =>
  getNormalized(`/api/work-os/admin/activity-intervals${buildQuery({ personId, from: date, to: date, limit: "40" })}`, normalizeIntervals);
export const fetchAdminEvidence = (filters: Record<string, string>) => getNormalized(`/api/work-os/evidence${buildQuery(filters)}`, normalizeEvidence);
export const fetchAdminIntervals = (filters: Record<string, string>) =>
  getNormalized(`/api/work-os/admin/activity-intervals${buildQuery(filters)}`, normalizeIntervals);
export const fetchGithubActors = () => getNormalized("/api/work-os/admin/integrations/github/actors", normalizeGithubActors);
export const fetchGithubRepos = () => getNormalized("/api/work-os/admin/integrations/github/repos", normalizeGithubRepos);
export const fetchGhlActors = () => getNormalized("/api/work-os/admin/integrations/ghl/actors", normalizeGhlActors);
export const fetchGhlUsers = () => getNormalized("/api/work-os/admin/integrations/ghl/users", normalizeGhlUsers);
export const fetchGhlStatus = () => getNormalized("/api/work-os/admin/integrations/ghl/status", normalizeGhlStatus);
export const fetchOrganization = () => getNormalized("/api/work-os/organization", normalizeOrganization);
export const fetchConnections = () => getNormalized("/api/work-os/integrations/connections", normalizeConnections);
export const fetchBlueprints = () => getNormalized("/api/work-os/blueprints", normalizeBlueprints);
export const fetchHolidays = () => getNormalized("/api/work-os/admin/holidays", normalizeHolidays);
export const fetchSystemStatus = () => getNormalized("/api/work-os/status", normalizeSystemStatus);

export const completeAdminTask = (taskId: string, completed: boolean) =>
  send<{ task: Record<string, any>; providerStatus?: string }>(`/api/work-os/tasks/${encodeURIComponent(taskId)}/complete`, "POST", { completed });
/** Administration edits one field family at a time where the server requires
 *  it; the caller sends the shape the route accepts. */
export const updateAdminTask = (taskId: string, body: Record<string, unknown>) =>
  send<{ task: Record<string, any> }>(`/api/work-os/tasks/${encodeURIComponent(taskId)}`, "PATCH", body);
/** Archive keeps the record and can be undone; delete is permanent. */
export const deleteAdminTask = (taskId: string, mode: "archive" | "delete") =>
  send<Record<string, any>>(`/api/work-os/tasks/${encodeURIComponent(taskId)}?mode=${mode}`, "DELETE");
export const createAdminTask = (body: Record<string, unknown>) => send<{ task: Record<string, any> }>("/api/work-os/tasks", "POST", body);
export const updateAdminPerson = (body: Record<string, unknown>) => send<{ person: Record<string, any> }>("/api/work-os/people", "PATCH", body);
export const setAdminPersonConcernExclusion = (personId: string, excluded: boolean) =>
  send<{ person: Record<string, any>; resolvedPending: number }>(
    `/api/work-os/admin/people/${encodeURIComponent(personId)}/concerns-exclusion`,
    "PATCH",
    { excluded },
  );
export const reviewAdminReport = (reportId: string, body: { status: "approved" | "rejected"; markdown?: string; manager_notes?: string }) =>
  send<{ report: WorkOsReportRow }>(`/api/work-os/reports/${encodeURIComponent(reportId)}/review`, "PATCH", body);
export const draftAdminReport = (personId: string, date: string) => send<{ report: WorkOsReportRow }>("/api/work-os/reports/eod", "POST", { person_id: personId, date });
export const mapGithubActor = (input: { workspace: string; externalAccountId: string; personId: string; login: string | null }) =>
  send<{ attributed?: number }>("/api/work-os/integrations/connections", "PUT", {
    provider: "github",
    external_workspace_id: input.workspace,
    accounts: [{ external_account_id: input.externalAccountId, person_id: input.personId, verified: true, metadata: { login: input.login } }],
  });
export const mapGhlActor = (input: { workspace: string; externalAccountId: string; personId: string; label: string }) =>
  send<{ attributed?: number }>("/api/work-os/integrations/connections", "PUT", {
    provider: "ghl",
    external_workspace_id: input.workspace,
    accounts: [{
      external_account_id: input.externalAccountId,
      person_id: input.personId,
      verified: true,
      metadata: { login: input.label, locationId: input.workspace },
    }],
  });
export const connectGithubRepo = (repo: string) => send<Record<string, unknown>>("/api/work-os/admin/integrations/github/repos", "POST", { repo });
export const disconnectGithubRepo = (repo: string) =>
  send<Record<string, unknown>>(`/api/work-os/admin/integrations/github/repos${buildQuery({ repo })}`, "DELETE");
export const saveOrganizationFeatures = (featureFlags: Record<string, boolean>) => send<Record<string, unknown>>("/api/work-os/organization", "PATCH", { feature_flags: featureFlags });
export const organizationAction = (body: Record<string, unknown>) => send<Record<string, unknown>>("/api/work-os/organization", "POST", body);
export const organizationMembershipPatch = (body: Record<string, unknown>) => send<Record<string, unknown>>("/api/work-os/organization", "PATCH", body);
export const sendOrganizationMemberPasswordReset = (membershipId: string) =>
  send<MemberPasswordResetResponse>(`/api/work-os/organization/members/${encodeURIComponent(membershipId)}/password-reset`, "POST", {});
export const requestScreenshotAccess = (summaryId: string, reason: string) =>
  send<{ url: string }>(`/api/work-os/evidence/screenshots/${encodeURIComponent(summaryId)}/access`, "POST", { reason });

/** What the change did to the flag queue: cleared by the holiday, or back
 * because their day is an ordinary one again. */
export type HolidayFlagChange = { cleared: number; restored: number };
export type HolidayDraft = { name: string; startsOn: string; endsOn: string };
const holidayPath = (id: string) => `/api/work-os/admin/holidays/${encodeURIComponent(id)}`;
export const createHoliday = (body: HolidayDraft) => send<{ holiday: CompanyHoliday; flags?: HolidayFlagChange }>("/api/work-os/admin/holidays", "POST", body);
export const updateHoliday = (id: string, body: HolidayDraft) => send<{ holiday: CompanyHoliday; flags?: HolidayFlagChange }>(holidayPath(id), "PUT", body);
export const deleteHoliday = (id: string) => send<{ flags?: HolidayFlagChange }>(holidayPath(id), "DELETE");

/* --- Response normalizers ------------------------------------------------
 *
 * The administration workspace reads a live record, so a 200 response can
 * still be partial: an embed that is absent, a null column, a collection the
 * caller's scope filtered out entirely, or a persisted cache entry written by
 * an older build. Every fetcher passes its response through one of these
 * normalizers (mirroring the employee `normalizeDay` seam) and each admin
 * query selects the same normalizer over whatever the cache holds. A missing
 * collection becomes the honest empty state the page already renders, never
 * an unguarded `.length`/`.map` and never "undefined"/"NaN"/"Invalid Date". */

type Loose = Record<string, any>;

function asRecord(value: unknown): Loose {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Loose) : {};
}

function asRows(value: unknown): Loose[] {
  return Array.isArray(value) ? (value as unknown[]).map(asRecord) : [];
}

function asText(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return fallback;
}

function asTextOrNull(value: unknown): string | null {
  const text = asText(value).trim();
  return text ? text : null;
}

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

/** The stored instant only when it parses; an unreadable date stays "not
 * recorded" instead of becoming an "Invalid Date" render downstream. */
function asIsoOrNull(value: unknown): string | null {
  const text = asText(value).trim();
  return text && Number.isFinite(Date.parse(text)) ? text : null;
}

/** Absence is not a negative claim: only an explicit `false` reads as off. */
function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asTextArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map((entry) => asText(entry)).filter((entry) => entry.length > 0) : [];
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  const text = asText(value);
  return (options as readonly string[]).includes(text) ? (text as T) : fallback;
}

const ATTENDANCE_STATES = ["active", "paused", "off_shift", "unknown"] as const;
const ATTENDANCE_FRESHNESS = ["fresh", "stale", "unknown"] as const;
const OVERVIEW_ACTIVITY_KINDS = ["update", "recap", "task_completed", "evidence", "eod_submitted"] as const;
const ATTENTION_SEVERITIES = ["info", "warn", "error"] as const;
const INSIGHT_RANGES = ["7d", "30d", "90d"] as const;
const REPORT_STATUSES = ["draft", "pending_review", "approved", "rejected"] as const;
const INTERVAL_REVIEW_STATUSES = ["inferred", "confirmed", "amended"] as const;

function normalizeTimeSeries(value: unknown): AdminTimeSeriesPoint[] {
  return asRows(value).map((point) => ({
    date: asText(point.date),
    totalMinutes: asNumber(point.totalMinutes),
    people: asRows(point.people).map((person) => ({
      personId: asText(person.personId),
      name: asText(person.name, "Unmapped person"),
      minutes: asNumber(person.minutes),
    })),
  }));
}

function normalizeOverviewPerson(row: Loose): AdminOverviewPerson {
  const attendance = asRecord(row.attendance);
  const session = row.session && typeof row.session === "object" ? asRecord(row.session) : null;
  const schedule = row.schedule && typeof row.schedule === "object" ? asRecord(row.schedule) : null;
  const outstanding = row.eodOutstanding && typeof row.eodOutstanding === "object" ? asRecord(row.eodOutstanding) : null;
  return {
    personId: asText(row.personId),
    displayName: asText(row.displayName, "Unknown"),
    email: asTextOrNull(row.email),
    roleProfile: asTextOrNull(row.roleProfile),
    timezone: asTextOrNull(row.timezone),
    // A present schedule means the workspace has one; the defaults are the
    // same ones the overview builder applies when a column is unset.
    schedule: schedule
      ? {
          arrangement: schedule.arrangement === "flexible" ? "flexible" : "scheduled",
          start: schedule.arrangement === "flexible" ? "" : asText(schedule.start, "09:00"),
          end: schedule.arrangement === "flexible" ? "" : asText(schedule.end, "17:00"),
          daysOfWeek: Array.isArray(schedule.daysOfWeek) ? schedule.daysOfWeek.map((day) => asNumber(day)).filter((day) => Number.isInteger(day)) : [1, 2, 3, 4, 5],
          timezone: asText(schedule.timezone, "UTC"),
        }
      : null,
    attendance: {
      state: oneOf(attendance.state, ATTENDANCE_STATES, "unknown"),
      source: asText(attendance.source) === "worktivity" ? "worktivity" : "none",
      observedAt: asIsoOrNull(attendance.observedAt),
      freshness: oneOf(attendance.freshness, ATTENDANCE_FRESHNESS, "unknown"),
      clockedInAt: asIsoOrNull(attendance.clockedInAt),
      clockedOutAt: asIsoOrNull(attendance.clockedOutAt),
    },
    session: session
      ? {
          state: asText(session.state, "scheduled"),
          clockedInAt: asIsoOrNull(session.clockedInAt),
          pausedSeconds: asNumber(session.pausedSeconds),
          observedSeconds: asNumber(session.observedSeconds),
          correctionStatus: asTextOrNull(session.correctionStatus),
        }
      : null,
    updatesToday: asNumber(row.updatesToday),
    substantiveUpdatesToday: asNumber(row.substantiveUpdatesToday),
    recapsToday: asNumber(row.recapsToday),
    recapsReviewedToday: asNumber(row.recapsReviewedToday),
    lastRecapAt: asIsoOrNull(row.lastRecapAt),
    evidenceToday: asNumber(row.evidenceToday),
    tasksCompletedToday: asNumber(row.tasksCompletedToday),
    lastUpdateAt: asIsoOrNull(row.lastUpdateAt),
    lastUpdateKind: asTextOrNull(row.lastUpdateKind),
    eodToday: asTextOrNull(row.eodToday),
    eodOutstanding: outstanding ? { days: asNumber(outstanding.days), latest: outstanding.latest ?? null } : null,
  };
}

export function normalizeAdminOverview(raw: unknown): AdminOverview {
  const source = asRecord(raw);
  const counts = asRecord(source.counts);
  const freshness = asRecord(source.freshness);
  return {
    date: asText(source.date),
    generatedAt: asText(source.generatedAt),
    counts: {
      people: asNumber(counts.people),
      onShift: asNumber(counts.onShift),
      paused: asNumber(counts.paused),
      offShift: asNumber(counts.offShift),
      unknown: asNumber(counts.unknown),
      updatesToday: asNumber(counts.updatesToday),
      substantiveUpdatesToday: asNumber(counts.substantiveUpdatesToday),
      recapsToday: asNumber(counts.recapsToday),
      recapsReviewedToday: asNumber(counts.recapsReviewedToday),
      tasksCompletedToday: asNumber(counts.tasksCompletedToday),
      tasksOpen: asNumber(counts.tasksOpen),
      tasksOverdue: asNumber(counts.tasksOverdue),
      evidenceToday: asNumber(counts.evidenceToday),
      evidenceActivityToday: asNumber(counts.evidenceActivityToday),
      evidenceOutputToday: asNumber(counts.evidenceOutputToday),
      reportsDraftedToday: asNumber(counts.reportsDraftedToday),
      reportsSubmittedToday: asNumber(counts.reportsSubmittedToday),
      reportsPendingReview: asNumber(counts.reportsPendingReview),
      pendingReviewOldestAt: asIsoOrNull(counts.pendingReviewOldestAt),
      eodOutstandingPeople: asNumber(counts.eodOutstandingPeople),
      eodOutstandingDays: asNumber(counts.eodOutstandingDays),
      disputedEvidence: asNumber(counts.disputedEvidence),
    },
    people: asRows(source.people).map(normalizeOverviewPerson),
    recentActivity: asRows(source.recentActivity).map((item) => ({
      id: asText(item.id),
      kind: oneOf(item.kind, OVERVIEW_ACTIVITY_KINDS, "update"),
      at: asText(item.at),
      personId: asTextOrNull(item.personId),
      personName: asTextOrNull(item.personName),
      title: asText(item.title, "Activity"),
      detail: asTextOrNull(item.detail),
      provenance: asTextOrNull(item.provenance),
    })),
    attention: asRows(source.attention).map((item) => ({
      code: asText(item.code, "attention"),
      severity: oneOf(item.severity, ATTENTION_SEVERITIES, "info"),
      count: asNumber(item.count),
      // A row without copy still names what its code records instead of
      // rendering an empty line.
      message: asText(item.message) || statusLabel(asText(item.code)),
      href: asTextOrNull(item.href),
    })),
    series: asRows(source.series).map((point) => ({
      date: asText(point.date),
      completed: asNumber(point.completed),
      updates: asNumber(point.updates),
      recaps: asNumber(point.recaps),
      evidence: asNumber(point.evidence),
    })),
    timeSeries: normalizeTimeSeries(source.timeSeries),
    freshness: {
      niftySyncedAt: asIsoOrNull(freshness.niftySyncedAt),
      niftyTasksToday: asNumber(freshness.niftyTasksToday),
      worktivityObservedAt: asIsoOrNull(freshness.worktivityObservedAt),
      githubLastEventAt: asIsoOrNull(freshness.githubLastEventAt),
      githubEventsToday: asNumber(freshness.githubEventsToday),
      lastPlanAt: asIsoOrNull(freshness.lastPlanAt),
      lastReportSubmittedAt: asIsoOrNull(freshness.lastReportSubmittedAt),
    },
    readiness: source.readiness ?? null,
  };
}

function concernKindCounts(value: unknown): Record<ConcernKind, number> {
  const source = asRecord(value);
  return Object.fromEntries(CONCERN_KINDS.map((kind) => [kind, asNumber(source[kind])])) as Record<ConcernKind, number>;
}

function normalizeConcernRow(raw: unknown): AdminConcernRow {
  const row = asRecord(raw);
  const kind = oneOf(row.kind, CONCERN_KINDS, "late_clock_in");
  const severity = oneOf(row.severity, CONCERN_SEVERITIES, CONCERN_LABELS[kind].severity);
  const resolution = row.resolution == null
    ? null
    : oneOf(row.resolution, CONCERN_RESOLUTIONS, "admin_resolved") as ConcernResolution;
  return {
    id: asText(row.id),
    personId: asText(row.personId ?? row.person_id),
    personName: asText(row.personName ?? row.person_name, "A teammate"),
    personEmail: asTextOrNull(row.personEmail ?? row.person_email),
    kind,
    kindLabel: asText(row.kindLabel ?? row.kind_label, CONCERN_LABELS[kind].label),
    severity,
    tone: oneOf(row.tone, CONCERN_TONES, severity === "error" ? "alert" : "watch") as ConcernTone,
    status: oneOf(row.status, CONCERN_STATUSES, "pending"),
    concernDate: asText(row.concernDate ?? row.concern_date),
    timezone: asText(row.timezone, "UTC"),
    occurredAt: asIsoOrNull(row.occurredAt ?? row.occurred_at) ?? "",
    detectedAt: asIsoOrNull(row.detectedAt ?? row.detected_at) ?? "",
    conditionClearedAt: asIsoOrNull(row.conditionClearedAt ?? row.condition_cleared_at),
    label: asText(row.label),
    title: asText(row.title),
    detail: asText(row.detail),
    evidence: asRecord(row.evidence),
    resolvedAt: asIsoOrNull(row.resolvedAt ?? row.resolved_at),
    resolvedByName: asTextOrNull(row.resolvedByName ?? row.resolved_by_name),
    resolution,
    resolutionNote: asTextOrNull(row.resolutionNote ?? row.resolution_note),
    supersededById: asTextOrNull(row.supersededById ?? row.superseded_by_id),
  };
}

export function normalizeAdminConcernSummary(raw: unknown): AdminConcernSummary {
  const source = asRecord(raw);
  const counts = asRecord(source.counts);
  const notification = asRecord(source.notification);
  const latest = source.latest;
  return {
    generatedAt: asIsoOrNull(source.generatedAt ?? source.generated_at) ?? "",
    counts: {
      pending: asNumber(counts.pending),
      pendingPeople: asNumber(counts.pendingPeople ?? counts.pending_people),
      resolvedLast30: asNumber(counts.resolvedLast30 ?? counts.resolved_last30),
    },
    pendingByKind: concernKindCounts(source.pendingByKind ?? source.pending_by_kind),
    oldestPendingAt: asIsoOrNull(source.oldestPendingAt ?? source.oldest_pending_at),
    latestPendingAt: asIsoOrNull(source.latestPendingAt ?? source.latest_pending_at),
    acknowledgedAt: asIsoOrNull(source.acknowledgedAt ?? source.acknowledged_at),
    unread: asNumber(source.unread),
    latest: latest == null ? null : normalizeConcernRow(latest),
    notification: notification.title && notification.body
      ? { title: asText(notification.title), body: asText(notification.body) }
      : null,
  };
}

export function normalizeAdminConcernList(raw: unknown): AdminConcernList {
  const source = asRecord(raw);
  const counts = asRecord(source.counts);
  return {
    generatedAt: asIsoOrNull(source.generatedAt ?? source.generated_at) ?? "",
    status: oneOf(source.status, CONCERN_STATUSES, "pending") as ConcernStatus,
    from: asTextOrNull(source.from),
    to: asTextOrNull(source.to),
    counts: {
      pending: asNumber(counts.pending),
      pendingPeople: asNumber(counts.pendingPeople ?? counts.pending_people),
      resolved: asNumber(counts.resolved),
      filtered: asNumber(counts.filtered),
    },
    pendingByKind: concernKindCounts(source.pendingByKind ?? source.pending_by_kind),
    concerns: asRows(source.concerns).map(normalizeConcernRow),
    truncated: asBoolean(source.truncated),
  };
}

function normalizeInsightTotals(row: Loose): AdminInsightTotals {
  return {
    outcomesCompleted: asNumber(row.outcomesCompleted),
    outcomesOnTime: row.outcomesOnTime == null ? undefined : asNumber(row.outcomesOnTime),
    outcomesLate: asNumber(row.outcomesLate),
    updates: asNumber(row.updates),
    substantiveUpdates: asNumber(row.substantiveUpdates),
    eodSubmitted: asNumber(row.eodSubmitted),
    eodApproved: asNumber(row.eodApproved),
    eodRejected: asNumber(row.eodRejected),
    planned: asNumber(row.planned),
    plannedCompleted: asNumber(row.plannedCompleted),
    trackedMinutes: asNumber(row.trackedMinutes),
    evidenceOutput: asNumber(row.evidenceOutput),
    evidenceActivity: asNumber(row.evidenceActivity),
    sessionsNeedingCorrection: asNumber(row.sessionsNeedingCorrection),
    activePeople: asNumber(row.activePeople),
  };
}

export function normalizeAdminInsights(raw: unknown): AdminInsights {
  const source = asRecord(raw);
  const notes = asRecord(source.notes);
  return {
    range: oneOf(source.range, INSIGHT_RANGES, "7d"),
    from: asText(source.from),
    through: asText(source.through),
    totals: normalizeInsightTotals(asRecord(source.totals)),
    previous: normalizeInsightTotals(asRecord(source.previous)),
    people: asRows(source.people).map((row) => ({
      personId: asText(row.personId),
      displayName: asText(row.displayName, "Unmapped person"),
      roleProfile: asTextOrNull(row.roleProfile),
      outcomesCompleted: asNumber(row.outcomesCompleted),
      outcomesLate: asNumber(row.outcomesLate),
      updates: asNumber(row.updates),
      substantiveUpdates: asNumber(row.substantiveUpdates),
      eodSubmitted: asNumber(row.eodSubmitted),
      eodApproved: asNumber(row.eodApproved),
      eodRejected: asNumber(row.eodRejected),
      planned: asNumber(row.planned),
      plannedCompleted: asNumber(row.plannedCompleted),
      // A rate is stated only when the payload recorded one; otherwise the
      // page renders its "—" and never a fabricated percentage.
      commitmentRate: typeof row.commitmentRate === "number" && Number.isFinite(row.commitmentRate) ? row.commitmentRate : null,
      trackedMinutes: asNumber(row.trackedMinutes),
      evidenceOutput: asNumber(row.evidenceOutput),
      evidenceActivity: asNumber(row.evidenceActivity),
      sessionsNeedingCorrection: asNumber(row.sessionsNeedingCorrection),
      lastActivityAt: asIsoOrNull(row.lastActivityAt),
    })),
    series: asRows(source.series).map((point) => ({
      date: asText(point.date),
      outcomesCompleted: asNumber(point.outcomesCompleted),
      updates: asNumber(point.updates),
      eodSubmitted: asNumber(point.eodSubmitted),
      trackedMinutes: asNumber(point.trackedMinutes),
    })),
    timeSeries: normalizeTimeSeries(source.timeSeries),
    peopleSeries: asRows(source.peopleSeries).map((series) => ({
      personId: asText(series.personId),
      days: asRows(series.days).map((day) => ({
        date: asText(day.date),
        outcomesCompleted: asNumber(day.outcomesCompleted),
        updates: asNumber(day.updates),
        substantiveUpdates: asNumber(day.substantiveUpdates),
        eodSubmitted: asNumber(day.eodSubmitted),
        observedMinutes: asNumber(day.observedMinutes),
        evidenceOutput: asNumber(day.evidenceOutput),
        evidenceActivity: asNumber(day.evidenceActivity),
      })),
    })),
    updateKinds: asRows(source.updateKinds).map((entry) => ({ kind: asText(entry.kind, "unclassified"), count: asNumber(entry.count) })),
    topApps: asRows(source.topApps).map((entry) => ({ name: asText(entry.name, "Unknown"), minutes: asNumber(entry.minutes) })),
    overdueOpen: source.overdueOpen == null ? null : asNumber(source.overdueOpen),
    notes: {
      summary: asText(notes.summary) || "No summary was recorded for this range.",
      wins: asTextArray(notes.wins),
      attention: asTextArray(notes.attention),
      nextFocus: asTextArray(notes.nextFocus),
    },
    freshness: { generatedAt: asText(asRecord(source.freshness).generatedAt) },
  };
}

export interface InsightRecordPage {
  items: Array<{ id: string; personId: string; source: string; occurredAt: string | null; localDate: string; text: string; recordUrl: string }>;
  nextCursor: string | null;
}

export function normalizeInsightRecords(raw: unknown): InsightRecordPage {
  const source = asRecord(raw);
  return {
    items: asRows(source.items).map((row) => ({
      id: asText(row.id),
      personId: asText(row.personId),
      source: asText(row.source),
      occurredAt: asIsoOrNull(row.occurredAt),
      localDate: asText(row.localDate).slice(0, 10),
      text: asText(row.text),
      recordUrl: asText(row.recordUrl),
    })),
    nextCursor: asTextOrNull(source.nextCursor),
  };
}

export function normalizePeople(raw: unknown): PeopleResponse {
  const source = asRecord(raw);
  return {
    people: asRows(source.people).map((person) => ({
      ...person,
      id: asText(person.id),
      display_name: asText(person.display_name, "Unknown"),
      email: asTextOrNull(person.email),
    })),
    roleProfiles: asRows(source.roleProfiles).map((profile) => ({
      id: asText(profile.id),
      name: asText(profile.name, "Role"),
    })),
  };
}

export function normalizePersonDetail(raw: unknown): PersonDetailResponse {
  const source = asRecord(raw);
  const person = asRecord(source.person);
  const roleProfile = person.role_profile && typeof person.role_profile === "object" ? asRecord(person.role_profile) : null;
  const evidenceSummary = asRecord(source.evidenceSummary);
  const proposal = asRecord(source.arrangementProposal);
  const proposedSchedule = asRecord(proposal.schedule);
  return {
    person: {
      id: asText(person.id),
      display_name: asText(person.display_name, "Unknown"),
      email: asTextOrNull(person.email),
      role_profile_id: asTextOrNull(person.role_profile_id),
      nifty_member_id: asTextOrNull(person.nifty_member_id),
      worktivity_employee_id: asTextOrNull(person.worktivity_employee_id),
      // An absent flag never silently deactivates a person.
      active: asBoolean(person.active, true),
      // An absent flag keeps concern detection inclusive.
      excluded_from_concerns: asBoolean(person.excluded_from_concerns, false),
      concerns_excluded_at: asIsoOrNull(person.concerns_excluded_at),
      concerns_excluded_by_name: asTextOrNull(person.concerns_excluded_by_name),
      role_profile: roleProfile ? { id: asText(roleProfile.id), name: asText(roleProfile.name, "Unmapped") } : null,
    },
    teams: asRows(source.teams).map((membership) => {
      const team = membership.team && typeof membership.team === "object" ? asRecord(membership.team) : null;
      return {
        team_id: asText(membership.team_id),
        is_manager: asBoolean(membership.is_manager),
        team: team ? { id: asText(team.id), name: asText(team.name, "Team"), active: asBoolean(team.active, true) } : null,
      };
    }),
    schedules: asRows(source.schedules),
    arrangementProposal: source.arrangementProposal ? {
      status: asText(proposal.status), revision: asNumber(proposal.revision), submittedAt: asIsoOrNull(proposal.submittedAt), timezone: asText(proposal.timezone, "UTC"), note: asTextOrNull(proposal.note), canReview: asBoolean(proposal.canReview),
      schedule: Array.isArray(proposedSchedule.daysOfWeek) ? { arrangement: proposedSchedule.arrangement === "flexible" ? "flexible" : "scheduled", daysOfWeek: proposedSchedule.daysOfWeek.map(Number), shiftStart: asTextOrNull(proposedSchedule.shiftStart), shiftEnd: asTextOrNull(proposedSchedule.shiftEnd), breaks: asRows(proposedSchedule.breaks).map((row) => ({ start: asText(row.start), end: asText(row.end) })) } : null,
    } : null,
    exceptions: asRows(source.exceptions),
    sessions: asRows(source.sessions),
    reports: asRows(source.reports),
    updates: asRows(source.updates),
    intervals: asRows(source.intervals),
    recapDays: asRows(source.recapDays).map((day) => ({
      date: asText(day.date),
      total: asNumber(day.total),
      reviewed: asNumber(day.reviewed),
    })),
    evidenceSummary: {
      total: asNumber(evidenceSummary.total),
      activity: asNumber(evidenceSummary.activity),
      output: asNumber(evidenceSummary.output),
      ghl: asNumber(evidenceSummary.ghl),
      disputed: asNumber(evidenceSummary.disputed),
    },
  };
}

const PLAN_ORIGIN_CATEGORIES = ["employee", "ai_draft", "ai_accepted", "ai_inferred", "mixed", "none", "legacy_unknown"] as const;

function normalizePromptEngagement(raw: unknown): PromptEngagementSummary {
  const source = asRecord(raw);
  return {
    claimed: asNumber(source.claimed),
    shown: asNumber(source.shown),
    fired: asNumber(source.fired),
    failed: asNumber(source.failed),
    permissionDenied: asNumber(source.permissionDenied),
    clicked: asNumber(source.clicked),
    dismissed: asNumber(source.dismissed),
    snoozed: asNumber(source.snoozed),
    completed: asNumber(source.completed),
    firstFiredAt: asIsoOrNull(source.firstFiredAt),
    lastFiredAt: asIsoOrNull(source.lastFiredAt),
    events: asRows(source.events)
      .map((event) => ({
        eventType: asText(event.eventType),
        occurredAt: asIsoOrNull(event.occurredAt) ?? "",
        surface: asTextOrNull(event.surface),
        promptKey: asTextOrNull(event.promptKey),
        subjectId: asTextOrNull(event.subjectId),
        subjectKind: asTextOrNull(event.subjectKind),
        metadata: event.metadata && typeof event.metadata === "object" ? (event.metadata as Record<string, unknown>) : {},
      }))
      .filter((event) => event.occurredAt),
  };
}

export function normalizePersonEngagement(raw: unknown): PersonEngagementResponse {
  const source = asRecord(raw);
  const prompts = asRecord(source.prompts);
  const bell = asRecord(source.bell);
  const tabViews = asRecord(bell.tabViews);
  const mascot = asRecord(source.mascot);
  const plan = asRecord(source.morningPlan);
  const categorySource = asRecord(plan.categories);
  const categories = Object.fromEntries(
    PLAN_ORIGIN_CATEGORIES.map((category) => [category, asNumber(categorySource[category])]),
  ) as Record<PlanOriginCategory, number>;
  return {
    personId: asText(source.personId),
    from: asText(source.from),
    to: asText(source.to),
    prompts: {
      recap: normalizePromptEngagement(prompts.recap),
      eod: normalizePromptEngagement(prompts.eod),
      sod: normalizePromptEngagement(prompts.sod),
    },
    bell: {
      opens: asNumber(bell.opens),
      lastOpenedAt: asIsoOrNull(bell.lastOpenedAt),
      tabViews: { employee: asNumber(tabViews.employee), admin: asNumber(tabViews.admin) },
      itemClicks: asNumber(bell.itemClicks),
      reads: asNumber(bell.reads),
      clickedReads: asNumber(bell.clickedReads),
      events: asRows(bell.events)
        .map((event) => ({
          eventType: asText(event.eventType),
          occurredAt: asIsoOrNull(event.occurredAt) ?? "",
          metadata: event.metadata && typeof event.metadata === "object" ? (event.metadata as Record<string, unknown>) : {},
        }))
        .filter((event) => event.occurredAt),
    },
    mascot: {
      openNow: asBoolean(mascot.openNow),
      opens: asNumber(mascot.opens),
      visibleSeconds: asNumber(mascot.visibleSeconds),
      lastSeenAt: asIsoOrNull(mascot.lastSeenAt),
      sessions: asRows(mascot.sessions).map((session) => ({
        deviceId: asText(session.deviceId),
        openedAt: asIsoOrNull(session.openedAt) ?? "",
        lastSeenAt: asIsoOrNull(session.lastSeenAt) ?? "",
        closedAt: asIsoOrNull(session.closedAt),
        closeReason: asTextOrNull(session.closeReason),
      })),
    },
    morningPlan: {
      confirmedDays: asNumber(plan.confirmedDays),
      categories,
      days: asRows(plan.days).map((day) => ({
        date: asText(day.date),
        origin: asTextOrNull(day.origin),
        provenance: asTextOrNull(day.provenance),
        category: oneOf(day.category, PLAN_ORIGIN_CATEGORIES, "none"),
        confirmedAt: asIsoOrNull(day.confirmedAt) ?? "",
      })).filter((day) => day.date),
    },
  };
}

function normalizeReportRow(row: Loose): WorkOsReportRow {
  const person = row.person && typeof row.person === "object" ? asRecord(row.person) : null;
  return {
    ...row,
    id: asText(row.id),
    person_id: asTextOrNull(row.person_id),
    report_date: asText(row.report_date),
    // `draft` is the status a report has before any decision; it is only the
    // fallback for a payload that recorded no status at all.
    status: oneOf(row.status, REPORT_STATUSES, "draft"),
    title: asText(row.title),
    markdown: asText(row.markdown),
    submitted_markdown: asTextOrNull(row.submitted_markdown),
    metrics: row.metrics && typeof row.metrics === "object" ? (row.metrics as Record<string, unknown>) : null,
    structured_report: row.structured_report && typeof row.structured_report === "object" ? row.structured_report : null,
    loom_url: asTextOrNull(row.loom_url),
    manager_notes: asTextOrNull(row.manager_notes),
    submitted_at: asIsoOrNull(row.submitted_at),
    reviewed_at: asIsoOrNull(row.reviewed_at),
    created_at: asText(row.created_at),
    person: person
      ? { id: asText(person.id), display_name: asText(person.display_name, "Unmapped person"), email: asTextOrNull(person.email) }
      : null,
    versions: Array.isArray(row.versions)
      ? (row.versions as unknown[]).map((version) => {
          const entry = asRecord(version);
          return { id: asText(entry.id), version_kind: asText(entry.version_kind, "version"), created_at: asText(entry.created_at) };
        })
      : [],
  };
}

export function normalizeReports(raw: unknown): ReportsResponse {
  const source = asRecord(raw);
  const reports = asRows(source.reports).map(normalizeReportRow);
  const countsSource = asRecord(source.counts);
  const recordedCounts = ["draft", "pending_review", "approved", "rejected", "total"].some((key) => typeof countsSource[key] === "number");
  // The API always counts every status; only when a payload omits the counts
  // object is the counts derived from the rows it did return.
  const counts = recordedCounts
    ? {
        draft: asNumber(countsSource.draft),
        pending_review: asNumber(countsSource.pending_review),
        approved: asNumber(countsSource.approved),
        rejected: asNumber(countsSource.rejected),
        total: asNumber(countsSource.total, reports.length),
      }
    : {
        draft: reports.filter((report) => report.status === "draft").length,
        pending_review: reports.filter((report) => report.status === "pending_review").length,
        approved: reports.filter((report) => report.status === "approved").length,
        rejected: reports.filter((report) => report.status === "rejected").length,
        total: reports.length,
      };
  return {
    reports,
    counts,
    series: Array.isArray(source.series) ? (source.series as ReportsResponse["series"]) : undefined,
  };
}

function normalizeEvidenceRow(row: Loose): EvidenceRow {
  const person = row.person && typeof row.person === "object" ? asRecord(row.person) : null;
  const task = row.task && typeof row.task === "object" ? asRecord(row.task) : null;
  const event = row.event && typeof row.event === "object" ? asRecord(row.event) : null;
  const ghl = row.ghl && typeof row.ghl === "object" ? asRecord(row.ghl) : null;
  return {
    ...row,
    id: asText(row.id),
    person_id: asTextOrNull(row.person_id),
    task_id: asTextOrNull(row.task_id),
    evidence_date: asText(row.evidence_date),
    source: asText(row.source, "unknown"),
    title: asText(row.title, "Evidence"),
    summary: asText(row.summary),
    url: asTextOrNull(row.url),
    metrics: row.metrics && typeof row.metrics === "object" ? (row.metrics as Record<string, unknown>) : null,
    created_at: asText(row.created_at),
    recorded_at: asTextOrNull(row.recorded_at) ?? asText(row.created_at),
    person: person ? { id: asText(person.id), display_name: asText(person.display_name, "Unmapped person") } : null,
    task: task ? { id: asText(task.id), title: asText(task.title, "Task") } : null,
    event: event
      ? {
          correction_status: asText(event.correction_status, "none"),
          evidence_class: asText(event.evidence_class),
          metadata: asRecord(event.metadata),
          screenshot: event.screenshot ?? null,
        }
      : null,
    ghl: ghl
      ? {
          eventId: asTextOrNull(ghl.eventId) ?? undefined,
          relation: asTextOrNull(ghl.relation) ?? undefined,
          actorLabel: asTextOrNull(ghl.actorLabel),
          assigneeLabels: asTextArray(ghl.assigneeLabels),
          contentAvailability: asTextOrNull(ghl.contentAvailability) ?? undefined,
          coverage: asTextOrNull(ghl.coverage) ?? undefined,
          contactId: asTextOrNull(ghl.contactId),
          pipelineId: asTextOrNull(ghl.pipelineId),
          stageId: asTextOrNull(ghl.stageId),
          pipelineName: asTextOrNull(ghl.pipelineName),
          stageName: asTextOrNull(ghl.stageName),
          value: ghl.value != null && Number.isFinite(Number(ghl.value)) ? Number(ghl.value) : null,
          lostReasonId: asTextOrNull(ghl.lostReasonId),
          forecastProbability: ghl.forecastProbability != null && Number.isFinite(Number(ghl.forecastProbability)) ? Number(ghl.forecastProbability) : null,
          forecastExpectedCloseDate: asTextOrNull(ghl.forecastExpectedCloseDate),
        }
      : null,
  };
}

export function normalizeEvidence(raw: unknown): EvidenceResponse {
  const source = asRecord(raw);
  const summary = source.summary && typeof source.summary === "object" ? asRecord(source.summary) : null;
  const coverage = summary?.coverage && typeof summary.coverage === "object" ? asRecord(summary.coverage) : null;
  const peopleByBucket = summary?.peopleByBucket && typeof summary.peopleByBucket === "object" ? asRecord(summary.peopleByBucket) : null;
  return {
    evidence: asRows(source.evidence).map(normalizeEvidenceRow),
    summary: summary
      ? {
          sources: asRows(summary.sources).map((entry) => ({ source: asText(entry.source, "unknown"), count: asNumber(entry.count) })),
          days: asRows(summary.days).map((entry) => ({ date: asText(entry.date), count: asNumber(entry.count) })),
          kinds: Array.isArray(summary.kinds)
            ? asRows(summary.kinds).map((entry) => ({ kind: asText(entry.kind, "other") as EvidenceKind, count: asNumber(entry.count) }))
            : undefined,
          peopleCount: summary.peopleCount == null ? undefined : asNumber(summary.peopleCount),
          peopleByBucket: peopleByBucket
            ? {
                calls: asNumber(peopleByBucket.calls),
                emails: asNumber(peopleByBucket.emails),
                texts: asNumber(peopleByBucket.texts),
                work: asNumber(peopleByBucket.work),
                context: asNumber(peopleByBucket.context),
              }
            : undefined,
          capped: summary.capped === true ? true : undefined,
          coverage: coverage
            ? {
                people: asRows(coverage.people).map((entry) => ({
                  personId: asTextOrNull(entry.personId),
                  days: asRows(entry.days).map((day) => ({ date: asText(day.date), count: asNumber(day.count), emails: asNumber(day.emails) })),
                })),
              }
            : undefined,
          folders: Array.isArray(summary.folders)
            ? asRows(summary.folders).map((entry) => ({
                personId: asTextOrNull(entry.personId),
                counts: asRows(entry.counts).map((count) => ({ source: asText(count.source, "unknown"), kind: asText(count.kind, "other") as EvidenceKind, count: asNumber(count.count) })),
              }))
            : undefined,
        }
      : undefined,
  };
}

export interface AdminIntervalListResponse {
  intervals: Array<ActivityIntervalView & { personId: string; personName: string | null }>;
}

export function normalizeIntervals(raw: unknown): AdminIntervalListResponse {
  const source = asRecord(raw);
  return {
    intervals: asRows(source.intervals).map((row) => {
      const coverage = row.coverage && typeof row.coverage === "object" ? asRecord(row.coverage) : null;
      const framesRecorded = coverage && typeof coverage.framesRecorded === "number" ? coverage.framesRecorded : null;
      const framesAnalyzed = coverage && typeof coverage.framesAnalyzed === "number" ? coverage.framesAnalyzed : null;
      const recorded = asRows(row.recordedActivity).map((entry) => ({
        description: asText(entry.description),
        relation: entry.relation === "triggered" ? "triggered" as const : "performed" as const,
        url: asTextOrNull(entry.url),
        source: entry.source === "ghl" ? "ghl" as const : "github" as const,
        ...(asTextOrNull(entry.eventId) ? { eventId: asTextOrNull(entry.eventId) as string } : {}),
      }));
      return {
        ...row,
        id: asText(row.id),
        windowStart: asText(row.windowStart),
        windowEnd: asText(row.windowEnd),
        label: asText(row.label, "Interval"),
        promptKind: row.promptKind === "hourly_fallback" ? "hourly_fallback" as const : "follow_up" as const,
        generationStatus: asText(row.generationStatus, "ready"),
        revision: row.revision == null ? undefined : asNumber(row.revision),
        reviewVersion: row.reviewVersion == null ? undefined : asNumber(row.reviewVersion),
        reviewStatus: oneOf(row.reviewStatus, INTERVAL_REVIEW_STATUSES, "inferred"),
        reviewSource: row.reviewSource === "payroll_auto" || row.reviewSource === "admin" || row.reviewSource === "employee"
          ? row.reviewSource as "payroll_auto" | "admin" | "employee"
          : null,
        payrollDate: asTextOrNull(row.payrollDate),
        headline: asTextOrNull(row.headline),
        detail: asTextOrNull(row.detail),
        activities: Array.isArray(row.activities) ? row.activities.map((entry) => asText(entry)).filter(Boolean) : [],
        workflow: Array.isArray(row.workflow) ? row.workflow.map((entry) => asText(entry)).filter(Boolean) : [],
        uncertainties: Array.isArray(row.uncertainties) ? row.uncertainties.map((entry) => asText(entry)).filter(Boolean) : [],
        localDate: asTextOrNull(row.localDate)?.slice(0, 10) ?? null,
        timezone: asTextOrNull(row.timezone),
        recordedActivity: recorded,
        employeeFeedback: asTextOrNull(row.employeeFeedback),
        failureReason: asTextOrNull(row.failureReason),
        generatedAt: asIsoOrNull(row.generatedAt),
        reviewedAt: asIsoOrNull(row.reviewedAt),
        evidenceExpired: asBoolean(row.evidenceExpired),
        evidenceCount: asNumber(row.evidenceCount),
        evidence: asRows(row.evidence).map((entry) => ({
          id: asText(entry.summaryId ?? entry.id),
          kind: asText(entry.kind, "frame"),
          summary: asTextOrNull(entry.frameSummary ?? entry.summary),
          capturedAt: asText(entry.capturedAt),
          summaryId: asTextOrNull(entry.summaryId ?? entry.id),
          visibleApp: asTextOrNull(entry.visibleApp),
          frameSummary: asTextOrNull(entry.frameSummary ?? entry.summary),
          usedInModel: entry.usedInModel !== false,
          retained: entry.retained !== false,
          rawImageShown: entry.rawImageShown === true,
          selectionReason: asTextOrNull(entry.selectionReason),
        })),
        coverage: coverage ? { framesRecorded, framesAnalyzed } : null,
        personId: asText(row.personId),
        personName: asTextOrNull(row.personName),
      };
    }),
  };
}

export interface AdminTaskListResponse {
  tasks: AdminTaskRow[];
  nextOffset: number | null;
  /** Counts for the whole person/project/search scope, never for the loaded
   * page. The last two are absent from servers that predate them; the page then
   * leaves the figure out instead of inferring one from the rows it holds. */
  summary?: { open: number; overdue: number; completedWeek: number; overdueRecorded?: number; completed?: number };
}

export interface AdminTaskCalendarDay { date: string; open: number; overdue: number; completed: number }
export interface AdminTaskCalendarResponse { from: string; to: string; days: AdminTaskCalendarDay[] }

export function normalizeAdminTaskCalendar(raw: unknown): AdminTaskCalendarResponse {
  const source = asRecord(raw);
  if (!Array.isArray(source.days)) throw new Error("The calendar counts could not be read.");
  return {
    from: asText(source.from),
    to: asText(source.to),
    days: asRows(source.days).map((day) => ({
      date: asText(day.date).slice(0, 10),
      open: asNumber(day.open),
      overdue: asNumber(day.overdue),
      completed: asNumber(day.completed),
    })),
  };
}

function normalizeTaskEvidence(row: Loose): TaskEvidenceRecord {
  return {
    id: asText(row.id),
    title: asText(row.title, "Completion evidence"),
    note: asText(row.note),
    fileName: asText(row.fileName, "completion-evidence"),
    contentType: asText(row.contentType, "application/octet-stream"),
    sizeBytes: asNumber(row.sizeBytes),
    createdAt: asText(row.createdAt),
    url: asText(row.url),
  };
}

function normalizeTaskRow(row: Loose): AdminTaskRow {
  const project = row.project && typeof row.project === "object" ? asRecord(row.project) : null;
  return {
    ...row,
    id: asText(row.id),
    title: asTextOrNull(row.title),
    name: asTextOrNull(row.name),
    completed: typeof row.completed === "boolean" ? row.completed : null,
    due_date: asTextOrNull(row.due_date),
    description: asTextOrNull(row.description),
    priority: asTextOrNull(row.priority),
    status: asTextOrNull(row.status),
    workflow_status: asTextOrNull(row.workflow_status),
    assigned_by_person_id: asTextOrNull(row.assigned_by_person_id),
    capabilities: row.capabilities && typeof row.capabilities === "object" ? (row.capabilities as TaskCapabilities) : undefined,
    labels: asTextArray(row.labels),
    updated_at: asTextOrNull(row.updated_at),
    created_at: asTextOrNull(row.created_at),
    provider_created_at: asTextOrNull(row.provider_created_at),
    project: project ? { id: asText(project.id), name: asTextOrNull(project.name) } : null,
    // Assignee rows are rendered by name; a sparse embed must not hand the
    // page a null it would dereference.
    assignees: asRows(row.assignees).map((assignee) => ({ ...assignee, displayName: asText(assignee.displayName ?? assignee.display_name, "Unassigned") })),
    completion_evidence: asRows(row.completion_evidence).map(normalizeTaskEvidence).filter((evidence) => evidence.id),
  };
}

/** The employee lists receive hydrated assignee identities, but the
 * administration record returns the raw `assignee_person_ids`. Map those ids
 * through the roster so a task with a real assignee never renders
 * "Unassigned"; rows that already carry identities are left alone. */
export function attachAdminAssigneeNames(
  tasks: AdminTaskRow[],
  people: Array<{ id?: string | null; display_name?: string | null; email?: string | null }>,
): AdminTaskRow[] {
  const nameById = new Map(people.map((person) => [String(person.id ?? ""), String(person.display_name ?? person.email ?? "Organization member")]));
  return tasks.map((task) => {
    if (Array.isArray(task.assignees) && task.assignees.length) return task;
    const ids: unknown[] = Array.isArray(task.assignee_person_ids) ? task.assignee_person_ids : [];
    const assignees = ids
      .map((id) => ({ personId: String(id), displayName: nameById.get(String(id)) ?? "" }))
      .filter((person) => person.displayName);
    return assignees.length ? { ...task, assignees } : task;
  });
}

export function normalizeAdminTaskList(raw: unknown): AdminTaskListResponse {
  const source = asRecord(raw);
  const summary = source.summary && typeof source.summary === "object" ? asRecord(source.summary) : null;
  return {
    tasks: asRows(source.tasks).map(normalizeTaskRow),
    nextOffset: source.nextOffset == null ? null : asNumber(source.nextOffset),
    summary: summary
      ? {
        open: asNumber(summary.open),
        overdue: asNumber(summary.overdue),
        completedWeek: asNumber(summary.completedWeek),
        ...(summary.overdueRecorded == null ? {} : { overdueRecorded: asNumber(summary.overdueRecorded) }),
        ...(summary.completed == null ? {} : { completed: asNumber(summary.completed) }),
      }
      : undefined,
  };
}

export function normalizeAdminTaskDetails(raw: unknown): { task: AdminTaskRow; subtasks: AdminTaskRow[]; assignee_ghl: AdminTaskAssigneeGhl[] } {
  const source = asRecord(raw);
  return {
    task: normalizeTaskRow(asRecord(source.task)),
    subtasks: asRows(source.subtasks).map(normalizeTaskRow),
    assignee_ghl: asRows(source.assignee_ghl).map((row) => ({
      personId: asText(row.personId),
      displayName: asText(row.displayName, "Assignee"),
      performed: asNumber(row.performed),
      lastAt: asIsoOrNull(row.lastAt),
    })),
  };
}

export function normalizeProjects(raw: unknown): { projects: Array<Record<string, any>> } {
  const source = asRecord(raw);
  return { projects: asRows(source.projects).map((project) => ({ ...project, id: asText(project.id), name: asTextOrNull(project.name) })) };
}

export function normalizeOrganization(raw: unknown): OrganizationResponse {
  const source = asRecord(raw);
  const organization = asRecord(source.organization);
  return {
    organization: {
      id: asText(organization.id),
      name: asText(organization.name, "Workspace"),
      slug: asText(organization.slug),
      feature_flags: organization.feature_flags && typeof organization.feature_flags === "object" ? (organization.feature_flags as Record<string, boolean>) : null,
      created_at: asText(organization.created_at),
    },
    memberships: asRows(source.memberships).map((row) => {
      const person = row.person && typeof row.person === "object" ? asRecord(row.person) : null;
      const personEmail = person ? asTextOrNull(person.email) : null;
      return {
        id: asText(row.id),
        user_id: asText(row.user_id),
        person_id: asTextOrNull(row.person_id),
        email: asTextOrNull(row.email) ?? personEmail,
        role: asText(row.role, "employee"),
        active: asBoolean(row.active, true),
        feature_flags: row.feature_flags && typeof row.feature_flags === "object" ? (row.feature_flags as Record<string, boolean>) : null,
        person: person ? { id: asText(person.id), display_name: asTextOrNull(person.display_name), email: personEmail } : null,
      };
    }),
    teams: asRows(source.teams).map((team) => ({ ...team, id: asText(team.id), name: asText(team.name, "Team") })),
    teamMembers: asRows(source.teamMembers).map((member) => ({
      ...member,
      team_id: asText(member.team_id),
      person_id: asText(member.person_id),
      is_manager: asBoolean(member.is_manager),
    })),
  };
}

export function normalizeGhlActors(raw: unknown): GhlIntegrationActorsResponse {
  const source = asRecord(raw);
  return {
    actors: asRows(source.actors)
      .map((actor) => ({
        actorId: asText(actor.actorId),
        events: asNumber(actor.events),
        lastSeen: asIsoOrNull(actor.lastSeen) ?? "",
        relation: asText(actor.relation, "unknown"),
        titles: asTextArray(actor.titles),
        mappedPersonId: asTextOrNull(actor.mappedPersonId),
        mappedVerified: asBoolean(actor.mappedVerified),
      }))
      .filter((actor) => !!actor.actorId),
  };
}

export function normalizeGhlUsers(raw: unknown): GhlIntegrationUsersResponse {
  const source = asRecord(raw);
  return {
    users: asRows(source.users)
      .map((user) => ({
        id: asText(user.id),
        name: asText(user.name, "Unnamed GHL user"),
        email: asTextOrNull(user.email),
        phone: asTextOrNull(user.phone),
      }))
      .filter((user) => !!user.id),
  };
}

export function normalizeGhlStatus(raw: unknown): GhlIntegrationStatusResponse {
  const source = asRecord(raw);
  return {
    mode: asText(source.mode, "pit_polling"),
    state: asText(source.state, "not_connected"),
    lastSyncedAt: asIsoOrNull(source.lastSyncedAt),
    nextDueAt: asIsoOrNull(source.nextDueAt),
    coverage: asRows(source.coverage).map((entry) => ({
      kind: asText(entry.kind, "unknown"),
      state: asText(entry.state, "pending"),
    })),
  };
}

export function normalizeConnections(raw: unknown): ConnectionsResponse {
  const source = asRecord(raw);
  return {
    connections: asRows(source.connections).map((connection) => ({
      ...connection,
      id: asText(connection.id),
      provider: asText(connection.provider, "provider"),
      active: connection.active !== false,
      external_workspace_id: asTextOrNull(connection.external_workspace_id),
    })),
    accounts: asRows(source.accounts).map((account) => ({
      ...account,
      id: asText(account.id),
      provider: asText(account.provider, "provider"),
      person_id: asTextOrNull(account.person_id),
    })),
  };
}

export function normalizeGithubActors(raw: unknown): GithubIntegrationActorsResponse {
  const source = asRecord(raw);
  const totals = asRecord(source.totals);
  const configuration = asRecord(source.configuration);
  return {
    actors: asRows(source.actors).map((actor) => {
      const suggestion = actor.suggestion && typeof actor.suggestion === "object" ? asRecord(actor.suggestion) : null;
      return {
        key: asText(actor.key),
        id: asTextOrNull(actor.id),
        login: asTextOrNull(actor.login),
        events: asNumber(actor.events),
        firstSeen: asIsoOrNull(actor.firstSeen),
        lastSeen: asIsoOrNull(actor.lastSeen),
        titles: asTextArray(actor.titles),
        suggestion: suggestion
          ? { personId: asText(suggestion.personId), displayName: asText(suggestion.displayName, "Unknown"), githubUsername: asText(suggestion.githubUsername) }
          : null,
      };
    }),
    people: asRows(source.people).map((person) => ({
      id: asText(person.id),
      displayName: asText(person.displayName, "Unknown"),
      githubUsername: asTextOrNull(person.githubUsername),
    })),
    totals: { unattributedEvents: asNumber(totals.unattributedEvents), lastEventAt: asIsoOrNull(totals.lastEventAt) },
    configuration: {
      webhookReceiverReady: asBoolean(configuration.webhookReceiverReady),
      repositoryManagementReady: asBoolean(configuration.repositoryManagementReady),
    },
  };
}

export function normalizeGithubRepos(raw: unknown): GithubIntegrationReposResponse {
  const source = asRecord(raw);
  const connection = source.connection && typeof source.connection === "object" ? asRecord(source.connection) : null;
  const configuration = asRecord(source.configuration);
  return {
    connection: connection ? { id: asText(connection.id), workspace: asText(connection.workspace) } : null,
    organization: asTextOrNull(source.organization),
    repos: asRows(source.repos).map((repo) => ({
      full_name: asText(repo.full_name),
      private: asBoolean(repo.private),
      default_branch: asText(repo.default_branch, "main"),
      pushed_at: asIsoOrNull(repo.pushed_at),
    })),
    connectedRepos: asRows(source.connectedRepos).map((repo) => ({
      full_name: asText(repo.full_name),
      hook_id: asTextOrNull(repo.hook_id),
      created_at: asText(repo.created_at),
    })),
    webhookUrl: asText(source.webhookUrl),
    configuration: {
      repositoryManagementReady: asBoolean(configuration.repositoryManagementReady),
      webhookReceiverReady: asBoolean(configuration.webhookReceiverReady),
      orgWebhook: asBoolean(configuration.orgWebhook),
      reason: asTextOrNull(configuration.reason),
    },
  };
}

export function normalizeBlueprints(raw: unknown): BlueprintsResponse {
  return { blueprints: asRows(asRecord(raw).blueprints) };
}

export function normalizeSystemStatus(raw: unknown): SystemStatusResponse {
  const source = asRecord(raw);
  const schema = asRecord(source.schema);
  return {
    schema: { ready: asBoolean(schema.ready), migration: asText(schema.migration), ...(asTextOrNull(schema.error) ? { error: asText(schema.error) } : {}) },
  };
}

/* --- Small formatters shared by the pages ------------------------------- */

export function shortDate(value: string | null | undefined) {
  const parsed = Date.parse(String(value ?? ""));
  if (!Number.isFinite(parsed)) return "—";
  return new Date(parsed).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function dayLabel(value: string) {
  const parsed = Date.parse(`${value}T12:00:00Z`);
  if (!Number.isFinite(parsed)) return value;
  return new Date(parsed).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

export function relativeTime(value: string | null | undefined, now = Date.now()) {
  const parsed = Date.parse(String(value ?? ""));
  if (!Number.isFinite(parsed)) return "—";
  const seconds = Math.max(0, Math.round((now - parsed) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return shortDate(new Date(parsed).toISOString());
}

export function formatDuration(seconds: number) {
  const safe = Math.max(0, Math.round(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.round((safe % 3600) / 60);
  if (!hours) return `${minutes}m`;
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
}

export function formatMinutes(minutes: number) {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  if (!hours) return `${rest}m`;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

export function statusLabel(value: string | null | undefined) {
  const text = String(value ?? "").replaceAll("_", " ").trim();
  return text ? text.replace(/^./, (char) => char.toUpperCase()) : "—";
}

export function evidenceSourceLabel(source: string) {
  if (source === "worktivity") return "Worktivity (activity)";
  if (source === "github") return "GitHub";
  if (source === "ghl") return "GoHighLevel";
  return statusLabel(source);
}

export function attendanceLabel(state: string) {
  if (state === "active") return "On shift";
  if (state === "paused") return "Paused";
  if (state === "off_shift") return "Off shift";
  return "Not observed";
}

export function attendanceTone(state: string): "ok" | "warn" | "neutral" {
  if (state === "active") return "ok";
  if (state === "paused") return "warn";
  return "neutral";
}

export function reportTone(status: string): "ok" | "info" | "err" | "neutral" {
  if (status === "approved") return "ok";
  if (status === "pending_review") return "info";
  if (status === "rejected") return "err";
  return "neutral";
}

export function todayIso(now = new Date()) {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function isoDaysAgo(days: number, now = new Date()) {
  // Calendar days, not 24-hour steps: a day is 23 or 25 hours when clocks change.
  return shiftWorkOsDate(todayIso(now), -days);
}

/** A record without an id or a readable date cannot be shown or changed. */
export function normalizeHolidays(raw: unknown): { holidays: CompanyHoliday[] } {
  const rows = (raw as { holidays?: unknown } | null)?.holidays;
  return {
    holidays: (Array.isArray(rows) ? rows as Array<Record<string, unknown>> : []).flatMap((row) => {
      const parsed = parseHoliday(row);
      return parsed.ok && typeof row.id === "string" ? [{ id: row.id, ...parsed.holiday }] : [];
    }),
  };
}
