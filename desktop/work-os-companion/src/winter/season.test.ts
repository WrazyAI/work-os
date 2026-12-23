import { describe, expect, it } from "vitest";
import { isWinterSeason } from "./season";

const at = (year: number, month: number, day: number, hour = 12) => new Date(year, month - 1, day, hour);

describe("winter season", () => {
  it("covers December 15 through January 7, both included", () => {
    expect(isWinterSeason(at(2026, 12, 14, 23))).toBe(false);
    expect(isWinterSeason(at(2026, 12, 15, 0))).toBe(true);
    expect(isWinterSeason(at(2026, 12, 31, 23))).toBe(true);
    expect(isWinterSeason(at(2027, 1, 1, 0))).toBe(true);
    expect(isWinterSeason(at(2027, 1, 7, 23))).toBe(true);
    expect(isWinterSeason(at(2027, 1, 8, 0))).toBe(false);
  });

  it("returns every year and nowhere else in it", () => {
    for (const year of [2027, 2031, 2040]) {
      expect(isWinterSeason(at(year, 12, 25))).toBe(true);
      for (let month = 2; month <= 11; month += 1) expect(isWinterSeason(at(year, month, 20))).toBe(false);
    }
  });
});

