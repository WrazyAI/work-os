import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChartNoAxesColumn,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Disc3,
  FileText,
  Layers,
  List,
  MessageSquareText,
  MessagesSquare,
  RefreshCw,
} from "lucide-react";
import { apiRequest } from "./api";
import { formatWorkOsDateTime, shiftWorkOsDate } from "./dateFormat";
import { useNotifications } from "./NotificationFlyouts";
import { InsightSynthesisCard, type InsightSynthesisState } from "./InsightSynthesis";
import { InsightDatePicker } from "./InsightDatePicker";
import { InsightDialog } from "./InsightDialog";
import { AppTimePanel, ComparePeriodsPanel, DailyBreakdownPanel, DayRecordPanel } from "./InsightPressDialogs";
import { Barcode, MetricDayChart, Seal } from "./InsightPressCharts";
import { InsightsStatePrint } from "./InsightsStatePrint";
import { ActivityDonut, ConsistencyChips, DailyRhythmStrip, FlowStages, HeatmapGrid, PlanReliability, TrackedBars, TrendChart, UpdateKindChart, type ReliabilityRow } from "./InsightCharts";
import { EvidenceSources } from "./InsightRecords";
import { ScrollFadeRegion } from "./ScrollFadeRegion";
import {
  comparablePeriod,
  consistencyChips,
  dailyPlanProgress,
  flowBreakdown,
  formatInsightDuration,
  formatInsightMetricComparison,
  formatInsightMetricValue,
  formatInsightPeriod,
  heatmapCells,
  insightAppTime,
  insightMetricValue,
  insightPlanTotals,
  insightPreviousPeriodLabel,
  insightRangeLabel,
  insightRangeLength,
  insightRangeSummary,
  insightSeries,
  INSIGHT_METRICS,
  onTimeRate,
  planStatusLabel,
  shiftInsightPeriod,
  updateKindBreakdown,
  type InsightMetricKey,
} from "./insights";
import type { InsightDay, InsightsData } from "./types";
import { Notice } from "./ui/Notice";
import "./insight-dashboard.css";
import "./insight-press.css";

export type InsightDialogState =
  | { kind: "day"; date?: string }
  | { kind: "daily" }
  | { kind: "compare" }
  | { kind: "appTime" }
  | null;

type InsightDialogKind = "day" | "daily" | "compare" | "appTime";

type SynthesisRequest = (args: { range: InsightsData["range"]; through: string }) => Promise<{ synthesis: string; mode?: "ai" | "evidence" }>;

const defaultSynthesizeRequest: SynthesisRequest = ({ range, through }) =>
  apiRequest<{ synthesis: string; mode?: "ai" | "evidence" }>("/api/work-os/me/insights/synthesize", {
    method: "POST",
    body: JSON.stringify({ range, through }),
  });

const METRIC_ICONS = { tasks: Check, session: Clock3, checkins: MessagesSquare } as const;

function PressInsightsSkeleton() {
  return <section className="ip-loading ip-skeleton" aria-busy="true" aria-label="Loading Insights">
    <div className="ip-skeleton-ticket">
      <div className="ip-skeleton-graph">
        <div className="ip-skeleton-metrics"><i /><i /><i /></div>
        <div className="ip-skeleton-total"><i /><div><i /><i /></div></div>
        <div className="ip-skeleton-bars">{Array.from({ length: 7 }, (_, index) => <i key={index} style={{ height: `${34 + ((index * 19) % 54)}%` }} />)}</div>
        <div className="ip-skeleton-foot"><i /><i /></div>
      </div>
      <div className="ip-skeleton-plan">
        <i className="ip-skeleton-line short" />
        <i className="ip-skeleton-line tiny" />
        <i className="ip-skeleton-seal" />
        <i className="ip-skeleton-line" />
        <i className="ip-skeleton-line tiny" />
      </div>
    </div>
    <div className="ip-skeleton-links">{Array.from({ length: 3 }, (_, index) => <i key={index} />)}</div>
  </section>;
}

