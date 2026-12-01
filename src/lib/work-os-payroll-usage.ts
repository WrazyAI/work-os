import { WorkOsValidationError, type WorkOsAccess } from "@/lib/work-os-api";
import {
  loadPayrollReview, loadPayrollReviewRow, payrollTransaction, reviewScope, verifyCommand,
} from "@/lib/work-os-payroll-decisions";
import type { PayrollCommand, PayrollReview, PayrollUsageStatus } from "@/modules/work-os/payroll/contracts";

/** The manager's confirmation that the generated report was or was not used
 * for payroll. This is intentionally separate from payable-hour approval: it
 * never changes hours, findings, or a receipt. */
export async function attestPayrollReviewUse(access: WorkOsAccess, reviewId: string, input: PayrollCommand & {
  status: PayrollUsageStatus; note?: string;
}): Promise<PayrollReview> {
  if (access.role !== "admin") throw new WorkOsValidationError("Payroll review is admin-only.");
  if (!input.requestKey.trim()) throw new WorkOsValidationError("A payroll-use request key is required.");
  if (input.status !== "used" && input.status !== "not_used") {
    throw new WorkOsValidationError("Payroll use must be used or not_used.");
  }
  const note = String(input.note ?? "").replace(/\s+/g, " ").trim();
  if (note.length > 500) throw new WorkOsValidationError("A payroll-use note must be 500 characters or fewer.");
  const scope = await reviewScope(access, reviewId);
  await payrollTransaction(scope, async (client) => {
    const review = await loadPayrollReviewRow(client, scope, reviewId, true);
    if (String(review.usage_request_key ?? "") === input.requestKey) return;
    const duplicate = await client.query(`SELECT 1 FROM work_audit_log
      WHERE organization_id=$1 AND target_id=$2
        AND action IN ('payroll.usage_used','payroll.usage_not_used')
        AND metadata->>'requestKey'=$3 LIMIT 1`,
    [scope.organizationId, reviewId, input.requestKey]);
    if (duplicate.rows.length) return;
    verifyCommand(review, input);
    if (Number(review.analysis_revision) < 1) throw new WorkOsValidationError("Generate the payroll report before confirming its use.");
    const expires = review.retention_expires_at instanceof Date ? review.retention_expires_at.getTime() : Date.parse(String(review.retention_expires_at ?? ""));
    if (Number.isFinite(expires) && expires <= Date.now()) throw new WorkOsValidationError("Payroll records for this period expired.");
    await client.query(`UPDATE work_payroll_reviews SET
      usage_status=$3, usage_attested_at=now(), usage_attested_by=$4, usage_note=$5,
      usage_analysis_revision=$6, usage_request_key=$7, updated_at=now()
      WHERE organization_id=$1 AND id=$2`,
    [scope.organizationId, reviewId, input.status, access.ctx.user.id, note || null, review.analysis_revision, input.requestKey]);
    await client.query(`INSERT INTO work_audit_log
      (organization_id,actor_user_id,action,target_type,target_id,metadata)
      VALUES ($1,$2,$3,'payroll_review',$4,$5::jsonb)`,
    [scope.organizationId, access.ctx.user.id, `payroll.usage_${input.status}`, reviewId,
      JSON.stringify({ analysisRevision: Number(review.analysis_revision), requestKey: input.requestKey, note: note || null })]);
  });
  return loadPayrollReview(access, reviewId);
}
