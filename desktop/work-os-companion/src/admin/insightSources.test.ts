import { describe, expect, it } from "vitest";
import { insightSample, sum } from "./insightSamples";
import { dayEntries, sources, type Metric } from "./insightSources";

const today = "2026-12-18";
describe("Insights source records", () => {
  it.each(["7d", "30d", "90d"] as const)("reconciles each link to the selected employee over %s", range => {
    const { people } = insightSample(today, range, "", null);
    for (const person of people) {
      for (const days of [person.days, person.days.slice(-5), person.days.slice(-1)]) {
        const totals = sum(days);
        for (const key of Object.keys(sources) as Metric[]) {
          const rows = days.flatMap(day => dayEntries(day, key));
          expect(rows.reduce((total, row) => total + row.value, 0)).toBe(totals[key]);
        }
      }
    }
  });

  it("keeps check-ins separate from recaps and substantive entries within the same day", () => {
    const { people } = insightSample(today, "30d", "p-1", null);
    expect(sources.updates).toEqual(["Check-ins", "tasks"]);
    for (const day of people[0].days) {
      const all = dayEntries(day, "updates");
      expect(dayEntries(day, "substantiveUpdates")).toEqual(all.filter(entry => entry.detail.endsWith(" · Substantive")));
      expect(dayEntries(day, "outcomesLate")).toEqual(dayEntries(day, "outcomesCompleted").filter(entry => entry.detail === "Completed late"));
    }
  });

  it("never creates tracking activity or app rows when tracking is unavailable", () => {
    const { people } = insightSample(today, "7d", "p-1", "sparse");
    expect(people[0].days.flatMap(day => dayEntries(day, "trackedMinutes"))).toEqual([]);
    expect(people[0].days.flatMap(day => dayEntries(day, "evidenceActivity"))).toEqual([]);
  });
});
