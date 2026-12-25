/** Response contracts for the desktop administration workspace.
 *
 * These mirror the web admin module's API shapes so both surfaces describe the
 * same record; the desktop keeps its own copy so the Vite bundle never imports
 * Next.js modules. Rows whose database shape is wide stay loose on purpose. */

import type { EvidenceKind } from "@wrazy/work-os-shared/evidence-kinds";
import type {
  ConcernKind,
  ConcernSeverity,
  ConcernStatus,
  ConcernTone,
} from "@wrazy/work-os-shared/admin-concerns";

export type AdminSection = "overview" | "people" | "tasks" | "review" | "payroll" | "insights" | "evidence" | "settings";

/** Deep-link focus carried when navigating between administration sections:
 * a person, report, or task opens its drawer, and the evidence section can
 * land on its activity-recap tab. */
export interface AdminSectionFocus {
  /** Opens the section at its defaults, for a count that names no filter of
   * its own. Without a focus a section opens as it was left. */
  fresh?: true;
  personId?: string;
  /** The person's display name when the destination is already known, so a
   * person-filtered ledger can name the filter before its first read lands. */
  personName?: string;
  reportId?: string;
  /** Widens the review queue's thirty-day window back to this date, for a
   * report that has waited longer than the queue normally looks. */
  reportsFrom?: string;
  /** The last day of that window; today when absent. */
  reportsTo?: string;
  taskId?: string;
  /** The task view a person measure opens. Completed is the Completed tasks target. */
  taskView?: "open" | "completed" | "all";
  /** Starts the task table with overdue work at the top. */
  taskSort?: "overdue";
  /** The Tasks & Recaps page view a deep link opens. */
  taskRecordView?: "tasks" | "recaps";
  evidenceTab?: "evidence" | "recaps";
  /** The source a deep link should preselect on the Evidence page. */
  evidenceSource?: string;
  /** Opens the evidence record already filtered to one correction state. */
  evidenceCorrection?: "disputed";
  /** Limits the evidence record to one workday. */
  evidenceDate?: string;
  /** The last day to show when `evidenceDate` starts a longer range. */
  evidenceThrough?: string;
  /** A reviewed recap opened from an administration record link. This is a
   * real recap target, deliberately distinct from an EOD `reportId`. */
  recapId?: string;
  workdayId?: string;
  updateId?: string;
  /** The settings page an administration entry should open, e.g. profile. */
  settingsPage?: string;
  /** People opens either the roster or the concern ledger. */
  peopleView?: "roster" | "concerns";
  /** A single concern to focus when the notification names exactly one. */
  concernId?: string;
}

export type WorkOsOrgRole = "employee" | "manager" | "admin";

export interface SessionResponse {
  organizationId: string;
  organizationName?: string | null;
  role: WorkOsOrgRole;
  personId: string | null;
  userId: string;
  featureFlags: Record<string, boolean>;
}

export type AttendanceState = "active" | "paused" | "off_shift" | "unknown";
export type AttendanceFreshness = "fresh" | "stale" | "unknown";

export interface AdminOverviewPerson {
  personId: string;
  displayName: string;
  email: string | null;
  roleProfile: string | null;
  timezone: string | null;
  schedule: { arrangement?: "scheduled" | "flexible"; start: string; end: string; daysOfWeek: number[]; timezone: string } | null;
  attendance: {
    state: AttendanceState;
    source: "worktivity" | "none";
    observedAt: string | null;
    freshness: AttendanceFreshness;
    clockedInAt: string | null;
    clockedOutAt: string | null;
  };
  session: { state: string; clockedInAt: string | null; pausedSeconds: number; observedSeconds: number; correctionStatus: string | null } | null;
  updatesToday: number;
  substantiveUpdatesToday: number;
  /** Recaps the workspace generated for this person today, reviewed or not. */
  recapsToday: number;
  recapsReviewedToday: number;
  lastRecapAt: string | null;
  evidenceToday: number;
  tasksCompletedToday: number;
  lastUpdateAt: string | null;
  lastUpdateKind: string | null;
  eodToday: string | null;
  eodOutstanding: { days: number; latest: unknown } | null;
}

