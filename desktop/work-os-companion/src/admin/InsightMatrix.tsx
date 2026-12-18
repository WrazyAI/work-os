import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatMinutes as time } from "./data";
import { formatWorkOsFullDate as date } from "../dateFormat";
import { Avatar } from "./ui";
import { matrixBuckets } from "./InsightsControlRoom";
import { ratio, sum, type InsightSample, type SamplePerson } from "./insightSamples";

export type Bucket = ReturnType<typeof matrixBuckets>[number];
export type OpenRecord = (person: SamplePerson, bucket?: Bucket) => void;
type Totals = ReturnType<typeof sum>;
export const measures = ["Session time", "Tasks completed", "Updates", "Evidence"] as const;
export type Measure = typeof measures[number];
const value = (facts: Totals, measure: Measure) => {
  if (measure === "Session time") return facts.observedMinutes;
  if (measure === "Tasks completed") return facts.outcomesCompleted;
  if (measure === "Updates") return facts.updates;
  return facts.evidenceActivity + facts.evidenceOutput;
};

export const short = (day: string) => new Date(day).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const period = (from: string, to: string) => from === to ? date(from) : date(from) + " – " + date(to);
export function factLines(facts: Totals) {
  return [
    ["Session time", time(facts.observedMinutes)], ["Tasks completed", facts.outcomesCompleted],
    ["Updates", facts.updates], ["Reports submitted", facts.eodSubmitted],
    ["Other evidence", facts.evidenceOutput], ["Worktivity evidence", facts.evidenceActivity],
  ] as const;
}

type Tip = { name: string; label: string; facts: Totals; rect: DOMRect };

function Readout({ tip }: { tip: Tip }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = ref.current!;
    const { rect } = tip;
    const { offsetHeight: height, offsetWidth: width } = node;
    const left = rect.left > width + 18 ? rect.left - width - 8 :
      rect.right + width + 18 < innerWidth ? rect.right + 8 :
      Math.max(8, Math.min(innerWidth - width - 8, rect.left + (rect.width - width) / 2));
    const side = left > rect.right || left + width < rect.left;
    const top = side ? rect.top : rect.top >= height + 16 ? rect.top - height - 8 : rect.bottom + 8;
    node.style.left = left + "px";
    node.style.top = Math.max(8, Math.min(innerHeight - height - 8, top)) + "px";
  }, [tip]);
  return createPortal(<div className="insight-tip" ref={ref} aria-hidden="true">
    <b>{tip.name}</b><small>{tip.label}</small>
    {factLines(tip.facts).map(([label, number]) => <div key={label}>{label}<b>{number}</b></div>)}
  </div>, document.body);
}

