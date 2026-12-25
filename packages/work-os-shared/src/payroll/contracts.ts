/** Type-only payroll boundaries. No storage paths, provider credentials or raw
 * image material may appear in a public payroll projection. Input manifests are
 * private server records, even though their types have no runtime imports. */
export type PayrollScope = { organizationId: string; personId: string };
export type PayrollWeek = { week: 1 | 2; from: string; through: string };
export type PayrollPeriod = {
  payDate: string; from: string; through: string; timezone: string;
  weeks: [PayrollWeek & { week: 1 }, PayrollWeek & { week: 2 }];
};
export type Span = { startMs: number; endMs: number };
export type Category = "payable" | "break" | "inactivity" | "held" | "manual" | "outside";
export type CaptureSemantics = {
  version: string; verified: boolean; direction: "start" | "end" | "unknown"; durationMs: number;
};
export type RevisionToken = { rowVersion: string; analysisRevision: number; sourceHash: string };
export type PayrollCommand = RevisionToken & { requestKey: string };
export type PayrollCitation = {
  type: "interval" | "task" | "output" | "day" | "finding" | "brief" | "approval";
  id: string; revision: number;
};
export type PayrollCitationSummary = {
  type: PayrollCitation["type"]; id: string; revision: number;
  /** Readable source name, for example "Recap · November 19, 2026 · 2:07–3:12 PM". */
  label: string;
  title: string;
  subtitle: string | null;
  status: string | null;
};
export type PayrollRecapEvidence = {
  id: string; windowStart: string; windowEnd: string; label: string; timezone: string;
  generationStatus: string; reviewStatus: string; reviewSource: ReviewSource | null;
  reviewVersion: number; payrollDate: string | null;
  headline: string; detail: string; activities: string[]; workflow: string[]; uncertainties: string[];
  employeeFeedback: string | null; failureReason: string | null; reviewedAt: string | null;
  evidenceExpired: boolean;
  coverage: { framesRecorded: number | null; framesAnalyzed: number | null } | null;
  evidence: { summaryId: string | null; capturedAt: string; visibleApp: string | null;
    frameSummary: string | null; usedInModel: boolean; retained: boolean }[];
};
export type PayrollTaskEvidence = {
  id: string; title: string; status: string; completed: boolean;
  dueDate: string | null; url: string | null;
};
export type PayrollOutputEvidence = {
  id: string; title: string; summary: string; provider: string; occurredAt: string;
  artifactUrl: string | null; evidenceClass: string;
};
export type PayrollEvidenceCard =
  | { kind: "recap"; citation: PayrollCitation; summary: PayrollCitationSummary; recap: PayrollRecapEvidence }
  | { kind: "task"; citation: PayrollCitation; summary: PayrollCitationSummary; task: PayrollTaskEvidence }
  | { kind: "output"; citation: PayrollCitation; summary: PayrollCitationSummary; output: PayrollOutputEvidence }
  | { kind: "day"; citation: PayrollCitation; summary: PayrollCitationSummary; day: PayrollDayResult }
  | { kind: "finding"; citation: PayrollCitation; summary: PayrollCitationSummary; finding: PayrollFinding }
  | { kind: "brief"; citation: PayrollCitation; summary: PayrollCitationSummary; brief: PayrollWeekBrief }
  | { kind: "approval"; citation: PayrollCitation; summary: PayrollCitationSummary; approval: PayrollApproval }
  | { kind: "unavailable"; citation: PayrollCitation; summary: PayrollCitationSummary; reason: string };
export type ReviewSource = "employee" | "admin" | "payroll_auto";
export type PayrollFeatureState = { enabled: boolean; autoApprove: boolean; providerReady: boolean; modelsReady: boolean };
export type Page<T> = { items: T[]; total: number; nextCursor: string | null };

/** Server-internal normalized samples, never serialize as a roster or day DTO. */
export type NormalizedActivity = {
  id: string; employeeId: string; capturedAt: string; span: Span | null;
  activity: number | null; zeroEligible: boolean; status: number | null;
  app: string | null; title: string | null; domain: string | null; productivityCode: number | null;
};
export type PayrollAppContext = {
  items: { name: string; durationMs: number; productivityCode: number | null }[];
  complete: boolean; coverage: string[]; enumLabels: Record<string, string>;
};
export type PayrollProviderInput = {
  scope: PayrollScope; connectionId: string; bounds: Span; logs: NormalizedActivity[];
  complete: boolean; watermark: string; verifiedAt: string; semantics: CaptureSemantics; apps: PayrollAppContext;
};
export type PayrollTotals = {
  recorded: number; eligibleTracked: number; outside: number; break: number;
  inactivity: number; held: number; manualExcluded: number; recommended: number; approved: number;
};
export type PayrollFindingKind = "inactivity" | "break" | "outside_window" | "unverified_gap" | "low_evidence"
  | "activity_during_break" | "break_mismatch" | "possible_work" | "manual_adjustment" | "no_work"
  | "no_schedule" | "no_session" | "timezone_changed" | "source_conflict";
