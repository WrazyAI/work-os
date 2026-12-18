import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronRight, Fingerprint, Gauge, Layers, MessageSquareText, Target } from "lucide-react";
import { apiRequest } from "./api";
import { formatWorkOsDate, formatWorkOsDateTime } from "./dateFormat";
import { useNotifications } from "./NotificationFlyouts";
import { Empty } from "./SharedUi";
import { OutcomeReview, comparablePeriod } from "./OutcomeReview";
import { InsightSynthesisCard, type InsightSynthesisState } from "./InsightSynthesis";
import { consistencyChips, durationLabel, flowBreakdown, heatmapCells, insightRangeSummary, insightSeries, onTimeRate, periodDeltas, updateKindBreakdown } from "./insights";
import { ActivityDonut, ConsistencyChips, DailyRhythmStrip, FlowStages, HeatmapGrid, KpiCard, PlanReliability, TrackedBars, TrendChart, UpdateKindChart, type ReliabilityRow } from "./InsightCharts";
import { DailyRecords, EvidenceSources } from "./InsightRecords";
import { ScrollFadeRegion } from "./ScrollFadeRegion";
import { InsightsSkeleton } from "./LoadingUi";
import type { InsightDay, InsightsData } from "./types";
import "./insight-dashboard.css";

/** The employee Insights page (design §4.3): outcomes, plan reliability,
 * updates, evidence, and Worktivity context stay separate — the record is not
 * a score. Extracted from App so the view can be previewed and rendered-
 * tested on its own while App keeps the data wiring. */


