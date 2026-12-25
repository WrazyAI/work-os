import { useMemo, useState } from "react";
import { todayIso } from "../data";
import type { AdminInsights } from "../types";
import { Bars, type Bar } from "./Bars";
import {
  METRICS, barText, bucketTick, buildChart, comparison, describeMetric, earlierValue, formatMetric, hasEarlierRecord, metricOf, percent,
  plural, rangeDays, sessionMinutes, whole, type Member, type MetricId,
} from "./model";
import { Meter, SourceLink } from "./parts";
import type { OpenSection } from "./records";
import { MetricTabs, Rosette, type OpenSource, barsFor } from "./Signal";
import { Button } from "../../ui/Button";
import { formatWorkOsRange } from "../../dateFormat";

/** This period beside the one before it, on one scale. */
export function Trends({ data, team, solo, metric, onMetric, earlier, onRetryEarlier, openSource, onOpenSection }: {
  data: AdminInsights;
  team: readonly Member[];
  solo: Member | null;
  metric: MetricId;
  onMetric: (metric: MetricId) => void;
  earlier: { data?: AdminInsights | undefined; failed: boolean };
  onRetryEarlier: () => void;
  openSource: OpenSource;
  onOpenSection: OpenSection;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const today = todayIso();
  const { title } = metricOf(metric);
  const now = useMemo(() => buildChart(data, team, metric), [data, team, metric]);
  const before = useMemo(() => earlier.data && hasEarlierRecord(data, earlier.data) ? buildChart(earlier.data, [], metric) : null, [data, earlier.data, metric]);
  const bars: Bar[] = useMemo(() => [
    ...(before?.intervals ?? []).map(({ bucket, total }) => ({
      key: `before:${bucket.key}`, tick: bucketTick(bucket), total, text: barText(metric, total), parts: [], earlier: true,
      label: `Previous period, ${formatWorkOsRange(bucket.start, bucket.end)}: ${describeMetric(metric, total)}`,
    })),
    ...barsFor(now.intervals, team, metric, today),
  ], [before, now, team, metric, today]);
  const current = bars.find((bar) => bar.key === picked) ?? bars.at(-1);
  const workdays = (chart: typeof now) => chart.intervals.reduce((sum, { bucket }) => sum + bucket.days.length, 0);
  const average = (chart: typeof now) => {
    const days = workdays(chart);
    const total = chart.intervals.reduce((sum, interval) => sum + interval.total, 0);
    if (!days) return "—";
    return metric === "time" ? formatMetric("time", Math.round(total / days)) : (total / days).toLocaleString("en-US", { maximumFractionDigits: 1 });
  };
  const { totals, previous } = data;
  const rate = percent(totals.plannedCompleted, totals.planned);
  const onTime = totals.outcomesOnTime ?? null;
  const approvedRate = percent(totals.eodApproved, totals.eodSubmitted);
  const minutes = sessionMinutes(data);
  const known = hasEarlierRecord(data, earlier.data);
  const previousPlan = known && previous.planned ? percent(previous.plannedCompleted, previous.planned) : null;
  const rows = METRICS.map(({ id, title: name, day }) => {
    const value = id === "time" ? minutes : totals[day as "outcomesCompleted" | "updates" | "eodSubmitted"];
    return { id, name, value, past: earlierValue(data, id, earlier) };
  });
  const ratios = [
    { name: "Finished on time", value: onTime === null ? null : percent(onTime, totals.outcomesCompleted), note: onTime === null ? "Not available for this period" : totals.outcomesCompleted ? `${onTime} of ${plural(totals.outcomesCompleted, "completed task")}` : "No completed tasks" },
    { name: "Reports approved", value: approvedRate, note: totals.eodSubmitted ? <>{totals.eodApproved} of {totals.eodSubmitted} submitted{totals.eodRejected ? ` · ${totals.eodRejected} returned` : ""}</> : totals.eodRejected ? `${totals.eodRejected} returned, none submitted` : "No reports submitted" },
    ...(solo ? [] : [{ name: "Employees with recorded work", value: percent(totals.activePeople, team.length), note: `${totals.activePeople} of ${team.length} employees` }]),
  ];

  return <>
    <section className="sg-panel sg-trend" aria-label={`${title} over time`}>
      <header>
        <div>
          <h2>{title}</h2>
          <p>{comparisonLine()}{earlier.failed ? <> <Button kind="quiet" onClick={onRetryEarlier}>Try again</Button></> : null}</p>
        </div>
        <MetricTabs value={metric} onChange={onMetric} />
      </header>
      {current ? <>
        <Bars bars={bars} selected={current.key} onSelect={setPicked} paged label={`${title}, ${before ? "previous and current period" : "current period"}`} minWidth={data.range !== "7d" ? 64 : metric === "time" ? 56 : 44} />
        <p className="sg-reading" aria-live="polite">{current.label}</p>
        {now.weekend || before?.weekend ? <p className="sg-quiet">Dated on a weekend, so not in the bars: {[now.weekend ? `${now.weekend} in this period` : "", before?.weekend ? `${before.weekend} in the previous period` : ""].filter(Boolean).join(", ")}.</p> : null}
        <dl className="sg-averages">
          <div><dt><i className="sg-swatch is-earlier" />{before && earlier.data ? formatWorkOsRange(earlier.data.from, earlier.data.through) : `Previous ${rangeDays(data.range)} days`}</dt><dd>{before ? <><b>{average(before)}</b> per workday</> : earlier.failed ? "Couldn’t load" : earlier.data ? "Nothing on record" : "Loading…"}</dd></div>
          <div><dt><i className="sg-swatch is-now" />{formatWorkOsRange(data.from, data.through)}</dt><dd><b>{average(now)}</b> per workday</dd></div>
        </dl>
      </> : <p className="sg-quiet">The daily breakdown isn’t available for this period.</p>}
    </section>
    <div className="sg-pair">
      <section className="sg-plan" data-sheet="tint" aria-labelledby="sg-plan-title">
        <Rosette />
        <h2 id="sg-plan-title">Planned items completed</h2>
        <strong>{rate === null ? "—" : `${rate}%`}</strong>
        <p>{totals.planned ? `${whole(totals.plannedCompleted)} of ${plural(totals.planned, "planned item")} finished` : "Nothing was planned in this period"}</p>
        <Meter value={rate} label="Planned items completed" />
        <small>{!known ? earlier.data ? "Nothing on record for the previous period" : earlier.failed ? "The previous period couldn’t load" : "Checking the previous period" : previousPlan === null ? "Nothing was planned in the previous period" : `${previousPlan}% in the previous period`}. Work finished outside a plan isn’t counted here.</small>
      </section>
      <section className="sg-panel" aria-labelledby="sg-ratio-title">
        <h2 id="sg-ratio-title">Completion and reporting</h2>
        <dl className="sg-ratios">{ratios.map((ratio) => <div key={ratio.name}>
          <dt>{ratio.name}</dt><dd><b>{ratio.value === null ? "—" : `${ratio.value}%`}</b><small>{ratio.note}</small></dd>
          <Meter value={ratio.value} label={ratio.name} />
        </div>)}</dl>
      </section>
    </div>
    <section className="sg-panel" aria-labelledby="sg-compare-title">
      <h2 id="sg-compare-title">Compared with the previous {rangeDays(data.range)} days</h2>
      <div className="sg-scroll" tabIndex={0} role="region" aria-labelledby="sg-compare-title">
        <table className="sg-compare">
          <thead><tr><th scope="col">Measure</th><th scope="col">This period</th><th scope="col">Previous</th><th scope="col">Change</th></tr></thead>
          <tbody>{rows.map(({ id, name, value, past }) => {
            const change = value !== null && past.state === "value" ? value - past.value : null;
            return <tr key={id}>
              <th scope="row">{name}</th>
              <td>{value === null ? "—" : solo && value ? <SourceLink returnKey={`compare:${id}`} label={`${name}, ${solo.name}: ${formatMetric(id, value)}. Open records`} onOpen={() => openSource(id, solo.id, { from: data.from, to: data.through }, `compare:${id}`)}>{formatMetric(id, value)}</SourceLink>
                : id === "reports" && value ? <SourceLink returnKey="compare:reports" label={`Reports submitted by everyone: ${value}. Open EOD Review`} onOpen={() => onOpenSection("review", { reportsFrom: data.from, reportsTo: data.through })}>{value}</SourceLink>
                  : formatMetric(id, value)}</td>
              <td>{past.state === "value" ? formatMetric(id, past.value) : past.state === "none" ? "No record" : past.state === "failed" ? "Couldn’t load" : "Loading…"}</td>
              <td>{change === null ? "—" : change ? `${change > 0 ? "+" : "−"}${formatMetric(id, Math.abs(change))}` : "Same"}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      <details className="sg-exact">
        <summary>Every value for {title.toLowerCase()}</summary>
        <div className="sg-scroll" tabIndex={0} role="region" aria-label={`Every value for ${title.toLowerCase()}`}><table className="sg-compare">
          <thead><tr><th scope="col">Dates</th><th scope="col">Period</th><th scope="col">{title}</th></tr></thead>
          <tbody>
            {[...(before?.intervals ?? []).map((interval) => ({ ...interval, when: "Previous" })), ...now.intervals.map((interval) => ({ ...interval, when: "This period" }))].map(({ bucket, total, when }) =>
              <tr key={bucket.start}><th scope="row">{formatWorkOsRange(bucket.start, bucket.end)}</th><td>{when}</td><td>{formatMetric(metric, total)}</td></tr>)}
          </tbody>
        </table></div>
      </details>
    </section>
  </>;

  function comparisonLine() {
    return now.total === null ? "Not available for this period" : `${describeMetric(metric, now.total)}. ${comparison(metric, now.total, earlierValue(data, metric, earlier), data.range)}.`;
  }
}
