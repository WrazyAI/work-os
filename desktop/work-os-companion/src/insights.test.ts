import { describe, expect, it } from "vitest";
import {
  comparablePeriod,
  consistencyChips,
  dailyPlanProgress,
  flowBreakdown,
  formatInsightDayHeading,
  formatInsightDayShort,
  formatInsightDuration,
  formatInsightMetricComparison,
  formatInsightMetricValue,
  formatInsightPeriod,
  heatmapCells,
  heatmapColumns,
  insightAppTime,
  insightChartData,
  insightComparisonRows,
  insightMetricValue,
  insightRangeLength,
  insightRangeSummary,
  insightSeries,
  niceCeil,
  niceTicks,
  onTimeRate,
  periodDeltas,
  planStatusLabel,
  sharePercent,
  shiftInsightPeriod,
  trendAxis,
  trendLineSegments,
  trendSummary,
  updateKindBreakdown,
} from "./insights";
import type { DayData, InsightDay, InsightsData } from "./types";

const baseDay: DayData = {
  at: "2026-08-18T19:30:00.000Z",
  shiftDate: "2026-08-18",
  shift: null,
  prompt: { kind: null, nextPromptAt: null, required: false, reason: "" },
  tasks: [], evidence: [], proposals: [], report: null, session: null, plan: null,
};

describe("live insight chart data", () => {
  it("uses server-derived signals and task completion", () => {
    const result = insightChartData({
      ...baseDay,
      signals: { employeeUpdates: 4, outputEvidence: 2, activityContext: 1, completedTasks: 3, openTasks: 1 },
    });
    expect(result.signals.map((item) => item.percent)).toEqual([100, 50, 25]);
    expect(result.completedPercent).toBe(75);
  });

  it("renders a truthful zero state without NaN geometry", () => {
    const result = insightChartData(baseDay);
    expect(result.signals.every((item) => item.percent === 0)).toBe(true);
    expect(result.completedPercent).toBe(0);
  });
});

const day = (overrides: Partial<InsightDay>): InsightDay => ({
  date: "2026-08-18",
  observedSeconds: 14400,
  pausedSeconds: 1200,
  planStatus: "confirmed",
  planned: 4,
  plannedCompleted: 3,
  carryOver: 0,
  overdue: 0,
  updates: 2,
  outputEvidence: 1,
  activityContext: 1,
  tasksCompleted: 3,
  tasksOpen: 1,
  references: [],
  ...overrides,
});

