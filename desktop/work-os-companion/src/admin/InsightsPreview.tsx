import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronDown } from "lucide-react";
import { formatWorkOsFullDate as date } from "../dateFormat";
import { StackedTimeBars } from "./charts";
import { formatMinutes as time, todayIso } from "./data";
import { AdminRowsSkeleton, Avatar } from "./ui";
import type { AdminInsightRange } from "./types";
import { InsightMatrix, measures, period, type Measure, type OpenRecord, type Bucket } from "./InsightMatrix";
import { InsightRecord } from "./InsightRecord";
import { insightSample, ratio, type InsightSample, type SamplePerson } from "./insightSamples";
import "./insights-preview.css";

const ranges: AdminInsightRange[] = ["7d", "30d", "90d"];
const views = ["Activity", "Trends", "People", "Apps & sites"];
type Props = {
  snapshot: { scenario: string | null; at: Date }; retry: () => void;
  initialPerson: string | null; initialRange: string | null; initialView: string | null;
};

export function InsightsPreview({ snapshot, retry, initialRange, initialPerson, initialView }: Props) {
  const { scenario, at } = snapshot;
  const [range, setRange] = useState(ranges.find(item => item === initialRange) ?? "7d");
  const [personId, setPerson] = useState(initialPerson ?? "");
  const [view, setView] = useState(views.find(item => item.toLowerCase().split(" ")[0] === initialView) ?? views[0]);
  const [measure, setMeasure] = useState<Measure>("Session time");
  const [record, setRecord] = useState<{ person: SamplePerson; bucket?: Bucket; pointer: boolean } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const pointer = useRef(false);
  const today = todayIso(at);
  const data = useMemo(() => insightSample(today, range, personId, scenario), [today, range, personId, scenario]);
  const { totals: t, previous, roster, people, active } = data;
  const delta = previous && t.outcomesCompleted - previous.outcomesCompleted;
  const open: OpenRecord = (person, bucket) => setRecord({ person, bucket, pointer: pointer.current });
  const recover = () => {
    retry();
    requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>(".insight-switch [aria-pressed=true]")?.focus());
  };
  const unknown = personId && !people.length && scenario !== "empty";
  if (scenario === "loading") return <div className="insight-preview insight-sheet" role="group" aria-busy="true" aria-label="Loading insights">
    <AdminRowsSkeleton label="Loading team activity" leading rows={8}/></div>;
  if (scenario === "error") return <div className="insight-preview insight-sheet insight-empty" role="alert">Insights couldn’t load.
    <button onClick={recover}>Retry</button></div>;
  return <div ref={root} className="insight-preview" onClickCapture={e => { pointer.current = e.detail > 0; }}>
    <div className="insight-tools">
      <b>{period(data.from, today)}</b>
      <div role="group" className="insight-switch" aria-label="Insight range">
        {ranges.map(item => <button key={item} aria-pressed={range === item} onClick={() => setRange(item)}>{parseInt(item, 10)} days</button>)}
      </div>
      <select value={personId} aria-label="Filter insights by person" onChange={e => setPerson(e.target.value)}>
        <option value="">All people</option>
        {unknown && <option value={personId}>Unavailable person</option>}
        {roster.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
      </select>
    </div>
    {scenario === "stale" && <div className="insight-warning" role="status">Showing a saved sample. Refresh to check for updates.
      <button onClick={recover}>Refresh</button></div>}
    <div className="insight-sheet">
      {unknown ? <div className="insight-empty" role="status">This person isn’t in the sample.
        <button onClick={() => { setPerson(""); root.current?.querySelector("select")?.focus(); }}>Show everyone</button></div>
      : !active ? <div className="insight-empty"><h2>No activity recorded</h2>
        <p>{personId ? "Try a different person or range." : "Workdays will appear when the team records sessions, updates or outcomes."}</p>
        {!!personId && <button onClick={() => { setPerson(""); root.current?.querySelector("select")?.focus(); }}>Show everyone</button>}</div>
      : <>
        <div className="insight-totals" aria-live="polite">
          <div><span>Outcomes</span><b>{t.outcomesCompleted}</b>
            <small>{delta === null ? "No prior data" : (delta > 0 ? "+" : "") + delta + " vs previous " + parseInt(range, 10) + " days"}</small></div>
          <div><span>Commitments met</span><b>{ratio(t.plannedCompleted, t.planned)}</b>
            <small>{t.plannedCompleted} of {t.planned} planned</small></div>
          <div><span>People with work</span><b>{active} <em>/ {people.length}</em></b><small>{time(t.observedMinutes)} in sessions</small></div>
          <div><span>EOD submitted</span><b>{t.eodSubmitted}</b><small>{t.eodApproved} approved · {t.eodRejected} returned</small></div>
        </div>
        <div className="insight-nav">
          <div role="group" aria-label="Insight sections">
            {views.map(label => <button key={label} onClick={() => setView(label)} aria-pressed={view === label}>{label}</button>)}
          </div>
          {view === "Activity" && <select aria-label="Activity measure" value={measure} onChange={e => setMeasure(e.target.value as Measure)}>
            {measures.map(label => <option key={label}>{label}</option>)}</select>}
        </div>
        <section className="insight-section" aria-label={view}>
          {view === "Activity" && <>
            <InsightMatrix data={data} key={range + personId} open={open} measure={measure}/>
            <FollowUp data={data} open={open}/>
          </>}
          {view === "Trends" && <Trends key={range + personId} data={data} open={open}/>}
          {view === "People" && <People data={data} open={open}/>}
          {view === "Apps & sites" && <Apps data={data}/>}
        </section>
      </>}
    </div>
    <footer>Sample data · {scenario === "stale" ? "Saved snapshot" : "Updated " + at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" })}</footer>
    {record && <InsightRecord {...record} close={() => setRecord(null)} from={data.from} today={today} sparse={data.sparse}/>}
  </div>;
}

type Content = { data: InsightSample; open: OpenRecord };
function FollowUp({ data, open }: Content) {
  const items = [
    ["Sessions to correct", "corrections", "Review the affected sessions. Unresolved time is excluded."],
    ["Overdue tasks", "overdue", "Check outstanding tasks with the assignees."],
    ["Returned reports", "eodRejected", "Follow up on the requested changes."],
  ] as const;
  return <div className="insight-breakdowns">
    <div><h3>Follow-up</h3>
      {items.map(([label, key, hint]) => {
        const count = data.totals[key];
        return count ? <details key={key}><summary>{label}<b>{count}</b><ChevronDown size={14} aria-hidden/></summary>
          <p>{hint}</p>{data.people.filter(person => person.totals[key]).map(person =>
            <button key={person.id} onClick={() => open(person)}>{person.name} · {person.totals[key]} <ChevronRight size={14} aria-hidden/></button>)}
        </details> : <p className="insight-none" key={key}>{label}<span>None</span></p>;
      })}
    </div>
    <div><h3>Update mix <small>{data.totals.updates} updates</small></h3>
      <Bars items={data.kinds} total={data.totals.updates}/>
    </div>
  </div>;
}

function Bars({ items, total, minutes }: { items: InsightSample["apps"]; total: number; minutes?: boolean }) {
  return <dl className="insight-bars">{items.map(item => <div key={item.label}>
    <dt>{item.label}</dt><dd><span aria-hidden><i style={{ width: (total ? item.value / total * 100 : 0) + "%" }}/></span>
      <b>{minutes ? time(item.value) : item.value}</b><small>{ratio(item.value, total)}</small></dd>
  </div>)}</dl>;
}

function DailyChart({ data }: { data: InsightSample }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(5);
  const [offset, setOffset] = useState(0);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize(entry.contentRect.width >= 640 ? 15 : 5));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  const max = Math.max(0, data.timeSeries.length - size);
  const start = Math.max(0, max - offset);
  const points = data.timeSeries.slice(start, start + size);
  const label = period(points[0].date, points[points.length - 1].date);
  return <div ref={ref}>
    {max > 0 && <div className="insight-page">
      <button aria-disabled={!start} aria-label="Earlier days" onClick={() => setOffset(Math.min(max, offset + size))}><ChevronLeft size={16}/></button>
      <span aria-live="polite">{label}</span>
      <button aria-disabled={start === max} aria-label="Later days" onClick={() => setOffset(Math.max(0, Math.min(max, offset) - size))}><ChevronRight size={16}/></button>
    </div>}
    <StackedTimeBars key={label} ariaLabel={"Session time by day and person, " + label} points={points}/>
  </div>;
}

