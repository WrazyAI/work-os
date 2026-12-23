import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Clock3, Files, MessagesSquare, Target, Users } from "lucide-react";
import { todayIso } from "../data";
import type { AdminInsights } from "../types";
import { Bars, type Bar } from "./Bars";
import {
  METRICS, barText, bucketTick, bucketTitle, buildChart, comparison, describeMetric, earlierValue, formatMetric, metricOf, percent, periodLabel, sessionMinutes,
  type Bucket, type Interval, type Member, type MetricId, hours, whole,
} from "./model";
import { Face, SourceLink, stepIndex, swatch } from "./parts";
import type { SourceKind } from "./records";

const ICONS = { tasks: Check, time: Clock3, checkins: MessagesSquare, reports: Files } as const;

/** What a click opens: one person, on one interval or the whole period. */
export type OpenRecord = (personId: string, interval: string | null, from: string) => void;
export type OpenSource = (kind: SourceKind, personId: string, days: { from: string; to: string }, from: string) => void;

export function MetricTabs({ value, onChange }: { value: MetricId; onChange: (metric: MetricId) => void }) {
  return <div className="sg-metrics" role="group" aria-label="Measure" onKeyDown={(event) => {
    const next = stepIndex(event, METRICS.findIndex((metric) => metric.id === value), METRICS.length);
    if (next === null) return;
    onChange(METRICS[next]!.id);
    event.currentTarget.querySelectorAll("button")[next]?.focus();
  }}>
    {METRICS.map(({ id, tab }) => {
      const Icon = ICONS[id];
      return <button key={id} type="button" aria-pressed={id === value} tabIndex={id === value ? 0 : -1} onClick={() => onChange(id)}><Icon size={16} aria-hidden />{tab}</button>;
    })}
  </div>;
}

/** Bars for one metric, in the shape the chart draws. */
export function barsFor(intervals: readonly Interval[], team: readonly Member[], metric: MetricId, today: string): Bar[] {
  const order = [...team].sort((a, b) => a.tint - b.tint);
  return intervals.map(({ bucket, total, parts, unlisted }) => ({
    key: bucket.key,
    tick: bucketTick(bucket),
    label: `${periodLabel(bucket.start, bucket.end)}: ${describeMetric(metric, total)}${bucket.days.includes(today) ? ", today so far" : ""}`,
    total,
    text: barText(metric, total),
    parts: order.flatMap((member) => { const value = parts.get(member.id); return value ? [{ id: member.id, tint: member.tint, value }] : []; }),
    unlisted,
  }));
}

