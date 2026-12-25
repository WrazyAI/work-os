import { useEffect, useRef, useState } from "react";
import { payrollUsageView } from "@wrazy/work-os-shared/payroll/usage";
import type { PayrollReview, PayrollUsageStatus } from "@wrazy/work-os-shared/payroll/contracts";
import { Button } from "../../ui/Button";
import { formatWorkOsDateTime } from "../../dateFormat";

export function PayrollUseControl({ record, onAttest, busy }: {
  record: PayrollReview;
  onAttest: (status: PayrollUsageStatus) => void;
  busy?: boolean;
}) {
  const usage = record.usage;
  const [asking, setAsking] = useState<PayrollUsageStatus | null>(null);
  const question = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const view = payrollUsageView(record);
  useEffect(() => { if (asking) question.current?.focus(); }, [asking]);
  const ask = (status: PayrollUsageStatus) => (event: { currentTarget: HTMLButtonElement }) => {
    opener.current = event.currentTarget;
    setAsking(status);
  };
  const close = () => { setAsking(null); opener.current?.focus(); };
  return <section className="pr-use" aria-label="Payroll use">
    <h3>Payroll use</h3>
    <p className="pr-use-status" data-tone={view.tone}>{view.label}</p>
    <p>
      {!usage ? "Confirm whether this report was used to pay."
        : view.stale ? `Confirmed ${formatWorkOsDateTime(usage.attestedAt, record.period.timezone, { fallback: "Unavailable" })} for an earlier version of this report. The report was re-analyzed, so confirm it again.`
          : `Confirmed ${formatWorkOsDateTime(usage.attestedAt, record.period.timezone, { fallback: "Unavailable" })}`}
    </p>
    {usage?.note ? <p>Note: {usage.note}</p> : null}
    <div className="ui-switch" role="group" aria-label="Payroll use confirmation">
      <button type="button" aria-pressed={view.status === "used"} disabled={busy} onClick={ask("used")}>Used for payroll</button>
      <button type="button" aria-pressed={view.status === "not_used"} disabled={busy} onClick={ask("not_used")}>Not used</button>
    </div>
    {asking ? <div className="pr-use-confirm" ref={question} tabIndex={-1} role="group"
      aria-label={asking === "used" ? "Confirm payroll use" : "Confirm not used for payroll"}
      onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); close(); } }}>
      <p><b>{asking === "used" ? "Mark this report as used for payroll?" : "Mark this report as not used for payroll?"}</b></p>
      <p>This records your confirmation and does not change payable hours, findings, or an approval receipt.</p>
      <div>
        <Button kind="primary" disabled={busy} onClick={() => { onAttest(asking); close(); }}>{asking === "used" ? "Confirm used" : "Confirm not used"}</Button>
        <Button disabled={busy} onClick={close}>Cancel</Button>
      </div>
    </div> : null}
  </section>;
}