function Trends({ data, open }: Content) {
  const t = data.totals;
  const ratios = [
    ["Commitments met", t.plannedCompleted, t.planned],
    ["On-time outcomes", t.outcomesCompleted - t.outcomesLate, t.outcomesCompleted],
    ["Approved reports", t.eodApproved, t.eodSubmitted],
  ] as const;
  return <div className="insight-trends">
    <h3>Daily session time <small>{time(t.observedMinutes)} total</small></h3>
    <p>Clocked time excludes pauses. Select a name to highlight their hours.</p>
    <DailyChart data={data}/>
    <details><summary>Daily breakdown <ChevronDown size={16} aria-hidden/></summary>
      {data.series.map((day, i) => <details key={day.date}><summary>{date(day.date)} <b>{time(day.observedMinutes)}</b>
        <ChevronDown size={14} aria-hidden/></summary>
        {data.people.map(person => <button key={person.id} onClick={() => open(person, {
          days: [day.date], start: day.date, end: day.date, key: day.date, label: day.date, kind: "day",
        })}>{person.name} · {time(person.days[i].observedMinutes)} <ChevronRight size={14} aria-hidden/></button>)}
      </details>)}
    </details>
    <h3>Plan reliability</h3>
    {ratios.map(([label, amount, base]) => <div className="insight-ratio" key={label}>{label}<small>{amount} of {base}</small><b>{ratio(amount, base)}</b></div>)}
  </div>;
}

