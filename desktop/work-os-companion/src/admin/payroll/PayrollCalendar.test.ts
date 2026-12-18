import { expect, it } from "vitest";
import { shiftMonth } from "./PayrollCalendar";

it("moves the calendar cursor across leap years and short months", () => {
  expect(shiftMonth("2028-01-31", 1)).toBe("2028-02-29");
  expect(shiftMonth("2028-02-29", -12)).toBe("2027-02-28");
  expect(shiftMonth("2027-01-01", -1)).toBe("2026-12-01");
  expect(shiftMonth("2026-12-30", 1)).toBe("2027-01-30");
});