export interface AdminOverviewActivity {
  id: string;
  kind: "update" | "recap" | "task_completed" | "evidence" | "eod_submitted";
  at: string;
  personId: string | null;
  personName: string | null;
  title: string;
  detail: string | null;
  provenance: string | null;
}

export interface AdminOverviewAttention {
  code: string;
  severity: "info" | "warn" | "error";
  count: number;
  message: string;
  href: string | null;
}

export interface AdminTimeSeriesPoint {
  date: string;
  totalMinutes: number;
  people: Array<{ personId: string; name: string; minutes: number }>;
}

export interface AdminOverview {
  date: string;
  generatedAt: string;
  counts: {
    people: number;
    onShift: number;
    paused: number;
    offShift: number;
    unknown: number;
    updatesToday: number;
    substantiveUpdatesToday: number;
    /** Ready interval recaps generated today, including not-yet-reviewed ones. */
    recapsToday: number;
    recapsReviewedToday: number;
    tasksCompletedToday: number;
    tasksOpen: number;
    tasksOverdue: number;
    evidenceToday: number;
    evidenceActivityToday: number;
    evidenceOutputToday: number;
    reportsDraftedToday: number;
    reportsSubmittedToday: number;
    reportsPendingReview: number;
    pendingReviewOldestAt: string | null;
    eodOutstandingPeople: number;
    eodOutstandingDays: number;
    disputedEvidence: number;
  };
  people: AdminOverviewPerson[];
  recentActivity: AdminOverviewActivity[];
  attention: AdminOverviewAttention[];
  series: Array<{ date: string; completed: number; updates: number; recaps: number; evidence: number }>;
  timeSeries: AdminTimeSeriesPoint[];
  freshness: {
    niftySyncedAt: string | null;
    niftyTasksToday: number;
    worktivityObservedAt: string | null;
    githubLastEventAt: string | null;
    githubEventsToday: number;
    lastPlanAt: string | null;
    lastReportSubmittedAt: string | null;
  };
  readiness?: unknown;
}

export type AdminInsightRange = "7d" | "30d" | "90d";

export interface AdminInsightPersonRow {
  personId: string;
  displayName: string;
  roleProfile: string | null;
  outcomesCompleted: number;
  outcomesLate: number;
  updates: number;
  substantiveUpdates: number;
  eodSubmitted: number;
  eodApproved: number;
  eodRejected: number;
  planned: number;
  plannedCompleted: number;
  commitmentRate: number | null;
  trackedMinutes: number;
  evidenceOutput: number;
  evidenceActivity: number;
  sessionsNeedingCorrection: number;
  lastActivityAt: string | null;
}

export interface AdminInsightPersonDay {
  date: string;
  outcomesCompleted: number;
  updates: number;
  substantiveUpdates: number;
  eodSubmitted: number;
  observedMinutes: number;
  evidenceOutput: number;
  evidenceActivity: number;
}

export interface AdminInsightPersonSeries {
  personId: string;
  days: AdminInsightPersonDay[];
}

export interface AdminInsightTotals {
  outcomesOnTime?: number;
  outcomesCompleted: number;
  outcomesLate: number;
  updates: number;
  substantiveUpdates: number;
  eodSubmitted: number;
  eodApproved: number;
  eodRejected: number;
  planned: number;
  plannedCompleted: number;
  trackedMinutes: number;
  evidenceOutput: number;
  evidenceActivity: number;
  sessionsNeedingCorrection: number;
  activePeople: number;
}

export interface AdminInsightNotes {
  summary: string;
  wins: string[];
  attention: string[];
  nextFocus: string[];
}

export interface AdminInsights {
  range: AdminInsightRange;
  from: string;
  through: string;
  totals: AdminInsightTotals;
  previous: AdminInsightTotals;
  people: AdminInsightPersonRow[];
  series: Array<{ date: string; outcomesCompleted: number; updates: number; eodSubmitted: number; trackedMinutes: number }>;
  timeSeries: AdminTimeSeriesPoint[];
  peopleSeries: AdminInsightPersonSeries[];
  updateKinds: Array<{ kind: string; count: number }>;
  topApps: Array<{ name: string; minutes: number }>;
  overdueOpen: number | null;
  notes: AdminInsightNotes;
  freshness: { generatedAt: string };
}

