import { getPool } from "@/lib/db/pool";
import { queryOne, queryRows } from "@/lib/db/typed";
import type {
  CountRow,
  PayrollDayProjectionRow,
  PayrollFindingWithDateRow,
  PayrollRosterQueryRow,
  PayrollStatusCountRow,
  WorkPayrollReviewRow,
} from "@/lib/db/rows/payroll";
import { WorkOsConflictError, WorkOsValidationError, type WorkOsAccess } from "@/lib/work-os-api";
import { resolvePayrollPeriod } from "@/lib/work-os-payroll-period";
import { LOW_EVIDENCE_REASON } from "@/lib/work-os-payroll-hours";
export { loadPayrollReview } from "@/lib/work-os-payroll-decisions";
import type {
  Page, PayrollAuditFilters, PayrollAuditPage, PayrollDayResult, PayrollFinding, PayrollPeriod,
  PayrollReviewStatus, PayrollRosterPage, PayrollRunStatus, PayrollTotals, Span,
} from "@/modules/work-os/payroll/contracts";

type Row = Record<string, unknown>;
const object = (value: unknown): Row => value && typeof value === "object" && !Array.isArray(value) ? value as Row : {};
const totals = (value: unknown): PayrollTotals => {
  const row = object(value);
  return { recorded: Number(row.recorded ?? 0), eligibleTracked: Number(row.eligibleTracked ?? 0), outside: Number(row.outside ?? 0),
    break: Number(row.break ?? 0), inactivity: Number(row.inactivity ?? 0), held: Number(row.held ?? 0),
    manualExcluded: Number(row.manualExcluded ?? 0), recommended: Number(row.recommended ?? 0), approved: Number(row.approved ?? 0) };
};
// Read-only projection also covers rows reopened before the write-side fix.
// The active approval columns, not old JSON, determine approved minutes.
const liveApprovedMinutes = `CASE
  WHEN r.status='approved' AND r.current_approval_id IS NOT NULL THEN coalesce(r.approved_minutes,0)
  ELSE 0 END`;
const liveReviewTotals = `jsonb_set(r.totals,'{approved}',to_jsonb(${liveApprovedMinutes}),true)`;
function encodeCursor(value: unknown): string { return Buffer.from(JSON.stringify(value), "utf8").toString("base64url"); }
function decodeCursor(value: string | null): { name?: string; id?: string; date?: string; key?: string } | null {
  if (!value) return null;
  try { const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as Record<string, unknown>; return { name: typeof parsed.name === "string" ? parsed.name : undefined, id: typeof parsed.id === "string" ? parsed.id : undefined, date: typeof parsed.date === "string" ? parsed.date : undefined, key: typeof parsed.key === "string" ? parsed.key : undefined }; }
  catch { return null; }
}
async function assertLiveReview(access: WorkOsAccess, reviewId: string): Promise<WorkPayrollReviewRow> {
  if (access.role !== "admin") throw new WorkOsValidationError("Payroll records are admin-only.");
  const review = await queryOne<WorkPayrollReviewRow>(
    getPool(),
    `SELECT * FROM work_payroll_reviews WHERE organization_id=$1 AND id=$2 AND deleted_at IS NULL`,
    [access.organizationId, reviewId],
  );
  if (!review) throw new WorkOsValidationError("Payroll review not found");
  const expires = review.retention_expires_at instanceof Date ? review.retention_expires_at.getTime() : Date.parse(String(review.retention_expires_at ?? ""));
  if (Number.isFinite(expires) && expires <= Date.now()) throw new WorkOsConflictError("Payroll records for this period expired.", "payroll_expired");
  return review;
}