export function Signal({ data, team, solo, metric, interval, onMetric, onInterval, earlier, onRetryEarlier, openRecord, openSource }: {
  data: AdminInsights;
  team: readonly Member[];
  /** The one person the page is filtered to. */
  solo: Member | null;
  metric: MetricId;
  interval: string | null;
  onMetric: (metric: MetricId) => void;
  onInterval: (key: string) => void;
  earlier: { data?: AdminInsights | undefined; failed: boolean };
  onRetryEarlier: () => void;
  openRecord: OpenRecord;
  openSource: OpenSource;
}) {
  const today = todayIso();
  const chart = useMemo(() => buildChart(data, team, metric), [data, team, metric]);
  const bars = useMemo(() => barsFor(chart.intervals, team, metric, today), [chart, team, metric, today]);
  const position = chart.intervals.findIndex(({ bucket }) => bucket.key === interval);
  const at = position < 0 ? chart.intervals.length - 1 : position;
  const current = chart.intervals[at];
  const root = useRef<HTMLDivElement | null>(null);
  const [pin, setPinned] = useState<string | null>(null);
  // A pin only holds while its person is one of several in the chart.
  const pinned = !solo && team.some((member) => member.id === pin) ? pin : null;

  /* Pointing at a name dims every other segment. It touches the segments
   * directly, so tracing a finger down a long team never renders the page. */
  const highlight = useCallback((id: string | null) => {
    root.current?.querySelectorAll<HTMLElement>(".sg-part").forEach((part) => {
      if (id) part.dataset.dim = String(part.dataset.person !== id);
      else delete part.dataset.dim;
    });
  }, []);
  useLayoutEffect(() => highlight(pinned));

  const text = chart.total === null ? "—" : formatMetric(metric, chart.total);
  const past = earlierValue(data, metric, earlier);
  const compare = chart.total === null ? "Not available for this period" : comparison(metric, chart.total, past, data.range);
  const long = text.length > 4;
  return <div className="sg-spread" ref={root}>
    <section className="sg-signal" aria-label={metricOf(metric).title}>
      <MetricTabs value={metric} onChange={onMetric} />
      <div className="sg-headline" data-long={long || undefined}>
        <div aria-live="polite">
          <strong key={metric}>{text}</strong>
          <h2>{metricOf(metric).title}</h2>
          <p>{compare}{past.state === "failed" ? <button type="button" className="sg-link" onClick={onRetryEarlier}>Try again</button> : null}</p>
          {chart.weekend ? <p className="sg-aside">{chart.weekend} dated on a weekend, not in the bars</p> : null}
        </div>
        <Dish />
      </div>
      {current ? <>
        <Bars bars={bars} selected={current.bucket.key} onSelect={onInterval} label={`${metricOf(metric).title} by ${current.bucket.kind}`} minWidth={data.range === "7d" ? 56 : 64} />
        <div className="sg-walk">
          <div aria-live="polite">
            <b>{periodLabel(current.bucket.start, current.bucket.end)}</b>
            <small>{describeMetric(metric, current.total)}{current.bucket.days.includes(today) ? " so far" : ""}</small>
          </div>
          <button type="button" aria-label={`Previous ${current.bucket.kind}`} disabled={at === 0} onClick={() => onInterval(chart.intervals[at - 1]!.bucket.key)}><ChevronLeft size={17} aria-hidden /></button>
          <button type="button" aria-label={`Next ${current.bucket.kind}`} disabled={at === chart.intervals.length - 1} onClick={() => onInterval(chart.intervals[at + 1]!.bucket.key)}><ChevronRight size={17} aria-hidden /></button>
        </div>
      </> : <p className="sg-nochart">The daily breakdown isn’t available for this period.</p>}
    </section>
    {current ? solo
      ? <Portrait member={solo} bucket={current.bucket} openRecord={openRecord} openSource={openSource} />
      : <Breakdown team={team} metric={metric} current={current} pinned={pinned} onPin={setPinned} highlight={highlight} openRecord={openRecord} />
      : null}
  </div>;
}

function Breakdown({ team, metric, current, pinned, onPin, highlight, openRecord }: {
  team: readonly Member[];
  metric: MetricId;
  current: Interval;
  pinned: string | null;
  onPin: (id: string | null) => void;
  highlight: (id: string | null) => void;
  openRecord: OpenRecord;
}) {
  const { bucket, parts, unlisted } = current;
  // Largest first, so the answer is at the top of a long team.
  const rows = [...team].sort((a, b) => (parts.get(b.id) ?? -1) - (parts.get(a.id) ?? -1) || a.name.localeCompare(b.name));
  return <aside className="sg-people" aria-label={`${metricOf(metric).title} by person`}>
    <header><h2>{bucketTitle(bucket)}</h2><p>{metricOf(metric).title} by person</p></header>
    <ul onPointerLeave={() => highlight(pinned)}>
      {rows.map((member) => {
        const value = parts.get(member.id) ?? null;
        const shown = value === null ? "No daily record" : metric === "time" && !value ? "No session" : formatMetric(metric, value);
        const key = `signal:${member.id}`;
        return <li key={member.id} onPointerEnter={(event) => { if (event.pointerType === "mouse") highlight(member.id); }} onFocus={() => highlight(member.id)} onBlur={() => highlight(pinned)}>
          <button type="button" className="sg-pin" aria-pressed={pinned === member.id} aria-label={`Highlight ${member.name} in the chart`} title="Highlight in the chart" onClick={() => onPin(pinned === member.id ? null : member.id)}>
            <i className="sg-swatch" {...swatch(member.tint)} />
          </button>
          <button type="button" className="sg-person" data-return={key} aria-label={`${member.name}, ${periodLabel(bucket.start, bucket.end)}: ${value === null ? "no daily record" : describeMetric(metric, value)}. Open record`} onClick={() => openRecord(member.id, bucket.key, key)}>
            <Face member={member} />
            <span>{member.name}</span>
            <b data-quiet={!value || undefined}>{shown}</b>
            <ArrowUpRight size={15} aria-hidden />
          </button>
        </li>;
      })}
      {unlisted ? <li className="sg-unlisted"><i className="sg-swatch is-unlisted" /><span>People not listed here<small>Former or excluded accounts</small></span><b>{formatMetric(metric, unlisted)}</b></li> : null}
    </ul>
  </aside>;
}

