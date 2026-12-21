import type { DayData, InsightComparison, InsightConsistency, InsightDay, InsightsData, InsightUpdateKinds } from "./types";
import { isWeekendDate } from "@wrazy/work-os-shared/calendar";
import { shiftWorkOsDate } from "./dateFormat";

export interface InsightSignal {
  label: string;
  value: number;
  percent: number;
}

export interface InsightChartData {
  signals: InsightSignal[];
  completedTasks: number;
  openTasks: number;
  completedPercent: number;
}

export function insightChartData(day: DayData | null): InsightChartData {
  const values = day?.signals ?? {
    employeeUpdates: 0,
    outputEvidence: day?.evidence.filter((item) => item.source !== "worktivity").length ?? 0,
    activityContext: day?.evidence.filter((item) => item.source === "worktivity").length ?? 0,
    completedTasks: day?.tasks.filter((item) => item.completed === true).length ?? 0,
    openTasks: day?.tasks.filter((item) => item.completed !== true).length ?? 0,
  };
  const rawSignals = [
    { label: "Employee updates", value: values.employeeUpdates },
    { label: "Output evidence", value: values.outputEvidence },
    { label: "Activity context", value: values.activityContext },
  ];
  const maxSignal = Math.max(1, ...rawSignals.map((item) => item.value));
  const totalTasks = values.completedTasks + values.openTasks;
  return {
    signals: rawSignals.map((item) => ({ ...item, percent: (item.value / maxSignal) * 100 })),
    completedTasks: values.completedTasks,
    openTasks: values.openTasks,
    completedPercent: totalTasks ? Math.round((values.completedTasks / totalTasks) * 100) : 0,
  };
}

/** Chart geometry helpers. Every series keeps its own unit and scale; nothing
 * here is ever combined into a composite score. */

export const durationLabel = (seconds: number) => `${Math.floor(seconds / 3600)}h ${Math.round((seconds % 3600) / 60)}m`;
export const minutesLabel = (minutes: number) => (minutes >= 60 ? `${Math.floor(minutes / 60)}h ${Math.round(minutes % 60)}m` : `${Math.round(minutes)}m`);

export interface InsightSeriesPoint {
  date: string;
  label: string;
  observedMinutes: number;
  planned: number;
  plannedCompleted: number;
  completionPercent: number | null;
  outcomes: number;
  updates: number;
  trackedMinutes: number;
  blocked: number;
}

function shortDateLabel(date: string) {
  const parsed = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", timeZone: "UTC" }).format(parsed);
}

export function insightSeries(days: InsightDay[]): InsightSeriesPoint[] {
  return days.filter((day) => !isWeekendDate(day.date)).map((day) => ({
    date: day.date,
    label: shortDateLabel(day.date),
    observedMinutes: Math.round((Number(day.observedSeconds ?? 0) / 60) * 10) / 10,
    planned: Number(day.planned ?? 0),
    plannedCompleted: Number(day.plannedCompleted ?? 0),
    completionPercent: day.planned > 0 ? Math.round((Number(day.plannedCompleted ?? 0) / day.planned) * 100) : null,
    outcomes: Number(day.tasksCompleted ?? 0),
    updates: Number(day.updates ?? 0),
    trackedMinutes: Number(day.trackedMinutes ?? 0),
    blocked: Number(day.updatesByKind?.blocked ?? 0),
  }));
}

/** Rounds a maximum up to a readable axis top (1, 2, or 5 × 10^n). */
export function niceCeil(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const normalized = value / magnitude;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}

function niceStep(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normalized = raw / magnitude;
  const step = normalized < 1.5 ? 1 : normalized < 3.5 ? 2 : normalized < 7.5 ? 5 : 10;
  return step * magnitude;
}

export function niceTicks(max: number, count = 4): number[] {
  if (!Number.isFinite(max) || max <= 0 || count < 2) return [0];
  const step = niceStep(max / count);
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let value = 0; value <= top + step / 2; value += step) ticks.push(Math.round(value * 100) / 100);
  return ticks;
}

export interface TrendAxis {
  /** Axis top in minutes; every bar scales against this so gridlines and labels align. */
  max: number;
  /** Five round minute values from 0 to the top. */
  ticks: number[];
  /** Percent fraction of each tick, always 0/25/50/75/100 so the right axis stays round. */
  percents: number[];
}

export function trendAxis(observedMinutes: number): TrendAxis {
  const max = Math.max(0, Number(observedMinutes) || 0);
  const inHours = max >= 60;
  const scaled = inHours ? max / 60 : max;
  const step = niceCeil(Math.max(scaled / 4, inHours ? 1 : 10));
  const top = step * 4;
  const ticks = [0, step, step * 2, step * 3, top].map((tick) => Math.round((inHours ? tick * 60 : tick) * 100) / 100);
  return { max: inHours ? top * 60 : top, ticks, percents: [0, 25, 50, 75, 100] };
}