export async function listPayrollRoster(access: WorkOsAccess, filters: { payDate: string; cursor: string | null; limit: number; recordsOnly?: boolean }): Promise<PayrollRosterPage> {
  if (access.role !== "admin") throw new WorkOsValidationError("Payroll roster is admin-only.");
  const scope = { organizationId: access.organizationId };
  const person = await queryOne<{ timezone: string | null }>(
    getPool(),
    `SELECT coalesce((SELECT max(o.timezone) FROM work_employee_onboarding o WHERE o.organization_id=p.organization_id AND o.person_id=p.id),to_jsonb(p)->>'timezone','UTC') AS timezone FROM work_people p WHERE p.organization_id=$1 LIMIT 1`,
    [scope.organizationId],
  );
  const period = resolvePayrollPeriod(filters.payDate, String(person?.timezone ?? "UTC"));
  const limit = Math.max(1, Math.min(100, filters.limit || 50));
  const cursor = decodeCursor(filters.cursor);
  const rosterFilter = filters.recordsOnly ? "r.id IS NOT NULL" : "(r.id IS NOT NULL OR (p.active AND p.worktivity_employee_id IS NOT NULL))";
  const values: unknown[] = [scope.organizationId, filters.payDate];
  let after = "";
  if (cursor?.name && cursor.id) { values.push(cursor.name, cursor.id); after = "AND (p.display_name,p.id) > ($3,$4::uuid)"; }
  values.push(limit + 1);
  const rows = await queryRows<PayrollRosterQueryRow>(
    getPool(),
    `SELECT r.id AS review_id,r.status,r.totals,p.id AS person_id,p.display_name,p.active,
    (SELECT u.status FROM work_payroll_runs u
      WHERE u.organization_id=p.organization_id AND u.review_id=r.id AND u.person_id=p.id
      ORDER BY u.target_revision DESC LIMIT 1) AS audit_status,
    EXISTS (SELECT 1 FROM work_source_accounts a
      WHERE a.organization_id=p.organization_id AND a.person_id=p.id AND a.provider='worktivity'
        AND a.external_account_id=btrim(p.worktivity_employee_id) AND a.verified) AS mapped
    FROM work_people p LEFT JOIN LATERAL (
      SELECT r.id,r.status,${liveReviewTotals} AS totals FROM work_payroll_reviews r
      WHERE r.organization_id=p.organization_id AND r.person_id=p.id
        AND r.pay_date=$2::date AND r.retention_expires_at > now() AND r.deleted_at IS NULL
      ORDER BY (r.status='approved') DESC, r.period_end DESC, r.period_start, r.updated_at DESC LIMIT 1
    ) r ON true
    WHERE p.organization_id=$1 AND ${rosterFilter}
      ${after}
    ORDER BY p.display_name,p.id LIMIT $${values.length}`,
    values,
  );
  const pageRows = rows.slice(0, limit);
  const totalQuery = await queryOne<CountRow>(
    getPool(),
    `SELECT count(*)::int AS n FROM work_people p LEFT JOIN LATERAL (
      SELECT r.id FROM work_payroll_reviews r
      WHERE r.organization_id=p.organization_id AND r.person_id=p.id
        AND r.pay_date=$2::date AND r.retention_expires_at > now() AND r.deleted_at IS NULL
      ORDER BY (r.status='approved') DESC, r.period_end DESC, r.period_start, r.updated_at DESC LIMIT 1
    ) r ON true
    WHERE p.organization_id=$1 AND ${rosterFilter}`,
    [scope.organizationId, filters.payDate],
  );
  const counts = await queryRows<PayrollStatusCountRow>(
    getPool(),
    `WITH latest AS (
      SELECT DISTINCT ON (person_id) person_id,status FROM work_payroll_reviews
      WHERE organization_id=$1 AND pay_date=$2::date AND retention_expires_at > now() AND deleted_at IS NULL
      ORDER BY person_id, (status='approved') DESC, period_end DESC, period_start, updated_at DESC
    ) SELECT status,count(*)::int AS n FROM latest GROUP BY status`,
    [scope.organizationId, filters.payDate],
  );
  return {
    items: pageRows.map((row) => ({
      personId: String(row.person_id), displayName: String(row.display_name ?? "Employee"), active: row.active === true,
      mapped: row.mapped === true, reviewId: row.review_id ? String(row.review_id) : null,
      status: row.review_id ? String(row.status) : "not_started", totals: totals(row.totals),
      auditStatus: row.audit_status as PayrollRunStatus | null,
      workdays: 0,
    })),
    total: Number(totalQuery?.n ?? 0),
    nextCursor: rows.length > limit && pageRows.length ? encodeCursor({ name: pageRows[pageRows.length - 1].display_name, id: pageRows[pageRows.length - 1].person_id }) : null,
    period, counts: Object.fromEntries(counts.map((row) => [String(row.status), Number(row.n)])),
  };
}

