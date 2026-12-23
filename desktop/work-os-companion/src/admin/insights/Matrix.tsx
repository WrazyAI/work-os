import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatDay } from "../docketDates";
import type { AdminInsights } from "../types";
import {
  MEASURES, factsFor, formatMeasure, matrixBuckets, measureValue, percent, periodLabel, plural, shade,
  type Bucket, type Facts, type MeasureId, type Member, hours,
} from "./model";
import { Face, stepIndex, useWidth } from "./parts";
import type { OpenRecord } from "./Signal";
import type { GridPlace } from "./view";

/** Rows drawn before a long team asks to see everyone. */
const FIRST_ROWS = 25;

export const factLines = (facts: Facts): Array<[string, string]> => [
  ["Session time", facts.observedMinutes ? hours(facts.observedMinutes) : "No session"],
  ["Tasks completed", String(facts.outcomesCompleted)],
  ["Check-ins", String(facts.updates)],
  ["Reports submitted", String(facts.eodSubmitted)],
  ["Evidence", String(facts.evidenceOutput + facts.evidenceActivity)],
];

interface Tip { name: string; period: string; facts: Facts | null; at: DOMRect }
type ShowTip = (tip: Tip | null) => void;

/** The readout owns its own state, so pointing across the grid renders one
 * small panel and never the grid. */
function Readout({ register }: { register: (show: ShowTip) => void }) {
  const [tip, setTip] = useState<Tip | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => register(setTip), [register]);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!tip || !node) return;
    const { at } = tip;
    const { offsetWidth: width, offsetHeight: height } = node;
    const right = at.right + 10 + width < window.innerWidth;
    const side = right || at.left - 10 - width > 0;
    const left = right ? at.right + 10 : side ? at.left - 10 - width : at.left + (at.width - width) / 2;
    const top = side ? at.top - 8 : at.top > height + 18 ? at.top - height - 10 : at.bottom + 10;
    node.style.left = `${Math.max(8, Math.min(window.innerWidth - width - 8, left))}px`;
    node.style.top = `${Math.max(8, Math.min(window.innerHeight - height - 8, top))}px`;
  }, [tip]);
  useEffect(() => {
    if (!tip) return;
    const hide = () => setTip(null);
    const onKey = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape") hide(); };
    window.addEventListener("scroll", hide, true);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("scroll", hide, true); window.removeEventListener("keydown", onKey); };
  }, [tip]);
  if (!tip) return null;
  return createPortal(<div className="dk-pop sg-tip" ref={ref} style={{ top: 0 }} aria-hidden="true">
    <b>{tip.name}</b><small>{tip.period}</small>
    {tip.facts ? <dl>{factLines(tip.facts).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> : <p>No daily record for this person.</p>}
  </div>, document.body);
}

interface RowProps {
  member: Member;
  row: number;
  cells: ReadonlyArray<Facts | null>;
  buckets: readonly Bucket[];
  start: number;
  end: number;
  measure: MeasureId;
  max: number;
  /** The column in the tab order, when it is on this row. */
  cursor: number | null;
  onCursor: (row: number, column: number) => void;
  onMove: (event: KeyboardEvent, row: number, column: number) => void;
  showTip: ShowTip;
  openRecord: OpenRecord;
}