export interface WorkOsReportRow {
  id: string;
  person_id: string | null;
  report_date: string;
  status: "draft" | "pending_review" | "approved" | "rejected";
  title: string;
  markdown: string;
  submitted_markdown: string | null;
  metrics: Record<string, unknown> | null;
  structured_report?: unknown;
  loom_url?: string | null;
  manager_notes: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  created_at: string;
  person?: { id: string; display_name: string; email: string | null } | null;
  versions?: Array<{ id: string; version_kind: string; created_at: string }>;
}

export interface ReportsResponse {
  reports: WorkOsReportRow[];
  counts: { draft: number; pending_review: number; approved: number; rejected: number; total: number };
  series?: Array<{ date: string; submitted: number; drafted: number; people?: Array<{ personId: string; name: string; submitted: number }> }>;
}

/** Verified performed GHL occurrences for one assignee in the last seven days.
 * It is context for the task drawer, never task completion evidence. */
export interface AdminTaskAssigneeGhl {
  personId: string;
  displayName: string;
  performed: number;
  lastAt: string | null;
}

export interface EvidenceRow {
  id: string;
  person_id: string | null;
  task_id: string | null;
  evidence_date: string;
  source: string;
  title: string;
  summary: string;
  url: string | null;
  metrics: Record<string, unknown> | null;
  created_at: string;
  /** Provider occurrence time when available, else the mirror write time. */
  recorded_at?: string | null;
  person?: { id: string; display_name: string } | null;
  task?: { id: string; title: string } | null;
  /** Provider-recorded GHL classification. `actorLabel` states who the record
   * says performed the action (or that it was automation / unknown), so the
   * row never implies a missing person mapping it does not have. */
  ghl?: {
    eventId?: string;
    relation?: string;
    actorLabel?: string | null;
    assigneeLabels?: string[];
    contentAvailability?: string;
    coverage?: string;
    contactId?: string | null;
    pipelineId?: string | null;
    stageId?: string | null;
    pipelineName?: string | null;
    stageName?: string | null;
    value?: number | null;
    lostReasonId?: string | null;
    forecastProbability?: number | null;
    forecastExpectedCloseDate?: string | null;
  } | null;
  event?: {
    correction_status?: string;
    evidence_class?: string;
    metadata?: Record<string, unknown>;
    screenshot?: unknown;
  } | null;
}

export interface EvidenceCoverageDay {
  date: string;
  count: number;
  emails: number;
}

export interface EvidenceCoveragePerson {
  /** null is the uncredited class: actor unknown, assigned-only, or automation. */
  personId: string | null;
  days: EvidenceCoverageDay[];
}

export interface EvidenceCoverage {
  people: EvidenceCoveragePerson[];
}

export interface EvidenceFolderCounts {
  personId: string | null;
  counts: Array<{ source: string; kind: EvidenceKind; count: number }>;
}

export interface EvidenceSummary {
  sources: Array<{ source: string; count: number }>;
  days: Array<{ date: string; count: number }>;
  kinds?: Array<{ kind: EvidenceKind; count: number }>;
  peopleCount?: number;
  peopleByBucket?: Partial<Record<"calls" | "emails" | "texts" | "work" | "context", number>>;
  /** The summary read hit its server bound; counts are disclosed as capped. */
  capped?: boolean;
  coverage?: EvidenceCoverage;
  /** Per-person counts for the folder view. Absent from servers that predate
   * it; the folders then say less instead of counting the loaded page. */
  folders?: EvidenceFolderCounts[];
}

export interface EvidenceResponse {
  evidence: EvidenceRow[];
  summary?: EvidenceSummary;
}

