import { useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { formatWorkOsFullDate as date } from "../dateFormat";
import { formatMinutes as time } from "./data";
import { factLines, period, type Bucket } from "./InsightMatrix";
import { ratio, sum, type SamplePerson } from "./insightSamples";

export function InsightRecord({ person, bucket, from, today, sparse, pointer, close }: {
  person: SamplePerson; bucket?: Bucket; from: string; today: string; sparse: boolean; pointer: boolean; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [all, setAll] = useState(false);
  const subset = !all && bucket;
  const days = [...person.days].reverse().filter(day => !subset || subset.days.includes(day.date));
  const t = sum(days);
  const recorded = days.filter(day => day.observedMinutes || day.updates || day.eodSubmitted || day.outcomesCompleted);
  useLayoutEffect(() => {
    const opener = document.activeElement;
    const node = dialog.current!;
    node.showModal();
    return () => {
      node.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return <dialog className="insight-record" data-pointer={pointer} ref={dialog} aria-labelledby="insight-title"
    onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <article>
      <header><div><h2 id="insight-title">{person.name}</h2><small>{person.role} · Sample record</small></div>
        <button aria-label="Close record" onClick={close}><X size={18} aria-hidden/></button>
      </header>
      {bucket && <div className="insight-switch" role="group" aria-label="Record scope">
        <button aria-pressed={!all} onClick={() => setAll(false)}>{bucket.kind === "day" ? "Selected day" : "Selected week"}</button>
        <button aria-pressed={all} onClick={() => setAll(true)}>Full range</button>
      </div>}
      <h3 aria-live="polite">{subset ? period(subset.start, subset.end) : period(from, today)}</h3>
      <dl>{[...factLines(t), ["Overdue tasks", t.overdue], ["Tasks completed late", t.outcomesLate], ["Substantive updates", t.substantiveUpdates],
        ["EOD approved", t.eodApproved], ["EOD returned", t.eodRejected],
        ["App and site time", sparse ? "Unavailable" : time(t.trackedMinutes)]].map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {!!t.corrections && <p>{t.corrections} unresolved session{t.corrections === 1 ? "" : "s"} excluded from session time.</p>}
      <div className="insight-plan"><h3>Planned items completed</h3><b>{ratio(t.plannedCompleted, t.planned)}</b></div>
      <p>{t.planned ? t.plannedCompleted + " of " + t.planned + " planned items completed." : "No planned items in this period."}</p>
      {days.length > 1 && <>
        <h3>Daily record</h3>
        {days.map(day => <details key={day.date}><summary>{date(day.date)} <b>{time(day.observedMinutes)}</b>
          <ChevronDown size={15} aria-hidden/></summary>
          <dl>{factLines(day).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        </details>)}
      </>}
      <p>{recorded.length ? "Last recorded day · " + date(recorded[0].date) : "No activity recorded for this period."}</p>
      <small>Session time excludes pauses. App and site activity is separate and cannot establish task completion.</small>
    </article>
  </dialog>;
}
