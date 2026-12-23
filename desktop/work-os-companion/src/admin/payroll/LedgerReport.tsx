import { payrollCorrectionOptions } from "@wrazy/work-os-shared/payroll/corrections";
import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Camera, ChevronDown } from "lucide-react";
import { payrollFullDate as date } from "@wrazy/work-os-shared/payroll/dates";
import { addPayrollDays } from "@wrazy/work-os-shared/payroll/window";
import { formatMinutes as time } from "../data";
import { Avatar } from "../ui";
import { LedgerDialog } from "./LedgerDialog";
import { PayrollDayChart, PayrollReportTabs } from "./PayrollReportChrome";
import { findingsFor, projectedDays, total, periodText, type Audit, type Decisions, type Status } from "./ledgerSamples";

export function ReviewState({ status }: { status: Status }) {
  return <span className="pl-state" data-status={status}>{status}</span>;
}

const views = ["Hours", "Findings", "Excluded", "Evidence", "Daily", "Briefs", "Apps"];
type Sheet = { title: string; body: ReactNode };
type Props = { portrait?: ReactNode; usage?: string; setUsage: (label: string) => void; row: Audit; back: () => void; choices: Decisions; change: (next: Decisions) => void };

export function LedgerReport({ portrait, row, back, choices, change, usage, setUsage }: Props) {
  const [tab, setTab] = useState("Hours");
  const [sheet, show] = useState<Sheet | null>(null);
  const [action, setAction] = useState("");
  const approved = row.status === "Approved";
  const flags = findingsFor(row);
  const correction = flags.some(flag => flag.correction);
  const pending = flags.filter(flag => !choices[flag.date]).length;
  const days = projectedDays(row, choices);
  const payable = total(days, "recommended");
  const recorded = total(days, "recorded");
  const excluded = recorded - payable;
  const drafted = Object.keys(choices).length > 0;
  const close = () => { show(null); setAction(""); };
  const go = (name: string) => {
    setTab(name);
    requestAnimationFrame(() => document.getElementById(name + "-tab")?.focus());
  };
  const rules = [
    ["break", "Unpaid breaks", "12:30–13:00", "Scheduled breaks are excluded once."],
    ["inactivity", "Inactivity", "11:00–11:06", "Continuous inactivity of at least three minutes."],
    ["outside", "Outside the schedule", "08:55–09:00", "Recorded before the scheduled start."],
    ["manualExcluded", "Excluded in preview", "", "Excluded by your local decision."],
  ] as const;
  const evidence = [
    ...flags.filter(flag => !flag.correction).map(flag => ({ ...flag, frames: 3 })),
    ...days.filter(day => day.minutes.inactivity).map(day => ({
      title: "Inactivity", date: day.date, time: "11:00–11:06", frames: 2, reason: rules[1][3],
    })),
  ];
  function inspect(item: typeof evidence[number]) {
    show({ title: item.title, body: <>
      <h3>{date(item.date)}</h3><p>{item.time} ET · {item.frames} sample frame references</p>
      <p>{item.reason}</p><small>This preview has no employee screenshots. Real frames require authorized access.</small>
    </> });
  }
  return <div className="pl pl-report" onClickCapture={event => { event.currentTarget.dataset.pointer = String(event.detail > 0); }}>
    <div className="pl-top"><button className="pl-back" onClick={back}><ArrowLeft size={16} aria-hidden/>All audits</button>
      <small>Sample audit · No changes are saved</small></div>
    <div className="pl-sheet">
      <header className="pl-cover">
        {portrait ?? <Avatar name={row.name} size={44}/>}
        <div><h2>{row.name}</h2><p>{periodText(row)} <span>·</span> <span className="pl-payday">Pay date {date(row.payDate)}</span></p></div>
        <ReviewState status={row.status}/>
        <small>{row.status === "Analyzing" ? "Building v" + (row.revision + 1) : row.revision ? "Revision " + row.revision : "No revision"}</small>
      </header>
      {!days.length ? <section className="pl-progress">
        {row.status === "Failed" ? <>
          <h3>Analysis interrupted</h3><p>The evidence provider returned incomplete data. No hours were published.</p>
          <button onClick={() => setAction("Retry analysis")}>Preview retry</button>
        </> : <>
          <h3>{row.revision ? "New revision in progress" : "Analyzing hours"}</h3>
          <p>Calculating daily hours · 4 of 10 days · 18 frames classified</p>
          <progress aria-label="Days analyzed" value={4} max={10}/>
          <p>{row.revision ? "The previous revision stays hidden until the new draft is ready." : "Hours will appear when analysis finishes."}</p>
          <small>Sample progress is paused.</small>
          <button onClick={() => setAction("Cancel analysis")}>Preview cancellation</button>
        </>}
      </section> : <div className="pl-grid">
        <aside aria-label="Audit review">
          <div className="pl-use">
            <div><h3>Payroll use</h3><small>{usage ? "Preview · " + usage : row.used ? "Used for payroll · " + date(row.payDate) : "Not confirmed"}</small></div>
            <button aria-label="Preview payroll use" onClick={() => show({ title: "Payroll use", body: <>
              <p>Was this revision used to pay {row.name}? This is independent of approving hours.</p>
              <small>Preview only. No payroll record will change.</small>
              <footer>{["Not used", "Used for payroll"].map(label => <button key={label} onClick={() => { setUsage(label); close(); }}>{label}</button>)}</footer>
            </> })}>Preview</button>
          </div>
          <div className="pl-check">
            <h3>{approved ? "Approved receipt" : "Review"}</h3>
            {approved ? <>
              <p>{time(payable)} approved on {date(row.payDate)} · v{row.revision}</p>
              <button onClick={() => setAction("Reopen audit")}>Preview reopening</button>
            </> : <>
              <p>{pending ? pending + (pending === 1 ? " finding needs" : " findings need") + " a decision." : drafted ? "All decisions are local drafts." : "No unresolved findings."}</p>
              {pending ? tab !== "Findings" && <button className="pl-primary" onClick={() => go("Findings")}>Review findings <ArrowRight size={15} aria-hidden/></button>
                : <button className="pl-primary" onClick={() => setAction("Approve hours")}>Preview approval</button>}
            </>}
            <details><summary>Review details <ChevronDown size={14} aria-hidden/></summary>
              <p>{days.length * 3} employee-reviewed recaps · 2 automatic · 0 pending</p>
              <p>Evidence checked {date(row.payDate)}<br/>Expires {date(addPayrollDays(row.payDate, 30))}</p>
              {!approved && <button onClick={() => setAction("Re-analyze")}>Preview re-analysis</button>}
            </details>
          </div>
        </aside>
        <div className="pl-main">
          <PayrollReportTabs items={views.map(label => ({ id: label, label, count: label === "Findings" ? pending : undefined }))}
            active={tab} onChange={setTab}/>
          <section className="pl-panel" role="tabpanel" tabIndex={0} id={tab} aria-labelledby={tab + "-tab"}>
            {tab === "Hours" && <>
              <div className="pl-total"><div><h3>{approved ? "Approved payable" : drafted ? "Projected payable" : "Estimated payable"}</h3>
                <strong>{time(payable)}</strong><small>of {time(recorded)} recorded</small></div>
                <button onClick={() => go("Excluded")}>{time(excluded)} excluded <ArrowRight size={15} aria-hidden/></button>
              </div>
              <div className="pl-legend"><span>Payable {time(payable)}</span>
                {rules.map(([field, title]) => total(days, field) > 0 && <span key={field}>{title} {time(total(days, field))}</span>)}
              </div>
              <PayrollDayChart days={days} timezone="America/New_York"/>
            </>}
            {tab === "Findings" && <>
              <h3 aria-live="polite">{time(payable)} {drafted ? "projected" : "payable"} · {pending} pending</h3>
              {correction ? <p>Choose a correction to preview its effect on hours.</p> : flags.length ? <p>Approve keeps the time payable. Reject excludes it from this preview.</p> : <p>No findings need a decision.</p>}
              {flags.map(flag => <section key={flag.date} className="pl-flag">
                <h4>{flag.title} · {time(flag.minutes)}</h4>
                <small>{date(flag.date)} · {flag.time} ET</small>
                <p>{flag.reason}</p>
                {flag.correction ? <div className="pl-correction">
                  {payrollCorrectionOptions("no_schedule").map(option =>
                    <button key={option.code} aria-pressed={choices[flag.date] === option.code}
                      onClick={() => change({ ...choices, [flag.date]: option.code })}>{option.label}</button>)}
                </div> : <div><button onClick={() => inspect({ ...flag, frames: 3 })}>Evidence</button>
                  {(["Reject", "Approve"] as const).map(label => <button key={label} aria-pressed={choices[flag.date] === label}
                    onClick={() => change({ ...choices, [flag.date]: label })}>{label}</button>)}</div>}
              </section>)}
              {drafted && <button onClick={() => { change({}); go("Findings"); }}>Reset decisions</button>}
            </>}
            {tab === "Excluded" && <>
              <h3>{time(excluded)} excluded by rule{total(days, "manualExcluded") ? " and decision" : ""}</h3>
              <p>Intervals use Eastern time. Each minute is counted once.</p>
              {rules.map(([field, title, interval, reason]) => {
                const amount = total(days, field);
                if (!amount) return <p className="pl-line" key={field}>{title}<span>None</span></p>;
                return <details key={field}><summary>{title}<b>{time(amount)}</b><ChevronDown size={15} aria-hidden/></summary>
                  <p>{reason}</p>
                  {days.filter(day => day.minutes[field]).map(day => <div className="pl-line" key={day.date}>
                    <span>{date(day.date)} · {interval || flags.find(flag => flag.date === day.date)?.time}</span>
                    <b>{time(day.minutes[field])}</b>
                    {field === "inactivity" && <button onClick={() => inspect(evidence.find(item => item.date === day.date && item.title === title)!)}>Evidence</button>}
                  </div>)}
                </details>;
              })}
            </>}
            {tab === "Evidence" && <>
              <h3>Activity evidence</h3><p>Sample references only. Screenshots are protected.</p>
              {evidence.map(item => <button className="pl-source" key={item.date + item.title} onClick={() => inspect(item)}>
                <Camera size={17} aria-hidden/><span>{item.title}<small>{date(item.date)} · {item.time} ET</small></span>
                {item.frames} frames <ArrowRight size={15} aria-hidden/></button>)}
            </>}
            {tab === "Daily" && <>
              <h3>Daily payable hours</h3><p>{days.length} recorded days · Eastern time</p>
              {days.map(day => <details key={day.date}><summary>{date(day.date)}<b>{time(day.minutes.recommended)}</b><ChevronDown size={15} aria-hidden/></summary>
                <p>{time(day.minutes.recorded)} recorded · {time(day.minutes.recorded - day.minutes.recommended)} excluded</p>
                {rules.map(([field, title]) => !!day.minutes[field] && <p key={field}>{title} · {time(day.minutes[field])}</p>)}
              </details>)}
            </>}
            {tab === "Briefs" && [1, 2].map(week => {
              const weekDays = days.filter(day => day.week === week);
              const start = week === 1 ? row.from : addPayrollDays(row.from, 7);
              const end = week === 1 ? addPayrollDays(row.from, 6) : row.through;
              const claim = week === 1 ? row.work[2] : "Reviewed the follow-up plan for " + row.work[1].toLowerCase() + " and documented the open item.";
              const source = weekDays.at(-1)!.date;
              return <article className="pl-brief" key={week}>
                <small>{periodText({ from: start, through: end })} · One cited recap</small>
                <h3>{week === 1 ? row.work[1] : "Follow-up and handoff"}</h3>
                <p>{claim}</p><p><b>Open item</b> · {row.work[3]}</p>
                <small>Limited to the cited update. This does not establish hours.</small>
                <button onClick={() => show({ title: "Recap · " + date(source), body: <>
                  <h3>{row.work[1]}</h3><p>{claim}</p><p>{row.work[3]}</p><small>{row.name} · Employee-reviewed sample</small>
                </> })}>Recap · {date(source)} <ArrowRight size={14} aria-hidden/></button>
              </article>;
            })}
            {tab === "Apps" && <>
              <h3>Worktivity app distribution</h3><p>Sample activity during recorded time. App use does not determine payable hours.</p>
              {["Chrome", "Visual Studio Code", "Slack", "Figma", "Other"].map((app, i) => {
                const weights = [38, 29, 16, 10];
                const minutes = weights.map(weight => Math.floor(recorded * weight / 100));
                const value = minutes[i] ?? recorded - minutes.reduce((a, b) => a + b, 0);
                return <div className="pl-app" key={app}><span>{app}</span><i style={{ width: value / recorded * 100 + "%" }}/><b>{time(value)}</b></div>;
              })}
            </>}
          </section>
        </div>
      </div>}
    </div>
    {sheet && <LedgerDialog title={sheet.title} close={close}>{sheet.body}</LedgerDialog>}
    {action && <DecisionPreview action={action} row={row} minutes={payable} close={close}/>}
  </div>;
}

function DecisionPreview({ action, row, minutes, close }: { action: string; row: Audit; minutes: number; close: () => void }) {
  const [reason, setReason] = useState("");
  const reopen = action === "Reopen audit";
  return <LedgerDialog title={action + " · Preview"} close={close}>
    <h3>{row.name}</h3><p>{periodText(row)}</p>
    {reopen ? <>
      <label>Reason for reopening<textarea rows={4} maxLength={500} value={reason} onChange={e => setReason(e.target.value)}/></label>
      {reason.trim() && <p role="status">This would reopen the review and preserve the existing receipt.</p>}
    </> : <p>{action === "Cancel analysis" ? "This would stop the current run without deleting the audit."
      : action === "Approve hours" ? "This would create a receipt for " + time(minutes) + " without confirming payroll use."
      : "This would queue a new analysis. Hours would remain hidden until the new draft is ready."}</p>}
    <small>No changes are saved or sent.</small>
    <footer><button className="pl-primary" onClick={close}>Close preview</button></footer>
  </LedgerDialog>;
}