describe("insight chart builders", () => {
  it("keeps per-day units separate and never invents a completion rate", () => {
    const series = insightSeries([day({ date: "2026-08-17" }), day({ date: "2026-08-18", planned: 0, plannedCompleted: 0, observedSeconds: 5400 })]);
    expect(series[0].observedMinutes).toBe(240);
    expect(series[0].completionPercent).toBe(75);
    expect(series[1].completionPercent).toBeNull();
    expect(series.every((point) => Number.isFinite(point.observedMinutes))).toBe(true);
  });

  it("leaves weekend calendar days out of the daily chart", () => {
    const series = insightSeries([
      day({ date: "2026-08-14" }),
      day({ date: "2026-08-15" }),
      day({ date: "2026-08-16" }),
      day({ date: "2026-08-17" }),
    ]);
    expect(series.map((point) => point.date)).toEqual(["2026-08-14", "2026-08-17"]);
  });

  it("rounds axis maxima to readable values", () => {
    expect(niceCeil(0)).toBe(0);
    expect(niceCeil(1.4)).toBe(2);
    expect(niceCeil(7)).toBe(10);
    expect(niceCeil(23)).toBe(50);
    expect(niceTicks(0)).toEqual([0]);
    expect(niceTicks(8)).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(240)).toEqual([0, 50, 100, 150, 200, 250]);
  });

  it("breaks the work mix into completed, progress, deferred, carried, and unplanned", () => {
    const slices = flowBreakdown([day({ tasksCompleted: 3, progressed: 2, deferred: 1, carried: 2, unplanned: 1 })]);
    expect(slices.map((slice) => [slice.key, slice.value])).toEqual([["completed", 3], ["progressed", 2], ["deferred", 1], ["carried", 2], ["unplanned", 1]]);
  });

  it("rolls update kinds across the range and marks attention kinds", () => {
    const slices = updateKindBreakdown([
      day({ updatesByKind: { progress: 3, starting: 1, completionClaim: 0, blocked: 2, priorityChange: 1, unplannedWork: 0 } }),
      day({ updatesByKind: { progress: 1, starting: 0, completionClaim: 1, blocked: 0, priorityChange: 0, unplannedWork: 1 } }),
    ]);
    expect(slices.find((slice) => slice.key === "progress")?.value).toBe(4);
    expect(slices.find((slice) => slice.key === "blocked")).toMatchObject({ value: 2, attention: true });
    expect(slices.find((slice) => slice.key === "unplannedWork")).toMatchObject({ value: 1, attention: true });
    expect(updateKindBreakdown(null).every((slice) => slice.value === 0)).toBe(true);
    expect(updateKindBreakdown({ progress: 2, starting: 0, completionClaim: 0, blocked: 1, priorityChange: 0, unplannedWork: 0 }).find((slice) => slice.key === "blocked")?.value).toBe(1);
  });

  it("reports on-time rates only for outcomes that carried a due date", () => {
    expect(onTimeRate([day({ outcomesOnTime: 3, outcomesLate: 1 })])).toEqual({ onTime: 3, late: 1, total: 4, percent: 75 });
    expect(onTimeRate([day({ outcomesOnTime: 0, outcomesLate: 0 })]).percent).toBeNull();
  });

  it("compares the equal previous period without implying a score", () => {
    const deltas = periodDeltas(
      { tasksCompleted: 12, planned: 20, plannedCompleted: 16, updates: 6, outcomesLate: 2, observedSeconds: 36000, trackedMinutes: 300 },
      { tasksCompleted: 8, planned: 20, plannedCompleted: 14, updates: 6, outcomesLate: 4, observedSeconds: 32400, trackedMinutes: 420 },
    );
    expect(deltas.find((stat) => stat.key === "tasksCompleted")).toMatchObject({ delta: 4, unit: "count", goodDirection: true });
    expect(deltas.find((stat) => stat.key === "plannedCompleted")).toMatchObject({ current: 80, previous: 70, delta: 10, unit: "percent" });
    expect(deltas.find((stat) => stat.key === "outcomesLate")).toMatchObject({ delta: -2, goodDirection: false });
    expect(deltas.find((stat) => stat.key === "observedMinutes")).toMatchObject({ current: 600, previous: 540, delta: 60, goodDirection: null });
    expect(deltas.find((stat) => stat.key === "trackedMinutes")?.delta).toBe(-120);
    expect(periodDeltas(null, null)).toEqual([]);
  });

  it("lays days out on a Monday-first calendar heatmap", () => {
    const days = [day({ date: "2026-08-17", tasksCompleted: 0 }), day({ date: "2026-08-18", tasksCompleted: 1 }), day({ date: "2026-08-19", tasksCompleted: 3 }), day({ date: "2026-08-24", tasksCompleted: 6 })];
    const cells = heatmapCells(days);
    expect(cells.map((cell) => [cell.weekday, cell.weekIndex, cell.bucket])).toEqual([[0, 0, 0], [1, 0, 1], [2, 0, 3], [0, 1, 4]]);
    expect(heatmapCells([])).toEqual([]);
  });

  it("groups heatmap cells into fixed seven-day columns with month labels", () => {
    const cells = heatmapCells([
      day({ date: "2026-08-31", tasksCompleted: 1 }),
      day({ date: "2026-09-01", tasksCompleted: 2 }),
      day({ date: "2026-09-07", tasksCompleted: 3 }),
    ]);
    const columns = heatmapColumns(cells);
    expect(columns).toHaveLength(2);
    expect(columns.every((column) => column.days.length === 7)).toBe(true);
    expect(columns[0].monthLabel).toBe("Aug");
    expect(columns[1].monthLabel).toBe("Sep");
    expect(columns[0].days[0]?.date).toBe("2026-08-31");
    expect(columns[0].days[1]?.date).toBe("2026-09-01");
    expect(columns[1].days[0]?.date).toBe("2026-09-07");
    expect(columns[1].days[1]).toBeNull();
    expect(heatmapColumns([])).toEqual([]);
  });

  it("scales the trend axis to round hour ticks with aligned percentages", () => {
    const axis = trendAxis(387);
    expect(axis.max).toBe(480);
    expect(axis.ticks).toEqual([0, 120, 240, 360, 480]);
    expect(axis.percents).toEqual([0, 25, 50, 75, 100]);
    expect(axis.ticks[axis.ticks.length - 1]).toBe(axis.max);
    expect(axis.ticks.every((tick) => tick <= axis.max)).toBe(true);
    const short = trendAxis(47);
    expect(short.max).toBe(80);
    expect(short.ticks).toEqual([0, 20, 40, 60, 80]);
    const empty = trendAxis(0);
    expect(empty.max).toBeGreaterThan(0);
    expect(empty.ticks[0]).toBe(0);
    expect(empty.percents).toEqual([0, 25, 50, 75, 100]);
  });

  it("breaks the completion line at days without planned commitments", () => {
    const series = insightSeries([
      day({ date: "2026-08-17", planned: 4, plannedCompleted: 2 }),
      day({ date: "2026-08-18", planned: 4, plannedCompleted: 4 }),
      day({ date: "2026-08-19", planned: 0, plannedCompleted: 0 }),
      day({ date: "2026-08-20", planned: 4, plannedCompleted: 1 }),
    ]);
    const segments = trendLineSegments(series);
    expect(segments).toHaveLength(2);
    expect(segments[0].points).toEqual([{ index: 0, percent: 50 }, { index: 1, percent: 100 }]);
    expect(segments[1].points).toEqual([{ index: 3, percent: 25 }]);
    expect(trendLineSegments([])).toEqual([]);
  });

  it("summarises the trend without counting empty days as zero performance", () => {
    const series = insightSeries([
      day({ date: "2026-08-17", observedSeconds: 7200, planned: 2, plannedCompleted: 1 }),
      day({ date: "2026-08-18", observedSeconds: 0, planned: 0, plannedCompleted: 0 }),
      day({ date: "2026-08-19", observedSeconds: 14400, planned: 2, plannedCompleted: 2 }),
    ]);
    const summary = trendSummary(series);
    expect(summary.peak).toMatchObject({ date: "2026-08-19", observedMinutes: 240 });
    expect(summary.averageMinutes).toBe(180);
    expect(summary.zeroDays).toBe(1);
    expect(summary.recordedDays).toBe(2);
    expect(summary.averageCompletionPercent).toBe(75);
    expect(trendSummary([])).toMatchObject({ peak: null, averageMinutes: 0, zeroDays: 0, averageCompletionPercent: null });
  });

  it("uses closing backlog snapshots and recorded-day averages for the hero", () => {
    const currentDays = [
      day({ date: "2026-08-17", observedSeconds: 7200, carryOver: 7, carried: 7, overdue: 2 }),
      day({ date: "2026-08-18", observedSeconds: 0, carryOver: 6, carried: 6, overdue: 1 }),
      day({ date: "2026-08-19", observedSeconds: 14400, carryOver: 4, carried: 4, overdue: 1 }),
    ];
    const previousDays = [
      day({ date: "2026-08-14", carryOver: 3, carried: 3 }),
      day({ date: "2026-08-15", carryOver: 5, carried: 5 }),
      day({ date: "2026-08-16", carryOver: 6, carried: 6 }),
    ];
    const summary = insightRangeSummary({
      range: "7d",
      from: "2026-08-13",
      through: "2026-08-19",
      days: currentDays,
      totals: { ...day({}), observedSeconds: 21600, planned: 10, plannedCompleted: 8, tasksCompleted: 6 } as any,
      comparison: { range: "7d", from: "2026-08-06", through: "2026-08-12", days: previousDays, totals: { ...day({}), planned: 10, plannedCompleted: 7 } as any },
      brief: { generated: false, summary: "", wins: [], attention: [], nextFocus: [], referenceIds: [] },
      freshness: { niftySyncedAt: null, worktivityObservedAt: null },
    });
    expect(summary.recordedDays).toBe(2);
    expect(summary.averageObservedSeconds).toBe(10800);
    expect(summary.commitmentRate).toBe(80);
    expect(summary.commitmentRateDelta).toBe(10);
    expect(summary.closingCarryOver).toBe(4);
    expect(summary.carryOverDelta).toBe(-2);
    expect(summary.closingOverdue).toBe(1);
  });

  it("computes range shares without dividing by zero", () => {
    expect(sharePercent(25, 100)).toBe(25);
    expect(sharePercent(1, 3)).toBe(33);
    expect(sharePercent(5, 0)).toBe(0);
    expect(sharePercent(Number.NaN, 10)).toBe(0);
    expect(sharePercent(200, 100)).toBe(100);
  });

  it("summarises consistency without falling back to a score", () => {
    const chips = consistencyChips(
      { dayCount: 7, daysWithGoal: 5, daysWithUpdate: 4, daysWithCompletion: 6, currentStreak: 3, commitmentRate: 72, bestDay: { date: "2026-08-16", tasksCompleted: 5 } },
      [day({})],
    );
    expect(chips.map((chip) => chip.key)).toEqual(["goal", "update", "completion", "streak", "commitments", "best"]);
    expect(chips.find((chip) => chip.key === "commitments")?.value).toBe("72%");
    const fallback = consistencyChips(null, [day({ goalSet: true, updates: 0 }), day({ goalSet: false, updates: 2 })]);
    expect(fallback.find((chip) => chip.key === "goal")?.value).toBe("1/2");
    expect(fallback.find((chip) => chip.key === "update")?.value).toBe("1/2");
  });
});

