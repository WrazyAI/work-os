import { describe, expect, it } from "vitest";
import { matrixBuckets } from "./InsightsControlRoom";
import { appBreakdown, insightSample, offsetDate, ratio, sum } from "./insightSamples";

const today = "2026-01-04"; // Sunday, across the year boundary
describe("Insights design preview", () => {
  it.each(["7d", "30d", "90d"] as const)("reconciles the matrix and breakdowns for %s", range => {
    const data = insightSample(today, range, "", null);
    const buckets = matrixBuckets(data.series, range);
    expect(buckets.flatMap(b => b.days)).toEqual(data.series.map(d => d.date));
    expect(sum(data.series)).toEqual(data.totals);
    expect(sum(data.people.map(p => p.totals))).toEqual(data.totals);
    expect(data.apps.reduce((n, app) => n + app.value, 0)).toBe(data.totals.trackedMinutes);
    expect(data.kinds.reduce((n, kind) => n + kind.value, 0)).toBe(data.totals.updates);
    expect(data.previous).toEqual(insightSample(offsetDate(data.from, -1), range, "", null).totals);
  });

  it("keeps a person's workdays consistent when filtering or switching periods", () => {
    const person = insightSample(today, "90d", "", null).people[2];
    const data = insightSample(today, "7d", person.id, null);
    expect(data.people[0].days).toEqual(person.days.slice(-5));
    expect(data.totals).toEqual(sum(person.days.slice(-5)));
  });

  it("distinguishes missing history from zero and never substitutes team data", () => {
    expect(insightSample(today, "7d", "", "sparse").previous).toBeNull();
    expect(insightSample(today, "7d", "", "empty").people).toHaveLength(0);
    expect(insightSample(today, "7d", "absent", null).people).toHaveLength(0);
    expect(insightSample(today, "7d", "p-8", null).active).toBe(0);
    expect(ratio(0, 0)).toBe("—");
    expect(ratio(0, 1)).toBe("0%");
  });
});

it("reconciles individual app minutes with the team and excludes unused apps", () => {
  const data = insightSample(today, "30d", "", null);
  const byApp = new Map<string, number>();
  for (const person of data.people) {
    const apps = appBreakdown(person.days);
    expect(apps.reduce((sum, item) => sum + item.value, 0)).toBe(person.totals.trackedMinutes);
    expect(apps).toEqual(insightSample(today, "30d", person.id, null).apps);
    for (const { label, value } of apps) {
      expect(value).toBeGreaterThan(0);
      byApp.set(label, (byApp.get(label) ?? 0) + value);
    }
  }
  expect(byApp).toEqual(new Map(data.apps.map(item => [item.label, item.value])));
  expect(insightSample(today, "7d", "", "sparse").apps).toEqual([]);
});
