import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { currentPayrollWindowForDate, payrollPayDateForThrough, payrollWindowDayCount } from "@wrazy/work-os-shared/payroll/window";
import { payrollFullDate } from "@wrazy/work-os-shared/payroll/dates";
import { employees, periodText, type Audit } from "./ledgerSamples";

export function LedgerDialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    dialog.dataset.pointer = dialog.closest<HTMLElement>(".pl")?.dataset.pointer ?? "false";
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return <dialog className="pl-dialog" ref={ref} aria-labelledby="pl-title"
    onCancel={e => { e.preventDefault(); close(); }}
    onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div>
      <header><h2 id="pl-title">{title}</h2>
        <button aria-label="Close" onClick={close}><X size={18} aria-hidden/></button>
      </header>
      {children}
    </div>
  </dialog>;
}

export function NewAudit({ today, rows, open, close }: {
  today: string; rows: Audit[]; open: (id: string) => void; close: () => void;
}) {
  const [name, setName] = useState("");
  const [from, setFrom] = useState(currentPayrollWindowForDate(today).from);
  const [through, setThrough] = useState(today);
  const [preview, setPreview] = useState(false);
  const existing = rows.find(row => row.name === name && row.from === from && row.through === through);
  const days = from && through ? payrollWindowDayCount(from, through) : 0;
  const problem = !from || !through ? "Choose both dates." : from > through ? "End date precedes the start date."
    : through > today ? "Choose a date no later than today." : days > 31 ? "Choose at most 31 days." : "";
  return <LedgerDialog title="New audit" close={close}>
    {preview ? <section role="status"><h3>{name}</h3><p>{periodText({ from, through })}</p>
      <p>This would queue an analysis for {days} {days === 1 ? "day" : "days"}. No audit was started or hours approved.</p>
    </section> : <>
      <label>Employee<select value={name} onChange={e => setName(e.target.value)}>
        <option value="">Choose an employee</option>
        {employees.map(([employee]) => <option key={employee}>{employee}</option>)}
      </select></label>
      <div className="pl-pair">
        <label>From<input type="date" max={today} value={from} onChange={e => setFrom(e.target.value)}/></label>
        <label>Through<input type="date" max={today} value={through} onChange={e => setThrough(e.target.value)}/></label>
      </div>
      <p role="status">{problem || (existing ? "This window already has an audit. " + existing.status + "." :
        "Pay date " + payrollFullDate(payrollPayDateForThrough(through)) + " · " + days + (days === 1 ? " day" : " days"))}</p>
      <small>Sample data only. Running an audit does not approve hours.</small>
    </>}
    <footer><button onClick={() => preview ? setPreview(false) : close()}>{preview ? "Back" : "Cancel"}</button>
      <button className="pl-primary" disabled={!name || !!problem} onClick={() => {
        if (preview) close();
        else if (existing) open(existing.id);
        else setPreview(true);
      }}>{preview ? "Close preview" : existing ? "Open existing audit" : "Preview audit"}</button>
    </footer>
  </LedgerDialog>;
}