export type PayrollFindingStatus = "auto_payable" | "auto_excluded" | "needs_review" | "needs_correction"
  | "acknowledged" | "resolved_payable" | "resolved_excluded";
export type PayrollFindingEffect = "exclude" | "payable" | "hold" | "acknowledge" | "include_adjustment" | "exclude_adjustment";
export type PayrollFinding = {
  id: string; key: string; scope: PayrollScope; dayId: string; date: string;
  kind: PayrollFindingKind; status: PayrollFindingStatus; effect: PayrollFindingEffect;
  span: Span | null; durationMs: number; minutes: number; sourceHash: string;
  blocksApproval: boolean; requiredAction: "decide" | "acknowledge" | "correct" | "none";
  reason: string; citations: PayrollCitation[];
  /** Safe summary identifiers for frames captured on the finding's day. */
  frameSummaryIds?: string[];
};
export type PayrollFrameContext = {
  scope: PayrollScope; summaryId: string; evidenceEventId: string; capturedAt: string;
  sourceHash: string; summary: string; app: string | null; findingKey: string; policyVersion: string;
};
export type PayrollFrameResult = {
  category: "work" | "meeting" | "training" | "reading" | "idle" | "nonwork" | "unclear";
  confidence: number; reason: string; app: string | null;
  sourceHash: string; model: string; promptVersion: string; classificationKey: string;
};
export type PayrollFrameSignal = {
  span: Span; category: PayrollFrameResult["category"]; confidence: number;
  citations: PayrollCitation[]; findingKey?: string;
};
export type PayrollDayInput = {
  scope: PayrollScope; date: string; week: 1 | 2; timezone: string;
  sessions: { id: string; recorded: Span | null; eligible: Span | null; closed: boolean;
    scheduleSource: string; correctionStatus: string }[];
  breaks: { span: Span; source: string }[]; pauseResidualMs: number; captures: NormalizedActivity[];
  exceptions: { span: Span; kind: "meeting" | "training" | "reading" | "work"; citations: PayrollCitation[] }[];
  frameSignals?: PayrollFrameSignal[];
  frameCandidates: PayrollFrameContext[]; blockers: string[]; sourceHash: string;
};
export type PayrollPartition = { span: Span; category: Category; findingKey: string | null }[];
export type FindingDecision = {
  requestKey: string; findingKey: string; sourceHash: string;
  action: "payable" | "excluded" | "acknowledged" | "corrected"; note: string;
  /** A bounded correction chosen for a structural finding. */
  correction?: string;
};
export type PayrollDayResult = {
  id: string | null; scope: PayrollScope; date: string; week: 1 | 2;
  partition: PayrollPartition; exactMs: Record<Category, number>; minutes: PayrollTotals;
  findings: PayrollFinding[]; blockers: string[]; sourceHash: string; decisionKeys: string[];
  decisionState?: Record<string, "payable" | "excluded" | "acknowledged">;
  decisionAmounts?: Record<string, number>;
  evidence?: { scheduleSource: string | null; sampledFrames: number;
    sessions: { recorded: Span | null; eligible: Span | null }[] };
};
export type PayrollWeekSources = {
  scope: PayrollScope; week: 1 | 2; from: string; through: string; sourceHash: string;
  recaps: { id: string; revision: number; reviewVersion: number; reviewSource: ReviewSource | null;
    headline: string; detail: string; citations: PayrollCitation[]; date?: string }[];
  outcomes: { citation: PayrollCitation; text: string }[]; gaps: string[];
};
export type PayrollSourceManifest = {
  scope: PayrollScope; period: PayrollPeriod; asOf: string; sourceToken: string; policyVersion: string;
  days: PayrollDayInput[]; weekSources: [PayrollWeekSources, PayrollWeekSources]; hash: string;
  /** Expiry snapshots are shown to the operator but excluded from the
   * calculation hash: an expired raw image never rewrites source evidence. */
  rawImageExpiry?: Record<string, string | null>;
};
export type PayrollWeekBrief = {
  week: 1 | 2; status: "missing" | "generating" | "ready" | "failed" | "stale";
  title: string; summary: string; summaryCitations: PayrollCitation[];
  themes: { heading: string; detail: string; citations: PayrollCitation[] }[];
  openItems: { text: string; citations: PayrollCitation[] }[]; gaps: string[]; sourceHash: string;
};
export type PayrollRunStatus = "queued" | "running" | "done" | "failed" | "canceled";
export type PayrollProgress = {
  phase: "recaps" | "activity" | "evidence" | "classify" | "days" | "briefs" | "done";
  message: string; daysDone: number; days: number; framesClassified: number;
  framesReused: number; findings: number; remaining: number; status: PayrollRunStatus; nextAttemptAt: string | null;
};
export type PayrollRun = {
  id: string; reviewId: string; scope: PayrollScope; targetRevision: number;
  asOf: string; progress: PayrollProgress; rowVersion: string;
};
export type PayrollReviewStatus = "draft" | "analyzing" | "ready" | "needs_review" | "approved" | "reopened" | "failed" | "stale";
export type PayrollUsageStatus = "used" | "not_used";
export type PayrollUsageAttestation = {
  status: PayrollUsageStatus;
  attestedAt: string;
  attestedBy: string;
  note: string | null;
  /** The analysis revision the manager was looking at when they confirmed. */
  analysisRevision: number;
};
export type PayrollApproval = {
  id: string; reviewId: string; scope: PayrollScope; revision: number; period: PayrollPeriod;
  approvedAt: string; approvedBy: string; note: string | null; totals: PayrollTotals;
  days: { date: string; minutes: PayrollTotals; status: string; schedule?: string; sessionCount?: number }[]; briefs: PayrollWeekBrief[];
  snapshotHash: string; schemaVersion: string; identity: { displayName: string }; findings: PayrollFinding[];
};
export type PayrollReview = {
  id: string; scope: PayrollScope; period: PayrollPeriod; token: RevisionToken;
  status: PayrollReviewStatus; totals: PayrollTotals; briefs: PayrollWeekBrief[]; blockers: string[];
  run: PayrollRun | null; approval: PayrollApproval | null; retentionExpiresAt: string;
  firstExportAt: string | null; evidenceChangedSinceApproval: boolean; providerVerifiedAt: string | null;
  /** Safe count context for the admin header; never raw recap sources. */
  recapStats?: { employeeReviewed: number; autoApproved: number; pending: number };
  /** Readable names for cited evidence, keyed by `type:id`. The full card is
   * read on demand through the citation route. */
  sourceLabels?: Record<string, PayrollCitationSummary>;
  /** The manager's latest confirmation of whether this report was used for
   * payroll. Independent of payable-hour approval. */
  usage?: PayrollUsageAttestation | null;
  /** Provider app usage frozen with this analysis. Context only, never hours. */
  apps?: PayrollAppContext | null;
};
export type PayrollRosterPage = Page<{
  personId: string; displayName: string; active: boolean; mapped: boolean; reviewId: string | null;
  status: string; totals: PayrollTotals; workdays: number;
  auditStatus?: PayrollRunStatus | null;
  /** The dates one audit covers. Set by the audits view, which lists every
   * audit for the pay date rather than one record per employee. */
  window?: { from: string; through: string } | null;
}> & { period: PayrollPeriod; counts: Record<string, number> };
/** One retained audit across every pay period. Unlike a payroll record, an
 * audit keeps its own window, pay date and revision so overlapping or earlier
 * periods remain visible. */