export interface TrendLinePoint {
  index: number;
  percent: number;
}

/** A contiguous run of days with a recorded completion percentage. Null days
 * break the line instead of being bridged, so the chart never implies data that
 * was not recorded. */
export interface TrendLineSegment {
  points: TrendLinePoint[];
}

export function trendLineSegments(points: InsightSeriesPoint[]): TrendLineSegment[] {
  const segments: TrendLineSegment[] = [];
  let current: TrendLinePoint[] = [];
  points.forEach((point, index) => {
    if (typeof point.completionPercent === "number" && Number.isFinite(point.completionPercent)) {
      current.push({ index, percent: point.completionPercent });
      return;
    }
    if (current.length) {
      segments.push({ points: current });
      current = [];
    }
  });
  if (current.length) segments.push({ points: current });
  return segments;
}

export interface TrendSummary {
  peak: { date: string; label: string; observedMinutes: number } | null;
  averageMinutes: number;
  zeroDays: number;
  recordedDays: number;
  averageCompletionPercent: number | null;
}

export function trendSummary(points: InsightSeriesPoint[]): TrendSummary {
  const recorded = points.filter((point) => point.observedMinutes > 0);
  const peak = recorded.reduce<InsightSeriesPoint | null>((best, point) => (!best || point.observedMinutes > best.observedMinutes ? point : best), null);
  const planned = points.reduce((sum, point) => sum + point.planned, 0);
  const plannedCompleted = points.reduce((sum, point) => sum + point.plannedCompleted, 0);
  return {
    peak: peak ? { date: peak.date, label: peak.label, observedMinutes: peak.observedMinutes } : null,
    averageMinutes: recorded.length ? Math.round(recorded.reduce((sum, point) => sum + point.observedMinutes, 0) / recorded.length) : 0,
    zeroDays: points.filter((point) => point.observedMinutes === 0).length,
    recordedDays: recorded.length,
    averageCompletionPercent: planned > 0 ? Math.round((plannedCompleted / planned) * 100) : null,
  };
}

/** Share of a range total, used by the donut legend and the bar lists. */
export function sharePercent(value: number, total: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((value / total) * 100)));
}

function monthLabel(date: string): string {
  const parsed = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, { month: "short", timeZone: "UTC" }).format(parsed);
}

export interface HeatmapColumn {
  index: number;
  /** Month name on the first column it appears in, else null. */
  monthLabel: string | null;
  /** Monday-first week; null for days outside the range. */
  days: Array<HeatmapCell | null>;
}

export function heatmapColumns(cells: HeatmapCell[]): HeatmapColumn[] {
  if (!cells.length) return [];
  const weeks = Math.max(...cells.map((cell) => cell.weekIndex)) + 1;
  let lastMonth = "";
  return Array.from({ length: weeks }, (_, weekIndex) => {
    const columnCells = cells.filter((cell) => cell.weekIndex === weekIndex);
    const days = Array.from({ length: 7 }, (_, weekday) => columnCells.find((cell) => cell.weekday === weekday) ?? null);
    const first = days.find((cell): cell is HeatmapCell => cell !== null) ?? null;
    const month = first ? monthLabel(first.date) : "";
    const label = month && month !== lastMonth ? month : null;
    if (month) lastMonth = month;
    return { index: weekIndex, monthLabel: label, days };
  });
}

export type FlowKey = "completed" | "progressed" | "deferred" | "carried" | "unplanned";

export interface FlowSlice {
  key: FlowKey;
  label: string;
  value: number;
}

const FLOW_LABELS: Record<FlowKey, string> = {
  completed: "Tasks completed",
  progressed: "Progress check-ins",
  deferred: "Deferred plan items",
  carried: "Carried over",
  unplanned: "Added without a due date",
};

export function flowBreakdown(days: InsightDay[]): FlowSlice[] {
  const pick = (key: FlowKey, read: (day: InsightDay) => number) => ({
    key,
    label: FLOW_LABELS[key],
    value: days.reduce((sum, day) => sum + Math.max(0, Number(read(day) ?? 0)), 0),
  });
  return [
    pick("completed", (day) => Number(day.tasksCompleted ?? 0)),
    pick("progressed", (day) => Number(day.progressed ?? 0)),
    pick("deferred", (day) => Number(day.deferred ?? 0)),
    pick("carried", (day) => Number(day.carried ?? day.carryOver ?? 0)),
    pick("unplanned", (day) => Number(day.unplanned ?? 0)),
  ];
}

export interface UpdateKindSlice {
  key: keyof InsightUpdateKinds;
  label: string;
  value: number;
  attention: boolean;
}