type PayrollAuditQueryRow = {
  review_id: string; status: PayrollReviewStatus; totals: Record<string, unknown> | null;
  pay_date: string; period_start: string; period_end: string;
  person_id: string; display_name: string | null; active: boolean;
  audit_status: string | null; analysis_revision: number; can_delete: boolean;
};
type PayrollAuditCursor = { payDate: string; through: string; from: string; name: string; person: string; review: string };

const PAYROLL_REVIEW_STATUSES: PayrollReviewStatus[] = [
  "draft", "analyzing", "ready", "needs_review", "approved", "reopened", "failed", "stale",
];

function isDateKey(value: string): boolean {
  if (!/^(?!0000)\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) return false;
  const at = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(at.getTime()) && at.toISOString().slice(0, 10) === value;
}

function auditDate(value: string | null | undefined, label: string): string | null {
  const text = value?.trim() ?? "";
  if (!text) return null;
  if (!isDateKey(text)) throw new WorkOsValidationError(`${label} must be a valid date.`);
  return text;
}

function decodeAuditCursor(value: string | null): PayrollAuditCursor | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as Record<string, unknown>;
    const { payDate, through, from, name, person, review } = parsed;
    return typeof payDate === "string" && isDateKey(payDate)
      && typeof through === "string" && isDateKey(through)
      && typeof from === "string" && isDateKey(from)
      && typeof name === "string" && typeof person === "string" && typeof review === "string"
      ? { payDate, through, from, name, person, review } : null;
  } catch { return null; }
}

function auditWhere(organizationId: string, filters: PayrollAuditFilters, includeStatus: boolean) {
  const conditions = ["r.organization_id=$1", "r.retention_expires_at > now()", "r.deleted_at IS NULL"];
  const values: unknown[] = [organizationId];
  const q = filters.q?.trim() ?? "";
  if (q.length > 80) throw new WorkOsValidationError("Search text is too long.");
  if (q) {
    values.push(q);
    conditions.push(`strpos(lower(coalesce(p.display_name,'')), lower($${values.length})) > 0`);
  }
  if (includeStatus && filters.status) {
    values.push(filters.status);
    conditions.push(`r.status=$${values.length}`);
  }
  const from = auditDate(filters.from, "Period start");
  const through = auditDate(filters.through, "Period end");
  if (from && through && from > through) throw new WorkOsValidationError("Period end must not precede its start.");
  if (from) { values.push(from); conditions.push(`r.period_end >= $${values.length}::date`); }
  if (through) { values.push(through); conditions.push(`r.period_start <= $${values.length}::date`); }
  const payDate = auditDate(filters.payDate, "Pay date");
  if (payDate && payDate.slice(8, 10) !== "01" && payDate.slice(8, 10) !== "16") {
    throw new WorkOsValidationError("Pay date must be the first or sixteenth.");
  }
  if (payDate) { values.push(payDate); conditions.push(`r.pay_date=$${values.length}::date`); }
  return { where: conditions.join(" AND "), values };
}

/** Every retained audit across every pay period, newest first. Records
 * collapse each employee to the review that counts for one pay date; this list
 * keeps earlier periods, custom windows and revisions visible so a manager can
 * find any audit they have run. */
