import { useState } from "react";
import { CheckCircle2, CircleSlash, Clock3 } from "lucide-react";
import { payrollFullDateTime } from "@wrazy/work-os-shared/payroll/dates";
import { payrollUsageView } from "@wrazy/work-os-shared/payroll/usage";
import type { PayrollReview, PayrollUsageStatus } from "@wrazy/work-os-shared/payroll/contracts";

export function PayrollUseControl({ record, onAttest, busy }: {
  record: PayrollReview;
  onAttest: (status: PayrollUsageStatus) => void;
  busy?: boolean;
}) {
  const usage = record.usage;
  const [asking, setAsking] = useState<PayrollUsageStatus | null>(null);
  const view = payrollUsageView(record);
  const Icon = view.tone === "ok" ? CheckCircle2 : view.tone === "warn" ? Clock3 : CircleSlash;
  return <section className="payroll-use" aria-label="Payroll use">
    <div className="payroll-use-summary">
      <span className="payroll-use-icon" data-tone={view.tone}><Icon size={14} aria-hidden /></span>
      <span className="payroll-label">Payroll use</span>
      <span className="payroll-use-status" data-tone={view.tone}>{view.label}</span>
      <span className="payroll-use-note">
        {!usage ? "Confirm whether this report was used to pay."
          : view.stale ? `Confirmed ${payrollFullDateTime(usage.attestedAt, record.period.timezone)} for an earlier version of this report. The report was re-analyzed, so confirm it again.`
            : `Confirmed ${payrollFullDateTime(usage.attestedAt, record.period.timezone)}`}
      </span>
      {usage?.note ? <span className="payroll-use-note">Note: {usage.note}</span> : null}
    </div>
    <div className="payroll-use-actions" role="group" aria-label="Payroll use confirmation">
      <button type="button" aria-pressed={view.status === "used"} disabled={busy} onClick={() => setAsking("used")}>Used for payroll</button>
      <button type="button" aria-pressed={view.status === "not_used"} disabled={busy} onClick={() => setAsking("not_used")}>Not used</button>
    </div>
    {asking ? <div className="payroll-use-confirm" role="dialog" aria-label={asking === "used" ? "Confirm payroll use" : "Confirm not used for payroll"}>
      <p><strong>{asking === "used" ? "Mark this report as used for payroll?" : "Mark this report as not used for payroll?"}</strong></p>
      <p className="admin-quiet">This records your confirmation and does not change payable hours, findings, or an approval receipt.</p>
      <div className="payroll-use-confirm-actions">
        <button type="button" className="admin-button primary" disabled={busy} onClick={() => { onAttest(asking); setAsking(null); }}>{busy ? "Saving…" : asking === "used" ? "Confirm used" : "Confirm not used"}</button>
        <button type="button" className="admin-button" disabled={busy} onClick={() => setAsking(null)}>Cancel</button>
      </div>
    </div> : null}
  </section>;
}
