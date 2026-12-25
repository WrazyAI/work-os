import { describe, expect, it } from "vitest";
import { normalizeAdminInsights } from "../data";
import type { AdminInsightPersonDay, AdminInsights } from "../types";
import {
  barText, buildChart, comparison, earlierThrough, earlierValue, factsFor, formatMetric, hours, matrixBuckets, members, nothingRecorded, otherAttention, percent, periodLabel, shade, trackedLabel,
} from "./model";

const day = (date: string, facts: Partial<AdminInsightPersonDay> = {}): AdminInsightPersonDay => ({
  date, outcomesCompleted: 0, observedMinutes: 0, updates: 0, substantiveUpdates: 0, eodSubmitted: 0, evidenceOutput: 0, evidenceActivity: 0, trackedMinutes: 0, ...facts,
} as AdminInsightPersonDay);
const points = (dates: string[]): AdminInsights["series"] => dates.map((date) => ({ date, outcomesCompleted: 0, updates: 0, eodSubmitted: 0, trackedMinutes: 0 }));

const DATES = ["2026-12-17", "2026-12-18", "2026-12-21"];
function payload(over: Record<string, unknown> = {}): AdminInsights {
  return normalizeAdminInsights({
    range: "7d", from: "2026-12-15", through: "2026-12-21",
    totals: { activePeople: 2, outcomesCompleted: 7, updates: 0, eodSubmitted: 0 },
    previous: { outcomesCompleted: 4, updates: 0, eodSubmitted: 0 },
    people: [{ personId: "b", displayName: "Ana" }, { personId: "a", displayName: "Zed" }],
    series: DATES.map((date, index) => ({ date, outcomesCompleted: [3, 0, 2][index], updates: 0, eodSubmitted: 0, trackedMinutes: 0 })),
    timeSeries: DATES.map((date, index) => ({ date, totalMinutes: [60, 0, 30][index], people: [] })),
    peopleSeries: [
      { personId: "a", days: [day(DATES[0]!, { outcomesCompleted: 1, observedMinutes: 60 }), day(DATES[1]!), day(DATES[2]!, { outcomesCompleted: 2, observedMinutes: 30 })] },
      { personId: "b", days: [day(DATES[0]!, { outcomesCompleted: 1 }), day(DATES[1]!), day(DATES[2]!)] },
    ],
    freshness: { generatedAt: "2026-12-21T12:00:00.000Z" },
    ...over,
  } as unknown as Parameters<typeof normalizeAdminInsights>[0]);
}

describe("days and weeks", () => {
  it("uses the seven-day range's own workdays instead of an arbitrary slice", () => {
    const series = points(["2026-11-18", "2026-11-19", "2026-11-20", "2026-11-23", "2026-11-24"]);
    const buckets = matrixBuckets(series, "7d");
    expect(buckets.map((bucket) => bucket.key)).toEqual(series.map((point) => point.date));
    expect(buckets.every((bucket) => bucket.kind === "day")).toBe(true);
    expect(buckets[0]).toMatchObject({ start: "2026-11-18", end: "2026-11-18", days: ["2026-11-18"] });
  });

  it("groups longer ranges by the Monday of each week", () => {
    const buckets = matrixBuckets(points(["2026-11-18", "2026-11-19", "2026-11-20", "2026-11-23", "2026-11-24"]), "30d");
    expect(buckets).toHaveLength(2);
    expect(buckets[0]).toMatchObject({ key: "2026-11-16", start: "2026-11-18", end: "2026-11-20", days: ["2026-11-18", "2026-11-19", "2026-11-20"], kind: "week" });
    expect(buckets[1]).toMatchObject({ key: "2026-11-23", start: "2026-11-23", end: "2026-11-24", days: ["2026-11-23", "2026-11-24"], kind: "week" });
  });

  it("keeps a week that crosses the new year whole", () => {
    const dates = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-04"];
    const buckets = matrixBuckets(points(dates), "90d");
    expect(buckets.map(({ key, days }) => [key, days.length])).toEqual([["2026-12-28", 5], ["2027-01-04", 1]]);
    expect(buckets.flatMap((bucket) => bucket.days)).toEqual(dates);
  });

  it("states both years when a period spans them", () => {
    expect(periodLabel("2026-12-28", "2027-01-01")).toMatch(/2026.*2027/);
    expect(periodLabel("2026-12-17", "2026-12-23").match(/2026/g)).toHaveLength(1);
  });
});

