import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { formatWorkOsFullDate as date } from "../dateFormat";
import { Avatar } from "./ui";
import { period } from "./InsightMatrix";
import { dayEntries, formatMetric, sources, type Metric, type SourceScope } from "./insightSources";
import { sum } from "./insightSamples";

const pageSize = 15;
const groups: Metric[][] = [
  ["updates", "substantiveUpdates"],
  ["outcomesCompleted", "outcomesLate"],
  ["eodSubmitted", "eodApproved", "eodRejected"],
  ["evidenceActivity", "evidenceOutput"],
];

export function InsightSourcesPage({ scope, back }: { scope: SourceScope; back: () => void }) {
  const { person, days, from, to } = scope;
  const [metric, setMetric] = useState(scope.metric);
  const [page, setPage] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        back();
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [back]);

  const totals = sum(days);
  const tabs = groups.find(keys => keys.includes(scope.metric));
  const rows = useMemo(() => days.flatMap(day =>
    dayEntries(day, metric).map(entry => ({ ...entry, date: day.date }))), [days, metric]);
  const start = page * pageSize;
  const minutes = metric === "observedMinutes" || metric === "trackedMinutes";
  return <div className="insight-preview insight-source">
    <button className="insight-back" onClick={back}><ArrowLeft size={15} aria-hidden/>Back to Insights</button>
    <div className="insight-sheet">
      <header>
        <Avatar size={36} name={person.name} personId={person.id}/>
        <div><h2 ref={title} tabIndex={-1}>{person.name}</h2><small>{period(from, to)} · Sample records</small></div>
      </header>
      {tabs && <div className="insight-nav"><div role="group" aria-label="Record type">
        {tabs.map(key => <button key={key} aria-pressed={metric === key}
          onClick={() => { setMetric(key); setPage(0); }}>{sources[key][0]}</button>)}
      </div></div>}
      <section className="insight-section">
        <h3 aria-live="polite">{sources[metric][0]} <small>{formatMetric(metric, totals[metric])} total</small></h3>
        {(metric === "updates" || metric === "substantiveUpdates") &&
          <p>Employees submit check-ins separately from activity recaps. A check-in counts as substantive when it confirms a plan or leads to an applied task change.</p>}
        {rows.length > pageSize && <div className="insight-page">
          <button aria-label="Previous records" aria-disabled={!page} onClick={() => setPage(Math.max(0, page - 1))}><ChevronLeft size={16}/></button>
          <span aria-live="polite">{start + 1}–{Math.min(start + pageSize, rows.length)} of {rows.length}</span>
          <button aria-label="Next records" aria-disabled={start + pageSize >= rows.length}
            onClick={() => { if (start + pageSize < rows.length) setPage(page + 1); }}><ChevronRight size={16}/></button>
        </div>}
        {rows.length === 0 ? <p role="status">No matching records in this period.</p> :
          <ul>{rows.slice(start, start + pageSize).map((row, i) =>
            <li key={start + i}><time dateTime={row.date}>{date(row.date)}</time>
              <div><b>{row.title}</b><small>{row.detail}</small></div>
              {minutes && <b>{formatMetric(metric, row.value)}</b>}
            </li>)}</ul>}
      </section>
    </div>
  </div>;
}
