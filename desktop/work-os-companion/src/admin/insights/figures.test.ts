import { describe, expect, it } from "vitest";
import { normalizeAdminInsights } from "../data";
import { shiftDay } from "../docketDates";
import { insightRecords, insightsPayload } from "./insightsPreview";
import { METRICS, buildChart, factsFor, matrixBuckets, members, type MetricId } from "./model";

/** Every figure the page draws, set against the dated rows it came from. */
const today = "2026-12-23";
const records = insightRecords("dense", today);
const weekday = (date: string) => ![0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());

for (const range of ["7d", "30d", "90d"] as const) for (const personId of ["", "p-2", "p-8"]) {
  describe(`${range}, ${personId || "everyone"}`, () => {
    const data = normalizeAdminInsights(insightsPayload(records, range, personId, today) as unknown as Parameters<typeof normalizeAdminInsights>[0]);
    const team = members(data, personId);
    const from = shiftDay(today, 1 - Number.parseInt(range, 10));
    const count = (metric: MetricId, dates: (date: string) => boolean, who = personId) => {
      const mine = <T extends { personId: string; date: string }>(rows: T[]) => rows.filter((row) => (!who || row.personId === who) && row.date >= from && row.date <= today && dates(row.date));
      if (metric === "tasks") return mine(records.done).length;
      if (metric === "checkins") return mine(records.checkIns).length;
      if (metric === "reports") return mine(records.reports).filter((row) => row.status === "approved" || row.status === "pending_review").length;
      return mine(records.sessions).reduce((sum, row) => sum + row.minutes, 0);
    };

    it("covers every workday in the range exactly once", () => {
      const expected = Array.from({ length: Number.parseInt(range, 10) }, (_, index) => shiftDay(from, index)).filter(weekday);
      expect(matrixBuckets(data.series, range).flatMap((bucket) => bucket.days)).toEqual(expected);
    });

    it.each(METRICS.map((metric) => metric.id))("%s: headline, bars and people agree with the records", (metric) => {
      const chart = buildChart(data, team, metric);
      expect(chart.total).toBe(count(metric, metric === "time" ? weekday : () => true));
      if (metric !== "time") expect(chart.weekend).toBe(count(metric, (date) => !weekday(date)));
      for (const { bucket, total, parts, unlisted } of chart.intervals) {
        const inside = (date: string) => bucket.days.includes(date);
        expect(total).toBe(count(metric, inside));
        expect(unlisted).toBe(0);
        for (const [who, value] of parts) expect(value).toBe(count(metric, inside, who));
      }
    });

    it("gives the matrix the same daily facts as the chart", () => {
      for (const member of team) expect(factsFor(member)).toMatchObject({ outcomesCompleted: count("tasks", weekday, member.id), observedMinutes: count("time", weekday, member.id), updates: count("checkins", weekday, member.id) });
    });
  });
}