export function InsightMatrix({ data, measure, open }: { data: InsightSample; measure: Measure; open: OpenRecord }) {
  const root = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [offset, setOffset] = useState(0);
  const [tip, setTip] = useState<Tip | null>(null);
  const [cursor, setCursor] = useState([0, 0]);
  const pendingFocus = useRef(false);
  const buckets = matrixBuckets(data.series, data.range);
  const capacity = width < 735 ? Math.max(5, Math.floor(width / 59)) : Math.floor((width - 300) / 65);
  const count = Math.min(buckets.length, capacity);
  const maxOffset = buckets.length - count;
  const start = Math.max(0, maxOffset - offset);
  const visible = buckets.slice(start, start + count);
  const rows = data.people.map(person => ({
    person, cells: buckets.map(bucket => sum(person.days.filter(day => bucket.days.includes(day.date)))),
  }));
  const max = Math.max(0, ...rows.flatMap(row => row.cells.map(cell => value(cell, measure))));
  const format = (n: number) => measure === "Session time" ? time(n) : String(n);
  const first = visible[0];
  const last = visible[visible.length - 1];
  const activeCol = Math.min(start + count - 1, Math.max(start, cursor[1]));

  useLayoutEffect(() => {
    const node = root.current!;
    const resize = () => { setWidth(node.clientWidth); setTip(null); };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (!tip) return;
    const dismiss = () => setTip(null);
    const escape = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") dismiss(); };
    window.addEventListener("keydown", escape);
    window.addEventListener("scroll", dismiss, true);
    return () => {
      window.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", dismiss, true);
    };
  }, [tip]);
  useLayoutEffect(() => {
    if (!pendingFocus.current) return;
    pendingFocus.current = false;
    root.current?.querySelector<HTMLButtonElement>('.insight-cell[tabindex="0"]')?.focus();
  }, [cursor]);

  function move(e: KeyboardEvent, row: number, col: number) {
    if (e.key === "ArrowLeft") col--;
    else if (e.key === "ArrowRight") col++;
    else if (e.key === "ArrowUp") row--;
    else if (e.key === "ArrowDown") row++;
    else if (e.key === "Home") col = 0;
    else if (e.key === "End") col = buckets.length - 1;
    else return;
    e.preventDefault();
    if (!rows[row] || !buckets[col]) return;
    if (col < start) setOffset(maxOffset - col);
    if (col >= start + count) setOffset(buckets.length - col - 1);
    pendingFocus.current = true;
    setCursor([row, col]);
  }

  return <div className="insight-matrix" ref={root} style={{ "--cols": count } as CSSProperties}>
    {maxOffset > 0 && <div className="insight-page">
      <button aria-label="Earlier dates" aria-disabled={!start} onClick={() => setOffset(Math.min(maxOffset, offset + count))}><ChevronLeft size={16}/></button>
      <span aria-live="polite">{period(first.start, last.end)}</span>
      <button aria-label="Later dates" aria-disabled={start === maxOffset} onClick={() => setOffset(Math.max(0, Math.min(maxOffset, offset) - count))}><ChevronRight size={16}/></button>
    </div>}
    <div className="insight-matrix-head"><span>Person</span>
      {visible.map(bucket => <span key={bucket.key}>{bucket.kind === "week" ? "From" : new Date(bucket.start).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })}
        <b>{short(bucket.start)}</b></span>)}<span>Range total</span>
    </div>
    {rows.map(({ person, cells }, r) => <div className="insight-matrix-row" key={person.id}>
      <button className="insight-name" onClick={() => open(person)}>
        <Avatar name={person.name} size={32}/><span>{person.name}
          <small>{person.totals.outcomesCompleted} {person.totals.outcomesCompleted === 1 ? "task completed" : "tasks completed"} · {person.totals.planned ? ratio(person.totals.plannedCompleted, person.totals.planned) + " of plan" : "No plan"}</small>
        </span>
      </button>
      {visible.map((bucket, i) => {
        const col = start + i;
        const facts = cells[col];
        const number = value(facts, measure);
        const label = period(bucket.start, bucket.end);
        const show = (node: HTMLElement) => setTip({ name: person.name, label, facts, rect: node.getBoundingClientRect() });
        return <button className="insight-cell" key={bucket.key} tabIndex={r === cursor[0] && col === activeCol ? 0 : -1}
          aria-label={[person.name, label, ...factLines(facts).map(pair => pair.join(" "))].join(", ")}
          data-level={number && max ? Math.ceil(number * 5 / max) : 0}
          onPointerEnter={e => { if (e.pointerType === "mouse") show(e.currentTarget); }}
          onPointerLeave={() => setTip(null)} onBlur={() => setTip(null)}
          onFocus={e => { setCursor([r, col]); if (e.currentTarget.matches(":focus-visible")) show(e.currentTarget); }}
          onKeyDown={e => move(e, r, col)}
          onClick={() => { setTip(null); open(person, bucket); }}>
          {number ? format(number) : "—"}
        </button>;
      })}
      <strong><span className="sr-only">Range total </span>{format(value(person.totals, measure))}</strong>
    </div>)}
    <div className="insight-key"><span>— Zero</span><span aria-hidden="true">{[1,2,3,4,5].map(n => <i key={n} data-level={n}/>)}</span>
      <span>{format(max)} max</span><span>{measure === "Session time" ? "Clocked time excludes pauses." : measure === "Evidence" ? "Evidence entries from all sources." : measure === "Updates" ? "Recorded check-ins." : "Completed tasks."}</span></div>
    {tip && <Readout tip={tip}/>}
  </div>;
}