const Row = memo(function Row({ member, row, cells, buckets, start, end, measure, max, cursor, onCursor, onMove, showTip, openRecord }: RowProps) {
  const total = cells.reduce((sum, facts) => sum + (facts ? measureValue(facts, measure) : 0), 0);
  const { outcomesCompleted, planned, plannedCompleted } = member.row;
  const rate = percent(plannedCompleted, planned);
  // Weekend records are in the person's total and in no column.
  const whole = measure === "tasks" ? outcomesCompleted : measure === "checkins" ? member.row.updates
    : measure === "evidence" ? member.row.evidenceActivity + member.row.evidenceOutput : total;
  const weekend = member.days ? Math.max(0, whole - total) : 0;
  return <li className="sg-row">
    <button type="button" className="sg-name" data-return={`matrix:${member.id}`} onClick={() => openRecord(member.id, null, `matrix:${member.id}`)}>
      <Face member={member} />
      <span><b>{member.name}</b><small>{plural(outcomesCompleted, "task")} · {rate === null ? "no plan" : `${rate}% of plan`}</small></span>
    </button>
    {buckets.slice(start, end).map((bucket, index) => {
      const column = start + index;
      const facts = cells[column] ?? null;
      const value = facts ? measureValue(facts, measure) : null;
      const period = periodLabel(bucket.start, bucket.end);
      const key = `matrix:${member.id}:${bucket.key}`;
      const show = (node: HTMLElement) => showTip({ name: member.name, period, facts, at: node.getBoundingClientRect() });
      return <button
        key={bucket.key}
        type="button"
        className="sg-cell"
        data-level={value === null ? "missing" : shade(value, max)}
        data-column={column}
        data-return={key}
        tabIndex={cursor === column ? 0 : -1}
        aria-label={`${member.name}, ${period}. ${facts ? factLines(facts).map(([label, text]) => `${label}: ${text}`).join(". ") : "No daily record"}`}
        onPointerEnter={(event) => { if (event.pointerType === "mouse") show(event.currentTarget); }}
        onPointerLeave={() => showTip(null)}
        onFocus={(event) => { onCursor(row, column); if (event.currentTarget.matches(":focus-visible")) show(event.currentTarget); }}
        onBlur={() => showTip(null)}
        onKeyDown={(event) => onMove(event, row, column)}
        onClick={() => { showTip(null); openRecord(member.id, bucket.key, key); }}
      >{value === null ? "" : value ? formatMeasure(measure, value) : "–"}</button>;
    })}
    <span className="sg-total"><span className="sr-only">Total for {member.name}: </span><b>{member.days ? formatMeasure(measure, total) : "—"}</b>{weekend ? <small>+{weekend} weekend</small> : null}</span>
  </li>;
});

