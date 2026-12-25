import assert from "node:assert/strict";
import { test } from "node:test";
import { holidayOn, holidayRangeLabel, parseHoliday, restOnHolidays, type CompanyHoliday } from "@wrazy/work-os-shared/holidays";
import {
  hasScheduledShiftOnDate,
  resolveShiftWindowForDate,
  resolveStartableShiftWindow,
  resolveUpcomingShiftWindow,
  type WorkOsScheduleException,
  type WorkOsScheduleRule,
} from "../src/modules/work-os/companion";
import { holidayForWorkday } from "../src/modules/work-os/holidays";

const day = (startsOn: string, endsOn = startsOn, name = "Founders Day"): CompanyHoliday => ({ id: "h1", name, startsOn, endsOn });
const rule = (overrides: Partial<WorkOsScheduleRule> = {}): WorkOsScheduleRule => ({
  id: "s1", timezone: "UTC", days_of_week: [1, 2, 3, 4, 5], shift_start: "09:00", shift_end: "17:00",
  effective_from: "2026-01-01", effective_to: null, ...overrides,
});
const at = (iso: string) => new Date(iso);
/** Friday 25 December 2026. */
const christmas = [day("2026-12-25", "2026-12-25", "Christmas Day")];

test("a holiday covers its own date and neither neighbour", () => {
  assert.equal(holidayOn(christmas, "2026-12-24"), null);
  assert.deepEqual(holidayOn(christmas, "2026-12-25"), { date: "2026-12-25", name: "Christmas Day" });
  assert.equal(holidayOn(christmas, "2026-12-26"), null);
});

test("a range covers its first and last day and everything between", () => {
  const closure = [day("2026-12-28", "2026-12-31", "Winter closure")];
  assert.equal(holidayOn(closure, "2026-12-27"), null);
  for (const date of ["2026-12-28", "2026-12-30", "2026-12-31"]) assert.equal(holidayOn(closure, date)?.name, "Winter closure");
  assert.equal(holidayOn(closure, "2027-01-01"), null);
});

test("no shift is expected on a holiday, and the days beside it are unchanged", () => {
  const rested = restOnHolidays([], christmas);
  assert.equal(hasScheduledShiftOnDate([rule()], rested, "2026-12-24"), true);
  assert.equal(hasScheduledShiftOnDate([rule()], rested, "2026-12-25"), false);
  assert.equal(resolveShiftWindowForDate([rule()], rested, "2026-12-25"), null);
  assert.equal(hasScheduledShiftOnDate([rule()], rested, "2026-12-28"), true);
  // Mid-morning on the holiday, the next expected shift is not today's.
  assert.equal(resolveUpcomingShiftWindow([rule({ days_of_week: [1, 2, 3, 4, 5, 6] })], rested, at("2026-12-25T10:00:00Z"))?.shiftDate, "2026-12-26");
});

test("a flexible day and a personal working day both rest on a holiday", () => {
  const flexible = rule({ arrangement: "flexible", shift_start: null, shift_end: null });
  assert.equal(hasScheduledShiftOnDate([flexible], restOnHolidays([], christmas), "2026-12-25"), false);
  const personal: WorkOsScheduleException[] = [
    { exception_date: "2026-12-25", kind: "working_day", shift_start: "10:00", shift_end: "14:00" },
    { exception_date: "2026-12-26", kind: "working_day", shift_start: "10:00", shift_end: "14:00" },
  ];
  const rested = restOnHolidays(personal, christmas);
  assert.equal(resolveShiftWindowForDate([rule()], rested, "2026-12-25"), null);
  assert.equal(resolveShiftWindowForDate([rule()], rested, "2026-12-26")?.startsAt, "2026-12-26T10:00:00.000Z");
  assert.equal(personal.length, 2, "the recorded exceptions are never changed");
});

test("Postgres Date exceptions are matched by their recorded calendar day", () => {
  const recorded = [{ exception_date: new Date(2026, 11, 25) as unknown as string, kind: "working_day" as const }];
  assert.equal(resolveShiftWindowForDate([rule()], restOnHolidays(recorded, christmas), "2026-12-25"), null);
});

