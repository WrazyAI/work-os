import type { PoolClient } from "pg";
import { getPool } from "@/lib/db/pool";
import { WorkOsValidationError, type WorkOsAccess } from "@/lib/work-os-api";
import { payrollFullDate, payrollTimeLabel } from "@wrazy/work-os-shared/payroll/dates";
import type {
  PayrollApproval, PayrollCitation, PayrollCitationSummary, PayrollDayResult, PayrollEvidenceCard,
  PayrollFinding, PayrollRecapEvidence, PayrollReview, PayrollTotals, Span,
} from "@/modules/work-os/payroll/contracts";

type Row = Record<string, unknown>;
const object = (value: unknown): Row => value && typeof value === "object" && !Array.isArray(value) ? value as Row : {};
const text = (value: unknown) => value === null || value === undefined ? "" : String(value);
const iso = (value: unknown): string | null => {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : null;
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? new Date(parsed).toISOString() : value;
  }
  return null;
};
const dateKey = (value: unknown): string | null => {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : null;
  const match = typeof value === "string" ? value.match(/^\d{4}-\d{2}-\d{2}/) : null;
  return match ? match[0] : null;
};
const summaryKey = (citation: Pick<PayrollCitation, "type" | "id">) => `${citation.type}:${citation.id}`;
const snippet = (value: string, max = 160) => value.replace(/\s+/g, " ").trim().slice(0, max);
function safeHttpUrl(value: unknown): string | null {
  const raw = text(value).trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function reviewSource(value: unknown): "employee" | "admin" | "payroll_auto" | null {
  return value === "employee" || value === "admin" || value === "payroll_auto" ? value : null;
}

function intervalSummary(row: Row): PayrollCitationSummary {
  const timezone = text(row.timezone) || "UTC";
  const localDate = dateKey(row.local_date) ?? "";
  const start = iso(row.window_start);
  const end = iso(row.window_end);
  const time = start && end
    ? `${payrollTimeLabel(start, timezone)}–${payrollTimeLabel(end, timezone)}`
    : "time unavailable";
  const status = text(row.review_status) === "confirmed"
    ? (text(row.review_source) === "payroll_auto" ? "Payroll reviewed" : "Employee confirmed")
    : text(row.review_status) === "amended" ? "Employee corrected" : "AI-inferred, not reviewed";
  const headline = text(row.headline).trim();
  const detail = text(row.final_detail || row.ai_detail).trim();
  return {
    type: "interval", id: text(row.id), revision: Math.max(0, Number(row.review_version ?? 0)),
    label: `Recap · ${payrollFullDate(localDate)} · ${time}`,
    title: headline || "Activity recap",
    subtitle: detail ? snippet(detail) : null,
    status,
  };
}

async function reviewContext(access: WorkOsAccess, reviewId: string, client?: PoolClient): Promise<{
  personId: string; from: string; through: string; timezone: string; analysisRevision: number;
} | null> {
  if (access.role !== "admin") throw new WorkOsValidationError("Payroll review is admin-only.");
  const { rows } = await (client ?? getPool()).query(`SELECT person_id,period_start,period_end,timezone,analysis_revision
    FROM work_payroll_reviews WHERE organization_id=$1 AND id=$2 AND deleted_at IS NULL`, [access.organizationId, reviewId]);
  const row = rows[0];
  if (!row) return null;
  const from = dateKey(row.period_start);
  const through = dateKey(row.period_end);
  if (!from || !through) return null;
  return {
    personId: text(row.person_id), from, through,
    timezone: text(row.timezone) || "UTC", analysisRevision: Number(row.analysis_revision),
  };
}

/** Readable labels for every recap cited in a review period. The full card is
 * loaded on demand, so a long brief never carries raw recap sources. */
export async function loadPayrollSourceLabels(access: WorkOsAccess, reviewId: string, client?: PoolClient): Promise<Record<string, PayrollCitationSummary>> {
  const context = await reviewContext(access, reviewId, client);
  if (!context) return {};
  const { rows } = await (client ?? getPool()).query(`SELECT i.id,i.headline,i.final_detail,i.ai_detail,i.local_date,i.window_start,i.window_end,
      i.timezone,i.review_status,i.review_source,
      (SELECT max(r.version)::int FROM work_recap_reviews r
        WHERE r.organization_id=i.organization_id AND r.interval_id=i.id) AS review_version
    FROM work_activity_intervals i
    WHERE i.organization_id=$1 AND i.person_id=$2 AND i.local_date::date BETWEEN $3::date AND $4::date
    ORDER BY i.local_date,i.window_start`, [access.organizationId, context.personId, context.from, context.through]);
  return Object.fromEntries((rows as Row[]).map((row) => {
    const summary = intervalSummary(row);
    return [summaryKey(summary), summary];
  }));
}

function dayResult(row: Row): PayrollDayResult {
  const result = object(row.result) as unknown as PayrollDayResult;
  const schedule = object(row.schedule_snapshot);
  const span = (value: unknown): Span | null => {
    const item = object(value);
    return typeof item.startMs === "number" && typeof item.endMs === "number" && item.endMs > item.startMs
      ? { startMs: item.startMs, endMs: item.endMs } : null;
  };
  return {
    ...result,
    id: text(row.id),
    date: dateKey(row.local_date) ?? result.date,
    evidence: {
      sessions: (Array.isArray(schedule.sessions) ? schedule.sessions : []).map((value) => {
        const session = object(value);
        return { recorded: span(session.recorded), eligible: span(session.eligible) };
      }),
      scheduleSource: typeof schedule.scheduleSource === "string" ? schedule.scheduleSource : null,
      sampledFrames: Number(row.sampled_frames ?? 0),
    },
  };
}

function totalsFrom(value: unknown): PayrollTotals {
  const row = object(value);
  return {
    recorded: Number(row.recorded ?? 0), eligibleTracked: Number(row.eligibleTracked ?? 0), outside: Number(row.outside ?? 0),
    break: Number(row.break ?? 0), inactivity: Number(row.inactivity ?? 0), held: Number(row.held ?? 0),
    manualExcluded: Number(row.manualExcluded ?? 0), recommended: Number(row.recommended ?? 0), approved: Number(row.approved ?? 0),
  };
}

function findingFrom(row: Row, personId: string): PayrollFinding {
  return {
    id: text(row.id), key: text(row.finding_key), scope: { organizationId: text(row.organization_id), personId },
    dayId: text(row.day_id), date: dateKey(row.local_date) ?? "", kind: row.kind as PayrollFinding["kind"],
    status: row.status as PayrollFinding["status"], effect: row.effect as PayrollFinding["effect"],
    span: row.start_at ? { startMs: Date.parse(text(row.start_at)), endMs: Date.parse(text(row.end_at)) } : null,
    durationMs: Number(row.duration_ms), minutes: Number(row.minutes), sourceHash: text(row.source_hash),
    blocksApproval: row.blocks_approval === true, requiredAction: row.required_action as PayrollFinding["requiredAction"],
    reason: text(row.reason), citations: Array.isArray(row.citations) ? row.citations as PayrollFinding["citations"] : [],
  };
}

async function intervalCard(access: WorkOsAccess, context: NonNullable<Awaited<ReturnType<typeof reviewContext>>>, citation: PayrollCitation): Promise<PayrollEvidenceCard | null> {
  const { rows } = await getPool().query(`SELECT i.*,
      (SELECT max(r.version)::int FROM work_recap_reviews r
        WHERE r.organization_id=i.organization_id AND r.interval_id=i.id) AS review_version
    FROM work_activity_intervals i
    WHERE i.organization_id=$1 AND i.person_id=$2 AND i.id=$3
      AND i.local_date::date BETWEEN $4::date AND $5::date`,
  [access.organizationId, context.personId, citation.id, context.from, context.through]);
  const row = rows[0] as Row | undefined;
  if (!row) return null;
  const summary = intervalSummary(row);
  const evidenceRows = (await getPool().query(`SELECT e.screenshot_summary_id,e.captured_at,e.used_in_model,
      e.visible_app_snapshot,e.frame_summary_snapshot,s.expires_at,s.deleted_at,s.storage_path
    FROM work_activity_interval_evidence e
    LEFT JOIN work_screenshot_summaries s ON s.id=e.screenshot_summary_id AND s.organization_id=e.organization_id
    WHERE e.interval_id=$1 AND e.organization_id=$2
    ORDER BY e.ordinal`, [citation.id, access.organizationId])).rows as Row[];
  const now = Date.now();
  const evidence = evidenceRows.map((entry) => ({
    summaryId: entry.screenshot_summary_id ? text(entry.screenshot_summary_id) : null,
    capturedAt: iso(entry.captured_at) ?? "",
    visibleApp: entry.visible_app_snapshot ? text(entry.visible_app_snapshot) : null,
    frameSummary: entry.frame_summary_snapshot ? text(entry.frame_summary_snapshot) : null,
    usedInModel: entry.used_in_model !== false,
    retained: Boolean(entry.storage_path) && !entry.deleted_at && Number.isFinite(Date.parse(text(entry.expires_at))) && Date.parse(text(entry.expires_at)) > now,
  }));
  const structured = object(row.structured_summary);
  const activities = (Array.isArray(structured.activities) ? structured.activities : [])
    .map((entry) => text(object(entry).description).trim()).filter(Boolean).slice(0, 12);
  const workflow = (Array.isArray(structured.workflow) ? structured.workflow : [])
    .map((entry) => text(object(entry).phase).trim()).filter(Boolean).slice(0, 8);
  const uncertainties = (Array.isArray(structured.uncertainties) ? structured.uncertainties : [])
    .map((entry) => text(entry).trim()).filter(Boolean).slice(0, 8);
  const coverage = object(row.coverage);
  const recap: PayrollRecapEvidence = {
    id: text(row.id),
    windowStart: iso(row.window_start) ?? "",
    windowEnd: iso(row.window_end) ?? "",
    label: summary.label,
    timezone: text(row.timezone) || "UTC",
    generationStatus: text(row.generation_status),
    reviewStatus: text(row.review_status),
    reviewSource: reviewSource(row.review_source),
    reviewVersion: summary.revision,
    payrollDate: dateKey(row.payroll_date),
    headline: text(row.headline),
    detail: text(row.final_detail || row.ai_detail),
    activities,
    workflow,
    uncertainties,
    employeeFeedback: row.employee_feedback ? text(row.employee_feedback) : null,
    failureReason: row.failure_reason ? text(row.failure_reason) : null,
    reviewedAt: iso(row.reviewed_at),
    evidenceExpired: Boolean(row.evidence_expired_at) || evidence.some((entry) => !entry.retained),
    coverage: {
      framesRecorded: typeof coverage.providerFrames === "number" ? coverage.providerFrames : null,
      framesAnalyzed: typeof coverage.processed === "number" ? coverage.processed : null,
    },
    evidence,
  };
  return { kind: "recap", citation, summary, recap };
}

async function taskCard(access: WorkOsAccess, citation: PayrollCitation): Promise<PayrollEvidenceCard | null> {
  const { rows } = await getPool().query(`SELECT id,title,status,completed,due_date FROM work_tasks
    WHERE organization_id=$1 AND id=$2`, [access.organizationId, citation.id]);
  const row = rows[0] as Row | undefined;
  if (!row) return null;
  const summary: PayrollCitationSummary = {
    type: "task", id: text(row.id), revision: citation.revision,
    label: `Task · ${text(row.title) || "Untitled task"}`,
    title: text(row.title) || "Untitled task",
    subtitle: row.completed === true ? "Completed" : text(row.status) || "Open",
    status: row.completed === true ? "Completed" : text(row.status) || "Open",
  };
  return {
    kind: "task", citation, summary,
    task: {
      id: text(row.id), title: text(row.title), status: text(row.status),
      completed: row.completed === true, dueDate: dateKey(row.due_date),
      url: `/work-os/admin/tasks?task=${encodeURIComponent(text(row.id))}`,
    },
  };
}

async function outputCard(access: WorkOsAccess, citation: PayrollCitation): Promise<PayrollEvidenceCard | null> {
  const { rows } = await getPool().query(`SELECT id,title,summary,provider,occurred_at,artifact_url,evidence_class
    FROM work_evidence_events WHERE organization_id=$1 AND id=$2`, [access.organizationId, citation.id]);
  const row = rows[0] as Row | undefined;
  if (!row) return null;
  const summary: PayrollCitationSummary = {
    type: "output", id: text(row.id), revision: citation.revision,
    label: `Output · ${text(row.title) || "Recorded output"}`,
    title: text(row.title) || "Recorded output",
    subtitle: text(row.summary) ? snippet(text(row.summary)) : text(row.provider),
    status: text(row.evidence_class).replaceAll("_", " ") || null,
  };
  return {
    kind: "output", citation, summary,
    output: {
      id: text(row.id), title: text(row.title), summary: text(row.summary), provider: text(row.provider),
      occurredAt: iso(row.occurred_at) ?? "", artifactUrl: safeHttpUrl(row.artifact_url),
      evidenceClass: text(row.evidence_class),
    },
  };
}

async function dayCard(access: WorkOsAccess, context: NonNullable<Awaited<ReturnType<typeof reviewContext>>>, reviewId: string, citation: PayrollCitation): Promise<PayrollEvidenceCard | null> {
  const { rows } = await getPool().query(`SELECT d.*,
      (SELECT count(*)::int FROM work_payroll_frame_findings f
        WHERE f.organization_id=d.organization_id AND f.review_id=d.review_id AND f.person_id=d.person_id
          AND f.analysis_revision=d.analysis_revision AND f.day_id=d.id) AS sampled_frames
    FROM work_payroll_days d
    WHERE d.organization_id=$1 AND d.review_id=$2 AND d.analysis_revision=$3 AND d.id=$4`,
  [access.organizationId, reviewId, context.analysisRevision, citation.id]);
  const row = rows[0] as Row | undefined;
  if (!row) return null;
  const day = dayResult(row);
  const summary: PayrollCitationSummary = {
    type: "day", id: text(row.id), revision: citation.revision,
    label: `Day · ${payrollFullDate(day.date)}`,
    title: `${payrollFullDate(day.date)} payroll day`,
    subtitle: `${day.minutes.recommended} payable minutes of ${day.minutes.recorded} recorded`,
    status: day.blockers.length ? "Correction needed" : "Calculated",
  };
  return { kind: "day", citation, summary, day };
}

async function findingCard(access: WorkOsAccess, context: NonNullable<Awaited<ReturnType<typeof reviewContext>>>, reviewId: string, citation: PayrollCitation): Promise<PayrollEvidenceCard | null> {
  const { rows } = await getPool().query(`SELECT f.*,d.local_date::text AS local_date FROM work_payroll_findings f
    JOIN work_payroll_days d ON d.organization_id=f.organization_id AND d.id=f.day_id
    WHERE f.organization_id=$1 AND f.review_id=$2 AND f.analysis_revision=$3 AND f.finding_key=$4`,
  [access.organizationId, reviewId, context.analysisRevision, citation.id]);
  const row = rows[0] as Row | undefined;
  if (!row) return null;
  const finding = findingFrom(row, context.personId);
  const summary: PayrollCitationSummary = {
    type: "finding", id: finding.key, revision: citation.revision,
    label: `Finding · ${finding.kind.replaceAll("_", " ")} · ${payrollFullDate(finding.date)}`,
    title: finding.reason,
    subtitle: `${finding.minutes} minutes · ${finding.status.replaceAll("_", " ")}`,
    status: finding.status.replaceAll("_", " "),
  };
  return { kind: "finding", citation, summary, finding };
}

async function briefCard(access: WorkOsAccess, context: NonNullable<Awaited<ReturnType<typeof reviewContext>>>, reviewId: string, citation: PayrollCitation): Promise<PayrollEvidenceCard | null> {
  const week = Number(citation.id);
  if (!Number.isSafeInteger(week) || (week !== 1 && week !== 2)) return null;
  const { rows } = await getPool().query(`SELECT * FROM work_payroll_week_briefs
    WHERE organization_id=$1 AND review_id=$2 AND analysis_revision=$3 AND week=$4`,
  [access.organizationId, reviewId, context.analysisRevision, week]);
  const row = rows[0] as Row | undefined;
  if (!row) return null;
  const brief = {
    week: week as 1 | 2, status: text(row.status) as PayrollReview["briefs"][number]["status"],
    title: text(row.title), summary: text(row.summary_markdown),
    summaryCitations: Array.isArray(row.summary_citations) ? row.summary_citations as PayrollReview["briefs"][number]["summaryCitations"] : [],
    themes: Array.isArray(row.themes) ? row.themes as PayrollReview["briefs"][number]["themes"] : [],
    openItems: Array.isArray(row.open_items) ? row.open_items as PayrollReview["briefs"][number]["openItems"] : [],
    gaps: Array.isArray(row.gaps) ? row.gaps as string[] : [], sourceHash: text(row.source_hash),
  };
  const summary: PayrollCitationSummary = {
    type: "brief", id: String(week), revision: citation.revision,
    label: `Week ${week} brief`, title: brief.title || `Week ${week} progress brief`,
    subtitle: brief.summary ? snippet(brief.summary) : "No summary recorded", status: brief.status,
  };
  return { kind: "brief", citation, summary, brief };
}

async function approvalCard(access: WorkOsAccess, reviewId: string, citation: PayrollCitation): Promise<PayrollEvidenceCard | null> {
  const { rows } = await getPool().query(`SELECT * FROM work_payroll_approvals
    WHERE organization_id=$1 AND review_id=$2 AND id=$3`, [access.organizationId, reviewId, citation.id]);
  const row = rows[0] as Row | undefined;
  if (!row) return null;
  const snapshot = object(row.snapshot);
  const approval: PayrollApproval = {
    id: text(row.id), reviewId: text(row.review_id), scope: { organizationId: access.organizationId, personId: text(row.person_id) },
    revision: Number(row.revision), period: object(snapshot.period) as PayrollReview["period"],
    approvedAt: iso(row.approved_at) ?? "", approvedBy: text(row.approved_by), note: row.note ? text(row.note) : null,
    totals: totalsFrom(object(snapshot).totals), days: Array.isArray(object(snapshot).days) ? object(snapshot).days as PayrollApproval["days"] : [],
    briefs: Array.isArray(object(snapshot).briefs) ? object(snapshot).briefs as PayrollReview["briefs"] : [],
    snapshotHash: text(row.snapshot_hash), schemaVersion: text(row.export_schema_version),
    identity: object(object(snapshot).identity) as { displayName: string },
    findings: Array.isArray(object(snapshot).findings) ? object(snapshot).findings as PayrollFinding[] : [],
  };
  const summary: PayrollCitationSummary = {
    type: "approval", id: approval.id, revision: citation.revision,
    label: `Payroll approval · ${payrollFullDate(approval.approvedAt, approval.period.timezone)}`,
    title: `${approval.identity.displayName || "Employee"} payroll receipt`,
    subtitle: `${approval.totals.approved} approved minutes`, status: "Immutable receipt",
  };
  return { kind: "approval", citation, summary, approval };
}

function collectCitationKeys(value: unknown, out: Set<string>): void {
  if (Array.isArray(value)) {
    for (const entry of value) collectCitationKeys(entry, out);
    return;
  }
  if (!value || typeof value !== "object") return;
  const row = value as Row;
  if (typeof row.type === "string" && typeof row.id === "string") out.add(`${row.type}:${row.id}`);
  for (const child of Object.values(row)) collectCitationKeys(child, out);
}

async function reviewCitationKeys(access: WorkOsAccess, reviewId: string, context: NonNullable<Awaited<ReturnType<typeof reviewContext>>>): Promise<Set<string>> {
  const keys = new Set<string>();
  const briefs = await getPool().query(`SELECT summary_citations,themes,open_items FROM work_payroll_week_briefs
    WHERE organization_id=$1 AND review_id=$2 AND analysis_revision=$3`,
  [access.organizationId, reviewId, context.analysisRevision]);
  for (const row of briefs.rows as Row[]) {
    collectCitationKeys(row.summary_citations, keys);
    collectCitationKeys(row.themes, keys);
    collectCitationKeys(row.open_items, keys);
  }
  const findings = await getPool().query(`SELECT citations FROM work_payroll_findings
    WHERE organization_id=$1 AND review_id=$2 AND analysis_revision=$3`,
  [access.organizationId, reviewId, context.analysisRevision]);
  for (const row of findings.rows as Row[]) collectCitationKeys(row.citations, keys);
  const approval = await getPool().query(`SELECT snapshot FROM work_payroll_approvals
    WHERE organization_id=$1 AND review_id=$2 AND analysis_revision=$3 ORDER BY revision DESC LIMIT 1`,
  [access.organizationId, reviewId, context.analysisRevision]);
  for (const row of approval.rows as Row[]) collectCitationKeys(object(row.snapshot).findings, keys);
  return keys;
}

/** Load one cited evidence card. Every path is scoped to the review's
 * organization and person; a missing or foreign source is unavailable rather
 * than synthesized. */
export async function loadPayrollEvidenceCard(access: WorkOsAccess, reviewId: string, citation: PayrollCitation): Promise<PayrollEvidenceCard> {
  const context = await reviewContext(access, reviewId);
  if (!context) throw new WorkOsValidationError("Payroll review not found");
  if (!citation.id || !Number.isSafeInteger(citation.revision) || citation.revision < 0) {
    throw new WorkOsValidationError("A valid payroll citation is required.");
  }
  if (citation.type === "task" || citation.type === "output") {
    const keys = await reviewCitationKeys(access, reviewId, context);
    if (!keys.has(`${citation.type}:${citation.id}`)) {
      return {
        kind: "unavailable", citation,
        summary: {
          type: citation.type, id: citation.id, revision: citation.revision,
          label: `${citation.type === "task" ? "Task" : "Output"} · not cited by this review`,
          title: "Source unavailable", subtitle: "This source is not part of this payroll review.",
          status: "Unavailable",
        },
        reason: "This source is not part of this payroll review.",
      };
    }
  }
  let card: PayrollEvidenceCard | null = null;
  if (citation.type === "interval") card = await intervalCard(access, context, citation);
  else if (citation.type === "task") card = await taskCard(access, citation);
  else if (citation.type === "output") card = await outputCard(access, citation);
  else if (citation.type === "day") card = await dayCard(access, context, reviewId, citation);
  else if (citation.type === "finding") card = await findingCard(access, context, reviewId, citation);
  else if (citation.type === "brief") card = await briefCard(access, context, reviewId, citation);
  else if (citation.type === "approval") card = await approvalCard(access, reviewId, citation);
  if (card) return card;
  return {
    kind: "unavailable", citation,
    summary: {
      type: citation.type, id: citation.id, revision: citation.revision,
      label: `${citation.type} · ${citation.id}`,
      title: "Source unavailable", subtitle: "This source is outside the review or was removed.",
      status: "Unavailable",
    },
    reason: "This source is outside the review or was removed.",
  };
}
