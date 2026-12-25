import { describe, expect, it } from "vitest";
import { dueLabel, namedDay, shiftDay, weekDays, weekStart } from "./docketDates";

describe("docket calendar days", () => {
  it("starts every week on Monday, weekends included", () => {
    expect(weekStart("2026-12-21")).toBe("2026-12-21");
    expect(weekStart("2026-12-26")).toBe("2026-12-21");
    expect(weekStart("2026-12-27")).toBe("2026-12-21");
  });

  it("crosses months, years and leap days without losing one", () => {
    expect(weekDays("2026-12-28")).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(shiftDay("2028-02-28", 1)).toBe("2028-02-29");
    expect(shiftDay("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("neither repeats nor skips a day when clocks change", () => {
    // Europe leaves daylight saving on 2026-10-25, the United States on
    // 2026-11-01 and re-enters it on 2027-03-14.
    for (const start of ["2026-10-19", "2026-10-26", "2027-03-08", "2027-03-22"]) {
      const days = weekDays(start);
      expect(new Set(days).size).toBe(7);
      expect(shiftDay(days[6]!, 1)).toBe(shiftDay(start, 7));
      expect(weekStart(days[6]!)).toBe(start);
    }
  });

  it("names the near days and adds a year only when it differs", () => {
    expect(["2026-12-22", "2026-12-23", "2026-12-24", "2026-12-30", "2027-01-12"].map((day) => dueLabel(day, "2026-12-23")))
      .toEqual(["Yesterday", "Today", "Tomorrow", "Dec 30", "Jan 12, 2027"]);
    expect(dueLabel(null, "2026-12-23")).toBe("No date");
  });

  it("names today and yesterday beside their dates", () => {
    expect(["2026-12-23", "2026-12-22", "2026-12-18"].map((day) => namedDay(day, "2026-12-23"))).toEqual(["Today · Wednesday, Dec 23", "Yesterday · Tuesday, Dec 22", "Friday, Dec 18"]);
    expect(namedDay("", "2026-12-23")).toBe("");
  });
});