function People({ data, open }: Content) {
  return <div className="insight-people">
    <div className="insight-columns" aria-hidden="true">{["Person", "Outcomes", "Plan met", "Updates", "EOD", "Evidence", "App / site time", "Last activity"].map(label => <span key={label}>{label}</span>)}</div>
    {data.people.map(person => {
      const t = person.totals;
      const last = [...person.days].reverse().find(day => day.updates || day.observedMinutes);
      return <button className="insight-person" key={person.id} onClick={() => open(person)}>
        <span className="insight-name"><Avatar name={person.name} size={32}/><span>{person.name}<small>{person.role}</small></span></span>
        <span><small>Outcomes</small>{t.outcomesCompleted} · {t.outcomesLate} late</span>
        <span><small>Plan met</small>{ratio(t.plannedCompleted, t.planned)}</span>
        <span><small>Updates</small>{t.updates}</span>
        <span><small>EOD</small>{t.eodSubmitted}</span>
        <span><small>Evidence</small>{t.evidenceActivity + t.evidenceOutput}</span>
        <span><small>App / site time</small>{data.sparse ? "—" : time(t.trackedMinutes)}</span>
        <span><small>Last activity</small>{last ? date(last.date) : "—"}</span>
        <ChevronRight size={16} aria-hidden/>
      </button>;
    })}</div>;
}

function Apps({ data }: { data: InsightSample }) {
  const t = data.totals;
  return <div className="insight-breakdowns">
    <div><h3>App and site time</h3>
      {data.sparse ? <p>Tracking data is unavailable for this sample.</p> : <>
        <p>{time(t.trackedMinutes)} recorded by Worktivity</p><Bars items={data.apps} minutes total={t.trackedMinutes}/>
      </>}
    </div>
    <div><h3>Evidence</h3><p>Evidence counts records. Activity doesn’t establish completion.</p>
      <div className="insight-ratio">Output records<b>{t.evidenceOutput}</b></div>
      <div className="insight-ratio">Activity records<b>{t.evidenceActivity}</b></div>
      <p>App and site time is separate from clocked sessions.</p></div>
  </div>;
}
