import { FULL_DATE, formatDay, shiftDay, weekStart } from "../docketDates";
import { formatMinutes } from "../data";
import type { AdminInsightPersonDay, AdminInsightPersonRow, AdminInsightRange, AdminInsights } from "../types";

/** Everything Insights derives from one server payload. The aggregation stays
 * on the server; this only groups, names and reconciles what it sent. */

export interface Bucket {
  key: string;
  start: string;
  end: string;
  days: string[];
  kind: "day" | "week";
}

/** Daily for seven days, Monday-based weeks for the longer ranges. The series
 * holds workdays, and a week at either edge holds only its days in range. */
export function matrixBuckets(series: ReadonlyArray<{ date: string }>, range: AdminInsightRange): Bucket[] {
  if (range === "7d") return series.map(({ date }) => ({ key: date, start: date, end: date, days: [date], kind: "day" }));
  const weeks = new Map<string, string[]>();
  for (const { date } of series) {
    const key = weekStart(date);
    weeks.set(key, [...weeks.get(key) ?? [], date]);
  }
  return [...weeks].sort(([a], [b]) => a.localeCompare(b))
    .map(([key, days]) => ({ key, start: days[0]!, end: days.at(-1)!, days, kind: "week" }));
}

export const fullDay = (day: string) => formatDay(day, FULL_DATE);

/** "Dec 23, 2026", "Dec 17 – 23, 2026", "Dec 28, 2026 – Jan 3, 2027". */
export function periodLabel(from: string, to: string): string {
  if (from === to) return fullDay(from);
  if (from.slice(0, 4) !== to.slice(0, 4)) return `${fullDay(from)} – ${fullDay(to)}`;
  const end = from.slice(0, 7) === to.slice(0, 7) ? String(Number(to.slice(-2))) : formatDay(to);
  return `${formatDay(from)} – ${end}, ${to.slice(0, 4)}`;
}

export const bucketTitle = (bucket: Bucket) => bucket.kind === "day" ? formatDay(bucket.start) : `Week of ${formatDay(bucket.start)}`;
export const bucketTick = (bucket: Bucket) => bucket.kind === "day" ? formatDay(bucket.start, { weekday: "short" }) : formatDay(bucket.start);

export const rangeDays = (range: AdminInsightRange) => Number.parseInt(range, 10);
export const whole = (count: number) => count.toLocaleString("en-US");
/** "7h 46m", and "3,271h 39m" once a team adds up. */
export const hours = (minutes: number) => formatMinutes(minutes).replace(/^\d{4,}/, (digits) => whole(Number(digits)));
export const plural = (count: number, one: string, many = `${one}s`) => `${whole(count)} ${count === 1 ? one : many}`;
export const percent = (part: number, whole: number) => whole > 0 ? Math.round(part / whole * 100) : null;

/* Metrics ----------------------------------------------------------------- */

export type MetricId = "tasks" | "time" | "checkins" | "reports";

interface Metric {
  id: MetricId;
  tab: string;
  title: string;
  /** "8 tasks completed" */
  one: string;
  many: string;
  day: "outcomesCompleted" | "observedMinutes" | "updates" | "eodSubmitted";
}

export const METRICS: readonly Metric[] = [
  { id: "tasks", tab: "Tasks", title: "Tasks completed", one: "task completed", many: "tasks completed", day: "outcomesCompleted" },
  { id: "time", tab: "Session time", title: "Session time", one: "in sessions", many: "in sessions", day: "observedMinutes" },
  { id: "checkins", tab: "Check-ins", title: "Check-ins", one: "check-in", many: "check-ins", day: "updates" },
  { id: "reports", tab: "Reports", title: "Reports submitted", one: "report submitted", many: "reports submitted", day: "eodSubmitted" },
];
export const metricOf = (id: MetricId) => METRICS.find((metric) => metric.id === id)!;
export const formatMetric = (id: MetricId, value: number) => id === "time" ? hours(value) : whole(value);
/** Above a bar, a hundred hours or more rounds to the hour. The exact time is
 * in the bar's own label, under the chart, and in the table of values. */
export const barText = (id: MetricId, value: number) => id === "time" && value >= 6_000 ? `${Math.round(value / 60).toLocaleString("en-US")}h` : formatMetric(id, value);
export const describeMetric = (id: MetricId, value: number) => {
  const metric = metricOf(id);
  return id === "time" ? `${hours(value)} ${metric.many}` : plural(value, metric.one, metric.many);
};