function formatWeekdayShortMonth(date: string): string {
  const parsed = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" }).format(parsed);
}

/** The employee Insights page, rebuilt as the Press printed record. The
 * authoritative InsightsData payload stays the single source of truth; the
 * presentation only shapes it for the ticket, daily plan seal, supporting
 * record and source dialogs. */
export function PersonalInsights({
  data,
  loading,
  range,
  onRange,
  onOpenToday,
  onReference,
  onCorrect,
  through,
  currentDate,
  onThrough,
  onRetry,
  refreshing = false,
  synthesizeRequest,
  initialDate,
  initialMetric,
  initialDialog,
  onViewChange,
}: {
  data: InsightsData | null;
  loading: boolean;
  range: InsightsData["range"];
  onRange: (value: InsightsData["range"]) => void;
  onOpenToday: () => void;
  onReference: (reference: InsightDay["references"][number]) => void;
  onCorrect: (quality: NonNullable<InsightDay["sessionQuality"]>, date: string) => void;
  through?: string;
  currentDate?: string;
  onThrough?: (through: string) => void;
  onRetry?: () => void;
  refreshing?: boolean;
  synthesizeRequest?: SynthesisRequest;
  initialDate?: string;
  initialMetric?: InsightMetricKey;
  initialDialog?: InsightDialogState;
  /** Reports the open metric and day so the shell can restore them on return.
   * The date is empty on the period's last day, which stays the default. */
  onViewChange?: (view: { metric: InsightMetricKey; date: string }) => void;
}) {
  const notifications = useNotifications();
  const [metric, setMetric] = useState<InsightMetricKey>(initialMetric ?? "tasks");
  const [selectedDate, setSelectedDate] = useState<string>(() => (initialDate || undefined) ?? (initialDialog?.kind === "day" ? initialDialog.date : undefined) ?? data?.days.at(-1)?.date ?? "");
  const [dialogKind, setDialogKind] = useState<InsightDialogKind | null>(initialDialog?.kind ?? null);
  const [synthesis, setSynthesis] = useState<InsightSynthesisState | null>(null);
  const synthesisScopeRef = useRef("");
  const synthesisGenerationRef = useRef(0);

  const scope = `${range}:${data?.through ?? through ?? ""}`;
  useLayoutEffect(() => {
    if (synthesisScopeRef.current === scope) return;
    synthesisScopeRef.current = scope;
    synthesisGenerationRef.current += 1;
  }, [scope]);
  useEffect(() => {
    setSynthesis(null);
  }, [range, data?.through]);

  useEffect(() => {
    if (!data?.days.length) return;
    if (!data.days.some((day) => day.date === selectedDate)) setSelectedDate(data.days.at(-1)!.date);
  }, [data, selectedDate]);

  const rememberedDate = selectedDate === data?.days.at(-1)?.date ? "" : selectedDate;
  useEffect(() => {
    onViewChange?.({ metric, date: rememberedDate });
  }, [metric, onViewChange, rememberedDate]);

  const staleAt = data?.freshness.staleAt ?? null;
  const latest = data?.days.at(-1);
  const correctionMessage = latest?.sessionQuality?.status === "needs_correction"
    ? latest.sessionQuality.message || "This session needs correction before duration can be reported."
    : null;
  useEffect(() => {
    if (!data?.freshness.stale) return;
    notifications.persistent("insights-stale-data", `${staleAt ? `These numbers are from ${formatWorkOsDateTime(staleAt)}` : "These numbers are not the latest"}. They will update after the next refresh.`, "Insights are out of date", "info");
  }, [data?.freshness.stale, notifications, staleAt]);
  useEffect(() => {
    if (!correctionMessage) return;
    notifications.persistent("insights-session-correction", correctionMessage, "Session needs correction", "error");
  }, [correctionMessage, notifications]);

  const series = useMemo(() => (data ? insightSeries(data.days) : []), [data]);
  const rangeSummary = useMemo(() => (data ? insightRangeSummary(data) : null), [data]);
  const updateSlices = useMemo(() => (data ? updateKindBreakdown(data.updateKinds ?? data.days) : []), [data]);
  const timing = useMemo(() => (data ? onTimeRate(data.days) : null), [data]);
  const heatmap = useMemo(() => (data ? heatmapCells(data.days) : []), [data]);
  const chips = useMemo(() => (data ? consistencyChips(data.consistency, data.days) : []), [data]);
  const flow = useMemo(() => (data ? flowBreakdown(data.days) : []), [data]);
  const activity = useMemo(() => (data ? insightAppTime(data.days) : { trackedMinutes: 0, apps: [], daysTracked: 0 }), [data]);

  const selectedDay = data?.days.find((day) => day.date === selectedDate) ?? data?.days.at(-1) ?? null;
  const selectedIndex = selectedDay && data ? Math.max(0, data.days.findIndex((day) => day.date === selectedDay.date)) : 0;

  const synthesize = useCallback(() => {
    if (!data || synthesis?.status === "loading") return;
    const generation = ++synthesisGenerationRef.current;
    const request = synthesizeRequest ?? defaultSynthesizeRequest;
    setSynthesis({ status: "loading" });
    request({ range, through: data.through })
      .then((result) => {
        if (synthesisGenerationRef.current !== generation) return;
        setSynthesis(result.synthesis ? { status: "ready", text: String(result.synthesis), mode: result.mode } : { status: "failed" });
      })
      .catch(() => {
        if (synthesisGenerationRef.current !== generation) return;
        setSynthesis({ status: "failed" });
        notifications.info("The assistant is unavailable — the deterministic brief below stands as-is.", "Synthesis unavailable");
      });
  }, [data, notifications, range, synthesizeRequest, synthesis?.status]);

  const closeDialog = useCallback(() => setDialogKind(null), []);
  const openDialog = useCallback((kind: InsightDialogKind) => setDialogKind(kind), []);
  const openDay = useCallback((date?: string) => {
    if (date) setSelectedDate(date);
    setDialogKind("day");
  }, []);
  const selectDay = useCallback((date: string) => setSelectedDate(date), []);
  const handleReference = useCallback((reference: InsightDay["references"][number]) => {
    setDialogKind(null);
    onReference(reference);
  }, [onReference]);
  const handleCorrect = useCallback((quality: NonNullable<InsightDay["sessionQuality"]>, date: string) => {
    setDialogKind(null);
    onCorrect(quality, date);
  }, [onCorrect]);

  const hasRecord = !!data?.days.some((day) =>
    day.observedSeconds > 0 ||
    day.tasksCompleted > 0 ||
    day.updates > 0 ||
    day.outputEvidence > 0 ||
    (day.trackedMinutes ?? 0) > 0 ||
    (day.planned ?? 0) > 0 ||
    Boolean(day.goal?.text) ||
    Number(day.carried ?? day.carryOver ?? 0) > 0 ||
    Number(day.overdue ?? 0) > 0 ||
    day.sessionQuality?.status === "needs_correction",
  );

  const comparison = data ? comparablePeriod(data) : null;
  const previousPeriodLabel = insightPreviousPeriodLabel(range);
  const rangeLabel = insightRangeLabel(range);
  const throughValue = data?.through ?? through ?? "";
  const maxDate = currentDate || data?.through || through || "";
  const fallbackFrom = throughValue ? shiftWorkOsDate(throughValue, -(insightRangeLength(range) - 1)) : "";
  const periodLabel = data ? formatInsightPeriod(data.from, data.through) : throughValue ? formatInsightPeriod(fallbackFrom, throughValue) : "Your progress";
  const periodNavigation = Boolean(onThrough && throughValue);
  const previousThrough = periodNavigation ? shiftInsightPeriod(range, throughValue, -1) : null;
  const nextThrough = periodNavigation ? shiftInsightPeriod(range, throughValue, 1, maxDate) : null;
  const viewingPast = Boolean(periodNavigation && currentDate && throughValue !== currentDate);
  const selectRange = (value: InsightsData["range"]) => {
    // "Today" has to mean today, so it leaves any earlier period behind.
    if (value === "day" && range !== "day" && viewingPast) onThrough?.(currentDate!);
    onRange(value);
  };
  const periodPlan = insightPlanTotals(data?.days ?? []);
  const selectedPlan = selectedDay ? dailyPlanProgress(selectedDay) : null;
  const metricDefinition = INSIGHT_METRICS.find((item) => item.key === metric) ?? INSIGHT_METRICS[0]!;
  const currentTotal = data ? insightMetricValue(data.totals, metric) : 0;
  const previousTotal = comparison ? insightMetricValue(comparison.totals, metric) : 0;
  const comparisonCopy = data ? formatInsightMetricComparison(metric, currentTotal, previousTotal, range, Boolean(comparison)) : "";
  const blockedTotal = updateSlices.find((slice) => slice.key === "blocked")?.value ?? 0;
  const pausedTotal = data ? data.totals.pausedSeconds : 0;
  const observedTotal = data ? data.totals.observedSeconds : 0;
  const pauseShare = observedTotal + pausedTotal > 0 ? Math.round((pausedTotal / (observedTotal + pausedTotal)) * 100) : null;
  const carryOverCount = rangeSummary?.closingCarryOver ?? 0;
  const closingOverdue = rangeSummary?.closingOverdue ?? 0;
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
    {
      key: "update-coverage",
      label: "Days with a check-in",
      percent: ratio(daysWithUpdate, dayCount),
      detail: `${daysWithUpdate} of ${dayCount} day${dayCount === 1 ? "" : "s"} with a check-in on a plan or task`,
    },
    {
      key: "recorded-days",
      label: "Days recorded",
      percent: ratio(recordedDays, dayCount),
      detail: `${recordedDays} of ${dayCount} day${dayCount === 1 ? "" : "s"} with observed time${recordedDays > 0 && rangeSummary ? ` · ${formatInsightDuration(rangeSummary.averageObservedSeconds)} average` : ""}`,
    },
  ];
  const hasUpdateChart = updateSlices.some((slice) => slice.value > 0);
  const dialogTitle = dialogKind === "day" ? "Day record" : dialogKind === "daily" ? "Daily breakdown" : dialogKind === "compare" ? "Compare periods" : dialogKind === "appTime" ? "App time" : "";
  const dialogResetKey = dialogKind === "day" ? `${dialogKind}:${selectedDay?.date ?? ""}` : dialogKind ?? "";
  const flowEntries = flow.reduce((sum, slice) => sum + slice.value, 0);

  return <main className="page insights-page press-insights ip-page">
    <div className="ip-controls">
      <div className="ip-period-nav" role="group" aria-label="Period">
        {periodNavigation ? (
          <button
            type="button"
            className="ip-round-button"
            aria-label={range === "day" ? "Previous day" : "Previous period"}
            aria-disabled={!previousThrough || undefined}
            onClick={() => previousThrough && onThrough?.(previousThrough)}
          >
            <ChevronLeft size={17} aria-hidden="true" />
          </button>
        ) : null}
        {periodNavigation && onThrough ? (
          <InsightDatePicker
            value={throughValue}
            maxDate={maxDate}
            onSelect={onThrough}
            label={periodLabel}
          />
        ) : (
          <b className="ip-period-static">{periodLabel}</b>
        )}
        {periodNavigation ? (
          <button
            type="button"
            className="ip-round-button"
            aria-label={range === "day" ? "Next day" : "Next period"}
            aria-disabled={!nextThrough || undefined}
            onClick={() => nextThrough && onThrough?.(nextThrough)}
          >
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        ) : null}
        {range === "day" && viewingPast ? <button type="button" className="ip-link-button ip-go-today" onClick={() => onThrough?.(currentDate!)}>Go to today</button> : null}
        {refreshing ? <span className="ip-refreshing" role="status"><RefreshCw size={13} aria-hidden="true" /> Refreshing…</span> : null}
      </div>
      <nav className="ip-range" aria-label="Insight range">
        {(["day", "7d", "30d"] as const).map((value) => (
          <button key={value} type="button" aria-pressed={range === value} onClick={() => selectRange(value)}>
            {value === "day" ? (range === "day" && viewingPast ? "Day" : "Today") : value === "7d" ? "7 days" : "30 days"}
          </button>
        ))}
      </nav>
    </div>

    {loading && !data ? (
      <PressInsightsSkeleton />
    ) : data ? (
      <>
        {data.freshness.stale ? (
          <Notice tone="warning" icon={Clock3}>Task sync delayed{staleAt ? `. These numbers are from ${formatWorkOsDateTime(staleAt)}` : ""}</Notice>
        ) : null}

        {!hasRecord ? (
          <section className="ip-state-card" aria-labelledby="insights-empty-title">
            <InsightsStatePrint />
            <div>
              <h2 id="insights-empty-title">No work recorded in this range</h2>
              <p>Your focus, check-ins, completed tasks, evidence, and observed time will appear here as you record them. Activity alone doesn’t prove task completion.</p>
            </div>
            <button type="button" className="ip-primary-button" onClick={onOpenToday}>Open My Day</button>
          </section>
        ) : (
          <>
            <section className="ip-ticket" aria-label="Period summary">
              <div className="ip-graph">
                <nav className="ip-metrics" aria-label="Chart metric">
                  {INSIGHT_METRICS.map((item) => {
                    const Icon = METRIC_ICONS[item.key];
                    return (
                      <button key={item.key} type="button" aria-pressed={metric === item.key} onClick={() => setMetric(item.key)}>
                        <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
                        {item.label}
                      </button>
                    );
                  })}
                </nav>
                <div className="ip-total" aria-live="polite" data-metric={metric}>
                  <strong>{formatInsightMetricValue(currentTotal, metric)}</strong>
                  <div>
                    <h2>{metricDefinition.label}</h2>
                    <p>{comparisonCopy}</p>
                  </div>
                </div>
                <MetricDayChart
                  key={`${data.from}:${data.through}`}
                  days={data.days}
                  metric={metric}
                  selectedDate={selectedDay?.date ?? ""}
                  onSelect={selectDay}
                />
                {selectedDay ? (
                  <div className="ip-pick">
                    <div aria-live="polite" aria-atomic="true">
                      <b>{formatWeekdayShortMonth(selectedDay.date)}</b>
                      <p>
                        {selectedDay.tasksCompleted} {selectedDay.tasksCompleted === 1 ? "task" : "tasks"} completed · {formatInsightDuration(selectedDay.observedSeconds)} in sessions · {selectedDay.updates} {selectedDay.updates === 1 ? "check-in" : "check-ins"}
                      </p>
                    </div>
                    {data.days.length > 1 ? <><button
                      type="button"
                      className="ip-round-button ip-day-step"
                      aria-label="Previous day"
                      aria-disabled={selectedIndex <= 0 || undefined}
                      onClick={() => data.days[selectedIndex - 1] && selectDay(data.days[selectedIndex - 1]!.date)}
                    >
                      <ChevronLeft size={17} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="ip-round-button ip-day-step"
                      aria-label="Next day"
                      aria-disabled={selectedIndex >= data.days.length - 1 || undefined}
                      onClick={() => data.days[selectedIndex + 1] && selectDay(data.days[selectedIndex + 1]!.date)}
                    >
                      <ChevronRight size={17} aria-hidden="true" />
                    </button></> : null}
                    <button type="button" className="ip-open" onClick={() => openDay()}>
                      View day <ArrowUpRight size={16} aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
              </div>

              <aside className="ip-plan" aria-label="Selected day plan progress">
                <div className="ip-plan-head">
                  <div>
                    <h2>Plan progress</h2>
                    <p className="ip-plan-date">
                      {selectedDay ? formatWeekdayShortMonth(selectedDay.date) : "—"}
                      {selectedPlan && selectedPlan.planStatus !== "none" && selectedPlan.planStatus !== "confirmed" ? ` · ${planStatusLabel(selectedPlan.planStatus)}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="ip-icon-button ip-plan-open"
                    aria-label={selectedDay ? `Open day record for ${formatWeekdayShortMonth(selectedDay.date)}` : "Open day record"}
                    onClick={() => openDay()}
                  >
                    <ArrowUpRight size={17} aria-hidden="true" />
                  </button>
                </div>
                {selectedDay && selectedPlan ? (
                  <>
                    <Seal
                      key={`${data.from}:${data.through}`}
                      percent={selectedPlan.percent}
                      label={selectedPlan.state === "none" ? "No plan recorded" : selectedPlan.state === "empty" ? "No planned tasks recorded" : `${selectedPlan.percent}% plan progress`}
                    />
                    <div className="ip-plan-copy" aria-live="polite" aria-atomic="true">
                      {selectedPlan.state === "recorded" ? (
                        <>
                          <p><b>{selectedPlan.completed} of {selectedPlan.planned}</b> planned tasks completed</p>
                          {selectedPlan.outsidePlan ? (
                            <small>{selectedPlan.outsidePlan} additional {selectedPlan.outsidePlan === 1 ? "task" : "tasks"} completed outside the plan</small>
                          ) : null}
                        </>
                      ) : selectedPlan.state === "empty" ? (
                        <>
                          <p><b>No planned tasks recorded</b></p>
                          {selectedPlan.outsidePlan ? (
                            <small>{selectedPlan.outsidePlan} additional {selectedPlan.outsidePlan === 1 ? "task" : "tasks"} completed outside the plan</small>
                          ) : null}
                        </>
                      ) : (
                        <>
                          <p><b>No plan recorded</b></p>
                          <small>{selectedDay.tasksCompleted > 0 ? `${selectedDay.tasksCompleted} ${selectedDay.tasksCompleted === 1 ? "task" : "tasks"} completed` : "No tasks completed"}</small>
                        </>
                      )}
                    </div>
                    <Barcode />
                  </>
                ) : null}
              </aside>
            </section>

            <div className="ip-links">
              <button type="button" onClick={() => openDialog("compare")}>
                <ChartNoAxesColumn size={30} strokeWidth={1.65} aria-hidden="true" />
                <span>Compare periods<small>{comparison ? `Against ${previousPeriodLabel}` : "No earlier period available"}</small></span>
                <ArrowUpRight size={17} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => openDialog("appTime")}>
                <Disc3 size={30} strokeWidth={1.65} aria-hidden="true" />
                <span>App time<small>{activity.trackedMinutes > 0 ? `${formatInsightDuration(activity.trackedMinutes * 60)} recorded` : "Worktivity app & site time"}</small></span>
                <ArrowUpRight size={17} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => openDialog("daily")}>
                <List size={30} strokeWidth={1.65} aria-hidden="true" />
                <span>Daily breakdown<small>All {dayCount} {dayCount === 1 ? "day" : "days"} · newest first</small></span>
                <ArrowUpRight size={17} aria-hidden="true" />
              </button>
            </div>

            {data.brief.nextFocus[0] ? (
              <div className="ip-next-focus">
                <div>
                  <span>Next focus</span>
                  <p>{data.brief.nextFocus[0]}</p>
                </div>
                <button type="button" className="ip-secondary-button" onClick={onOpenToday}>
                  Open My Day <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
            ) : null}

            <InsightSynthesisCard state={synthesis} onSynthesize={synthesize} />

            <section className="ip-record" aria-labelledby="ip-record-title">
              <header className="ip-record-head">
                <div>
                  <h2 id="ip-record-title">Supporting record</h2>
                  <p>Plan reliability, rhythm, mix, closing attention and sources for {formatInsightPeriod(data.from, data.through)}.</p>
                </div>
              </header>

              <details className="ip-fold">
                <summary>
                  <span>Plan reliability</span>
                  <small>{rangeSummary?.commitmentRate != null ? `${rangeSummary.commitmentRate}% of planned tasks` : "No planned tasks"}{timing?.percent != null ? ` · ${timing.percent}% on time` : " · no dated completions"}</small>
                  <ChevronRight size={17} aria-hidden="true" />
                </summary>
                <div className="ip-fold-body">
                  <div className="ip-period-plan">
                    <div>
                      <small>Period plan completion</small>
                      <strong>{rangeSummary?.commitmentRate != null ? `${rangeSummary.commitmentRate}%` : "—"}</strong>
                    </div>
                    <p>
                      {periodPlan.planned > 0
                        ? `${periodPlan.completed} of ${periodPlan.planned} planned tasks completed across this period.`
                        : "No planned tasks were recorded in this period."}
                      {" "}The daily seal follows the selected day; this total covers the full range.
                    </p>
                  </div>
                  <PlanReliability rows={reliabilityRows} />
                  <p className="ip-note">Undated work is never classified either way.</p>
                </div>
              </details>

              <details className="ip-fold">
                <summary>
                  <span>Work rhythm</span>
                  <small>{pauseShare === null ? "Focus, check-ins, completed tasks, closing streak" : `Paused share ${pauseShare}% of observed + paused time`}</small>
                  <ChevronRight size={17} aria-hidden="true" />
                </summary>
                <div className="ip-fold-body">
                  {range === "7d" ? (
                    <div className="ip-chart-block">
                      <p className="ip-chart-title">Tasks completed and plan completion · weekdays only</p>
                      <DailyRhythmStrip points={series} rangeLabel={rangeLabel} />
                    </div>
                  ) : range === "30d" ? (
                    <>
                      <div className="ip-chart-block">
                        <p className="ip-chart-title">Observed session time and plan completion · weekdays only, separate scales</p>
                        <TrendChart points={series} rangeLabel={rangeLabel} />
                      </div>
                      <div className="ip-chart-block">
                        <p className="ip-chart-title">Tasks completed per day</p>
                        <HeatmapGrid cells={heatmap} rangeLabel={rangeLabel} />
                      </div>
                    </>
                  ) : (
                    <p className="ip-empty-note">A single day has no trend chart. Its exact values are in the ticket and day record.</p>
                  )}
                  {chips.length ? <ConsistencyChips chips={chips} /> : <p className="ip-empty-note">No rhythm signals were recorded in this range yet.</p>}
                </div>
              </details>

              <details className="ip-fold">
                <summary>
                  <span>Record mix &amp; check-in types</span>
                  <small>{flowEntries} entries · {hasUpdateChart ? `${blockedTotal} blocker report${blockedTotal === 1 ? "" : "s"}` : "No check-ins"}</small>
                  <ChevronRight size={17} aria-hidden="true" />
                </summary>
                <div className="ip-fold-body">
                  <div className="ip-subsection">
                    <h3><Layers size={16} aria-hidden="true" /> Record mix</h3>
                    <FlowStages slices={flow} ariaLabel={`Record mix for ${rangeLabel}: ${flow.map((slice) => `${slice.label} ${slice.value}`).join(", ")}`} />
                    <p className="ip-note">Shares of the range&apos;s recorded items on one 0–100% scale; it shows the mix, not steps from one to the next. Carry-over is counted once at the end, so it stays under Closing attention.</p>
                  </div>
                  <div className="ip-subsection">
                    <h3><MessageSquareText size={16} aria-hidden="true" /> Check-in types</h3>
                    {hasUpdateChart ? <UpdateKindChart slices={updateSlices} /> : <p className="ip-empty-note">No check-ins recorded in this range.</p>}
                    <p className="ip-note">Check-in types come from the employee&apos;s own recorded check-ins. Blockers and priority changes remain separate; blocker reports are not confirmed unresolved blockers.</p>
                  </div>
                </div>
              </details>

              <details className="ip-fold">
                <summary>
                  <span>Closing attention</span>
                  <small>{carryOverCount} carried over · {closingOverdue} overdue · {blockedTotal} blocker report{blockedTotal === 1 ? "" : "s"}</small>
                  <ChevronRight size={17} aria-hidden="true" />
                </summary>
                <div className="ip-fold-body">
                  <dl className="ip-attention-grid">
                    <div>
                      <dt>Carry-over at close</dt>
                      <dd>{carryOverCount}</dd>
                      <p>Still open at the close of the period; not summed across days.</p>
                    </div>
                    <div>
                      <dt>Overdue at close</dt>
                      <dd>{closingOverdue}</dd>
                      <p>Open tasks past their due date at the end of the period.</p>
                    </div>
                    <div>
                      <dt>Blockers reported</dt>
                      <dd>{blockedTotal}</dd>
                      <p>Reports in check-ins, not confirmed unresolved blockers.</p>
                    </div>
                    <div>
                      <dt>Deferred plan items</dt>
                      <dd>{data.totals.deferred ?? 0}</dd>
                      <p>Explicitly deferred across the period.</p>
                    </div>
                  </dl>
                  <p className="ip-note">Recorded on the day without a due date: {data.totals.unplanned ?? 0}. That count is narrower than all work outside a plan.</p>
                </div>
              </details>

              <details className="ip-fold">
                <summary>
                  <span>Evidence &amp; sources</span>
                  <small>{data.totals.outputEvidence} evidence record{data.totals.outputEvidence === 1 ? "" : "s"} · {activity.trackedMinutes > 0 ? `${formatInsightDuration(activity.trackedMinutes * 60)} app time` : "No app time"}</small>
                  <ChevronRight size={17} aria-hidden="true" />
                </summary>
                <div className="ip-fold-body">
                  <div className="ip-subsection">
                    <h3><FileText size={16} aria-hidden="true" /> Evidence &amp; context</h3>
                    <EvidenceSources data={data} />
                  </div>
                  {activity.trackedMinutes > 0 ? (
                    <div className="ip-evidence-activity">
                      <div>
                        <p className="ip-chart-title">App &amp; site distribution</p>
                        <ActivityDonut
                          ariaLabel={`Tracked app and site distribution for ${rangeLabel}`}
                          items={activity.apps}
                          total={activity.trackedMinutes}
                        />
                        <p className="ip-note">App and site time gives context. It doesn&apos;t measure productivity or confirm task completion.</p>
                      </div>
                      {series.some((point) => (point.trackedMinutes ?? 0) > 0) ? (
                        <div>
                          <p className="ip-chart-title">Tracked minutes · weekdays</p>
                          <ScrollFadeRegion label="Tracked time by weekday" maxHeight={240}>
                            <TrackedBars points={series} rangeLabel={rangeLabel} />
                          </ScrollFadeRegion>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </details>
            </section>

            <InsightDialog
              open={dialogKind !== null}
              onClose={closeDialog}
              title={dialogTitle}
              size={dialogKind === "compare" || dialogKind === "appTime" ? "wide" : "medium"}
              resetKey={dialogResetKey}
            >
              {dialogKind === "day" && selectedDay ? (
                <DayRecordPanel
                  day={selectedDay}
                  days={data.days}
                  onSelectDate={selectDay}
                  onReference={handleReference}
                  onCorrect={handleCorrect}
                  onOpenDailyBreakdown={() => openDialog("daily")}
                  onOpenAppTime={() => openDialog("appTime")}
                />
              ) : null}
              {dialogKind === "daily" ? (
                <DailyBreakdownPanel
                  data={data}
                  selectedDate={selectedDay?.date ?? ""}
                  onSelectDay={(date) => openDay(date)}
                />
              ) : null}
              {dialogKind === "compare" ? <ComparePeriodsPanel data={data} /> : null}
              {dialogKind === "appTime" ? <AppTimePanel data={data} /> : null}
            </InsightDialog>
          </>
        )}
      </>
    ) : (
      <section className="ip-state-card" role="alert" aria-labelledby="insights-unavailable-title">
        <InsightsStatePrint />
        <div>
          <h2 id="insights-unavailable-title">Insights couldn’t load</h2>
          <p>Check your connection.</p>
        </div>
        {onRetry ? <button type="button" className="ip-primary-button" onClick={onRetry}>Try again</button> : null}
      </section>
    )}
  </main>;
}
