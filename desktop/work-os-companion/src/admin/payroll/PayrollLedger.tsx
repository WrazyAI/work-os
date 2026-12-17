import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronRight, Plus, Search } from "lucide-react";
import { payrollFullDate } from "@wrazy/work-os-shared/payroll/dates";
import { formatMinutes, todayIso } from "../data";
import { AdminRowsSkeleton, Avatar } from "../ui";
import { PayrollDeleteControl } from "./PayrollDeleteControl";
import { filterAudits, ledgerSamples, periodText, total, type Decisions } from "./ledgerSamples";
import { LedgerDialog, NewAudit } from "./LedgerDialog";
import { LedgerReport, ReviewState } from "./LedgerReport";
import "./ledger.css";

export function PayrollLedger({ scenario, initialId, rebuilding, refresh, retry }: {
  scenario: string | null; initialId: string | null; rebuilding: boolean; refresh: number; retry: () => void;
}) {
  const [today] = useState(() => todayIso());
  const rows = useMemo(() => {
    const data = ledgerSamples(today, rebuilding);
    return scenario === "empty" ? [] : scenario === "sparse" ? data.slice(0, 1) : data;
  }, [scenario, rebuilding, today, refresh]);
  const [selected, select] = useState(initialId);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [through, setThrough] = useState("");
  const [dialog, setDialog] = useState<"new" | "dates" | null>(null);
  const [armed, arm] = useState<{ id: string; stage: 1 | 2 } | null>(null);
  const [hidden, hide] = useState<string[]>([]);
  const [usage, setUsage] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, Decisions>>({});
  const searchRef = useRef<HTMLInputElement>(null);
  const last = useRef<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const visible = rows.filter(row => !hidden.includes(row.id));
  const report = visible.find(row => row.id === selected);
  const filtered = filterAudits(visible, search, status, from, through);
  const active = !!(search || status || from || through);
  function reset() {
    setSearch(""); setStatus(""); setFrom(""); setThrough("");
    searchRef.current?.focus();
  }
  useEffect(() => {
    if (!last.current) return;
    if (!selected) {
      const opener = [...list.current?.querySelectorAll<HTMLButtonElement>(".pl-open") ?? []]
        .find(button => button.value === last.current);
      (opener ?? searchRef.current)?.focus();
    } else document.querySelector<HTMLElement>(".pl-back")?.focus();
    last.current = null;
  }, [selected, scenario]);
  function navigate(id: string | null) {
    last.current = id ?? selected;
    setDialog(null);
    select(id);
  }
  if (scenario === "loading") return <div className="pl"><AdminRowsSkeleton label="Loading payroll audits" rows={6} leading/></div>;
  if (scenario === "error") return <div className="pl pl-empty" role="alert">Audits couldn’t load.
    <button onClick={() => { last.current = selected || "search"; retry(); }}>Retry</button></div>;
  if (selected && !report) return <div className="pl pl-empty" role="status">This audit isn’t in the sample.
    <button className="pl-back" onClick={() => navigate(null)}>View audits</button></div>;
  if (report) return <LedgerReport key={report.id} row={report} back={() => navigate(null)}
    usage={usage[report.id]} setUsage={label => setUsage({ ...usage, [report.id]: label })}
    choices={drafts[report.id] ?? {}} change={choices => setDrafts({ ...drafts, [report.id]: choices })}/>;

  return <div className="pl pl-sheet" ref={list} onClickCapture={event => { event.currentTarget.dataset.pointer = String(event.detail > 0); }}>
    <div className="pl-tools">
      <label className="pl-search"><Search size={16} aria-hidden/>
        <input ref={searchRef} type="search" aria-label="Search employees" placeholder="Search employees"
          value={search} onChange={e => setSearch(e.target.value)}/></label>
      <select aria-label="Review status" value={status} onChange={e => setStatus(e.target.value)}>
        <option value="">All statuses</option>
        {["Needs review", "Ready", "Approved", "Analyzing", "Failed"].map(s => <option key={s}>{s}</option>)}
      </select>
      <button aria-haspopup="dialog" onClick={() => setDialog("dates")}><CalendarDays size={16} aria-hidden/>Period</button>
      <button className="pl-primary" onClick={() => setDialog("new")}><Plus size={16} aria-hidden/>New audit</button>
    </div>
    <div className="pl-count"><span role="status">{filtered.length} {filtered.length === 1 ? "audit" : "audits"} · Sample data
      {from && " · From " + payrollFullDate(from)}{through && " · Through " + payrollFullDate(through)}
      {hidden.length > 0 && " · " + hidden.length + " hidden locally"}</span>
      {hidden.length > 0 && <button onClick={() => { hide([]); searchRef.current?.focus(); }}>Restore all</button>}
      {active && <button onClick={reset}>Clear filters</button>}
    </div>
    {!filtered.length ? <section className="pl-empty">
      <h2>{active ? "No matching audits" : hidden.length ? "No visible audits" : "No audits yet"}</h2>
      <p>{active ? "Try another employee or clear the filters." : "Choose New audit to review an employee’s hours."}</p>
    </section> : <>
      <div className="pl-head" aria-hidden><span>Employee</span><span>Audit period</span><span>Pay date</span>
        <span>Review status</span><span>Payable hours</span></div>
      {filtered.map((row, i) => {
        const published = !!row.days.length;
        const label = row.name + ", " + periodText(row);
        return <div key={row.id} className="pl-row">
          <button className="pl-open" value={row.id} onClick={() => navigate(row.id)}>
            <span className="pl-person"><Avatar name={row.name} size={34}/><b>{row.name}</b></span>
            <span className="pl-period"><span className="sr-only">Audit period </span>{periodText(row)}</span>
            <span className="pl-pay"><span>Pay date </span>{payrollFullDate(row.payDate)}</span>
            <ReviewState status={row.status}/>
            <span className="pl-hours"><b>{published ? <><span className="sr-only">{row.status === "Approved" ? "Approved" : "Estimated"} payable </span>
              {formatMinutes(total(row.days, "recommended"))}</> : "—"}</b>
              <small>{published ? (row.status === "Approved" ? "Approved · v" : "Estimate · v") + row.revision : row.status === "Failed" ? "No revision" : "Building v" + (row.revision + 1)}</small></span>
            <ChevronRight size={16} aria-hidden/>
          </button>
          {row.status !== "Approved" && !row.used && usage[row.id] !== "Used for payroll" && row.status !== "Analyzing" &&
            <PayrollDeleteControl label={label + " in this preview only"} busy={false}
              stage={armed?.id === row.id ? armed.stage : 0} onCancel={() => arm(null)}
              onAdvance={() => {
                if (armed?.id !== row.id) arm({ id: row.id, stage: 1 });
                else if (armed.stage === 1) arm({ id: row.id, stage: 2 });
                else {
                  arm(null); hide([...hidden, row.id]);
                  requestAnimationFrame(() => {
                    const buttons = list.current?.querySelectorAll<HTMLButtonElement>(".pl-open");
                    (buttons?.[Math.min(i, buttons.length - 1)] ?? searchRef.current)?.focus();
                  });
                }
              }}/>}
        </div>;
      })}
    </>}
    {dialog === "new" && <NewAudit today={today} rows={rows} close={() => setDialog(null)}
      open={id => { hide(hidden.filter(key => key !== id)); navigate(id); }}/>}
    {dialog === "dates" && <PeriodFilter from={from} through={through} close={() => setDialog(null)}
      apply={(start, end) => { setFrom(start); setThrough(end); setDialog(null); }}/>}
  </div>;
}

function PeriodFilter({ from, through, apply, close }: {
  from: string; through: string; apply: (from: string, through: string) => void; close: () => void;
}) {
  const [start, setStart] = useState(from);
  const [end, setEnd] = useState(through);
  const invalid = !!start && !!end && start > end;
  return <LedgerDialog title="Audit period" close={close}>
    <p>Show audits that overlap these dates.</p>
    <div className="pl-pair">
      <label>From<input type="date" value={start} onChange={e => setStart(e.target.value)}/></label>
      <label>Through<input type="date" value={end} onChange={e => setEnd(e.target.value)}/></label>
    </div>
    {invalid && <p role="alert">Choose an end date on or after the start date.</p>}
    <footer><button onClick={() => apply("", "")}>Clear period</button>
      <button className="pl-primary" disabled={invalid} onClick={() => apply(start, end)}>Apply dates</button></footer>
  </LedgerDialog>;
}