/** One employee: an engraved portrait beside the same chart. */
function Portrait({ member, bucket, openRecord, openSource }: { member: Member; bucket: Bucket; openRecord: OpenRecord; openSource: OpenSource }) {
  const chart = METRICS.map((metric) => {
    const value = member.days ? member.days.filter((day) => bucket.days.includes(day.date)).reduce((sum, day) => sum + day[metric.day], 0) : null;
    return { metric, value };
  });
  return <aside className="sg-portrait" aria-label={member.name}>
    <Engraved member={member} />
    <h2>{member.name}</h2>
    <p>{member.role}</p>
    <dl>
      <dt className="sg-portrait-when">{bucketTitle(bucket)}</dt>
      {chart.map(({ metric, value }) => <div key={metric.id}>
        <dt>{metric.title}</dt>
        <dd>{value === null ? "No daily record" : metric.id === "time" && !value ? "No session" : <SourceLink returnKey={`portrait:${metric.id}`} label={`${metric.title}, ${member.name}, ${periodLabel(bucket.start, bucket.end)}: ${formatMetric(metric.id, value)}. Open records`}
          onOpen={value ? () => openSource(metric.id, member.id, { from: bucket.start, to: bucket.end }, `portrait:${metric.id}`) : undefined}>{formatMetric(metric.id, value)}</SourceLink>}</dd>
      </div>)}
    </dl>
    <button type="button" className="sg-cta" data-return="portrait" onClick={() => openRecord(member.id, null, "portrait")}>Open full record <ArrowUpRight size={16} aria-hidden /></button>
  </aside>;
}

/** Banknote engraving: one ellipse, turned. */
export function Rosette() {
  return <svg className="sg-rosette" viewBox="0 0 240 240" aria-hidden="true" focusable="false">
    {Array.from({ length: 36 }, (_, index) => <ellipse key={index} cx="120" cy="120" rx="118" ry="80" transform={`rotate(${index * 5} 120 120)`} fill="none" stroke="currentColor" strokeWidth=".85" />)}
  </svg>;
}

export function Engraved({ member }: { member: Member }) {
  return <span className="sg-engraved" aria-hidden="true">
    <Rosette />
    <Face member={member} />
  </span>;
}