const UPDATE_KIND_FIELDS: Array<{ key: keyof InsightUpdateKinds; label: string; attention?: boolean }> = [
  { key: "progress", label: "Progress" },
  { key: "starting", label: "Starts" },
  { key: "completionClaim", label: "Completion claims" },
  { key: "blocked", label: "Blockers", attention: true },
  { key: "priorityChange", label: "Priority changes", attention: true },
  { key: "unplannedWork", label: "Unplanned work", attention: true },
];

const EMPTY_UPDATE_KINDS: InsightUpdateKinds = { progress: 0, starting: 0, completionClaim: 0, blocked: 0, priorityChange: 0, unplannedWork: 0 };

export function updateKindBreakdown(source: InsightUpdateKinds | InsightDay[] | null | undefined): UpdateKindSlice[] {
  let kinds = EMPTY_UPDATE_KINDS;
  if (Array.isArray(source)) {
    kinds = source.reduce<InsightUpdateKinds>((sum, day) => {
      const dayKinds = day.updatesByKind ?? EMPTY_UPDATE_KINDS;
      return {
        progress: sum.progress + Number(dayKinds.progress ?? 0),
        starting: sum.starting + Number(dayKinds.starting ?? 0),
        completionClaim: sum.completionClaim + Number(dayKinds.completionClaim ?? 0),
        blocked: sum.blocked + Number(dayKinds.blocked ?? 0),
        priorityChange: sum.priorityChange + Number(dayKinds.priorityChange ?? 0),
        unplannedWork: sum.unplannedWork + Number(dayKinds.unplannedWork ?? 0),
      };
    }, { ...EMPTY_UPDATE_KINDS });
  } else if (source) {
    kinds = { ...EMPTY_UPDATE_KINDS, ...source };
  }
  return UPDATE_KIND_FIELDS.map(({ key, label, attention }) => ({ key, label, value: Number(kinds[key] ?? 0), attention: attention === true }));
}

export function onTimeRate(days: InsightDay[]) {
  const onTime = days.reduce((sum, day) => sum + Number(day.outcomesOnTime ?? 0), 0);
  const late = days.reduce((sum, day) => sum + Number(day.outcomesLate ?? 0), 0);
  const total = onTime + late;
  return { onTime, late, total, percent: total ? Math.round((onTime / total) * 100) : null };
}

export interface DeltaStat {
  key: string;
  label: string;
  current: number;
  previous: number;
  delta: number;
  unit: "count" | "minutes" | "hours" | "percent";
  /** true = rising is better, false = falling is better, null = neutral. */
  goodDirection: boolean | null;
}

export function periodDeltas(totals: Partial<InsightDay> | null | undefined, previousTotals: Partial<InsightDay> | null | undefined): DeltaStat[] {
  const raw: Array<{ key: string; label: string; read: (row: Partial<InsightDay>) => number; unit: DeltaStat["unit"]; goodDirection: boolean | null }> = [
    { key: "tasksCompleted", label: "Tasks completed", read: (row) => Number(row.tasksCompleted ?? 0), unit: "count", goodDirection: true },
    { key: "plannedCompleted", label: "Commitment rate", read: (row) => Number(row.planned ?? 0) > 0 ? Math.round((Number(row.plannedCompleted ?? 0) / Number(row.planned)) * 100) : 0, unit: "percent", goodDirection: true },
    { key: "updates", label: "Check-ins", read: (row) => Number(row.updates ?? 0), unit: "count", goodDirection: true },
    { key: "outcomesLate", label: "Tasks completed late", read: (row) => Number(row.outcomesLate ?? 0), unit: "count", goodDirection: false },
    { key: "outputEvidence", label: "Evidence records", read: (row) => Number(row.outputEvidence ?? 0), unit: "count", goodDirection: true },
    { key: "observedMinutes", label: "Observed time", read: (row) => Math.round(Number(row.observedSeconds ?? 0) / 60), unit: "minutes", goodDirection: null },
    { key: "trackedMinutes", label: "Tracked context", read: (row) => Number(row.trackedMinutes ?? 0), unit: "minutes", goodDirection: null },
  ];
  if (!totals) return [];
  const previous = previousTotals ?? {};
  return raw.map(({ key, label, read, unit, goodDirection }) => {
    const current = read(totals);
    const before = read(previous);
    return { key, label, current, previous: before, delta: current - before, unit, goodDirection };
  });
}

export interface InsightRangeSummary {
  recordedDays: number;
  averageObservedSeconds: number;
  commitmentRate: number | null;
  commitmentRateDelta: number | null;
  closingCarryOver: number;
  carryOverDelta: number;
  closingOverdue: number;
  blockers: number;
}

/** Decision-oriented rollup for the Insights hero. Snapshot values (carry-over
 * and overdue) come from the end of the range; flow values remain range totals. */