function insightsData(overrides: Partial<InsightsData> = {}): InsightsData {
  const current = [
    day({ date: "2026-09-04", tasksCompleted: 0, observedSeconds: 0, planned: 0, plannedCompleted: 0, updates: 0, carried: 0, overdue: 0, outputEvidence: 0, trackedMinutes: 0 }),
    day({ date: "2026-09-05", tasksCompleted: 0, observedSeconds: 0, planned: 0, plannedCompleted: 0, updates: 0, carried: 0, overdue: 0, outputEvidence: 0, trackedMinutes: 0 }),
    day({ date: "2026-09-06", tasksCompleted: 0, observedSeconds: 0, planned: 0, plannedCompleted: 0, updates: 0, carried: 0, overdue: 0, outputEvidence: 0, trackedMinutes: 0 }),
    day({ date: "2026-09-07", tasksCompleted: 5, observedSeconds: 24000, planned: 4, plannedCompleted: 4, updates: 3, carried: 1, overdue: 0, outputEvidence: 2, trackedMinutes: 180, updatesByKind: { progress: 2, starting: 0, completionClaim: 0, blocked: 1, priorityChange: 0, unplannedWork: 0 } }),
    day({ date: "2026-09-08", tasksCompleted: 3, observedSeconds: 12000, planned: 4, plannedCompleted: 2, updates: 1, carried: 2, overdue: 1, outputEvidence: 1, trackedMinutes: 60, updatesByKind: { progress: 1, starting: 0, completionClaim: 0, blocked: 0, priorityChange: 0, unplannedWork: 0 } }),
    day({ date: "2026-09-09", tasksCompleted: 0, observedSeconds: 0, planned: 0, plannedCompleted: 0, updates: 0, carried: 2, overdue: 1, outputEvidence: 0, trackedMinutes: 0 }),
    day({ date: "2026-09-10", tasksCompleted: 2, observedSeconds: 7200, planned: 3, plannedCompleted: 1, updates: 2, carried: 1, overdue: 0, outputEvidence: 0, trackedMinutes: 90, updatesByKind: { progress: 1, starting: 1, completionClaim: 0, blocked: 0, priorityChange: 0, unplannedWork: 0 } }),
  ];
  const previous = [
    day({ date: "2026-08-31", tasksCompleted: 0, observedSeconds: 0, planned: 0, plannedCompleted: 0, updates: 0, carried: 0, overdue: 0, outputEvidence: 0, trackedMinutes: 0 }),
    day({ date: "2026-09-01", tasksCompleted: 0, observedSeconds: 0, planned: 0, plannedCompleted: 0, updates: 0, carried: 0, overdue: 0, outputEvidence: 0, trackedMinutes: 0 }),
    day({ date: "2026-09-02", tasksCompleted: 0, observedSeconds: 0, planned: 0, plannedCompleted: 0, updates: 0, carried: 0, overdue: 0, outputEvidence: 0, trackedMinutes: 0 }),
    day({ date: "2026-09-03", tasksCompleted: 2, observedSeconds: 14400, planned: 3, plannedCompleted: 2, updates: 1, carried: 0, overdue: 0, outputEvidence: 1, trackedMinutes: 120 }),
    day({ date: "2026-09-04", tasksCompleted: 1, observedSeconds: 3600, planned: 2, plannedCompleted: 1, updates: 1, carried: 1, overdue: 0, outputEvidence: 0, trackedMinutes: 0 }),
    day({ date: "2026-09-05", tasksCompleted: 0, observedSeconds: 0, planned: 0, plannedCompleted: 0, updates: 0, carried: 1, overdue: 1, outputEvidence: 0, trackedMinutes: 0 }),
    day({ date: "2026-09-06", tasksCompleted: 0, observedSeconds: 0, planned: 1, plannedCompleted: 0, updates: 0, carried: 1, overdue: 1, outputEvidence: 0, trackedMinutes: 0 }),
  ];
  const sum = (rows: InsightDay[], key: keyof InsightDay) => rows.reduce((total, row) => total + Number(row[key] ?? 0), 0);
  const totalsOf = (rows: InsightDay[]) => ({
    observedSeconds: sum(rows, "observedSeconds"), pausedSeconds: sum(rows, "pausedSeconds"),
    planned: sum(rows, "planned"), plannedCompleted: sum(rows, "plannedCompleted"),
    carryOver: sum(rows, "carryOver"), overdue: sum(rows, "overdue"), updates: sum(rows, "updates"),
    outputEvidence: sum(rows, "outputEvidence"), activityContext: sum(rows, "activityContext"),
    trackedMinutes: sum(rows, "trackedMinutes"), tasksCompleted: sum(rows, "tasksCompleted"),
    tasksOpen: sum(rows, "tasksOpen"), completed: sum(rows, "completed"), progressed: sum(rows, "progressed"),
    deferred: sum(rows, "deferred"), carried: sum(rows, "carried"), unplanned: sum(rows, "unplanned"),
    outcomesOnTime: sum(rows, "outcomesOnTime"), outcomesLate: sum(rows, "outcomesLate"),
    sessionCorrections: sum(rows, "sessionCorrections"),
  });
  return {
    range: "7d",
    from: current[0]!.date,
    through: current.at(-1)!.date,
    days: current,
    totals: totalsOf(current) as InsightsData["totals"],
    comparison: { range: "7d", from: previous[0]!.date, through: previous.at(-1)!.date, days: previous, totals: totalsOf(previous) as NonNullable<InsightsData["comparison"]>["totals"] },
    brief: { generated: false, summary: "", wins: [], attention: [], nextFocus: [], referenceIds: [] },
    freshness: { niftySyncedAt: null, worktivityObservedAt: null },
    ...overrides,
  };
}

