import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronDown } from "lucide-react";
import { formatWorkOsFullDate as date } from "../dateFormat";
import { StackedTimeBars } from "./charts";
import { formatMinutes as time, todayIso } from "./data";
import { AdminRowsSkeleton, Avatar } from "./ui";
import type { AdminInsightRange } from "./types";
import { InsightMatrix, measures, period, type Measure, type OpenRecord, type Bucket } from "./InsightMatrix";
import { InsightRecord } from "./InsightRecord";
import { appBreakdown, insightSample, ratio, type InsightSample, type SamplePerson } from "./insightSamples";
import { InsightSourcesPage } from "./InsightSourcesPage";
import type { SourceScope } from "./insightSources";
import "./insights-preview.css";
import { initialPrint, EditionSwitch, Signal, Stats, InkFace } from "./InsightPrints";

const ranges: AdminInsightRange[] = ["7d", "30d", "90d"];
const views = ["Activity", "Trends", "People", "Apps & sites"];
type Props = {
  source: SourceScope | null; setSource: (source: SourceScope | null) => void;
  snapshot: { scenario: string | null; at: Date }; retry: () => void;
  initialPerson: string | null; initialRange: string | null; initialView: string | null;
};

export function InsightsPreview({ source, setSource, snapshot, retry, initialRange, initialPerson, initialView }: Props) {
  const [edition,setEdition] = useState(initialPrint);
  const back = useCallback(() => setSource(null), [setSource]);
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
  return <>
    <div hidden={!!source} ref={root} data-print={edition} className={edition?"insight-preview in-print":"insight-preview"} onClickCapture={e => { pointer.current = e.detail > 0; }}>
    <div className="insight-tools">
      {edition && <EditionSwitch edition={edition} change={setEdition}/>}
      {!edition && <b>{period(data.from, today)}</b>}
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
        <p>{personId ? "Try a different person or range." : "Workdays will appear when the team records sessions, check-ins or completed tasks."}</p>
        {!!personId && <button onClick={() => { setPerson(""); root.current?.querySelector("select")?.focus(); }}>Show everyone</button>}</div>
      : <>
        {!edition && <div className="insight-totals" aria-live="polite">
          <div><span>Tasks completed</span><b>{t.outcomesCompleted}</b>
            <small>{delta === null ? "No prior data" : (delta > 0 ? "+" : "") + delta + " vs previous " + parseInt(range, 10) + " days"}</small></div>
          <div><span>Planned items completed</span><b>{ratio(t.plannedCompleted, t.planned)}</b>
            <small>{t.plannedCompleted} of {t.planned} planned</small></div>
          <div><span>Active employees</span><b>{active} <em>/ {people.length}</em></b><small>{time(t.observedMinutes)} in sessions</small></div>
          <div><span>Reports submitted</span><b>{t.eodSubmitted}</b><small>{t.eodApproved} approved · {t.eodRejected} returned</small></div>
        </div>}
        <div className="insight-nav">
          <div role="group" aria-label="Insight sections">
            {views.map(label => <button key={label} onClick={() => setView(label)} aria-pressed={view === label}>{label}</button>)}
          </div>
          {edition && <b>{period(data.from,today)}</b>}
          {!edition && view === "Activity" && <select aria-label="Activity measure" value={measure} onChange={e => setMeasure(e.target.value as Measure)}>
            {measures.map(label => <option key={label}>{label}</option>)}</select>}
        </div>
        <section className="insight-section" aria-label={view}>
          {view === "Activity" && <>
            {edition && edition!=="Mosaic" && <Signal data={data} key={edition+personId} open={open} prism={edition==="Prism"}/>}
            {edition==="Mosaic" && <Stats data={data}/>}
            {edition && <div className="in-matrix-head"><h2>Team activity</h2><div role="group" aria-label="Activity measure">
              {measures.map(m=><button key={m} aria-pressed={measure===m} onClick={()=>setMeasure(m)}>{m}</button>)}
            </div></div>}
            <InsightMatrix data={data} key={range + personId} open={open} measure={measure} printed={!!edition}/>
            <FollowUp data={data} open={open}/>
          </>}
          {view === "Trends" && <Trends key={range + personId} data={data} open={open}/>}
          {view === "People" && <People data={data} open={open} printed={!!edition}/>}
          {view === "Apps & sites" && <Apps key={personId} data={data} printed={!!edition}/>}
        </section>
      </>}
    </div>
    <footer>Sample data · {scenario === "stale" ? "Saved snapshot" : "Updated " + at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" })}</footer>
    {record && <InsightRecord {...record} suspended={!!source} inspect={setSource} close={() => setRecord(null)} from={data.from} today={today} sparse={data.sparse}/>}
  </div>
  {source && <InsightSourcesPage scope={source} back={back}/>}
  </>;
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
    <div><h3>Check-in types <small>{data.totals.updates} check-ins</small></h3>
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
    ["Planned items completed", t.plannedCompleted, t.planned],
    ["Tasks completed on time", t.outcomesCompleted - t.outcomesLate, t.outcomesCompleted],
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

function People({ data, open, printed }: Content & {printed:boolean}) {
  return <div className="insight-people">
    <div className="insight-columns" aria-hidden="true">{["Person", "Tasks completed", "Plan completed", "Check-ins", "EOD", "Evidence", "App / site time", "Last activity"].map(label => <span key={label}>{label}</span>)}</div>
    {data.people.map(person => {
      const t = person.totals;
      const last = [...person.days].reverse().find(day => day.updates || day.observedMinutes);
      return <button className="insight-person" key={person.id} onClick={() => open(person)}>
        <span className="insight-name">{printed?<InkFace person={person}/>:<Avatar name={person.name} size={32}/>}<span>{person.name}<small>{person.role}</small></span></span>
        <span><small>Tasks completed</small>{t.outcomesCompleted} · {t.outcomesLate} late</span>
        <span><small>Plan completed</small>{ratio(t.plannedCompleted, t.planned)}</span>
        <span><small>Check-ins</small>{t.updates}</span>
        <span><small>EOD</small>{t.eodSubmitted}</span>
        <span><small>Evidence</small>{t.evidenceActivity + t.evidenceOutput}</span>
        <span><small>App / site time</small>{data.sparse ? "—" : time(t.trackedMinutes)}</span>
        <span><small>Last activity</small>{last ? date(last.date) : "—"}</span>
        <ChevronRight size={16} aria-hidden/>
      </button>;
    })}</div>;
}

function Apps({ data, printed }: { data: InsightSample;printed:boolean }) {
  const [team, setTeam] = useState(false);
  const single = data.people.length === 1;
  return <div className="insight-usage">
    <div className="insight-usage-head">
      <h3>App and site time</h3>
      {!single && <div className="insight-switch" role="group" aria-label="App and site view">
        <button aria-pressed={!team} onClick={() => setTeam(false)}>Employees</button>
        <button aria-pressed={team} onClick={() => setTeam(true)}>Team summary</button>
      </div>}
    </div>
    <p>{data.sparse ? "Tracking data is unavailable for this sample." :
      "Worktivity records app and site use separately from clocked sessions."}</p>
    {team ? <UsageBreakdown apps={data.apps} totals={data.totals} sparse={data.sparse}/> :
      data.people.map(person => {
        const apps = appBreakdown(person.days);
        const top = apps.slice(0, 2).map(item => item.label).join(" · ");
        return <details key={person.id} open={single}>
          <summary>
            {printed?<InkFace person={person}/>:<Avatar name={person.name} size={32}/>}
            <span>{person.name}<small>{data.sparse ? "Tracking unavailable" : top || "No usage recorded"}</small></span>
            <b>{data.sparse ? "—" : time(person.totals.trackedMinutes)}</b>
            <ChevronDown size={16} aria-hidden/>
          </summary>
          <UsageBreakdown apps={apps} totals={person.totals} sparse={data.sparse}/>
        </details>;
      })}
  </div>;
}

function UsageBreakdown({ apps, totals, sparse }: Pick<InsightSample, "apps" | "totals" | "sparse">) {
  return <div className="insight-breakdowns">
    <div><h3>{sparse ? "Tracking unavailable" : time(totals.trackedMinutes) + " recorded"}</h3>
      {apps.length ? <Bars items={apps} minutes total={totals.trackedMinutes}/> :
        <p>{sparse ? "No tracking data was supplied." : "No app or site time in this period."}</p>}
    </div>
    <div><h3>Evidence by source</h3>
      <div className="insight-ratio">Other sources<b>{totals.evidenceOutput}</b></div>
      <div className="insight-ratio">Worktivity<b>{totals.evidenceActivity}</b></div>
      <p>Each entry counts once, regardless of how many tasks it covers.</p></div>
  </div>;
}
