import { getPool } from "@/lib/db/pool";
import { WorkOsConflictError, WorkOsValidationError, type WorkOsAccess } from "@/lib/work-os-api";
import type { PayrollDeleteResult } from "@/modules/work-os/payroll/contracts";

function iso(value: unknown): string | null {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : null;
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? new Date(parsed).toISOString() : value;
  }
  return null;
}

/** Hide a generated payroll audit without destroying its payroll record.
 *
 * The review leaves the audit history, the roster and every review route, but
 * its days, findings, decisions, approvals, exports and audit events stay in
 * the database until the normal retention purge. Only an audit that has not
 * been approved or marked used for payroll can be hidden: removing one of
 * those would drop the person from the period while their approval remains.
 *
 * A queued or running analysis is canceled and fenced before the row is
 * hidden. Regenerating the same window revives the row (see
 * `startPayrollRun`), so the person + window uniqueness still holds.
 */
export async function deletePayrollAudit(
  access: WorkOsAccess,
  reviewId: string,
  requestKey: string,
): Promise<PayrollDeleteResult> {
  if (access.role !== "admin") throw new WorkOsValidationError("Payroll audits are admin-only.");
  const key = requestKey.trim();
  if (!key || key.length > 200) throw new WorkOsValidationError("A delete request key is required.");

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `SELECT * FROM work_payroll_reviews WHERE organization_id=$1 AND id=$2 FOR UPDATE`,
      [access.organizationId, reviewId],
    );
    const review = rows[0];
    if (!review) throw new WorkOsValidationError("Payroll review not found");

    // A replay after a lost response is a success, not a second deletion.
    if (review.deleted_at) {
      await client.query("COMMIT");
      return { reviewId, deletedAt: iso(review.deleted_at) ?? new Date().toISOString() };
    }

    const expires = review.retention_expires_at instanceof Date
      ? review.retention_expires_at.getTime()
      : Date.parse(String(review.retention_expires_at ?? ""));
    if (Number.isFinite(expires) && expires <= Date.now()) {
      throw new WorkOsConflictError("Payroll records for this period expired.", "payroll_expired");
    }
    if (String(review.status) === "approved" || review.current_approval_id) {
      throw new WorkOsConflictError(
        "Approved payroll audits stay in the record. Reopen it before removing it.",
        "payroll_approved",
      );
    }
    if (String(review.usage_status ?? "") === "used") {
      throw new WorkOsConflictError(
        "This audit is marked used for payroll and stays in the record.",
        "payroll_used",
      );
    }

    const updated = await client.query(
      `UPDATE work_payroll_reviews
        SET deleted_at=now(), deleted_by=$3, updated_at=now()
        WHERE organization_id=$1 AND id=$2 AND deleted_at IS NULL
        RETURNING deleted_at`,
      [access.organizationId, reviewId, access.ctx.user.id],
    );
    await client.query(
      `UPDATE work_payroll_runs
        SET status='canceled', lease_token=NULL, lease_until=NULL,
          cancel_requested_at=coalesce(cancel_requested_at,now()), updated_at=now()
        WHERE organization_id=$1 AND review_id=$2 AND status IN ('queued','running')`,
      [access.organizationId, reviewId],
    );
    await client.query(
      `INSERT INTO work_audit_log (organization_id,actor_user_id,action,target_type,target_id,metadata)
        VALUES ($1,$2,'payroll.deleted','payroll_review',$3,$4::jsonb)`,
      [access.organizationId, access.ctx.user.id, reviewId, JSON.stringify({
        requestKey: key,
        priorStatus: String(review.status),
        usageStatus: review.usage_status ?? null,
        analysisRevision: Number(review.analysis_revision ?? 0),
      })],
    );
    await client.query("COMMIT");
    return {
      reviewId,
      deletedAt: iso(updated.rows[0]?.deleted_at) ?? new Date().toISOString(),
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