describe("Press insights presentation helpers", () => {
  it("knows range lengths, period labels and truthful period steps", () => {
    expect(insightRangeLength("day")).toBe(1);
    expect(insightRangeLength("7d")).toBe(7);
    expect(insightRangeLength("30d")).toBe(30);
    expect(shiftInsightPeriod("7d", "2026-09-14", -1)).toBe("2026-09-07");
    expect(shiftInsightPeriod("30d", "2026-09-14", -1)).toBe("2026-08-15");
    expect(shiftInsightPeriod("day", "2026-09-14", -1)).toBe("2026-09-13");
    expect(shiftInsightPeriod("7d", "2026-09-14", 1, "2026-09-21")).toBe("2026-09-21");
    expect(shiftInsightPeriod("7d", "2026-09-14", 1, "2026-09-20")).toBeNull();
    expect(shiftInsightPeriod("7d", "2026-09-21", 1, "2026-09-21")).toBeNull();
    expect(shiftInsightPeriod("7d", "not-a-date", -1)).toBeNull();
  });

  it("formats period ranges in letter months and handles single/cross-year ranges", () => {
    expect(formatInsightPeriod("2026-09-07", "2026-09-13")).toBe("Sep 7 – Sep 13, 2026");
    expect(formatInsightPeriod("2026-09-12", "2026-09-12")).toBe("Sep 12, 2026");
    expect(formatInsightPeriod("2025-12-28", "2026-01-03")).toBe("Dec 28, 2025 – Jan 3, 2026");
    expect(formatInsightPeriod("", "2026-09-13")).toBe("—");
    expect(formatInsightDayHeading("2026-09-12")).toBe("Saturday, September 12");
    expect(formatInsightDayShort("2026-09-12")).toBe("Sat, Sep 12");
  });

  it("formats metric totals and comparisons with exact units", () => {
    expect(insightMetricValue({ tasksCompleted: 3, observedSeconds: 7200, updates: 2 }, "tasks")).toBe(3);
    expect(insightMetricValue({ tasksCompleted: 3, observedSeconds: 7200, updates: 2 }, "session")).toBe(7200);
    expect(insightMetricValue({ tasksCompleted: 3, observedSeconds: 7200, updates: 2 }, "checkins")).toBe(2);
    expect(formatInsightMetricValue(7200, "session")).toBe("2h 00m");
    expect(formatInsightMetricValue(0, "session")).toBe("0h 00m");
    expect(formatInsightMetricValue(48 * 60, "session")).toBe("0h 48m");
    expect(formatInsightDuration(0)).toBe("0h 00m");
    expect(formatInsightMetricValue(12, "tasks")).toBe("12");
    expect(formatInsightMetricComparison("tasks", 30, 24, "7d", true)).toBe("6 more than the previous 7 days");
    expect(formatInsightMetricComparison("tasks", 24, 30, "7d", true)).toBe("6 fewer than the previous 7 days");
    expect(formatInsightMetricComparison("tasks", 30, 30, "7d", true)).toBe("Same as the previous 7 days");
    expect(formatInsightMetricComparison("session", 30 * 3600, 24 * 3600, "30d", true)).toBe("6h 00m more than the previous 30 days");
    expect(formatInsightMetricComparison("tasks", 4, 0, "7d", true)).toBe("Up from 0 compared with the previous 7 days");
    expect(formatInsightMetricComparison("tasks", 4, 3, "7d", false)).toBe("No earlier period available to compare");
  });

  it("derives selected-day plan progress only from recorded plans", () => {
    expect(dailyPlanProgress(day({ planStatus: "none", planned: 3, plannedCompleted: 2, tasksCompleted: 2 }))).toEqual({
      state: "none", planStatus: "none", planned: 3, completed: 2, percent: null, outsidePlan: null,
    });
    expect(dailyPlanProgress(day({ planStatus: "confirmed", planned: 3, plannedCompleted: 3, tasksCompleted: 3 }))).toMatchObject({
      state: "recorded", planned: 3, completed: 3, percent: 100, outsidePlan: 0,
    });
    expect(dailyPlanProgress(day({ planStatus: "confirmed", planned: 3, plannedCompleted: 1, tasksCompleted: 2 }))).toMatchObject({
      state: "recorded", planned: 3, completed: 1, percent: 33, outsidePlan: 1,
    });
    expect(dailyPlanProgress(day({ planStatus: "closed", planned: 4, plannedCompleted: 0, tasksCompleted: 1 }))).toMatchObject({
      state: "recorded", planned: 4, completed: 0, percent: 0, outsidePlan: 1,
    });
    expect(dailyPlanProgress(day({ planStatus: "draft", planned: 0, plannedCompleted: 0, tasksCompleted: 2 }))).toEqual({
      state: "empty", planStatus: "draft", planned: 0, completed: 0, percent: null, outsidePlan: 2,
    });
    expect(dailyPlanProgress(day({ planStatus: "confirmed", planned: 3, plannedCompleted: 2, tasksCompleted: 1 }))).toMatchObject({ outsidePlan: 0 });
    expect(planStatusLabel("none")).toBe("No plan recorded");
    expect(planStatusLabel("draft")).toBe("Draft plan");
    expect(planStatusLabel("confirmed")).toBe("Confirmed plan");
    expect(planStatusLabel("closed")).toBe("Closed plan");
  });

  it("only treats a complete matching comparison window as comparable", () => {
    const data = insightsData();
    expect(comparablePeriod(data)).toBe(data.comparison);
    expect(comparablePeriod(insightsData({ comparison: undefined }))).toBeNull();
    expect(comparablePeriod(insightsData({ comparison: { ...data.comparison!, days: data.comparison!.days.slice(0, 3) } }))).toBeNull();
    expect(comparablePeriod(insightsData({ comparison: { ...data.comparison!, range: "30d" } }))).toBeNull();
  });

  it("builds truthful comparison rows with raw values, ratios and zero handling", () => {
    const data = insightsData();
    const rows = insightComparisonRows(data);
    const tasks = rows.find((row) => row.key === "tasksCompleted")!;
    expect(tasks).toMatchObject({
      label: "Tasks completed", currentDisplay: "10", previousDisplay: "3", deltaDisplay: "7 more", comparable: true,
    });
    const session = rows.find((row) => row.key === "observedSeconds")!;
    expect(session.currentDisplay).toBe("12h 00m");
    expect(session.previousDisplay).toBe("5h 00m");
    expect(session.deltaDisplay).toBe("7h 00m more");
    const plan = rows.find((row) => row.key === "planCompletion")!;
    expect(plan.currentDisplay).toBe("7 of 11 (64%)");
    expect(plan.previousDisplay).toBe("3 of 6 (50%)");
    expect(plan.deltaDisplay).toBe("14 percentage points higher");
    expect(plan.currentDetail).toContain("7 of 11");
    const onTime = rows.find((row) => row.key === "onTime")!;
    expect(onTime.currentDisplay).toBe("No dated completions");
    expect(onTime.comparable).toBe(true);
    expect(rows.find((row) => row.key === "closingCarryOver")).toMatchObject({ currentDisplay: "1", previousDisplay: "1", deltaDisplay: "No change" });
    expect(rows.find((row) => row.key === "blockersReported")).toMatchObject({ currentDisplay: "1", previousDisplay: "0", deltaDisplay: "Up from 0" });
    expect(rows.find((row) => row.key === "trackedMinutes")).toMatchObject({ currentDisplay: "5h 30m", previousDisplay: "2h 00m" });

    const missing = insightComparisonRows(insightsData({ comparison: undefined }));
    expect(missing.every((row) => !row.comparable && row.previousDisplay === "—" && row.deltaDisplay === null)).toBe(true);
    const zeroPlan = insightComparisonRows(insightsData({
      comparison: { ...data.comparison!, totals: { ...data.comparison!.totals, planned: 0, plannedCompleted: 0 } },
    }));
    expect(zeroPlan.find((row) => row.key === "planCompletion")?.deltaDisplay).toBeNull();
  });


  it("keeps missing Worktivity data out of the comparison delta", () => {
    const base = insightsData();
    const missingCurrent = {
      ...base,
      days: base.days.map((row) => ({ ...row, trackedMinutes: undefined, topApps: undefined })),
    };
    const currentRow = insightComparisonRows(missingCurrent).find((row) => row.key === "trackedMinutes")!;
    expect(currentRow).toMatchObject({
      currentDisplay: "No app data",
      previousDisplay: "2h 00m",
      deltaDisplay: null,
      barCurrent: null,
    });
    expect(currentRow.barPrevious).toBe(120 * 60);
    const missingPrevious = {
      ...base,
      comparison: {
        ...base.comparison!,
        days: base.comparison!.days.map((row) => ({ ...row, trackedMinutes: undefined, topApps: undefined })),
      },
    };
    const previousRow = insightComparisonRows(missingPrevious).find((row) => row.key === "trackedMinutes")!;
    expect(previousRow).toMatchObject({
      currentDisplay: "5h 30m",
      previousDisplay: "No app data",
      deltaDisplay: null,
      barPrevious: null,
    });
  });

  it("aggregates Worktivity app time without converting missing data to zero activity", () => {
    const result = insightAppTime([
      day({ date: "2026-09-07", trackedMinutes: 90, topApps: [{ name: "Figma", minutes: 50 }, { name: "Chrome", minutes: 40 }] }),
      day({ date: "2026-09-08", trackedMinutes: 30, topApps: [{ name: "Figma", minutes: 20 }, { name: "Slack", minutes: 10 }] }),
      day({ date: "2026-09-09", trackedMinutes: undefined, topApps: undefined }),
    ]);
    expect(result.trackedMinutes).toBe(120);
    expect(result.daysTracked).toBe(2);
    expect(result.apps).toEqual([
      { name: "Figma", minutes: 70 },
      { name: "Chrome", minutes: 40 },
      { name: "Slack", minutes: 10 },
    ]);
    expect(insightAppTime([day({ trackedMinutes: 0, topApps: [] })])).toEqual({ trackedMinutes: 0, apps: [], daysTracked: 0 });
  });
});
