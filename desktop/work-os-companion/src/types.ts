import type { MascotDebugOverrides } from "./mascotRuntimeModel";
export type PromptKind = "plan" | "catch_up" | "optional" | "follow_up" | "hourly_fallback" | "eod" | null;

export interface WorkSession {
  id: string;
  state: "scheduled" | "clocked_in" | "active" | "paused" | "eod_due" | "clocked_out";
  scheduled_starts_at: string | null;
  scheduled_ends_at: string | null;
  clocked_in_at: string | null;
  clocked_out_at: string | null;
  paused_seconds: number;
  late_acknowledged_at?: string | null;
  provider_break_seconds?: number;
  provider_break_observed_at?: string | null;
  provider_break_provenance?: Record<string, unknown> | null;
  attendance_status?: string | null;
  attendance_observed_at?: string | null;
  first_follow_up_at?: string | null;
  next_fallback_at?: string | null;
  last_prompt_kind?: "follow_up" | "hourly_fallback" | "eod" | null;
  last_prompt_at?: string | null;
}

export interface DailyPlanItem {
  id: string;
  task_id: string | null;
  source: "carry_over" | "overdue" | "due_today" | "existing" | "unplanned";
  disposition: "selected" | "deferred" | "removal_proposed" | "removed";
  rank: number;
  title_snapshot: string;
  blocker: string | null;
  item_kind: "nifty_task" | "outcome" | "local_task";
  completion_state: "open" | "completed";
  completed_at?: string | null;
  objective?: string | null;
  success_criteria?: string[];
  estimate_minutes?: number | null;
  source_refs?: Array<{ provider: string; type: string; id: string; label?: string }>;
  clarification_state?: "none" | "needs_clarification" | "resolved" | null;
}

export interface DailyPlan {
  id: string;
  status: "draft" | "confirmed" | "closed";
  freeform_intent: string | null;
  focus_summary?: string | null;
  interpretation_metadata?: Record<string, unknown>;
  clarification_answers?: Record<string, string>;
  goal_provenance?: "employee" | "suggested" | "accepted_suggestion" | "ai_draft" | null;
  suggestion_task_ids?: string[];
  shift_date: string;
  revision: number;
  confirmed_at?: string | null;
  updated_at?: string | null;
  items: DailyPlanItem[];
}

export interface InsightUpdateKinds {
  progress: number;
  starting: number;
  completionClaim: number;
  blocked: number;
  priorityChange: number;
  unplannedWork: number;
}

export interface InsightPlanAdherence {
  selected: number;
  selectedCompleted: number;
  deferred: number;
  removalProposed: number;
}

export interface InsightConsistency {
  dayCount: number;
  daysWithGoal: number;
  daysWithUpdate: number;
  daysWithCompletion: number;
  currentStreak: number;
  commitmentRate: number | null;
  bestDay: { date: string; tasksCompleted: number } | null;
}

export interface InsightComparison {
  range: "day" | "7d" | "30d";
  from: string;
  through: string;
  days: InsightDay[];
  totals: Omit<InsightDay, "date" | "planStatus" | "references" | "planAdherence">;
}

export interface InsightDay {
  date: string;
  observedSeconds: number;
  pausedSeconds: number;
  planStatus: "none" | "draft" | "confirmed" | "closed";
  planned: number;
  plannedCompleted: number;
  carryOver: number;
  overdue: number;
  updates: number;
  updatesByKind?: InsightUpdateKinds;
  /** Observed pause share of observed+paused time (0–1); never a productivity measure. */
  pauseRatio?: number;
  outputEvidence: number;
  activityContext: number;
  /** Worktivity app/site summary minutes for the day (neutral activity context). */
  trackedMinutes?: number;
  topApps?: Array<{ name: string; minutes: number }>;
  tasksCompleted: number;
  tasksOpen: number;
  goal?: { text: string | null; provenance: string | null };
  goalSet?: boolean;
  completed?: number;
  progressed?: number;
  deferred?: number;
  carried?: number;
  unplanned?: number;
  /** Outcomes completed on or before their due date; undated work is unclassified. */
  outcomesOnTime?: number;
  outcomesLate?: number;
  sessionCorrections?: number;
  /** Plan items only. `planned`/`plannedCompleted` cover every task on the day. */
  planAdherence: InsightPlanAdherence;
  /** Completed tasks no plan item covers; null without a plan, absent on older servers. */
  completedOutsidePlan?: number | null;
  breakFreshness?: "manual" | "observed" | "stale" | "unknown";
  sessionQuality?: { status: string; message: string | null; sessionId?: string | null; clockedInAt?: string | null };
  references: Array<{ type: "plan" | "task" | "check_in" | "evidence"; id: string; date: string; label: string; target: string; completed?: boolean }>;
}

