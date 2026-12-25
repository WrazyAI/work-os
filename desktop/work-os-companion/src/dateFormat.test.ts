import { afterEach, describe, expect, it } from "vitest";
import {
  formatWorkOsClock, formatWorkOsDateTime, formatWorkOsDay, formatWorkOsDuration, formatWorkOsHours, formatWorkOsMonth,
  formatWorkOsRange, formatWorkOsTime, formatWorkOsWeekday, setWorkOsTimeFormat, shiftWorkOsDate, workOsDayKey,
} from "./dateFormat";

const now = new Date("2026-06-15T12:00:00Z");
afterEach(() => setWorkOsTimeFormat(null));

describe("days", () => {
  it("leaves this year out and prints any other", () => {
    expect(formatWorkOsDay("2026-12-24", { now })).toBe("Dec 24");
    expect(formatWorkOsDay("2025-12-24", { now })).toBe("Dec 24, 2025");
    expect(formatWorkOsDay("2025-12-24", { now, year: false })).toBe("Dec 24");
  });

  it("adds a weekday when asked", () => {
    expect(formatWorkOsDay("2026-09-14", { now, weekday: "long" })).toBe("Monday, Sep 14");
    expect(formatWorkOsDay("2025-12-31", { now, weekday: "short" })).toBe("Wed, Dec 31, 2025");
    expect(formatWorkOsWeekday("2026-09-14")).toBe("Monday");
    expect(formatWorkOsWeekday("2026-09-14", "short")).toBe("Mon");
    expect(formatWorkOsWeekday("nope")).toBe("");
  });

  it("keeps a recorded calendar day on its day, and reads a real time in its timezone", () => {
    expect(formatWorkOsDay("2026-08-14T00:00:00.000Z", { now })).toBe("Aug 14");
    expect(formatWorkOsDay("2026-01-01T00:15:00Z", { now })).toBe("Jan 1");
    expect(formatWorkOsDay(new Date("2026-08-14T02:00:00Z"), { now, timezone: "America/New_York" })).toBe("Aug 13");
  });

  it("keeps the recorded day for a reader west of UTC", () => {
    const previous = process.env.TZ;
    process.env.TZ = "America/Los_Angeles";
    try {
      expect(["2026-10-28", "2026-01-01", "2026-01-01T00:00:00.000Z"].map((day) => formatWorkOsDay(day, { now }))).toEqual(["Oct 28", "Jan 1", "Jan 1"]);
    } finally {
      if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous;
    }
  });

  it("names a month", () => {
    expect(formatWorkOsMonth("2026-12-01")).toBe("December 2026");
    expect(formatWorkOsMonth("2026-12-01", { short: true })).toBe("Dec");
  });

  it("falls back on anything it cannot read", () => {
    for (const value of [undefined, null, "", "not-a-date", "2026-02-31"]) expect(formatWorkOsDay(value)).toBe("—");
    expect(formatWorkOsDay("", { fallback: "Not recorded" })).toBe("Not recorded");
    expect(formatWorkOsDay(new Date(), { timezone: "Not/A_Timezone" })).toBe("—");
  });
});

describe("ranges", () => {
  it("says each month and year once", () => {
    expect(formatWorkOsRange("2026-12-18", "2026-12-24", now)).toBe("Dec 18–24");
    expect(formatWorkOsRange("2026-11-28", "2026-12-03", now)).toBe("Nov 28 – Dec 3");
    expect(formatWorkOsRange("2025-12-28", "2026-01-03", now)).toBe("Dec 28, 2025 – Jan 3, 2026");
    expect(formatWorkOsRange("2025-12-18", "2025-12-24", now)).toBe("Dec 18–24, 2025");
    expect(formatWorkOsRange("2026-12-18", "2026-12-18", now)).toBe("Dec 18");
  });

  it("names an open side", () => {
    expect(formatWorkOsRange("2026-12-18", "", now)).toBe("From Dec 18");
    expect(formatWorkOsRange("", "2026-12-24", now)).toBe("Until Dec 24");
    expect(formatWorkOsRange("", "", now)).toBe("—");
  });
});

describe("times", () => {
  const at = "2026-08-24T15:05:00Z";

  it("follows the person's 12 or 24-hour setting", () => {
    expect(formatWorkOsTime(at, "UTC")).toBe("3:05 PM");
    expect(formatWorkOsDateTime(at, "UTC", { now })).toBe("Aug 24, 3:05 PM");
    expect([9 * 60, "09:00", "17:30:00", ""].map((time) => formatWorkOsClock(time))).toEqual(["9:00 AM", "9:00 AM", "5:30 PM", "—"]);
    setWorkOsTimeFormat("24h");
    expect(formatWorkOsTime(at, "UTC")).toBe("15:05");
    expect(formatWorkOsTime("2026-08-24T00:05:00Z", "UTC")).toBe("00:05");
    expect(formatWorkOsDateTime(at, "UTC", { now })).toBe("Aug 24, 15:05");
    expect(formatWorkOsClock(9 * 60)).toBe("09:00");
    setWorkOsTimeFormat("12h");
    expect(formatWorkOsTime(at, "UTC")).toBe("3:05 PM");
  });

  it("adds the year only outside this one, and takes a timestamp in milliseconds", () => {
    expect(formatWorkOsDateTime("2025-08-24T15:30:00Z", "UTC", { now })).toBe("Aug 24, 2025, 3:30 PM");
    expect(formatWorkOsTime(Date.parse(at), "UTC")).toBe("3:05 PM");
  });

  it("falls back on anything it cannot read", () => {
    expect(formatWorkOsTime("not-a-date", "UTC")).toBe("—");
    expect(formatWorkOsTime(at, "Not/A_Timezone")).toBe("—");
    expect(formatWorkOsDateTime(at, "Not/A_Timezone")).toBe("—");
    expect(formatWorkOsTime(null, "UTC", "No time")).toBe("No time");
  });
});

describe("durations", () => {
  it("always writes two-digit minutes after an hour", () => {
    expect([0, 45, 60, 425, 180, 196_299].map(formatWorkOsDuration)).toEqual(["0m", "45m", "1h 00m", "7h 05m", "3h 00m", "3,271h 39m"]);
    expect([-5, Number.NaN, 59.6].map(formatWorkOsDuration)).toEqual(["0m", "0m", "1h 00m"]);
  });

  it("shortens to hours where a chart has no room", () => {
    expect([0, 45, 90, 480, 6_020].map(formatWorkOsHours)).toEqual(["0m", "45m", "1.5h", "8h", "100h"]);
  });
});

describe("calendar days for the computer", () => {
  it("reads the day where the person is", () => {
    expect(workOsDayKey("2026-08-14T02:00:00Z", "America/New_York")).toBe("2026-08-13");
    expect(workOsDayKey(new Date("2026-08-14T02:00:00Z"), "UTC")).toBe("2026-08-14");
    expect(workOsDayKey("nope", "UTC")).toBeNull();
    expect(workOsDayKey("2026-08-14T02:00:00Z", "Not/A_Timezone")).toBeNull();
  });

  it("moves valid days and rejects invalid ones", () => {
    expect(shiftWorkOsDate("2026-03-01", -1)).toBe("2026-02-28");
    for (const value of ["2026-02-31", "", "not-a-date"]) expect(shiftWorkOsDate(value, -1)).toBe("");
  });
});