export async function listPayrollAudits(
  access: WorkOsAccess,
  filters: PayrollAuditFilters & { cursor: string | null; limit: number },
): Promise<PayrollAuditPage> {
  if (access.role !== "admin") throw new WorkOsValidationError("Payroll audits are admin-only.");
  if (filters.status && !PAYROLL_REVIEW_STATUSES.includes(filters.status)) {
    throw new WorkOsValidationError("Unknown payroll review status.");
  }
  const limit = Math.max(1, Math.min(100, filters.limit || 50));
  const query = auditWhere(access.organizationId, filters, true);
  let period: PayrollPeriod | undefined;
  if (filters.payDate?.trim()) {
    const person = await queryOne<{ timezone: string | null }>(
      getPool(),
      `SELECT coalesce((SELECT max(o.timezone) FROM work_employee_onboarding o WHERE o.organization_id=p.organization_id AND o.person_id=p.id),to_jsonb(p)->>'timezone','UTC') AS timezone FROM work_people p WHERE p.organization_id=$1 LIMIT 1`,
      [access.organizationId],
    );
    period = resolvePayrollPeriod(filters.payDate.trim(), String(person?.timezone ?? "UTC"));
  }
  const values = [...query.values];
  const cursor = decodeAuditCursor(filters.cursor);
  let after = "";
  if (cursor) {
    const base = values.length;
    values.push(cursor.payDate, cursor.through, cursor.from, cursor.name, cursor.person, cursor.review);
    after = `AND (r.pay_date,r.period_end,r.period_start,coalesce(p.display_name,''),p.id,r.id)`
      + ` < ($${base + 1}::date,$${base + 2}::date,$${base + 3}::date,$${base + 4},$${base + 5}::uuid,$${base + 6}::uuid)`;
  }
  values.push(limit + 1);
  const rows = await queryRows<PayrollAuditQueryRow>(
    getPool(),
    `SELECT r.id AS review_id,r.status,${liveReviewTotals} AS totals,r.analysis_revision,
      r.pay_date::text AS pay_date,r.period_start::text AS period_start,r.period_end::text AS period_end,
      p.id AS person_id,p.display_name,p.active,
      (SELECT u.status FROM work_payroll_runs u
        WHERE u.organization_id=r.organization_id AND u.review_id=r.id AND u.person_id=r.person_id
        ORDER BY u.target_revision DESC LIMIT 1) AS audit_status,
      (r.status <> 'approved' AND r.current_approval_id IS NULL AND coalesce(r.usage_status,'') <> 'used') AS can_delete
    FROM work_payroll_reviews r
    JOIN work_people p ON p.organization_id=r.organization_id AND p.id=r.person_id
    WHERE ${query.where} ${after}
    ORDER BY r.pay_date DESC,r.period_end DESC,r.period_start DESC,coalesce(p.display_name,'') DESC,p.id DESC,r.id DESC
    LIMIT $${values.length}`,
    values,
  );
  const pageRows = rows.slice(0, limit);
  const last = pageRows.at(-1);
  const total = await queryOne<CountRow>(
    getPool(),
    `SELECT count(*)::int AS n FROM work_payroll_reviews r
      JOIN work_people p ON p.organization_id=r.organization_id AND p.id=r.person_id
      WHERE ${query.where}`,
    query.values,
  );
  const countQuery = auditWhere(access.organizationId, filters, false);
  const counts = await queryRows<PayrollStatusCountRow>(
    getPool(),
    `SELECT r.status,count(*)::int AS n,coalesce(sum(${liveApprovedMinutes}),0)::float8 AS approved_minutes
      FROM work_payroll_reviews r
      JOIN work_people p ON p.organization_id=r.organization_id AND p.id=r.person_id
      WHERE ${countQuery.where} GROUP BY r.status`,
    countQuery.values,
  );
  return {
    items: pageRows.map((row) => ({
      reviewId: String(row.review_id), personId: String(row.person_id),
      displayName: String(row.display_name ?? "Employee"), active: row.active === true,
      status: row.status, payDate: String(row.pay_date),
      window: { from: String(row.period_start), through: String(row.period_end) },
      analysisStatus: (row.audit_status as PayrollRunStatus | null) ?? null,
      analysisRevision: Number(row.analysis_revision),
      totals: totals(row.totals),
      canDelete: row.can_delete === true,
    })),
    total: Number(total?.n ?? 0),
    nextCursor: rows.length > limit && last ? encodeCursor({
      payDate: String(last.pay_date), through: String(last.period_end), from: String(last.period_start),
      name: String(last.display_name ?? ""), person: String(last.person_id), review: String(last.review_id),
    }) : null,
    counts: Object.fromEntries(counts.map((row) => [String(row.status), Number(row.n)])),
    approvedMinutes: counts.reduce((sum, row) => sum + Number(row.approved_minutes ?? 0), 0),
    ...(period ? { period } : {}),
  };
}