/* People ------------------------------------------------------------------ */

export interface Member {
  id: string;
  name: string;
  role: string;
  row: AdminInsightPersonRow;
  /** Null when the payload carried no daily record for this person. */
  days: AdminInsightPersonDay[] | null;
  /** Colour slot. It follows the person's id, so it survives every range,
   * metric, filter and sort. */
  tint: number;
}

export function members(data: AdminInsights, personId = ""): Member[] {
  const days = new Map(data.peopleSeries.map((entry) => [entry.personId, entry.days]));
  const slots = new Map(data.people.map((row) => row.personId).sort().map((id, index) => [id, index]));
  return data.people
    .filter((row) => !personId || row.personId === personId)
    .map((row) => ({
      id: row.personId,
      name: row.displayName,
      role: row.roleProfile ?? "No role set",
      row,
      days: days.get(row.personId) ?? null,
      tint: slots.get(row.personId)!,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export interface Facts {
  outcomesCompleted: number;
  observedMinutes: number;
  updates: number;
  eodSubmitted: number;
  evidenceOutput: number;
  evidenceActivity: number;
}
const FACT_KEYS = ["outcomesCompleted", "observedMinutes", "updates", "eodSubmitted", "evidenceOutput", "evidenceActivity"] as const;

/** One person over some days. Null when there is no daily record to add up. */
export function factsFor(member: Member, days?: readonly string[]): Facts | null {
  if (!member.days) return null;
  const facts: Facts = { outcomesCompleted: 0, observedMinutes: 0, updates: 0, eodSubmitted: 0, evidenceOutput: 0, evidenceActivity: 0 };
  for (const day of member.days) {
    if (days && !days.includes(day.date)) continue;
    for (const key of FACT_KEYS) facts[key] += day[key];
  }
  return facts;
}

/* Signal chart ------------------------------------------------------------ */

export interface Interval {
  bucket: Bucket;
  total: number;
  /** Per listed person; null when their daily record is missing. */
  parts: Map<string, number | null>;
  /** Recorded by people the page does not list: former or excluded accounts. */
  unlisted: number;
}

export interface Chart {
  metric: MetricId;
  intervals: Interval[];
  /** The headline. Null when the server sent nothing to state it from. */
  total: number | null;
  /** Counted in the headline and dated on a weekend, so in no bar. */
  weekend: number;
}

/** Bars come from the metric's own days. Without them there is no chart, which
 * is not a row of zeros. */
export function buildChart(data: AdminInsights, team: readonly Member[], metric: MetricId): Chart {
  const { day } = metricOf(metric);
  const buckets = matrixBuckets(metric === "time" ? data.timeSeries : data.series, data.range);
  const totals = new Map(metric === "time"
    ? data.timeSeries.map((point) => [point.date, point.totalMinutes])
    : data.series.map((point) => [point.date, point[day as "outcomesCompleted" | "updates" | "eodSubmitted"]]));
  const intervals = buckets.map((bucket) => {
    const parts = new Map(team.map((member) => [member.id, factsFor(member, bucket.days)?.[day] ?? null]));
    const total = bucket.days.reduce((sum, date) => sum + (totals.get(date) ?? 0), 0);
    const listed = [...parts.values()].reduce<number>((sum, value) => sum + (value ?? 0), 0);
    return { bucket, total, parts, unlisted: Math.max(0, total - listed) };
  });
  const charted = intervals.reduce((sum, interval) => sum + interval.total, 0);
  if (metric === "time") return { metric, intervals, total: data.timeSeries.length ? charted : null, weekend: 0 };
  const total = data.totals[day as "outcomesCompleted" | "updates" | "eodSubmitted"];
  return { metric, intervals, total, weekend: intervals.length ? Math.max(0, total - charted) : 0 };
}

/* Earlier period ---------------------------------------------------------- */

export const sessionMinutes = (data: AdminInsights) => data.timeSeries.length
  ? data.timeSeries.reduce((sum, point) => sum + point.totalMinutes, 0) : null;

export const earlierThrough = (data: AdminInsights) => shiftDay(data.from, -1);

/** The payload always sends an earlier period, even when nothing is on record
 * for it. An empty one is not a zero to compare with. */
export function hasEarlierRecord(data: AdminInsights, earlier?: AdminInsights): boolean {
  return Object.values(data.previous).some((value) => typeof value === "number" && value > 0)
    || (earlier ? (sessionMinutes(earlier) ?? 0) > 0 : false);
}

export type Earlier = { state: "value"; value: number } | { state: "none" } | { state: "loading" } | { state: "failed" };

export function earlierValue(data: AdminInsights, metric: MetricId, earlier: { data?: AdminInsights; failed: boolean }): Earlier {
  if (metric === "time") {
    if (earlier.failed) return { state: "failed" };
    if (!earlier.data) return { state: "loading" };
    const value = sessionMinutes(earlier.data);
    return value === null || !hasEarlierRecord(data, earlier.data) ? { state: "none" } : { state: "value", value };
  }
  // Sessions alone also make a period real, and only the earlier answer has
  // them. Until it is in, an empty summary is not yet an empty period.
  if (!hasEarlierRecord(data, earlier.data)) return { state: earlier.data ? "none" : earlier.failed ? "failed" : "loading" };
  return { state: "value", value: data.previous[metricOf(metric).day as "outcomesCompleted" | "updates" | "eodSubmitted"] };
}

export function comparison(metric: MetricId, total: number, earlier: Earlier, range: AdminInsightRange): string {
  const before = `the previous ${rangeDays(range)} days`;
  if (earlier.state === "loading") return `Checking ${before}`;
  if (earlier.state === "failed") return `Couldn’t load ${before}`;
  if (earlier.state !== "value") return `Nothing on record for ${before}`;
  const change = total - earlier.value;
  if (!change) return `Same as ${before}`;
  const word = change > 0 ? "more" : metric === "time" ? "less" : "fewer";
  return `${formatMetric(metric, Math.abs(change))} ${word} than ${before}`;
}

/* Team activity ----------------------------------------------------------- */

export type MeasureId = "time" | "tasks" | "checkins" | "evidence";
export const MEASURES: ReadonlyArray<{ id: MeasureId; label: string; note: string }> = [
  { id: "time", label: "Session time", note: "Clock-in to clock-out, without pauses." },
  { id: "tasks", label: "Tasks completed", note: "Tasks marked complete." },
  { id: "checkins", label: "Check-ins", note: "Check-ins sent by the employee." },
  { id: "evidence", label: "Evidence", note: "Evidence entries from every source." },
];
export function measureValue(facts: Facts, measure: MeasureId): number {
  if (measure === "time") return facts.observedMinutes;
  if (measure === "tasks") return facts.outcomesCompleted;
  if (measure === "checkins") return facts.updates;
  return facts.evidenceOutput + facts.evidenceActivity;
}
export const formatMeasure = (measure: MeasureId, value: number) => measure === "time" ? hours(value) : whole(value);

/** Five shades against the largest value on the page, the darkest kept for
 * values near it. Every cell prints its number, so shade is only a guide. */
export const shade = (value: number, max: number) => value > 0 && max > 0 ? Math.min(5, 1 + Math.floor(value / max * 4.4)) : 0;

/* Follow-up --------------------------------------------------------------- */

/** Attention lines the page already shows as counts with the records behind
 * them. Any other line the server writes is shown as written. */
const COUNTED = [/^No completed tasks/i, /landed after the recorded due date/i, /past their due date/i, /need a correction/i];
export const otherAttention = (lines: readonly string[]) => lines.filter((line) => !COUNTED.some((pattern) => pattern.test(line)));

export const nothingRecorded = (data: AdminInsights) => !data.totals.outcomesCompleted && !data.totals.updates && !data.totals.eodSubmitted
  && !data.totals.eodRejected && !data.totals.trackedMinutes && !data.totals.evidenceOutput && !data.totals.evidenceActivity && !(sessionMinutes(data) ?? 0);

const KINDS: Record<string, string> = { completion_claim: "Task reported done", unclassified: "Not sorted" };
export const kindLabel = (kind: string) => KINDS[kind] ?? kind.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());

/** App time is absent without tracking, which is not the same as none used. */
export const trackedLabel = (minutes: number, entries: number) => minutes > 0 ? hours(minutes) : entries > 0 ? "0m" : "Not tracked";