export interface ActivityIntervalEvidence {
  id: string;
  kind: string;
  summary: string | null;
  capturedAt: string;
  summaryId?: string | null;
  visibleApp?: string | null;
  frameSummary?: string | null;
  usedInModel?: boolean;
  retained?: boolean;
  rawImageShown?: boolean;
  selectionReason?: string | null;
}

export type ActivityIntervalView = {
  id: string;
  windowStart: string;
  windowEnd: string;
  label: string;
  promptKind: "follow_up" | "hourly_fallback";
  generationStatus: string;
  revision?: number;
  reviewVersion?: number;
  reviewStatus: "inferred" | "confirmed" | "amended";
  reviewSource?: "employee" | "admin" | "payroll_auto" | null;
  payrollDate?: string | null;
  headline: string | null;
  detail: string | null;
  activities?: string[];
  workflow?: string[];
  uncertainties?: string[];
  localDate?: string | null;
  timezone?: string | null;
  recordedActivity?: Array<{ description: string; relation: "performed" | "triggered"; url: string | null; source?: "github" | "ghl"; eventId?: string }>;
  employeeFeedback: string | null;
  failureReason: string | null;
  generatedAt: string | null;
  reviewedAt: string | null;
  evidenceExpired: boolean;
  evidenceCount: number;
  evidence: ActivityIntervalEvidence[];
  coverage?: { framesRecorded: number | null; framesAnalyzed: number | null } | null;
};

export interface PersonDetailResponse {
  arrangementProposal?: import("@wrazy/work-os-shared/ui/ArrangementReview").ArrangementReviewData | null;
  person: {
    id: string;
    display_name: string;
    email: string | null;
    role_profile_id: string | null;
    nifty_member_id: string | null;
    worktivity_employee_id: string | null;
    active: boolean;
    excluded_from_concerns: boolean;
    concerns_excluded_at: string | null;
    concerns_excluded_by_name: string | null;
    role_profile?: { id: string; name: string } | null;
  };
  teams: Array<{ team_id: string; is_manager: boolean; team?: { id: string; name: string; active: boolean } | null }>;
  schedules: Array<Record<string, unknown>>;
  exceptions: Array<Record<string, unknown>>;
  sessions: Array<Record<string, unknown>>;
  /** The live row is wide and may omit fields; the drawer reads it loosely. */
  reports: Array<Record<string, any>>;
  updates: Array<Record<string, unknown>>;
  intervals: Array<Record<string, unknown>>;
  /** Exact ready-recap counts for the drawer's fourteen-day workday rows. */
  recapDays: Array<{ date: string; total: number; reviewed: number }>;
  evidenceSummary: { total: number; activity: number; output: number; ghl: number; disputed: number };
}

/** One prompt family's delivery and follow-through in the engagement range.
 * `completed` is the domain outcome (reviewed recap, submitted EOD, confirmed
 * morning plan), not another event count. */
export interface PromptEngagementSummary {
  claimed: number;
  shown: number;
  fired: number;
  failed: number;
  permissionDenied: number;
  clicked: number;
  dismissed: number;
  snoozed: number;
  completed: number;
  firstFiredAt: string | null;
  lastFiredAt: string | null;
  events: Array<{
    eventType: string;
    occurredAt: string;
    surface: string | null;
    promptKey: string | null;
    subjectId: string | null;
    subjectKind: string | null;
    metadata: Record<string, unknown>;
  }>;
}

export type PlanOriginCategory = "employee" | "ai_draft" | "ai_accepted" | "ai_inferred" | "mixed" | "none" | "legacy_unknown";

export interface PersonEngagementResponse {
  personId: string;
  from: string;
  to: string;
  prompts: {
    recap: PromptEngagementSummary;
    eod: PromptEngagementSummary;
    sod: PromptEngagementSummary;
  };
  bell: {
    opens: number;
    lastOpenedAt: string | null;
    tabViews: { employee: number; admin: number };
    itemClicks: number;
    reads: number;
    clickedReads: number;
    events: Array<{ eventType: string; occurredAt: string; metadata: Record<string, unknown> }>;
  };
  mascot: {
    openNow: boolean;
    opens: number;
    visibleSeconds: number;
    lastSeenAt: string | null;
    sessions: Array<{ deviceId: string; openedAt: string; lastSeenAt: string; closedAt: string | null; closeReason: string | null }>;
  };
  morningPlan: {
    confirmedDays: number;
    categories: Record<PlanOriginCategory, number>;
    days: Array<{ date: string; origin: string | null; provenance: string | null; category: PlanOriginCategory; confirmedAt: string }>;
  };
}