/** Team activity: people down, days or weeks across. */
export function Matrix({ data, team, measure, onMeasure, place, openRecord }: {
  data: AdminInsights;
  team: readonly Member[];
  measure: MeasureId;
  onMeasure: (measure: MeasureId) => void;
  /** Written as the reader moves, and read once when the grid returns. */
  place: GridPlace;
  openRecord: OpenRecord;
}) {
  const [root, width] = useWidth<HTMLDivElement>();
  const [everyone, setEveryone] = useState(place.everyone);
  const [back, setBack] = useState(place.back);
  const [cursor, setCursor] = useState(place.cursor);
  useEffect(() => { Object.assign(place, { everyone, back, cursor }); }, [place, everyone, back, cursor]);
  const focusNext = useRef(false);
  const tipRef = useRef<ShowTip>(() => undefined);
  const registerTip = useCallback((show: ShowTip) => { tipRef.current = show; }, []);
  const showTip = useCallback<ShowTip>((tip) => tipRef.current(tip), []);

  const buckets = useMemo(() => matrixBuckets(data.series, data.range), [data.series, data.range]);
  const table = useMemo(() => team.map((member) => ({ member, cells: buckets.map((bucket) => factsFor(member, bucket.days)) })), [team, buckets]);
  const max = useMemo(() => Math.max(0, ...table.flatMap(({ cells }) => cells.map((facts) => facts ? measureValue(facts, measure) : 0))), [table, measure]);

  const narrow = width > 0 && width < 720;
  // Wide enough for "33h 11m" in a week and "7h 46m" in a day.
  const cell = measure === "time" ? data.range === "7d" ? narrow ? 58 : 68 : 68 : 50;
  const room = narrow ? width : width - 292;
  const count = Math.min(buckets.length, Math.max(3, room > 0 ? Math.floor(room / cell) : 5));
  const maxBack = buckets.length - count;
  const offset = Math.min(back, maxBack);
  const end = buckets.length - offset;
  const start = end - count;
  const rows = everyone ? table : table.slice(0, FIRST_ROWS);
  const column = Math.max(start, Math.min(end - 1, cursor[1]));
  const line = Math.min(cursor[0], rows.length - 1);

  const onCursor = useCallback((row: number, next: number) => setCursor((current) => current[0] === row && current[1] === next ? current : [row, next]), []);
  const edges = useRef({ start, end, rows: rows.length, buckets: buckets.length });
  edges.current = { start, end, rows: rows.length, buckets: buckets.length };
  const onMove = useCallback((event: KeyboardEvent, row: number, from: number) => {
    const { start: first, end: last, rows: height, buckets: length } = edges.current;
    const down = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    const across = down ? from : stepIndex(event, from, length);
    if (across === null) return;
    if (down) event.preventDefault();
    const nextRow = Math.max(0, Math.min(height - 1, row + down));
    if (across < first) setBack(length - (across + (last - first)));
    else if (across >= last) setBack(length - across - 1);
    focusNext.current = true;
    setCursor([nextRow, across]);
  }, []);
  useLayoutEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    root.current?.querySelector<HTMLElement>('.sg-cell[tabindex="0"]')?.focus();
  }, [cursor, root]);

  const note = MEASURES.find((entry) => entry.id === measure)!;
  return <section className="sg-panel sg-matrix" aria-labelledby="sg-matrix-title">
    <header>
      <h2 id="sg-matrix-title">{team.length === 1 ? "Activity" : "Team activity"}</h2>
      <div className="sg-tabs" role="group" aria-label="Team activity measure">
        {MEASURES.map(({ id, label }) => <button key={id} type="button" aria-pressed={id === measure} onClick={() => onMeasure(id)}>{label}</button>)}
      </div>
    </header>
    {buckets.length ? <>
      <div className="sg-grid" ref={root} data-narrow={narrow || undefined} style={{ "--columns": count } as CSSProperties}>
        {maxBack > 0 ? <div className="sg-paging">
          <button type="button" aria-label="Earlier dates" disabled={start === 0} onClick={() => setBack(Math.min(maxBack, offset + count))}><ChevronLeft size={16} aria-hidden /></button>
          <span aria-live="polite">{periodLabel(buckets[start]!.start, buckets[end - 1]!.end)}</span>
          <button type="button" aria-label="Later dates" disabled={offset === 0} onClick={() => setBack(Math.max(0, offset - count))}><ChevronRight size={16} aria-hidden /></button>
        </div> : null}
        <div className="sg-columns" aria-hidden="true">
          <span>Person</span>
          {buckets.slice(start, end).map((bucket) => <span key={bucket.key}><small>{bucket.kind === "day" ? formatDay(bucket.start, { weekday: "short" }) : "Week of"}</small><b>{formatDay(bucket.start)}</b></span>)}
          <span>Total</span>
        </div>
        <ul>{rows.map(({ member, cells }, index) => <Row key={member.id} member={member} row={index} cells={cells} buckets={buckets} start={start} end={end}
          measure={measure} max={max} cursor={index === line ? column : null} onCursor={onCursor} onMove={onMove} showTip={showTip} openRecord={openRecord} />)}</ul>
      </div>
      {rows.length < table.length ? <button type="button" className="sg-more" onClick={() => setEveryone(true)}>Show all {table.length} people</button> : null}
      <footer>
        <span className="sg-key" aria-hidden="true">– None<span>{[1, 2, 3, 4, 5].map((level) => <i key={level} data-level={level} />)}</span>{formatMeasure(measure, max)}</span>
        <span>{note.note} Workdays only.</span>
      </footer>
    </> : <p className="sg-quiet">The daily breakdown isn’t available for this period.</p>}
    <Readout register={registerTip} />
  </section>;
}
