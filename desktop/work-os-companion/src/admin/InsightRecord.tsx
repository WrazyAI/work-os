import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, X } from "lucide-react";
import { formatWorkOsFullDate as date } from "../dateFormat";
import { formatMinutes as time } from "./data";
import { Avatar } from "./ui";
import { period, type Bucket } from "./InsightMatrix";
import { ratio, sum, type SampleDay, type SamplePerson } from "./insightSamples";
import { sources, dailyMetrics, formatMetric, type Metric, type SourceScope } from "./insightSources";

const metrics: Metric[] = [...dailyMetrics, "overdue", "outcomesLate", "substantiveUpdates",
  "eodApproved", "eodRejected", "trackedMinutes"];

function DailyRecord({ day, link }: { day: SampleDay; link: (metric: Metric, day: SampleDay) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const label = useMemo(() => date(day.date), [day.date]);
  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{label} <b>{time(day.observedMinutes)}</b><ChevronDown size={15} aria-hidden/></summary>
    {open && <dl>{dailyMetrics.map(metric => link(metric, day))}</dl>}
  </details>;
}

export function InsightRecord({ suspended, inspect, person, bucket, from, today, sparse, pointer, close }: {
  suspended: boolean; inspect: (scope: SourceScope) => void;
  person: SamplePerson; bucket?: Bucket; from: string; today: string; sparse: boolean; pointer: boolean; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [all, setAll] = useState(false);
  const subset = !all && bucket;
  const days = [...person.days].reverse().filter(day => !subset || subset.days.includes(day.date));
  const t = sum(days);
  const recorded = days.filter(day => day.observedMinutes || day.updates || day.eodSubmitted || day.outcomesCompleted);
  const origin = useRef<{ button: HTMLButtonElement; scroll: number; page: number } | null>(null);
  const start = subset ? subset.start : from;
  const end = subset ? subset.end : today;
  const rangeLabel = useMemo(() => period(start, end), [start, end]);

  useLayoutEffect(() => {
    const opener = document.activeElement;
    const node = dialog.current!;
    return () => {
      node.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  useLayoutEffect(() => {
    const node = dialog.current!;
    if (suspended) {
      node.close();
      return;
    }
    node.showModal();
    if (origin.current) {
      const { button, scroll, page } = origin.current;
      window.scrollTo(0, page);
      node.scrollTop = scroll;
      button.focus({ preventScroll: true });
      origin.current = null;
    }
  }, [suspended]);

  function link(metric: Metric, day?: SampleDay) {
    const label = sources[metric][0];
    const value = (day ?? t)[metric];
    const first = day?.date ?? start;
    const last = day?.date ?? end;
    const text = metric === "trackedMinutes" && sparse ? "Unavailable" : formatMetric(metric, value);
    return <div key={metric}>
      <dt>{value ? <button className="insight-record-link" aria-label={label + ", " + text + ", " + person.name + ", " + (day ? date(day.date) : rangeLabel)}
        onClick={event => {
          origin.current = { button: event.currentTarget, scroll: dialog.current!.scrollTop, page: window.scrollY };
          inspect({ metric, person, days: day ? [day] : days, from: first, to: last });
        }}>{label}</button> : label}</dt>
      <dd>{text}</dd>
    </div>;
  }

  return <dialog className="insight-record" data-pointer={pointer && !origin.current} ref={dialog} aria-labelledby="insight-title"
    onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <article>
      <header><div className="admin-drawer-identity"><Avatar name={person.name} personId={person.id} size={40} /><div><h2 id="insight-title">{person.name}</h2><small>{person.role} · Sample record</small></div></div>
        <button aria-label="Close record" onClick={close}><X size={18} aria-hidden/></button>
      </header>
      {bucket && <div className="insight-switch" role="group" aria-label="Record scope">
        <button aria-pressed={!all} onClick={() => setAll(false)}>{bucket.kind === "day" ? "Selected day" : "Selected week"}</button>
        <button aria-pressed={all} onClick={() => setAll(true)}>Full range</button>
      </div>}
      <h3 aria-live="polite">{rangeLabel}</h3>
      <dl>{metrics.map(metric => link(metric))}
        {!!t.corrections && link("corrections")}
        {link("planned")}
      </dl>
      {!!t.corrections && <p>Unresolved sessions are excluded from session time.</p>}
      <div className="insight-plan"><h3>Planned items completed</h3><b>{ratio(t.plannedCompleted, t.planned)}</b></div>
      <p>{t.planned ? t.plannedCompleted + " of " + t.planned + " planned items completed." : "No planned items in this period."}</p>
      {days.length > 1 && <>
        <h3>Daily record</h3>
        {days.map(day => <DailyRecord key={day.date} day={day} link={link}/>)}
      </>}
      <p>{recorded.length ? "Last recorded day · " + date(recorded[0].date) : "No activity recorded for this period."}</p>
      <small>Session time excludes pauses. App and site activity is separate and cannot establish task completion.</small>
    </article>
  </dialog>;
}