/** Four facts for the whole period. */
export function Summary({ data, team, solo, onSection, openSource, openReports }: {
  data: AdminInsights;
  team: readonly Member[];
  solo: Member | null;
  onSection: (section: "people" | "trends", sort?: "late") => void;
  openSource: OpenSource;
  openReports: () => void;
}) {
  const { totals } = data;
  const minutes = sessionMinutes(data);
  const rate = percent(totals.plannedCompleted, totals.planned);
  const days = { from: data.from, to: data.through };
  const link = (kind: SourceKind, count: number, words: string) => <SourceLink returnKey={`summary:${kind}`} label={`${words}, ${solo?.name ?? "everyone"}. Open records`}
    onOpen={!count ? undefined : solo ? () => openSource(kind, solo.id, days, `summary:${kind}`) : kind === "reports" ? openReports : undefined}>{words}</SourceLink>;
  const facts = [
    { icon: Check, name: "Tasks completed", value: totals.outcomesCompleted.toLocaleString("en-US"), note: totals.outcomesLate && !solo
      ? <button type="button" className="sg-link" data-return="summary:late" onClick={() => onSection("people", "late")}>{totals.outcomesLate} late</button>
      : `${totals.outcomesLate} late` },
    { icon: Target, name: "Planned items completed", value: rate === null ? "—" : `${rate}%`, note: totals.planned
      ? <button type="button" className="sg-link" data-return="summary:plan" onClick={() => onSection("trends")}>{whole(totals.plannedCompleted)} of {whole(totals.planned)} planned</button>
      : "Nothing was planned" },
    solo
      ? { icon: Clock3, name: "Session time", value: minutes ? hours(minutes) : "—", note: minutes === null ? "Not available" : minutes ? link("time", minutes, "On workdays") : "No sessions recorded" }
      : { icon: Users, name: "Active employees", value: <>{totals.activePeople} <em>/ {team.length}</em></>, note: minutes === null ? "Session time not available" : `${hours(minutes)} in sessions` },
    { icon: Files, name: "Reports submitted", value: totals.eodSubmitted.toLocaleString("en-US"), note: link("reports", totals.eodSubmitted + totals.eodRejected, `${totals.eodApproved} approved · ${totals.eodRejected} returned`) },
  ];
  return <dl className="sg-summary" aria-label={`Totals for ${periodLabel(data.from, data.through)}`}>
    {facts.map(({ icon: Icon, name, value, note }) => <div key={name}>
      <dt><Icon size={16} aria-hidden />{name}</dt>
      <dd><strong>{value}</strong><small>{note}</small></dd>
    </div>)}
  </dl>;
}

export function Dish() {
  const hatch = useId();
  return <svg className="sg-dish" viewBox="0 0 260 160" aria-hidden="true" focusable="false">
    <defs>
      <pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0V4" stroke="#191b15" strokeWidth="2" /></pattern>
    </defs>
    <ellipse fill={`url(#${hatch})`} cx="116" cy="142" rx="100" ry="11" />
    <g stroke="#191b15" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M79 139L111 64H126L150 139H140L116 87L91 139Z" fill="#fffef6" />
      <path d="M95 111H133M87 130L129 103M96 104L142 130M112 99L118 113" fill="none" />
      <g className="sg-dish-head">
        <path d="M66 35Q50 124 164 104Z" fill="#3651ed" />
        <g transform="rotate(35 115 69)">
          <ellipse cx="115" cy="69" rx="64" ry="17" fill="#fffef7" />
          <ellipse cx="115" cy="69" rx="58" ry="12" fill={`url(#${hatch})`} strokeWidth="1.4" />
          <path d="M68 67L115 19L161 67M115 19V72" fill="none" />
          <rect x="106" y="11" width="18" height="20" rx="5" fill="#ff7847" />
        </g>
        <path className="sg-dish-wave" d="M151 18Q164 21 168 34M154 8Q177 13 180 33" fill="none" />
      </g>
      <path d="M188 124H212M200 112V136M192 116L208 132M208 116L192 132M30 67H49M39 58V76" fill="none" />
      <circle cx="221" cy="54" r="15" fill="#ff7645" />
      <ellipse cx="221" cy="54" rx="29" ry="5.5" transform="rotate(-25 221 54)" fill="none" />
      <circle cx="55" cy="107" r="4" fill="#191b15" />
      <circle cx="190" cy="83" r="2" />
      <circle cx="22" cy="38" r="2" />
      <path d="M73 139H157" strokeWidth="5" />
    </g>
  </svg>;
}