export interface PeopleResponse {
  people: Array<Record<string, any>>;
  roleProfiles: Array<{ id: string; name: string }>;
}

export interface GithubIntegrationActor {
  key: string;
  id: string | null;
  login: string | null;
  events: number;
  firstSeen: string | null;
  lastSeen: string | null;
  titles: string[];
  suggestion: { personId: string; displayName: string; githubUsername: string } | null;
}

export interface GithubIntegrationActorsResponse {
  actors: GithubIntegrationActor[];
  people: Array<{ id: string; displayName: string; githubUsername: string | null }>;
  totals: { unattributedEvents: number; lastEventAt: string | null };
  configuration: { webhookReceiverReady: boolean; repositoryManagementReady: boolean };
}

export interface GhlIntegrationActor {
  actorId: string;
  events: number;
  lastSeen: string;
  relation: string;
  titles: string[];
  mappedPersonId: string | null;
  mappedVerified: boolean;
}

export interface GhlIntegrationActorsResponse {
  actors: GhlIntegrationActor[];
}

export interface GhlIntegrationUsersResponse {
  users: Array<{ id: string; name: string; email: string | null; phone: string | null }>;
}

export interface GhlIntegrationStatusResponse {
  mode: string;
  state: string;
  lastSyncedAt: string | null;
  nextDueAt: string | null;
  coverage: Array<{ kind: string; state: string }>;
}

export interface GithubIntegrationReposResponse {
  connection: { id: string; workspace: string } | null;
  organization: string | null;
  repos: Array<{ full_name: string; private: boolean; default_branch: string; pushed_at: string | null }>;
  connectedRepos: Array<{ full_name: string; hook_id: string | null; created_at: string }>;
  webhookUrl: string;
  configuration: { repositoryManagementReady: boolean; webhookReceiverReady: boolean; orgWebhook?: boolean; reason?: string | null };
}

export interface OrganizationMembershipRow {
  id: string;
  user_id: string;
  person_id: string | null;
  email?: string | null;
  role: string;
  active: boolean;
  feature_flags?: Record<string, boolean> | null;
  person?: { id: string; display_name: string | null; email: string | null } | null;
}

export interface MemberPasswordResetResponse {
  sent: true;
  membershipId: string;
  email: string;
  sentAt: string;
  expiresAt: string;
  emailId: string | null;
}

export interface OrganizationResponse {
  organization: { id: string; name: string; slug: string; feature_flags: Record<string, boolean> | null; created_at: string };
  memberships: OrganizationMembershipRow[];
  teams: Array<{ id: string; name: string; active?: boolean; [key: string]: unknown }>;
  teamMembers: Array<{ team_id: string; person_id: string; is_manager: boolean; person?: { id: string; display_name: string | null; email: string | null } | null }>;
}

export interface ConnectionsResponse {
  connections: Array<Record<string, any>>;
  accounts: Array<Record<string, any>>;
}

export interface SystemStatusResponse {
  schema: { ready: boolean; migration: string; error?: string };
}

/** One embedded relation that may arrive as a row, an array of rows, or null. */
export function one<T extends Record<string, any>>(value: unknown): T | null {
  if (Array.isArray(value)) return (value[0] as T) ?? null;
  return value && typeof value === "object" ? (value as T) : null;
}

/** One durable administration concern, as the People ledger renders it. */
export interface AdminConcernRow {
  id: string;
  personId: string;
  personName: string;
  personEmail: string | null;
  kind: ConcernKind;
  kindLabel: string;
  severity: ConcernSeverity;
  tone: ConcernTone;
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