/** Today's margin instruments only need the weekly daily counts and rhythm
 * totals. The server returns this bounded subset for `?summary=1`; the full
 * Insights page remains the owner of analysis, comparison, and references. */
export interface DashboardWeekData {
  range: "day" | "7d" | "30d";
  from: string;
  through: string;
  days: Array<Pick<InsightDay, "date" | "tasksCompleted"> & { updates?: number; planned?: number; plannedCompleted?: number; outcomesOnTime?: number; outcomesLate?: number }>;
  consistency?: InsightConsistency;
}

export interface InsightsData {
  range: "day" | "7d" | "30d";
  from: string;
  through: string;
  days: InsightDay[];
  totals: Omit<InsightDay, "date" | "planStatus" | "references" | "planAdherence">;
  /** Range-level update mix; blocked/priority/unplanned stay visible. */
  updateKinds?: InsightUpdateKinds;
  /** Deterministic rhythm stats; absent on older cached payloads. */
  consistency?: InsightConsistency;
  /** The equal-length window immediately before this one, when the server provides it. */
  comparison?: InsightComparison;
  /** Optional evidence-provider health so a zero can be distinguished from an unconnected source. */
  evidenceSources?: Array<{ provider: string; connected: boolean; enabled: boolean; verifiedForPerson: boolean; evidenceCount: number }>;
  brief: { generated: boolean; summary: string; wins: string[]; attention: string[]; nextFocus: string[]; referenceIds: string[] };
  freshness: { niftySyncedAt: string | null; worktivityObservedAt: string | null; stale?: boolean; staleAt?: string | null; error?: string | null };
}

export interface DayData {
  arrangement?: { kind: "scheduled" | "flexible"; daysOfWeek: number[]; timezone: string } | null;
  at: string;
  shiftDate: string;
  shift: { startsAt: string; endsAt: string; timezone: string; breaks: Array<{ startsAt: string; endsAt: string }> } | null;
  /** The schedule window for `shiftDate` itself, even after it ended: the EOD
   * wrap-up window is anchored to this end and must survive clock-out and the
   * roll to tomorrow's shift. Null when the day has no scheduled window. */
  dayShift?: { startsAt: string; endsAt: string } | null;
  /** The company holiday this workday falls on. Reminders rest, and `shift` is
   * the next working one. Older servers omit it. */
  holiday?: { date: string; name: string } | null;
  prompt: { kind: PromptKind; nextPromptAt: string | null; required: boolean; reason: string };
  niftySync?: { fresh: boolean; syncing?: boolean; syncedAt: string | null; error?: string };
  signals?: {
    employeeUpdates: number;
    outputEvidence: number;
    activityContext: number;
    completedTasks: number;
    openTasks: number;
  };
  workspaceSummary?: {
    date: string;
    currentDate: string;
    readOnly: boolean;
    goal: { text: string | null; provenance: string | null; suggestionTaskIds: string[]; revision: number | null };
    completed: number;
    total: number;
    overdueCount: number;
    carryOverGroups: Array<{ key: string; label: string; tasks: Array<Record<string, any>> }>;
    sessionQuality: { status: string; message: string | null; sessionId?: string | null; clockedInAt?: string | null };
    cursor: { next: string | null };
  };
  tasks: Array<Record<string, any>>;
  /** The effective check-in cadence the workspace reports for this person. */
  cadence?: { checkInIntervalMinutes: number; firstFollowUpMinutes: number; personOverride: boolean };
  taskHistory?: Array<Record<string, any>>;
  evidence: Array<Record<string, any>>;
  proposals: Array<Record<string, any>>;
  report: Record<string, any> | null;
  session: WorkSession | null;
  plan: DailyPlan | null;
  attendance?: AttendanceProjection;
  breakPolicy?: { worktivityAuthoritative: boolean };
  access?: { organizationId: string; role: string; personId: string; displayName?: string | null; featureFlags?: Record<string, boolean>; capabilities?: { voice_input?: boolean } };
}