export type PayrollAuditRow = {
  reviewId: string; personId: string; displayName: string; active: boolean;
  status: PayrollReviewStatus; payDate: string;
  window: { from: string; through: string };
  analysisStatus: PayrollRunStatus | null; analysisRevision: number;
  totals: PayrollTotals;
  /** False for an approved or payroll-used audit. Hiding those would remove a
   * person from the period while their approval still exists. */
  canDelete: boolean;
};
export type PayrollAuditPage = Page<PayrollAuditRow> & {
  counts: Record<string, number>;
  /** Minutes held by live approvals across every audit in `counts`: the search
   * and period apply, the status filter and the page do not. Absent from
   * servers older than this field. */
  approvedMinutes?: number;
  /** Present when the caller filtered to one pay date. Kept for clients that
   * still render the older per-pay-date Audits response. */
  period?: PayrollPeriod;
};
export type PayrollAuditFilters = {
  q?: string | null;
  status?: PayrollReviewStatus | null;
  from?: string | null;
  through?: string | null;
  /** Optional exact pay-date filter; the Audits list omits it by default. */
  payDate?: string | null;
};
export type PayrollQuestionInput = {
  threadId: string; token: RevisionToken; approvalId: string | null; question: string;
};
export type PayrollQuestionTurn = {
  id: string; threadId: string; analysisRevision: number; approvalId: string | null; question: string;
  blocks: { text: string; citations: PayrollCitation[] }[]; status: "pending" | "ready" | "failed";
  limitations: string[]; createdAt: string;
};
export type PayrollPurgeResult = { reviews: number; artifacts: number; auditEntries: number; remaining: number };
/** Confirmed soft delete: the review is hidden from every payroll surface but
 * its record stays until retention expires. */
export type PayrollDeleteResult = { reviewId: string; deletedAt: string };
