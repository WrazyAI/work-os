"use client";

import { useState } from "react";
import { payrollFullDateTime } from "@wrazy/work-os-shared/payroll/dates";
import { payrollUsageView } from "@wrazy/work-os-shared/payroll/usage";
import type { PayrollReview, PayrollUsageStatus } from "@/modules/work-os/payroll/contracts";

/** The manager's own confirmation of whether the generated report was used to
 * pay. It is deliberately separate from payable-hour approval. */
export function PayrollUseControl({ review, onAttest, busy }: {
  review: PayrollReview;
  onAttest: (status: PayrollUsageStatus) => Promise<void>;
  busy?: boolean;
}) {
  const usage = review.usage;
  const [asking, setAsking] = useState<PayrollUsageStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const view = payrollUsageView(review);
  const confirm = async () => {
    if (!asking || saving) return;
    setSaving(true); setError(null);
    try {
      await onAttest(asking);
      setAsking(null);
    } catch (issue) {
      setError((issue as Error).message || "The payroll-use confirmation could not be saved.");
    } finally {
      setSaving(false);
    }
  };
  return <section className="payroll-use" aria-label="Payroll use">
    <div className="payroll-use-summary">
      <span className="payroll-label">Payroll use</span>
      <span className="payroll-pill" data-tone={view.tone}>{view.label}</span>
      <span className="payroll-use-note">
        {!usage ? "Confirm whether this report was used to pay."
          : view.stale ? `Confirmed ${payrollFullDateTime(usage.attestedAt, review.period.timezone)} for an earlier version of this report. The report was re-analyzed, so confirm it again.`
            : `Confirmed ${payrollFullDateTime(usage.attestedAt, review.period.timezone)}`}
      </span>
      {usage?.note ? <span className="payroll-use-note">Note: {usage.note}</span> : null}
    </div>
    <div className="payroll-use-actions" role="group" aria-label="Payroll use confirmation">
      <button type="button" aria-pressed={view.status === "used"} className={view.status === "used" ? "is-active" : ""} disabled={busy || saving} onClick={() => { setError(null); setAsking("used"); }}>Used for payroll</button>
      <button type="button" aria-pressed={view.status === "not_used"} className={view.status === "not_used" ? "is-active" : ""} disabled={busy || saving} onClick={() => { setError(null); setAsking("not_used"); }}>Not used</button>
    </div>
    {asking ? <div className="payroll-use-confirm" role="dialog" aria-label={asking === "used" ? "Confirm payroll use" : "Confirm not used for payroll"}>
      <p><strong>{asking === "used" ? "Mark this report as used for payroll?" : "Mark this report as not used for payroll?"}</strong></p>
      <p className="payroll-quiet">This records your confirmation and does not change payable hours, findings, or an approval receipt.</p>
      {error ? <p className="payroll-blocker" role="alert">{error}</p> : null}
      <div className="payroll-actions">
        <button type="button" className="primary" disabled={saving} onClick={() => void confirm()}>{saving ? "Saving…" : asking === "used" ? "Confirm used" : "Confirm not used"}</button>
        <button type="button" disabled={saving} onClick={() => setAsking(null)}>Cancel</button>
      </div>
    </div> : null}
  </section>;
}