export interface AttendanceProjection {
  source: "worktivity" | "work_os_fallback" | "unknown";
  state: "active" | "paused" | "off_shift" | "unknown";
  status: "clock_in" | "working" | "break" | "idle" | "clock_out" | "yet_to_start" | "unknown";
  observedAt: string;
  clockedInAt: string | null;
  clockedOutAt: string | null;
  clockedOutAtInferred?: boolean;
  activityObservedAt?: string | null;
  providerBreakSeconds?: number;
  stale: boolean;
  fallbackAllowed: boolean;
  message: string;
}

export type ProfileItemKind = "responsibility" | "deliverable" | "evidence";
export type ProfileItemSource = "imported" | "suggested" | "user";
export interface WorkProfileItem { id: string; kind: ProfileItemKind; label: string; source: ProfileItemSource }
export interface WorkArchetype {
  id: string; name: string; description: string; keywords: string[];
  specialties: Array<{ id: string; name: string }>;
  items: WorkProfileItem[];
}

/** Provider accounts the workspace has mapped to this person. Read-only in the
 * companion: the workspace owns provider mappings, the employee owns the work
 * profile. Absent from older API payloads, so never assert on its presence. */
export interface ProviderAccounts {
  nifty: { mapped: boolean; email: string | null };
  worktivity: { mapped: boolean; email: string | null };
  github: { accounts: Array<{ login: string; id: string; verified: boolean; bot: boolean }> };
}

export interface DesktopSession {
  token: string;
  expiresAt: string;
  organizationId: string;
  apiBase: string;
}

export type OnboardingRequirement =
  | "consentProvided"
  | "screenshotConsentProvided"
  | "profileConfirmed"
  | "timezoneProvided"
  | "scheduleProvided"
  | "notificationsConfigured"
  | "privacyAcknowledged";

export interface OnboardingSchedule {
  arrangement?: "scheduled" | "flexible";
  daysOfWeek: number[];
  shiftStart: string | null;
  shiftEnd: string | null;
  breaks: Array<{ start: string; end: string }>;
}

export interface OnboardingData {
  policy: { version: string; purpose: string; assurance: string; dataCategories: readonly string[] };
  onboardingRequired: boolean;
  employeeComplete: boolean;
  employeeRequirements: Record<OnboardingRequirement, boolean>;
  managerRequirements: {
    roleAssigned: boolean;
    teamAssigned: boolean;
    managerAssigned: boolean;
    officialScheduleConfigured: boolean;
  };
  profile: {
    displayName: string;
    email: string;
    avatarUrl: string | null;
    timezone: string;
    language: string;
    weekStart: number;
    timeFormat: string | null;
    schedule: OnboardingSchedule;
    notifications: { desktopEnabled: boolean };
    privacy: { screenshotAnalysisConsent: boolean; sensitiveAppExclusions: string[] };
    workPreferences: {
      archetypeId: string | null;
      inferredArchetypeId: string | null;
      customRoleTitle: string;
      specialtyIds: string[];
      items: WorkProfileItem[];
      responsibilities: string[];
      outputTypes: string[];
      evidenceSources: string[];
      voiceUpdatesEnabled: boolean;
      githubUsername: string;
    };
  };
  providerPrefill: {
    nifty: { mapped: boolean; timezone: string | null; language: string | null; team: string | null; role: string | null };
    worktivity: { mapped: boolean; screenshotsConfigured: boolean | null; screenshotsBlurred: boolean | null };
  };
  providerAccounts?: ProviderAccounts;
  organizationSetup: {
    roleProfile: { id: string; slug: string; name: string } | null;
    teams: Array<{ id: string; name: string; active: boolean }>;
    managers: Array<{ id: string; display_name: string }>;
    officialSchedule: OnboardingSchedule | null;
  };
  status: string;
  submittedAt: string | null;
  /** `preferredName`: typed during setup and not yet submitted. Older servers leave it out. */
  draft: { step: string; updatedAt: string | null; revision: number; preferredName?: string | null };
  breakPolicy: { worktivityAuthoritative: boolean };
  screenshotPolicy: { retention: string; limitation: string; sensitiveCapture: string };
  /** `customSpecialties`: this server keeps and suggests specialties for a described role. */
  catalog: { version: string; archetypes: WorkArchetype[]; customSpecialties?: boolean };
}