export function insightRangeSummary(data: InsightsData): InsightRangeSummary {
  const recorded = data.days.filter((day) => Number(day.observedSeconds ?? 0) > 0);
  const latest = data.days.at(-1);
  const previousLatest = data.comparison?.days.at(-1);
  const commitmentRate = Number(data.totals.planned ?? 0) > 0
    ? Math.round((Number(data.totals.plannedCompleted ?? 0) / Number(data.totals.planned)) * 100)
    : null;
  const previousCommitmentRate = Number(data.comparison?.totals?.planned ?? 0) > 0
    ? Math.round((Number(data.comparison?.totals?.plannedCompleted ?? 0) / Number(data.comparison?.totals?.planned)) * 100)
    : null;
  const closingCarryOver = Number(latest?.carried ?? latest?.carryOver ?? 0);
  const previousClosingCarryOver = Number(previousLatest?.carried ?? previousLatest?.carryOver ?? 0);
  return {
    recordedDays: recorded.length,
    averageObservedSeconds: recorded.length
      ? Math.round(recorded.reduce((sum, day) => sum + Number(day.observedSeconds ?? 0), 0) / recorded.length)
      : 0,
    commitmentRate,
    commitmentRateDelta: commitmentRate !== null && previousCommitmentRate !== null ? commitmentRate - previousCommitmentRate : null,
    closingCarryOver,
    carryOverDelta: closingCarryOver - previousClosingCarryOver,
    closingOverdue: Number(latest?.overdue ?? 0),
    blockers: Number(data.updateKinds?.blocked ?? data.days.reduce((sum, day) => sum + Number(day.updatesByKind?.blocked ?? 0), 0)),
  };
}

export interface HeatmapCell {
  date: string;
  weekIndex: number;
  weekday: number;
  value: number;
  bucket: 0 | 1 | 2 | 3 | 4;
  label: string;
}

function weekdayIndex(date: string) {
  const parsed = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return 0;
  return (parsed.getUTCDay() + 6) % 7; // Monday = 0
}

export function heatmapCells(days: InsightDay[]): HeatmapCell[] {
  if (!days.length) return [];
  const firstDate = Date.parse(`${days[0].date}T12:00:00Z`);
  const firstWeekday = weekdayIndex(days[0].date);
  return days.map((day) => {
    const value = Math.max(0, Number(day.tasksCompleted ?? 0));
    const dayOffset = Number.isFinite(firstDate) ? Math.round((Date.parse(`${day.date}T12:00:00Z`) - firstDate) / 86_400_000) : 0;
    return {
      date: day.date,
      weekIndex: Math.floor((Math.max(0, dayOffset) + firstWeekday) / 7),
      weekday: weekdayIndex(day.date),
      value,
      bucket: (value === 0 ? 0 : value === 1 ? 1 : value === 2 ? 2 : value <= 4 ? 3 : 4) as HeatmapCell["bucket"],
      label: shortDateLabel(day.date),
    };
  });
}

export interface ConsistencyChip {
  key: string;
  label: string;
  value: string;
  detail: string;
}

export function consistencyChips(consistency: InsightConsistency | null | undefined, days: InsightDay[]): ConsistencyChip[] {
  const fallbackUpdates = days.filter((day) => Number(day.updates ?? 0) > 0).length;
  const fallbackGoals = days.filter((day) => day.goalSet === true || String(day.goal?.text ?? "").trim().length > 0).length;
  const chips: ConsistencyChip[] = [];
  if (consistency) {
    chips.push({
      key: "goal",
      label: "Goals written",
      value: `${consistency.daysWithGoal}/${consistency.dayCount}`,
      detail: "workdays with a written goal",
    });
    chips.push({
      key: "update",
      label: "Check-ins recorded",
      value: `${consistency.daysWithUpdate}/${consistency.dayCount}`,
      detail: "workdays with a substantive check-in",
    });
    chips.push({
      key: "completion",
      label: "Days with completed tasks",
      value: `${consistency.daysWithCompletion}/${consistency.dayCount}`,
      detail: "workdays with at least one completed task",
    });
    if (consistency.currentStreak > 0) {
      chips.push({
        key: "streak",
        label: "Current streak",
        value: `${consistency.currentStreak}d`,
        detail: "consecutive days ending with an update or completed work",
      });
    }
    if (consistency.commitmentRate !== null) {
      chips.push({
        key: "commitments",
        label: "Planned tasks completed",
        value: `${consistency.commitmentRate}%`,
        detail: "planned tasks completed in this range",
      });
    }
    if (consistency.bestDay) {
      chips.push({
        key: "best",
        label: "Largest day",
        value: `${consistency.bestDay.tasksCompleted}`,
        detail: `completed tasks on ${consistency.bestDay.date}`,
      });
    }
    return chips;
  }
  if (days.length) {
    chips.push({ key: "goal", label: "Goals written", value: `${fallbackGoals}/${days.length}`, detail: "days with a written goal" });
    chips.push({ key: "update", label: "Check-ins recorded", value: `${fallbackUpdates}/${days.length}`, detail: "days with a substantive check-in" });
  }
  return chips;
}

