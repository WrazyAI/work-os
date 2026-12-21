import { describe, expect, it } from "vitest";
import { applyDayScenario, DEFAULT_DEBUG_SCENARIO, insightsFixture } from "./scenarios";
import type { DayData } from "./types";

function day(): DayData {
  return applyDayScenario(null, {
    ...DEFAULT_DEBUG_SCENARIO,
    enabled: true,
    dayState: "clocked_in",
  }) as DayData;
}

describe("offline Insights fixture period anchoring", () => {
  it("keeps the default fixture anchored to the current workday", () => {
    const current = day();
    const fixture = insightsFixture(current, "7d");
    expect(fixture.through).toBe(current.shiftDate);
    expect(fixture.days).toHaveLength(7);
    expect(fixture.comparison?.days).toHaveLength(7);
  });

  it("anchors historical through dates for offline period navigation", () => {
    const current = day();
    const fixture = insightsFixture(current, "7d", "2026-09-14");
    expect(fixture.from).toBe("2026-09-08");
    expect(fixture.through).toBe("2026-09-14");
    expect(fixture.days).toHaveLength(7);
    expect(fixture.days.at(-1)?.date).toBe("2026-09-14");
    expect(fixture.comparison?.from).toBe("2026-09-01");
    expect(fixture.comparison?.through).toBe("2026-09-07");
    expect(fixture.days.at(-1)?.references).toEqual([]);
  });

  it("anchors single-day historical fixtures and their comparison day", () => {
    const fixture = insightsFixture(day(), "day", "2026-09-14");
    expect(fixture.from).toBe("2026-09-14");
    expect(fixture.through).toBe("2026-09-14");
    expect(fixture.days).toHaveLength(1);
    expect(fixture.comparison?.days).toHaveLength(1);
    expect(fixture.comparison?.through).toBe("2026-09-13");
  });
});

it("only produces days the server could send", () => {
  for (const range of ["day", "7d", "30d"] as const) {
    const day = applyDayScenario(null, { ...DEFAULT_DEBUG_SCENARIO, enabled: true, dayState: "clocked_in" }) as DayData;
    const data = insightsFixture(day, range);
    for (const row of [...data.days, ...data.comparison!.days]) {
      expect(row.planAdherence.selectedCompleted).toBeLessThanOrEqual(row.planAdherence.selected);
      expect(row.planAdherence.selectedCompleted + (row.completedOutsidePlan ?? 0)).toBeLessThanOrEqual(row.tasksCompleted);
      expect(row.plannedCompleted).toBeLessThanOrEqual(row.planned);
      expect(row.completedOutsidePlan === null).toBe(row.planStatus === "none");
      expect((row.topApps ?? []).reduce((sum, app) => sum + app.minutes, 0)).toBeLessThanOrEqual(row.trackedMinutes ?? 0);
      expect(row.activityContext > 0).toBe((row.trackedMinutes ?? 0) > 0);
    }
  }
});