export type DebugOnboardingDetail = OnboardingRequirement | "roleAssigned" | "teamAssigned" | "managerAssigned" | "officialScheduleConfigured";
export type DebugDayState = "real" | "no_shift" | "scheduled" | "shift_start" | "clocked_in" | "paused" | "eod_due" | "catch_up" | "optional" | "final_hour" | "eod" | "clocked_out";

export interface DebugScenario extends MascotDebugOverrides {
  enabled: boolean;
  liveWrites?: boolean;
  syncBypass: boolean;
  companionForce?: string | null;
  planningState?: "required" | "ai_unavailable" | "conflict" | "offline" | null;
  authState: "real" | "unauthenticated";
  onboardingState: "real" | "complete" | "missing";
  invalidateOnboardingData: boolean;
  missingDetails: DebugOnboardingDetail[];
  dayState: DebugDayState;
  niftyFailure: boolean;
  emptyTasks: boolean;
  emptyEvidence: boolean;
  emptyProposals: boolean;
  queuedUpdates: number;
  /** What "Connect" does. Real sign-in is never started from a scenario. */
  signIn: "works" | "no_answer" | "browser" | "expired" | "mismatch" | "server" | "offline";
  /** The setup page the person left at. "start" is someone new. */
  setupLeftAt: "start" | "work" | "week" | "privacy";
  setupTrouble: "none" | "offline" | "save_fails" | "conflict" | "submit_fails" | "lost_reply" | "wrong_email";
  /** Otto's ideas for a role described by hand. Always samples here. */
  suggestions: "works" | "slow" | "down" | "none";
  /** They have used Work OS on this computer before. */
  returning: boolean;
  /** Plays the redesign welcome over the page it belongs to, or an administrator's setup. */
  welcome: "employee" | "admin" | "setup" | null;
  /** Counts starts, so the same scenario can be played again. */
  run: number;
}

export interface OfflineAction {
  id: string;
  method: "POST" | "PUT" | "PATCH";
  path: string;
  body: Record<string, unknown>;
  createdAt: string;
  attempts: number;
  lastError?: string;
  nextAttemptAt?: string;
  /** Interpretation responses are preserved locally until the employee reviews them. */
  status?: "pending" | "ready_for_review" | "needs_attention";
  result?: unknown;
  failureKind?: "conflict" | "permanent" | "retry_exhausted";
  statusCode?: number;
}

export type OutstandingEodStatus = "no_draft" | "draft_unsubmitted" | "changes_requested";

export interface OutstandingEodDay {
  date: string;
  status: OutstandingEodStatus;
  reportId: string | null;
  observedMinutes: number;
  completedTasks: number;
  hasPlan: boolean;
}

export interface OutstandingEodsData {
  from: string;
  through: string;
  count: number;
  days: OutstandingEodDay[];
}

export type EodHistoryStatus = "draft" | "pending_review" | "approved" | "rejected";

/** One row in the employee's own EOD correspondence archive. */
export interface EodReportHistoryRow {
  id: string;
  date: string;
  status: EodHistoryStatus;
  title: string;
  summary: string;
  summarySource: "otto" | "assembled" | null;
  completed: number;
  inProgress: number;
  next: number;
  submittedAt: string | null;
  reviewedAt: string | null;
  managerNotes: string | null;
  structured: boolean;
  hasLoom: boolean;
}

export interface EodReportsData {
  reports: EodReportHistoryRow[];
  hasMore?: boolean;
  nextOffset?: number | null;
}

export interface NotificationRead {
  key: string;
  seenAt: string;
  clickedAt: string | null;
}

export interface NotificationReadsData {
  reads: NotificationRead[];
}