/* --------------------------------------------------------------------------
 * Press Insights presentation model.
 *
 * These helpers only reshape the authoritative InsightsData payload. They never
 * change metric definitions, comparison windows, or plan semantics: a plan is
 * only "recorded" when the server says planStatus is not "none", and missing
 * comparison/plan/app data never becomes zero performance.
 * ------------------------------------------------------------------------ */

export type InsightMetricKey = "tasks" | "session" | "checkins";

export const INSIGHT_METRICS: Array<{ key: InsightMetricKey; label: string }> = [
  { key: "tasks", label: "Tasks completed" },
  { key: "session", label: "Session time" },
  { key: "checkins", label: "Check-ins" },
];

export type InsightMetricSource = Pick<InsightDay, "tasksCompleted" | "observedSeconds" | "updates">;

export function insightRangeLength(range: InsightsData["range"]): number {
  return range === "30d" ? 30 : range === "7d" ? 7 : 1;
}

export function insightRangeLabel(range: InsightsData["range"]): string {
  return range === "day" ? "this day" : range === "7d" ? "these 7 days" : "these 30 days";
}

export function insightPreviousPeriodLabel(range: InsightsData["range"]): string {
  return range === "day" ? "the day before" : `the previous ${insightRangeLength(range)} days`;
}

function insightDateValue(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day, 12));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day ? parsed : null;
}

function formatInsightDateParts(value: string | null | undefined, options: Intl.DateTimeFormatOptions): string {
  const date = insightDateValue(value);
  if (!date) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(date);
  } catch {
    return "—";
  }
}

export function formatInsightDayShort(date: string | null | undefined): string {
  return formatInsightDateParts(date, { weekday: "short", month: "short", day: "numeric" });
}

export function formatInsightDayHeading(date: string | null | undefined): string {
  return formatInsightDateParts(date, { weekday: "long", month: "long", day: "numeric" });
}

export function formatInsightMonthDay(date: string | null | undefined): string {
  return formatInsightDateParts(date, { month: "short", day: "numeric" });
}

export function formatInsightMonthYear(date: string | null | undefined): string {
  return formatInsightDateParts(date, { month: "long", year: "numeric" });
}

export function formatInsightPeriod(from: string | null | undefined, through: string | null | undefined): string {
  const start = insightDateValue(from);
  const end = insightDateValue(through);
  if (!start || !end) return "—";
  const startYear = start.getUTCFullYear();
  const endYear = end.getUTCFullYear();
  if (from === through) return formatInsightDateParts(from, { month: "short", day: "numeric", year: "numeric" });
  if (startYear === endYear) {
    return `${formatInsightDateParts(from, { month: "short", day: "numeric" })} – ${formatInsightDateParts(through, { month: "short", day: "numeric" })}, ${endYear}`;
  }
  return `${formatInsightDateParts(from, { month: "short", day: "numeric", year: "numeric" })} – ${formatInsightDateParts(through, { month: "short", day: "numeric", year: "numeric" })}`;
}

/** Moves the period end by one complete range. Forward navigation stops
 * instead of clamping into a partial future window. */
export function shiftInsightPeriod(
  range: InsightsData["range"],
  through: string,
  direction: -1 | 1,
  maxDate?: string | null,
): string | null {
  if (!insightDateValue(through)) return null;
  const next = shiftWorkOsDate(through, direction * insightRangeLength(range));
  if (!next) return null;
  if (direction > 0 && maxDate && insightDateValue(maxDate) && next > maxDate) return null;
  return next;
}

export function insightMetricValue(row: InsightMetricSource, metric: InsightMetricKey): number {
  const value = metric === "tasks" ? row.tasksCompleted : metric === "session" ? row.observedSeconds : row.updates;
  return Math.max(0, Number(value ?? 0) || 0);
}

/** Press durations always read in hours and minutes with two-digit minutes
 * ("3h 17m", "0h 00m"), matching the printed record. */