export function PersonalInsights({ data, loading, range, onRange, onOpenToday, onReference, onCorrect }: { data: InsightsData | null; loading: boolean; range: "day" | "7d" | "30d"; onRange: (value: "day" | "7d" | "30d") => void; onOpenToday: () => void; onReference: (reference: InsightDay["references"][number]) => void; onCorrect: (quality: NonNullable<InsightDay["sessionQuality"]>, date: string) => void }) {
  const notifications = useNotifications();
  const [synthesis, setSynthesis] = useState<InsightSynthesisState | null>(null);
  const synthesize = () => {
    if (!data || synthesis?.status === "loading") return;
    setSynthesis({ status: "loading" });
    apiRequest<{ synthesis: string; mode?: "ai" | "evidence" }>("/api/work-os/me/insights/synthesize", {
      method: "POST", body: JSON.stringify({ range, through: data.through }),
    }).then((result) => setSynthesis(result.synthesis ? { status: "ready", text: String(result.synthesis), mode: result.mode } : { status: "failed" }))
      .catch(() => {
        setSynthesis({ status: "failed" });
        notifications.info("The assistant is unavailable — the deterministic brief below stands as-is.", "Synthesis unavailable");
      });
  };
  const latest = data?.days.at(-1);
  const activityTotals = (() => {
    const byApp = new Map<string, number>();
    let trackedMinutes = 0;
    for (const day of data?.days ?? []) {
      trackedMinutes += day.trackedMinutes ?? 0;
      for (const app of day.topApps ?? []) byApp.set(app.name, (byApp.get(app.name) ?? 0) + app.minutes);
    }
    return { trackedMinutes, topApps: [...byApp.entries()].map(([name, minutes]) => ({ name, minutes })).sort((left, right) => right.minutes - left.minutes).slice(0, 5) };
  })();
  const staleAt = data?.freshness.staleAt ?? null;
  const correctionMessage = latest?.sessionQuality?.status === "needs_correction"
    ? latest.sessionQuality.message || "This session needs correction before duration can be reported."
    : null;
  useEffect(() => {
    if (!data?.freshness.stale) return;
    notifications.persistent("insights-stale-data", `Retained insight data is stale${staleAt ? ` as of ${formatWorkOsDateTime(staleAt)}` : ""}. Refresh is pending.`, "Insights refresh pending", "info");
  }, [data?.freshness.stale, notifications, staleAt]);
  useEffect(() => {
    if (!correctionMessage) return;
    notifications.persistent("insights-session-correction", correctionMessage, "Session needs correction", "error");
  }, [correctionMessage, notifications]);

  const rangeLabel = range === "day" ? "this day" : range === "7d" ? "these 7 days" : "these 30 days";
  const series = useMemo(() => (data ? insightSeries(data.days) : []), [data]);
  const rangeSummary = useMemo(() => (data ? insightRangeSummary(data) : null), [data]);
  const updateSlices = useMemo(() => (data ? updateKindBreakdown(data.updateKinds ?? data.days) : []), [data]);
  const timing = useMemo(() => (data ? onTimeRate(data.days) : null), [data]);
  const heatmap = useMemo(() => (data ? heatmapCells(data.days) : []), [data]);
  const chips = useMemo(() => (data ? consistencyChips(data.consistency, data.days) : []), [data]);
  const flow = useMemo(() => (data ? flowBreakdown(data.days) : []), [data]);
  const deltas = useMemo(() => (data ? periodDeltas(data.totals, data.comparison?.totals) : []), [data]);
  // Comparison pills only render when the response actually carries an equal
  // earlier period; a missing comparison must never read as a drop against zero.
  const comparisonAvailable = Boolean(data && comparablePeriod(data));
  const pillFor = (key: string) => (comparisonAvailable ? deltas.find((stat) => stat.key === key) ?? null : null);
  const hasRecord = !!data?.days.some((day) =>
    day.observedSeconds > 0 ||
    day.tasksCompleted > 0 ||
    day.updates > 0 ||
    day.outputEvidence > 0 ||
    (day.trackedMinutes ?? 0) > 0 ||
    (day.planned ?? 0) > 0 ||
    Boolean(day.goal?.text) ||
    // Open work and a session that needs correction are actionable records,
    // not an empty range: keep their facts and controls visible.
    Number(day.carried ?? day.carryOver ?? 0) > 0 ||
    Number(day.overdue ?? 0) > 0 ||
    day.sessionQuality?.status === "needs_correction",
  );
  const blockedTotal = updateSlices.find((slice) => slice.key === "blocked")?.value ?? 0;
  const pausedTotal = data ? data.totals.pausedSeconds : 0;
  const observedTotal = data ? data.totals.observedSeconds : 0;
  const pauseShare = observedTotal + pausedTotal > 0 ? Math.round((pausedTotal / (observedTotal + pausedTotal)) * 100) : null;
  const carryOverCount = rangeSummary?.closingCarryOver ?? 0;
  const dayCount = data?.days.length ?? 0;
  const recordedDays = rangeSummary?.recordedDays ?? 0;
  const daysWithUpdate = data?.consistency?.daysWithUpdate ?? (data ? data.days.filter((day) => Number(day.updates ?? 0) > 0).length : 0);
  const ratio = (part: number, of: number) => (of > 0 ? Math.round((part / of) * 100) : null);
  const reliabilityRows: ReliabilityRow[] = [
    {
      key: "on-time",
      label: "Tasks completed on time",
      percent: timing?.percent ?? null,
      detail: timing && timing.total > 0 ? `${timing.onTime} on time · ${timing.late} late` : "No completed tasks with a due date in this range",
    },
    { key: "update-coverage", label: "Days with an update", percent: ratio(daysWithUpdate, dayCount), detail: `${daysWithUpdate} of ${dayCount} day${dayCount === 1 ? "" : "s"} with a substantive update` },
    {
      key: "recorded-days",
      label: "Days recorded",
      percent: ratio(recordedDays, dayCount),
      detail: `${recordedDays} of ${dayCount} day${dayCount === 1 ? "" : "s"} with observed time${recordedDays > 0 && rangeSummary ? ` · ${durationLabel(rangeSummary.averageObservedSeconds)} average` : ""}`,
    },
  ];
  const carryOverDelta = comparisonAvailable && rangeSummary
    ? { key: "carried", label: "Carry-over", current: carryOverCount, previous: carryOverCount - rangeSummary.carryOverDelta, delta: rangeSummary.carryOverDelta, unit: "count" as const, goodDirection: false }
    : null;
  // The rate's own delta in percentage points; the raw completed count can
  // rise while the rate falls, so the pill must never use the count.
  const commitmentPill = comparisonAvailable && rangeSummary?.commitmentRate != null && rangeSummary.commitmentRateDelta != null
    ? { key: "commitment-rate", label: "Commitment rate", current: rangeSummary.commitmentRate, previous: rangeSummary.commitmentRate - rangeSummary.commitmentRateDelta, delta: rangeSummary.commitmentRateDelta, unit: "percent" as const, goodDirection: true }
    : null;
  const hasUpdateChart = updateSlices.some((slice) => slice.value > 0);

  return <main className="page insights-page">
    <div className="insights-heading">
      <h2>{data ? data.from === data.through ? formatWorkOsDate(data.through) : `${formatWorkOsDate(data.from)} – ${formatWorkOsDate(data.through)}` : "Your progress"}</h2>
      <div className="range-switch" role="group" aria-label="Insight range">{(["day", "7d", "30d"] as const).map((value) => <button type="button" className={range === value ? "active" : ""} key={value} aria-pressed={range === value} onClick={() => onRange(value)}>{value === "day" ? "Today" : value === "7d" ? "7 days" : "30 days"}</button>)}</div>
    </div>

    {loading && !data ? <section className="panel"><InsightsSkeleton /></section> : data ? <>
      {data.freshness.stale && <p className="outcome-stale" role="status">Task sync delayed{staleAt ? " · " + formatWorkOsDateTime(staleAt) : ""}</p>}

      {!hasRecord ? <section className="panel insight-empty-state" aria-labelledby="insights-empty-title">
        <div>
          <h2 id="insights-empty-title">No work recorded in this range</h2>
          <p>Goals, updates, completed tasks, evidence, and observed time will appear here as you record them. Activity alone doesn’t prove task completion.</p>
        </div>
        <button type="button" className="primary" onClick={onOpenToday}>Open today</button>
      </section> : <>
      <OutcomeReview key={`${data.from}:${data.through}`} data={data} onReference={onReference} />
      {data.brief.nextFocus[0] && <div className="outcome-next"><div><strong>Next focus</strong><p>{data.brief.nextFocus[0]}</p></div><button type="button" onClick={onOpenToday}>Open My Day <ChevronRight size={16}/></button></div>}
      <details className="outcome-section">
      <summary>Compare results <small>Plan, deadlines and updates</small><ChevronRight size={17}/></summary>
      <div className="insight-kpi-strip" aria-label={`Key measurements for ${rangeLabel}`}>
        <KpiCard label="Tasks completed" value={String(data.totals.tasksCompleted)} delta={pillFor("tasksCompleted")} spark={series.map((point) => point.outcomes)} sparkLabel={`Tasks completed per day for ${rangeLabel}`} />
        <KpiCard label="Commitment rate" value={rangeSummary?.commitmentRate != null ? `${rangeSummary.commitmentRate}%` : "—"} delta={commitmentPill} detail={rangeSummary?.commitmentRate != null ? `${data.totals.plannedCompleted} of ${data.totals.planned} planned` : "No planned commitments in this range"} />
        <KpiCard label="Updates recorded" value={String(data.totals.updates)} delta={pillFor("updates")} spark={series.map((point) => point.updates)} sparkLabel={`Recorded updates per day for ${rangeLabel}`} />
        <KpiCard label="Observed context" value={durationLabel(data.totals.observedSeconds)} delta={pillFor("observedMinutes")} spark={series.map((point) => point.observedMinutes)} sparkLabel={`Observed minutes per day for ${rangeLabel}`} />
        <KpiCard label="Closing carry-over" value={String(carryOverCount)} delta={carryOverDelta} attention={carryOverCount > 0} detail={carryOverCount > 0 ? "Still open at the close" : "Nothing carried at the close"} />
      </div>
      {series.length >= 2 && <section className="panel insight-primary-chart">
        <div className="card-title"><span><Gauge size={17} /> {range === "7d" ? "Weekly rhythm" : "Workday trend"}</span><small>{range === "7d" ? "Weekdays only" : "Observed time and planned commitments · separate scales"}</small></div>
        {range === "7d"
          ? <DailyRhythmStrip points={series} rangeLabel={rangeLabel} />
          : <TrendChart points={series} rangeLabel={rangeLabel} />}
      </section>}

      <div className="insight-band">
        <section className="panel insight-reliability">
          <div className="card-title"><span><Target size={17} /> Plan reliability</span></div>
          <PlanReliability rows={reliabilityRows} />
          <p className="insight-reliability-note">Undated work is never classified either way.</p>
        </section>
        <section className="panel insight-mix">
          <div className="card-title"><span><Layers size={17} /> Record mix</span><small>{flow.reduce((sum, item) => sum + item.value, 0)} entries</small></div>
          <FlowStages slices={flow} ariaLabel={`Record mix for ${rangeLabel}: ${flow.map((slice) => `${slice.label} ${slice.value}`).join(", ")}`} />
        </section>
      </div>

      </details>
      <details className="outcome-section">
      <summary>Work rhythm &amp; evidence <small>{data.totals.updates} updates · {durationLabel(observedTotal)} observed</small><ChevronRight size={17}/></summary>
        <section className="panel insight-rhythm">
          <div className="card-title"><span><CalendarDays size={17} /> Work rhythm</span><small>{pauseShare === null ? "Goals, updates, completed tasks, and closing streak" : "Paused share " + pauseShare + "% of observed+paused time"}</small></div>
          <div className="insight-rhythm-layout">
            {range === "30d" ? <div className="split-chart"><HeatmapGrid cells={heatmap} rangeLabel={rangeLabel} /></div> : null}
            <div className="split-data">
              {chips.length ? <ConsistencyChips chips={chips} /> : <p className="insight-empty-note">No rhythm signals were recorded in this range yet.</p>}
            </div>
          </div>
        </section>
      <div className={`insight-band insight-band-evidence${hasUpdateChart ? "" : " insight-band-single"}`}>
        <section className="panel insight-evidence-context">
          <div className="card-title"><span><Fingerprint size={17} /> Evidence &amp; context</span></div>
          <EvidenceSources data={data} />
          {activityTotals.trackedMinutes > 0 ? <div className="insight-activity-inline">
            <div className="activity-distribution">
              <p className="split-chart-title">App &amp; site distribution</p>
              <ActivityDonut
                ariaLabel={"Tracked app and site distribution for " + rangeLabel}
                items={activityTotals.topApps}
                total={activityTotals.trackedMinutes}
              />
              <p className="activity-provenance">App and site time gives context. It doesn’t measure productivity or confirm task completion.</p>
            </div>
            {series.some(point => point.trackedMinutes > 0) && <div className="split-chart">
              <p className="split-chart-title">Tracked minutes · weekdays</p>
              <ScrollFadeRegion label="Tracked time by weekday" maxHeight={240}>
                <TrackedBars points={series} rangeLabel={rangeLabel} />
              </ScrollFadeRegion>
            </div>}
          </div> : null}
        </section>
        {hasUpdateChart ? <section className="panel insight-updates">
          <div className="card-title"><span><MessageSquareText size={17} /> Recorded updates</span><small>{blockedTotal > 0 ? blockedTotal + " blocker" + (blockedTotal === 1 ? "" : "s") + " raised" : "No blockers raised"}</small></div>
          <UpdateKindChart slices={updateSlices} />
          <p className="activity-provenance">Update kinds come from the employee&apos;s own recorded updates. Blockers and priority changes remain separate.</p>
        </section> : null}
      </div>

      </details>
      <details className="panel insight-detail-disclosure">
        <summary><span>View daily breakdown</span><small>Tasks, session times and linked records</small><ChevronRight size={16} /></summary>
        <DailyRecords days={data.days} onReference={onReference} onCorrect={onCorrect} />
      </details>

      <InsightSynthesisCard state={synthesis} onSynthesize={synthesize} />
      </>}
    </> : <section className="panel"><Empty title="Insights unavailable" body="Refresh to retry the personal insights record." /></section>}
  </main>;
}