/** Complete current keys for the bell's aggregate rows. */
export interface NotificationKeysData {
  memory: string[];
  overdue: string[];
  overdueCount?: number;
  overdueDate?: string;
  overdueDigestKey?: string | null;
  truncated: boolean;
}

export interface EodScreenshotItem {
  summaryId: string;
  capturedAt: string;
  visibleApp: string | null;
  summary: string;
  confidence: number;
}

export interface EodScreenshotGallery {
  processed: number;
  excludedPolicy: number;
  excludedSensitive: number;
  unavailable: number;
  /** Recorded frames still awaiting analysis (failed frames retry). */
  pending: number;
  /** Frames recorded for the day so far. */
  total: number;
  viewable: EodScreenshotItem[];
  /** One synthesized activity line per local hour. */
  hours?: EodScreenshotHour[];
}

/** One synthesized activity line per local hour; `synthesized: false` marks a
 * truthful counts-only fallback when the summarizer was unavailable. */
export interface EodScreenshotHour {
  hourStart: number;
  label: string;
  summary: string;
  frameCount: number;
  summaryId: string | null;
  visibleApp: string | null;
  synthesized: boolean;
}

/** One bounded on-demand Worktivity preparation batch for an EOD day. */
export interface EodScreenshotPreparation {
  date: string;
  analyzed: number;
  failed: number;
  pending: number;
  total: number;
  sampled: number;
  /** The provider serves no retrievable frames for this day; stop waiting. */
  unavailable: boolean;
}

/** One analyzed frame behind an Activity Interval Review. Snapshots survive
 * raw-image retention; `retained: false` means the image is gone. */
export interface ActivityIntervalEvidence {
  summaryId: string | null;
  capturedAt: string;
  visibleApp: string | null;
  frameSummary: string | null;
  usedInModel: boolean;
  rawImageShown: boolean;
  selectionReason: string | null;
  retained: boolean;
}

/** An evidence-backed recap of one progress interval. `reviewStatus` is
 * provenance: inferred = AI only, confirmed = employee accepted, amended =
 * employee corrected/added context. */
export interface ActivityInterval {
  /** The workday the window belongs to, and the zone its times are read in. */
  localDate?: string | null;
  timezone?: string | null;
  id: string;
  windowStart: string;
  windowEnd: string;
  label: string;
  promptKind: "follow_up" | "hourly_fallback";
  generationStatus: "preparing" | "ready" | "unavailable" | "failed";
  /** Bumped when the synthesis is rewritten; absent on older payloads. A read
   * sends it back so a clip can never speak a revision the card is not showing. */
  revision?: number;
  /** Immutable reviewed-recap version to echo as `expectedReviewVersion` on the
   * next decision: 0 while the recap is inferred. Absent on older servers; a
   * client then sends no version and keeps the legacy conflict behavior. Never
   * the generation `revision`. */
  reviewVersion?: number;
  reviewStatus: "inferred" | "confirmed" | "amended";
  /** Who approved the current projection. Absent on older servers means the
   * historical employee review; payroll_auto is a system approval. */
  reviewSource?: "employee" | "admin" | "payroll_auto" | null;
  payrollDate?: string | null;
  headline: string | null;
  detail: string | null;
  /** Structured recap fields from the synthesis; older payloads omit them and
   * the card falls back to the lead text alone. */
  activities?: string[];
  workflow?: string[];
  uncertainties?: string[];
  /** Provider-recorded GitHub activity attributed to the employee (performed
   * by their accounts) or triggered by their work (CI, deployments, reviews). */
  recordedActivity?: Array<{ description: string; relation: "performed" | "triggered"; url: string | null; source?: "github" | "ghl"; eventId?: string }>;
  employeeFeedback: string | null;
  failureReason: string | null;
  generatedAt: string | null;
  reviewedAt: string | null;
  evidenceExpired: boolean;
  evidenceCount: number;
  evidence: ActivityIntervalEvidence[];
  /** Generation-time frame coverage for the evidence disclosure's quiet line;
   * older payloads omit it and the line is simply not rendered. */
  coverage?: { framesRecorded: number | null; framesAnalyzed: number | null } | null;
}