export function formatInsightDuration(seconds: number): string {
  const totalMinutes = Math.max(0, Math.round((Number(seconds) || 0) / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}h ${String(minutes).padStart(2, "0")}m`;
}

export function formatInsightMetricValue(value: number, metric: InsightMetricKey): string {
  if (metric === "session") return formatInsightDuration(value);
  return String(Math.max(0, Math.round(Number(value) || 0)));
}

export function formatInsightMetricComparison(
  metric: InsightMetricKey,
  current: number,
  previous: number,
  range: InsightsData["range"],
  hasComparison: boolean,
): string {
  if (!hasComparison) return "No earlier period available to compare";
  const comparedWith = insightPreviousPeriodLabel(range);
  const delta = current - previous;
  if (delta === 0) return `Same as ${comparedWith}`;
  if (previous <= 0 && delta > 0) return `Up from 0 compared with ${comparedWith}`;
  const magnitude = metric === "session" ? formatInsightDuration(Math.abs(delta)) : String(Math.abs(delta));
  const direction = metric === "session" ? (delta > 0 ? "more" : "less") : (delta > 0 ? "more" : "fewer");
  return `${magnitude} ${direction} than ${comparedWith}`;
}

export interface DailyPlanProgress {
  /** "none" = no recorded plan; "empty" = a recorded plan with no planned
   * tasks; "recorded" = a recorded plan with a positive denominator. */
  state: "none" | "empty" | "recorded";
  planStatus: InsightDay["planStatus"];
  planned: number;
  completed: number;
  percent: number | null;
  /** Completed tasks not counted in the recorded plan's completed total, only
   * when a plan record exists. Null when no plan was recorded. */
  outsidePlan: number | null;
}

export function planStatusLabel(status: InsightDay["planStatus"] | null | undefined): string {
  switch (status) {
    case "draft": return "Draft plan";
    case "confirmed": return "Confirmed plan";
    case "closed": return "Closed plan";
    default: return "No plan recorded";
  }
}

export function dailyPlanProgress(day: InsightDay): DailyPlanProgress {
  const planStatus = day.planStatus ?? "none";
  const planned = Math.max(0, Math.round(Number(day.planned ?? 0) || 0));
  const completed = Math.max(0, Math.round(Number(day.plannedCompleted ?? 0) || 0));
  const tasksCompleted = Math.max(0, Math.round(Number(day.tasksCompleted ?? 0) || 0));
  if (planStatus === "none") {
    return { state: "none", planStatus, planned, completed, percent: null, outsidePlan: null };
  }
  if (planned === 0) {
    return { state: "empty", planStatus, planned, completed: 0, percent: null, outsidePlan: tasksCompleted };
  }
  return {
    state: "recorded",
    planStatus,
    planned,
    completed,
    percent: Math.min(100, Math.max(0, Math.round((completed / planned) * 100))),
    outsidePlan: Math.max(0, tasksCompleted - completed),
  };
}

export function comparablePeriod(data: InsightsData): InsightComparison | null {
  const before = data.comparison;
  const length = insightRangeLength(data.range);
  return before?.range === data.range && before.days?.length === length && data.days.length === length ? before : null;
}

export interface InsightComparisonRow {
  key: string;
  label: string;
  kind: "count" | "duration" | "ratio" | "percent";
  currentDisplay: string;
  previousDisplay: string;
  currentDetail?: string;
  previousDetail?: string;
  deltaDisplay: string | null;
  comparable: boolean;
  /** Bar geometry value: raw count, seconds, or 0–100 percentage. */
  barCurrent: number | null;
  barPrevious: number | null;
  note?: string;
}

function comparisonCountDelta(current: number, previous: number): string {
  if (current === previous) return "No change";
  if (previous <= 0 && current > 0) return "Up from 0";
  return `${Math.abs(current - previous)} ${current > previous ? "more" : "fewer"}`;
}

function comparisonDurationDelta(currentSeconds: number, previousSeconds: number): string {
  if (currentSeconds === previousSeconds) return "No change";
  if (previousSeconds <= 0 && currentSeconds > 0) return "Up from 0";
  return `${formatInsightDuration(Math.abs(currentSeconds - previousSeconds))} ${currentSeconds > previousSeconds ? "more" : "less"}`;
}

function comparisonPointsDelta(currentPercent: number, previousPercent: number): string {
  const delta = currentPercent - previousPercent;
  if (delta === 0) return "No change";
  const points = Math.abs(delta);
  return `${points} percentage point${points === 1 ? "" : "s"} ${delta > 0 ? "higher" : "lower"}`;
}

export function insightComparisonRows(data: InsightsData): InsightComparisonRow[] {
  const comparison = comparablePeriod(data);
  const previousTotals = comparison?.totals ?? null;
  const previousDays = comparison?.days ?? null;
  const comparable = Boolean(comparison);
  const latest = data.days.at(-1);
  const previousLatest = previousDays?.at(-1);
  const currentPlanned = Number(data.totals.planned ?? 0);
  const currentPlannedCompleted = Number(data.totals.plannedCompleted ?? 0);
  const previousPlanned = Number(previousTotals?.planned ?? 0);
  const previousPlannedCompleted = Number(previousTotals?.plannedCompleted ?? 0);
  const currentPlanPercent = currentPlanned > 0 ? Math.round((currentPlannedCompleted / currentPlanned) * 100) : null;
  const previousPlanPercent = previousPlanned > 0 ? Math.round((previousPlannedCompleted / previousPlanned) * 100) : null;
  const currentTiming = onTimeRate(data.days);
  const previousTiming = previousDays ? onTimeRate(previousDays) : null;
  const currentDaysRecorded = data.days.filter((day) => Number(day.observedSeconds ?? 0) > 0).length;
  const previousDaysRecorded = previousDays?.filter((day) => Number(day.observedSeconds ?? 0) > 0).length ?? 0;
  const currentDaysWithCheckIn = data.days.filter((day) => Number(day.updates ?? 0) > 0).length;
  const previousDaysWithCheckIn = previousDays?.filter((day) => Number(day.updates ?? 0) > 0).length ?? 0;
  const currentCarryOver = Number(latest?.carried ?? latest?.carryOver ?? 0);
  const previousCarryOver = Number(previousLatest?.carried ?? previousLatest?.carryOver ?? 0);
  const currentOverdue = Number(latest?.overdue ?? 0);
  const previousOverdue = Number(previousLatest?.overdue ?? 0);
  const currentBlockers = data.days.reduce((sum, day) => sum + Number(day.updatesByKind?.blocked ?? 0), 0);
  const previousBlockers = previousDays?.reduce((sum, day) => sum + Number(day.updatesByKind?.blocked ?? 0), 0) ?? 0;
  const currentTrackedSeconds = Number(data.totals.trackedMinutes ?? 0) * 60;
  const previousTrackedSeconds = Number(previousTotals?.trackedMinutes ?? 0) * 60;
  const currentAppTime = insightAppTime(data.days);
  const previousAppTime = previousDays ? insightAppTime(previousDays) : null;
  const currentHasAppTime = currentAppTime.daysTracked > 0;
  const previousHasAppTime = Boolean(previousAppTime && previousAppTime.daysTracked > 0);

  const countRow = (key: string, label: string, current: number, previous: number | null, note?: string): InsightComparisonRow => ({
    key,
    label,
    kind: "count",
    currentDisplay: String(Math.max(0, Math.round(current))),
    previousDisplay: comparable && previous !== null ? String(Math.max(0, Math.round(previous))) : "—",
    deltaDisplay: comparable && previous !== null ? comparisonCountDelta(current, previous) : null,
    comparable,
    barCurrent: Math.max(0, current),
    barPrevious: comparable && previous !== null ? Math.max(0, previous) : null,
    ...(note ? { note } : {}),
  });

  return [
    countRow("tasksCompleted", "Tasks completed", Number(data.totals.tasksCompleted ?? 0), comparable ? Number(previousTotals?.tasksCompleted ?? 0) : null),
    {
      key: "observedSeconds",
      label: "Session time",
      kind: "duration",
      currentDisplay: formatInsightDuration(Number(data.totals.observedSeconds ?? 0)),
      previousDisplay: comparable ? formatInsightDuration(Number(previousTotals?.observedSeconds ?? 0)) : "—",
      deltaDisplay: comparable ? comparisonDurationDelta(Number(data.totals.observedSeconds ?? 0), Number(previousTotals?.observedSeconds ?? 0)) : null,
      comparable,
      barCurrent: Math.max(0, Number(data.totals.observedSeconds ?? 0)),
      barPrevious: comparable ? Math.max(0, Number(previousTotals?.observedSeconds ?? 0)) : null,
      note: "Recorded session time after breaks; separate from app and site time.",
    },
    countRow("updates", "Check-ins", Number(data.totals.updates ?? 0), comparable ? Number(previousTotals?.updates ?? 0) : null, "Substantive check-ins recorded in this period."),
    {
      key: "planCompletion",
      label: "Plan completion",
      kind: "ratio",
      currentDisplay: currentPlanPercent === null ? "No planned tasks" : `${currentPlannedCompleted} of ${currentPlanned} (${currentPlanPercent}%)`,
      previousDisplay: !comparable ? "—" : previousPlanPercent === null ? "No planned tasks" : `${previousPlannedCompleted} of ${previousPlanned} (${previousPlanPercent}%)`,
      currentDetail: currentPlanPercent === null ? "No planned tasks recorded" : `${currentPlannedCompleted} of ${currentPlanned} planned tasks`,
      previousDetail: comparable && previousPlanPercent !== null ? `${previousPlannedCompleted} of ${previousPlanned} planned tasks` : undefined,
      deltaDisplay: comparable && currentPlanPercent !== null && previousPlanPercent !== null
        ? comparisonPointsDelta(currentPlanPercent, previousPlanPercent)
        : null,
      comparable,
      barCurrent: currentPlanPercent,
      barPrevious: comparable ? previousPlanPercent : null,
      note: "Period-wide planned tasks completed; the daily seal follows the selected day.",
    },
    {
      key: "onTime",
      label: "On-time completion",
      kind: "percent",
      currentDisplay: currentTiming.percent === null ? "No dated completions" : `${currentTiming.percent}% (${currentTiming.onTime} of ${currentTiming.total})`,
      previousDisplay: !comparable ? "—" : previousTiming?.percent === null || !previousTiming ? "No dated completions" : `${previousTiming.percent}% (${previousTiming.onTime} of ${previousTiming.total})`,
      currentDetail: currentTiming.total > 0 ? `${currentTiming.onTime} on time · ${currentTiming.late} late` : undefined,
      previousDetail: comparable && previousTiming && previousTiming.total > 0 ? `${previousTiming.onTime} on time · ${previousTiming.late} late` : undefined,
      deltaDisplay: comparable && currentTiming.percent !== null && previousTiming?.percent !== null && previousTiming?.percent !== undefined
        ? comparisonPointsDelta(currentTiming.percent, previousTiming.percent)
        : null,
      comparable,
      barCurrent: currentTiming.percent,
      barPrevious: comparable ? previousTiming?.percent ?? null : null,
      note: "Only completed tasks with a due date; undated work is never classified either way.",
    },
    countRow("daysRecorded", "Days with recorded work", currentDaysRecorded, comparable ? previousDaysRecorded : null, `Of ${data.days.length} day${data.days.length === 1 ? "" : "s"} in the period with recorded session time.`),
    countRow("daysWithCheckIn", "Days with a check-in", currentDaysWithCheckIn, comparable ? previousDaysWithCheckIn : null, `Of ${data.days.length} day${data.days.length === 1 ? "" : "s"} with at least one substantive check-in.`),
    countRow("closingCarryOver", "Carry-over at close", currentCarryOver, comparable ? previousCarryOver : null, "Closing snapshot; not summed across days."),
    countRow("closingOverdue", "Overdue at close", currentOverdue, comparable ? previousOverdue : null, "Closing snapshot; not summed across days."),
    countRow("outputEvidence", "Evidence records", Number(data.totals.outputEvidence ?? 0), comparable ? Number(previousTotals?.outputEvidence ?? 0) : null, "Evidence rows from connected sources and uploads; excludes app and site time."),
    {
      key: "trackedMinutes",
      label: "App & site time",
      kind: "duration",
      currentDisplay: currentHasAppTime ? formatInsightDuration(currentTrackedSeconds) : "No app data",
      previousDisplay: !comparable ? "—" : previousHasAppTime ? formatInsightDuration(previousTrackedSeconds) : "No app data",
      deltaDisplay: comparable && currentHasAppTime && previousHasAppTime
        ? comparisonDurationDelta(currentTrackedSeconds, previousTrackedSeconds)
        : null,
      comparable,
      barCurrent: currentHasAppTime ? currentTrackedSeconds : null,
      barPrevious: comparable && previousHasAppTime ? previousTrackedSeconds : null,
      note: "Worktivity app and site time; context only, never session time or completion. Missing app data is not treated as zero activity.",
    },
    countRow("blockersReported", "Blockers reported", currentBlockers, comparable ? previousBlockers : null, "Reports in check-ins, not confirmed unresolved blockers."),
  ];
}

export interface InsightAppTimeSummary {
  trackedMinutes: number;
  apps: Array<{ name: string; minutes: number }>;
  daysTracked: number;
}

/** Aggregates the stored daily Worktivity summaries. Daily topApps lists are
 * already bounded by the server; missing trackedMinutes is not zero activity. */
export function insightAppTime(days: InsightDay[]): InsightAppTimeSummary {
  const byApp = new Map<string, number>();
  let trackedMinutes = 0;
  let daysTracked = 0;
  for (const day of days) {
    const minutes = Number(day.trackedMinutes ?? 0);
    if (Number.isFinite(minutes) && minutes > 0) {
      trackedMinutes += minutes;
      daysTracked += 1;
    }
    for (const app of day.topApps ?? []) {
      const name = typeof app?.name === "string" ? app.name.trim() : "";
      const appMinutes = Number(app?.minutes ?? 0);
      if (!name || !Number.isFinite(appMinutes) || appMinutes <= 0) continue;
      byApp.set(name, (byApp.get(name) ?? 0) + appMinutes);
    }
  }
  return {
    trackedMinutes: Math.round(trackedMinutes),
    daysTracked,
    apps: [...byApp.entries()]
      .map(([name, minutes]) => ({ name, minutes: Math.round(minutes) }))
      .sort((left, right) => right.minutes - left.minutes || left.name.localeCompare(right.name)),
  };
}