describe("the chart", () => {
  it("adds up to the payload and names what is not in a bar", () => {
    const data = payload();
    const chart = buildChart(data, members(data), "tasks");
    expect(chart.intervals.map((interval) => interval.total)).toEqual([3, 0, 2]);
    // Three on the first day, two of them by people the page lists.
    expect(chart.intervals.map((interval) => interval.unlisted)).toEqual([1, 0, 0]);
    // Seven in the period, five on its workdays.
    expect(chart).toMatchObject({ total: 7, weekend: 2 });
  });

  it("shows an unavailable figure as missing, never as zero", () => {
    const data = payload({ series: undefined, timeSeries: undefined, peopleSeries: undefined });
    const team = members(data);
    expect(buildChart(data, team, "time")).toMatchObject({ total: null, intervals: [] });
    expect(buildChart(data, team, "tasks")).toMatchObject({ total: 7, weekend: 0, intervals: [] });
    expect(factsFor(team[0]!)).toBeNull();
  });

  it("draws no bars for a metric whose own days are missing", () => {
    const untimed = payload({ timeSeries: [] });
    expect(buildChart(untimed, members(untimed), "time")).toMatchObject({ total: null, intervals: [] });
    expect(buildChart(untimed, members(untimed), "tasks").intervals).toHaveLength(3);
    const timedOnly = payload({ series: [] });
    // The whole count must not be passed off as weekend work.
    expect(buildChart(timedOnly, members(timedOnly), "tasks")).toMatchObject({ total: 7, weekend: 0, intervals: [] });
    expect(buildChart(timedOnly, members(timedOnly), "time").total).toBe(90);
  });

  it("marks a person without a daily record apart from one who recorded nothing", () => {
    const data = payload({ peopleSeries: [{ personId: "a", days: DATES.map((date) => day(date)) }] });
    const [first] = buildChart(data, members(data), "tasks").intervals;
    expect(first!.parts.get("a")).toBe(0);
    expect(first!.parts.get("b")).toBeNull();
  });

  it("keeps each person's colour through filters and any order", () => {
    const data = payload();
    const tint = (list: ReturnType<typeof members>, id: string) => list.find((member) => member.id === id)?.tint;
    const all = members(data);
    expect(all.map((member) => member.name)).toEqual(["Ana", "Zed"]);
    const turned = members({ ...data, people: [...data.people].reverse() });
    for (const id of ["a", "b"]) {
      expect(tint(members(data, id), id)).toBe(tint(all, id));
      expect(tint(turned, id)).toBe(tint(all, id));
    }
    expect(tint(all, "a")).not.toBe(tint(all, "b"));
  });
});

describe("the previous period", () => {
  it("compares with the days right before this one", () => {
    const data = payload();
    expect(earlierThrough(data)).toBe("2026-12-14");
    expect(comparison("tasks", 7, earlierValue(data, "tasks", { failed: false }), "7d")).toBe("3 more than the previous 7 days");
    expect(comparison("tasks", 4, { state: "value", value: 4 }, "30d")).toBe("Same as the previous 30 days");
  });

  it("tells a recorded zero from a period with nothing on record", () => {
    const some = payload();
    expect(earlierValue(some, "checkins", { failed: false })).toEqual({ state: "value", value: 0 });
    const none = payload({ previous: { outcomesCompleted: 0, updates: 0, eodSubmitted: 0 } });
    // Session time is only in the earlier answer, so empty waits for it.
    expect(earlierValue(none, "tasks", { failed: false })).toEqual({ state: "loading" });
    expect(earlierValue(none, "tasks", { failed: true })).toEqual({ state: "failed" });
    expect(earlierValue(none, "tasks", { data: payload({ timeSeries: [] }), failed: false })).toEqual({ state: "none" });
    expect(earlierValue(none, "tasks", { data: payload(), failed: false })).toEqual({ state: "value", value: 0 });
    expect(comparison("tasks", 7, { state: "none" }, "7d")).toBe("Nothing on record for the previous 7 days");
  });

  it("waits for session time and says when it could not load", () => {
    const data = payload();
    expect(earlierValue(data, "time", { failed: false })).toEqual({ state: "loading" });
    expect(earlierValue(data, "time", { failed: true })).toEqual({ state: "failed" });
    expect(earlierValue(data, "time", { data: payload(), failed: false })).toEqual({ state: "value", value: 90 });
    expect(comparison("time", 90, { state: "value", value: 120 }, "7d")).toBe("30m less than the previous 7 days");
  });
});

describe("figures", () => {
  it("prints long times readably and only rounds above a bar", () => {
    expect(hours(196_299)).toBe("3,271h 39m");
    expect(formatMetric("time", 7_725)).toBe("128h 45m");
    expect(barText("time", 7_725)).toBe("129h");
    expect(barText("time", 5_999)).toBe("99h 59m");
    expect(barText("tasks", 12_000)).toBe("12,000");
  });

  it("has no rate without a plan and no app time without tracking", () => {
    expect(percent(0, 0)).toBeNull();
    expect(percent(0, 4)).toBe(0);
    expect(trackedLabel(0, 0)).toBe("Not tracked");
    expect(trackedLabel(0, 3)).toBe("0m");
  });

  it("keeps the darkest shade for values near the largest", () => {
    expect([0, 1, 50, 80, 100].map((value) => shade(value, 100))).toEqual([0, 1, 3, 4, 5]);
    expect(shade(0, 0)).toBe(0);
  });

  it("does not call a period empty while any record is in it", () => {
    const empty = { activePeople: 0, outcomesCompleted: 0, updates: 0, eodSubmitted: 0 };
    expect(nothingRecorded(payload({ totals: empty, timeSeries: [] }))).toBe(true);
    expect(nothingRecorded(payload({ totals: empty }))).toBe(false);
    expect(nothingRecorded(payload({ totals: { ...empty, eodRejected: 1 }, timeSeries: [] }))).toBe(false);
  });

  it("keeps attention lines the page has no count for", () => {
    expect(otherAttention(["3 sessions need a correction.", "2 workdays still have an unsubmitted EOD report."])).toEqual(["2 workdays still have an unsubmitted EOD report."]);
  });
});