export interface ActivityIntervalsData {
  date: string;
  intervals: ActivityInterval[];
  /** Keyset cursor for the next (older) page; null once the range is complete.
   * Older servers omit it, and the stream then renders one unpaged window. */
  nextCursor?: string | null;
  /** Complete count for the range; older servers omit it. */
  total?: number;
}

/** The newest ready recap and how many recaps still wait for review. The
 * floating companion uses this to surface the latest one at launch without
 * loading the whole history. */
export interface ActivityIntervalLatestData {
  interval: ActivityInterval | null;
  pendingCount: number;
  scope?: { organizationId: string; personId: string };
}

/** One event recorded in a recap's window. `used` marks what the recap cites;
 * a cited event that can no longer be read has no id or time. */
export interface RecordedEvidence {
  eventId: string | null;
  source: "github" | "ghl";
  relation: "performed" | "triggered";
  description: string;
  url: string | null;
  at: string | null;
  used: boolean;
}

export interface RecordedEvidenceSource {
  state: "ready" | "off" | "failed";
  /** More was recorded than one read returns. */
  capped: boolean;
}

/** One of the person's own recaps with everything recorded in its window. */
export interface RecapEvidenceData {
  interval: ActivityInterval;
  recorded: RecordedEvidence[];
  sources: { github: RecordedEvidenceSource; ghl: RecordedEvidenceSource };
}

/** Card shape returned by the activity-interval routes. The prompt turn and
 * decision responses now carry the full evidence disclosure; the optional
 * fields keep older compact payloads renderable. */
export type ActivityIntervalCard = Pick<
  ActivityInterval,
  "id" | "windowStart" | "windowEnd" | "label" | "promptKind" | "generationStatus" | "reviewStatus" | "reviewSource" | "payrollDate" | "revision" | "reviewVersion"
  | "headline" | "detail" | "activities" | "workflow" | "uncertainties" | "recordedActivity" | "employeeFeedback" | "failureReason" | "generatedAt" | "reviewedAt"
> & Partial<Pick<ActivityInterval, "evidence" | "evidenceExpired" | "evidenceCount" | "coverage">>;

export interface ActivityIntervalEnsureResult {
  status: "ready" | "preparing" | "unavailable" | "failed" | "no_prompt" | "awaiting_evidence";
  reason: string | null;
  interval: ActivityIntervalCard | null;
  slot?: { sessionId: string; promptDueAt: string } | null;
  mayAdvance?: boolean;
}

/** One recap-sourced next-step suggestion shown in the mascot chat moment. */
export interface RecapNextStepItem {
  proposalId: string;
  operation: "complete_task" | "create_task" | "add_subtask";
  status: string;
  title: string;
  rationale: string;
  taskId: string | null;
  /** New task/subtask titles may be edited before they are added. */
  editable: boolean;
}

/** The chat moment's payload: generation status plus the recap's suggestions. */
export interface RecapNextStepsView {
  status: "pending" | "generating" | "ready" | "skipped" | "failed" | "none";
  label: string | null;
  items: RecapNextStepItem[];
}

/** One fact Otto proposed or kept. Nothing is remembered until it is kept. */
export interface MemoryFact {
  id: string;
  content: string;
  review_status: "candidate" | "confirmed" | "rejected";
  fact_key: string | null;
  local_date: string | null;
  occurred_at: string;
}

/** One dated context entry Otto drew on (never proof of completed work). */
export interface MemoryRecent {
  id: string;
  kind: string;
  content: string;
  summary: string | null;
  local_date: string | null;
  occurred_at: string;
}

export interface MemoryView {
  facts: MemoryFact[];
  recent: MemoryRecent[];
  factTotals?: { confirmed: number; candidate: number };
  factNextCursors?: { confirmed: string | null; candidate: string | null };
}

/** One task-change proposal the employee has not decided or that never
 * applied. Owner-scoped; recap-sourced rows stay in the chat moment. */
export interface PendingSuggestion {
  id: string;
  operation: string;
  status: "pending" | "failed" | "stale" | "needs_review" | string;
  input_text: string | null;
  proposed_change: Record<string, any> | null;
  failure_reason: string | null;
  created_at: string;
  source_interval_id: string | null;
  task?: { id: string; title: string | null; provider_task_id: string | null } | null;
}