// Older approvals set the day column but not its JSON; older reopens left the
// day column set. Resolve both using the active parent in the same SQL read.
const dayColumns = `d.id,jsonb_set(d.result,'{minutes,approved}',to_jsonb(CASE WHEN EXISTS (
    SELECT 1 FROM work_payroll_reviews r WHERE r.organization_id=d.organization_id
      AND r.id=d.review_id AND r.person_id=d.person_id AND r.analysis_revision=d.analysis_revision
      AND r.status='approved' AND r.current_approval_id IS NOT NULL AND r.deleted_at IS NULL
  ) THEN d.approved_minutes ELSE 0 END),true) AS result,d.local_date::text,d.schedule_snapshot,
  (SELECT count(*)::int FROM work_payroll_frame_findings f WHERE f.organization_id=d.organization_id
    AND f.review_id=d.review_id AND f.person_id=d.person_id AND f.analysis_revision=d.analysis_revision
    AND f.day_id=d.id) AS sampled_frames`;

function dayFromRow(row: PayrollDayProjectionRow): PayrollDayResult {
  const schedule = object(row.schedule_snapshot);
  const span = (value: unknown): Span | null => {
    const { startMs, endMs } = object(value);
    return typeof startMs === "number" && typeof endMs === "number" && Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs
      ? { startMs, endMs } : null;
  };
  return {
    ...(object(row.result) as unknown as PayrollDayResult), id: String(row.id),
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

export async function listPayrollDays(access: WorkOsAccess, reviewId: string, filters: { cursor: string | null; limit: number }): Promise<Page<PayrollDayResult>> {
  const review = await assertLiveReview(access, reviewId);
  const limit = Math.max(1, Math.min(100, filters.limit || 50));
  const cursor = decodeCursor(filters.cursor);
  const values: unknown[] = [access.organizationId, reviewId, review.analysis_revision];
  let after = "";
  if (cursor?.date) { values.push(cursor.date); after = "AND local_date > $4::date"; }
  values.push(limit + 1);
  const rows = await queryRows<PayrollDayProjectionRow>(
    getPool(),
    `SELECT ${dayColumns} FROM work_payroll_days d WHERE organization_id=$1 AND review_id=$2 AND analysis_revision=$3 ${after} ORDER BY d.local_date LIMIT $${values.length}`,
    values,
  );
  const page = rows.slice(0, limit);
  const total = await queryOne<CountRow>(
    getPool(),
    `SELECT count(*)::int AS n FROM work_payroll_days WHERE organization_id=$1 AND review_id=$2 AND analysis_revision=$3`,
    [access.organizationId, reviewId, review.analysis_revision],
  );
  return {
    items: page.map(dayFromRow),
    total: Number(total?.n ?? 0), nextCursor: rows.length > limit && page.length ? encodeCursor({ date: page[page.length - 1].local_date }) : null,
  };
}

export async function listPayrollFindings(access: WorkOsAccess, reviewId: string, filters: {
  status: string | null; cursor: string | null; limit: number; analysisRevision?: number;
}): Promise<Page<PayrollFinding>> {
  const review = await assertLiveReview(access, reviewId);
  if (filters.analysisRevision !== undefined && Number(review.analysis_revision) !== filters.analysisRevision) {
    throw new WorkOsConflictError("The payroll analysis revision changed. Reload the review.", "analysis_revision_conflict");
  }
  const limit = Math.max(1, Math.min(100, filters.limit || 50));
  const values: unknown[] = [access.organizationId, reviewId, review.analysis_revision];
  let status = "";
  if (filters.status) { values.push(filters.status); status = `AND f.status=$4`; }
  const cursor = decodeCursor(filters.cursor);
  let after = "";
  if (cursor?.date && /^\d{4}-\d{2}-\d{2}$/.test(cursor.date) && cursor.key) {
    values.push(cursor.date, cursor.key);
    after = `AND (d.local_date,f.finding_key) > ($${values.length - 1}::date,$${values.length})`;
  }
  values.push(limit + 1);
  const rows = await queryRows<PayrollFindingWithDateRow>(
    getPool(),
    `SELECT f.*, d.local_date::text AS local_date FROM work_payroll_findings f JOIN work_payroll_days d
    ON d.organization_id=f.organization_id AND d.id=f.day_id
    WHERE f.organization_id=$1 AND f.review_id=$2 AND f.analysis_revision=$3 ${status} ${after}
    ORDER BY d.local_date,f.finding_key LIMIT $${values.length}`,
    values,
  );
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const frames = await queryRows<{ day_id: string; screenshot_summary_id: string }>(
    getPool(),
    `SELECT f.day_id, f.screenshot_summary_id
    FROM work_payroll_frame_findings f
    JOIN work_screenshot_summaries s ON s.id=f.screenshot_summary_id
      AND s.organization_id=f.organization_id AND s.person_id=f.person_id
    WHERE f.organization_id=$1 AND f.review_id=$2 AND f.analysis_revision=$3
      AND s.processing_status='processed' AND s.deleted_at IS NULL AND s.expires_at > now()
    ORDER BY f.captured_at LIMIT 500`,
    [access.organizationId, reviewId, review.analysis_revision],
  );
  const framesByDay = new Map<string, string[]>();
  for (const frame of frames) {
    const day = String(frame.day_id);
    const summaryId = String(frame.screenshot_summary_id);
    const list = framesByDay.get(day) ?? [];
    if (list.length < 3 && !list.includes(summaryId)) list.push(summaryId);
    framesByDay.set(day, list);
  }
  const total = await queryOne<CountRow>(
    getPool(),
    `SELECT count(*)::int AS n FROM work_payroll_findings WHERE organization_id=$1 AND review_id=$2 AND analysis_revision=$3 ${filters.status ? "AND status=$4" : ""}`,
    filters.status ? [access.organizationId, reviewId, review.analysis_revision, filters.status] : [access.organizationId, reviewId, review.analysis_revision],
  );
  return {
    items: page.map((row) => ({
      id: String(row.id), key: String(row.finding_key), scope: { organizationId: access.organizationId, personId: String(review.person_id) }, dayId: String(row.day_id),
      date: String(row.local_date), kind: row.kind as PayrollFinding["kind"], status: row.status as PayrollFinding["status"],
      effect: row.effect as PayrollFinding["effect"], span: row.start_at ? { startMs: Date.parse(String(row.start_at)), endMs: Date.parse(String(row.end_at)) } : null,
      durationMs: Number(row.duration_ms), minutes: Number(row.minutes), sourceHash: String(row.source_hash),
      blocksApproval: row.blocks_approval === true, requiredAction: row.required_action as PayrollFinding["requiredAction"],
      reason: String(row.reason), citations: Array.isArray(row.citations) ? row.citations as PayrollFinding["citations"] : [],
      frameSummaryIds: row.kind === "break" ? [] : framesByDay.get(String(row.day_id)) ?? [],
      ...(row.kind === "low_evidence" && row.status !== "resolved_excluded"
        ? { requiredAction: "none" as const, blocksApproval: false, reason: LOW_EVIDENCE_REASON } : {}),
    })),
    total: Number(total?.n ?? 0),
    nextCursor: rows.length > limit && last ? encodeCursor({ date: last.local_date, key: last.finding_key }) : null,
  };
}

export async function loadPayrollDay(access: WorkOsAccess, reviewId: string, dayId: string): Promise<PayrollDayResult> {
  const review = await assertLiveReview(access, reviewId);
  const row = await queryOne<PayrollDayProjectionRow>(
    getPool(),
    `SELECT ${dayColumns} FROM work_payroll_days d WHERE organization_id=$1 AND review_id=$2 AND analysis_revision=$3 AND id=$4`,
    [access.organizationId, reviewId, review.analysis_revision, dayId],
  );
  if (!row) throw new WorkOsValidationError("Payroll day not found");
  return dayFromRow(row);
}