test("the holiday follows each employee's own date", () => {
  const input = (timezone: string, iso: string) => holidayForWorkday({
    rules: [rule({ timezone })], exceptions: [], holidays: christmas, timezone, at: at(iso),
  });
  // One instant: already the 25th in Auckland, still the 24th in New York.
  assert.equal(input("Pacific/Auckland", "2026-12-24T20:00:00Z")?.name, "Christmas Day");
  assert.equal(input("America/New_York", "2026-12-24T20:00:00Z"), null);
  // And the reverse at the other end of the day.
  assert.equal(input("Pacific/Auckland", "2026-12-25T20:00:00Z"), null);
  assert.equal(input("America/New_York", "2026-12-25T20:00:00Z")?.name, "Christmas Day");
});

test("a shift across midnight belongs to the date it started", () => {
  const night = rule({ days_of_week: [0, 1, 2, 3, 4, 5, 6], shift_start: "22:00", shift_end: "06:00" });
  const on = (iso: string, sessionShiftDate?: string) => holidayForWorkday({
    rules: [night], exceptions: [], holidays: christmas, timezone: "UTC", at: at(iso), sessionShiftDate,
  })?.date ?? null;
  assert.equal(on("2026-12-25T02:00:00Z"), null, "the 24th's shift is still running");
  assert.equal(on("2026-12-25T12:00:00Z"), "2026-12-25");
  assert.equal(on("2026-12-26T02:00:00Z"), "2026-12-25", "the holiday's own shift rests past midnight");
  assert.equal(on("2026-12-26T12:00:00Z"), null);
  // An open session is always judged by its own shift date.
  assert.equal(on("2026-12-25T07:30:00Z", "2026-12-24"), null);
  assert.equal(on("2026-12-26T07:30:00Z", "2026-12-25"), "2026-12-25");
  const rested = restOnHolidays([], christmas);
  assert.equal(resolveStartableShiftWindow([night], rested, at("2026-12-25T02:00:00Z"))?.shiftDate, "2026-12-24");
  assert.equal(resolveStartableShiftWindow([night], rested, at("2026-12-26T02:00:00Z")), null);
});

test("an employee without a schedule still gets the holiday", () => {
  assert.equal(holidayForWorkday({ rules: [], exceptions: [], holidays: christmas, timezone: "UTC", at: at("2026-12-25T10:00:00Z") })?.name, "Christmas Day");
});

test("a holiday needs a name, real dates, an ordered range, and a sensible length", () => {
  assert.deepEqual(parseHoliday({ name: "  Boxing   Day ", startsOn: "2026-12-26" }), { ok: true, holiday: { name: "Boxing Day", startsOn: "2026-12-26", endsOn: "2026-12-26" } });
  assert.deepEqual(parseHoliday({ name: "Closure", startsOn: "2026-12-28", endsOn: "2026-12-31" }), { ok: true, holiday: { name: "Closure", startsOn: "2026-12-28", endsOn: "2026-12-31" } });
  const refused = (body: unknown, field: string) => {
    const result = parseHoliday(body);
    assert.equal(result.ok, false, JSON.stringify(body));
    if (!result.ok) assert.equal(result.field, field);
  };
  refused(null, "name");
  refused({ name: " ", startsOn: "2026-12-26" }, "name");
  refused({ name: "x".repeat(81), startsOn: "2026-12-26" }, "name");
  refused({ name: "Day" }, "startsOn");
  refused({ name: "Day", startsOn: "2026-02-30" }, "startsOn");
  refused({ name: "Day", startsOn: "2026-12-26", endsOn: "26/12/2026" }, "endsOn");
  refused({ name: "Day", startsOn: "2026-12-26", endsOn: "2026-12-25" }, "endsOn");
  refused({ name: "Day", startsOn: "2026-01-01", endsOn: "2026-12-31" }, "endsOn");
});

test("a holiday reads as one day or as a range", () => {
  assert.equal(holidayRangeLabel(day("2026-12-25")), "Fri, Dec 25, 2026");
  assert.equal(holidayRangeLabel(day("2026-12-28", "2026-12-31")), "Mon, Dec 28 – Thu, Dec 31, 2026");
  assert.equal(holidayRangeLabel(day("2026-12-31", "2027-01-01")), "Thu, Dec 31, 2026 – Fri, Jan 1, 2027");
});
