import type { PayrollReview, PayrollUsageStatus } from "./contracts";

export type PayrollUsageView = {
  /** The confirmed status for the report on screen; null when unconfirmed or stale. */
  status: PayrollUsageStatus | null;
  /** True when the confirmation was made against an earlier analysis revision. */
  stale: boolean;
  label: string;
  tone: "ok" | "neutral" | "warn";
};

/** How the payroll-use confirmation reads for the report currently shown. A
 * confirmation only covers the analysis revision it was made against; after a
 * reopen and re-analysis the manager must confirm the new report again. */
export function payrollUsageView(review: Pick<PayrollReview, "usage" | "token">): PayrollUsageView {
  const usage = review.usage;
  if (!usage) return { status: null, stale: false, label: "Not confirmed", tone: "warn" };
  if (usage.analysisRevision !== review.token.analysisRevision) {
    return { status: null, stale: true, label: "Confirm again", tone: "warn" };
  }
  return usage.status === "used"
    ? { status: "used", stale: false, label: "Used for payroll", tone: "ok" }
    : { status: "not_used", stale: false, label: "Not used for payroll", tone: "neutral" };
}
