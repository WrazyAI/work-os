import { describe, expect, it, vi } from "vitest";
import { clockInTiming, confirmedLate, sendClockIn } from "./clockInTiming";

const today = { startsAt: "2026-12-23T14:00:00.000Z", endsAt: "2026-12-23T22:00:00.000Z" };
const tomorrow = { startsAt: "2026-12-24T14:00:00.000Z", endsAt: "2026-12-24T22:00:00.000Z" };
const window = (shift: typeof today) => ({ ...shift, timezone: "America/New_York", breaks: [] });
const day = { shift: window(today), dayShift: today, shiftDate: "2026-12-23", arrangement: { kind: "scheduled" as const, daysOfWeek: [1, 2, 3, 4, 5], timezone: "America/New_York" } };
const at = (value: string) => Date.parse(value);

describe("clockInTiming", () => {
  it("allows 30 minutes early and 15 minutes after the start", () => {
    expect(clockInTiming(day, at("2026-12-23T13:30:00Z")).kind).toBe("on_time");
    expect(clockInTiming(day, at("2026-12-23T14:15:00Z")).kind).toBe("on_time");
    expect(clockInTiming(day, at("2026-12-23T13:29:00Z")).kind).toBe("off_schedule");
  });

  it("clocks a late start in without asking for a reason", () => {
    expect(clockInTiming(day, at("2026-12-23T14:16:00Z"))).toEqual({ kind: "late", startsAt: today.startsAt, body: { late_acknowledged: true } });
  });

  it("treats a start after today's shift ended as late too", () => {
    for (const shift of [window(tomorrow), null]) {
      // The server refuses this start without a note, so Work OS writes it.
      expect(clockInTiming({ ...day, shift }, at("2026-12-23T23:00:00Z"))).toEqual({
        kind: "late", startsAt: today.startsAt,
        body: { exception_acknowledged: true, exception_reason: expect.stringMatching(/late/) },
      });
    }
  });

  it("does not call a day off late because yesterday had a shift", () => {
    expect(clockInTiming({ ...day, shift: window(tomorrow), dayShift: { startsAt: "2026-12-22T14:00:00.000Z", endsAt: "2026-12-22T22:00:00.000Z" } }, at("2026-12-23T18:00:00Z")).kind).toBe("off_schedule");
    expect(clockInTiming({ ...day, shift: null, dayShift: null }, at("2026-12-23T18:00:00Z")).kind).toBe("off_schedule");
    expect(clockInTiming(null, at("2026-12-23T18:00:00Z")).kind).toBe("off_schedule");
  });

  it("never calls a flexible day late", () => {
    expect(clockInTiming({ ...day, arrangement: { ...day.arrangement, kind: "flexible" } }, at("2026-12-23T20:00:00Z")).kind).toBe("on_time");
  });
});

describe("clockInTiming on a holiday", () => {
  it("is never late and never asks why", () => {
    const holiday = { ...day, holiday: { date: "2026-12-23", name: "Founders Day" } };
    for (const now of ["2026-12-23T11:00:00Z", "2026-12-23T18:00:00Z", "2026-12-23T23:00:00Z"]) {
      expect(clockInTiming(holiday, at(now))).toEqual({ kind: "on_time", body: {} });
    }
  });
});

describe("sendClockIn", () => {
  const confirmed = { status: "confirmed" as const, operation_id: "op-1" };

  it("reports a late start only once Worktivity confirms it", async () => {
    for (const now of ["2026-12-23T15:00:00Z", "2026-12-23T23:00:00Z"]) {
      const timing = clockInTiming(day, at(now));
      if (timing.kind !== "late") throw new Error("expected a late start");
      expect(await sendClockIn(async () => confirmed, timing.body)).toEqual({ result: confirmed, late: true });
      const pending = { status: "pending" as const, operation_id: "op-1", action: "clock_in" as const, message: "Waiting" };
      expect((await sendClockIn(async () => pending, timing.body)).late).toBe(false);
      // The status check that confirms it later still tells the employee.
      expect(confirmedLate(confirmed, timing.body)).toBe(true);
    }
  });

  it("answers the server's late check itself, under the same operation", async () => {
    const control = vi.fn()
      .mockResolvedValueOnce({ status: "confirmation_required", requirement: "late", operation_id: "op-1" })
      .mockResolvedValueOnce(confirmed);
    expect(await sendClockIn(control, {})).toEqual({ result: confirmed, late: true });
    expect(control.mock.calls).toEqual([[{}, undefined], [{ late_acknowledged: true }, "op-1"]]);
  });

  it("keeps a given reason when the shift became late while the question was open", async () => {
    const reason = { exception_acknowledged: true, exception_reason: "Early support call" };
    const control = vi.fn()
      .mockResolvedValueOnce({ status: "confirmation_required", requirement: "late", operation_id: "op-1" })
      .mockResolvedValueOnce(confirmed);
    expect((await sendClockIn(control, reason, "op-1")).late).toBe(true);
    expect(control.mock.calls).toEqual([[reason, "op-1"], [{ ...reason, late_acknowledged: true }, "op-1"]]);
  });

  it("stays quiet for an on-time, already running, or off-schedule start", async () => {
    expect((await sendClockIn(async () => confirmed, {})).late).toBe(false);
    expect((await sendClockIn(async () => ({ ...confirmed, already_target: true as const }), { late_acknowledged: true })).late).toBe(false);
    expect(confirmedLate(confirmed, { exception_acknowledged: true, exception_reason: "Weekend support" })).toBe(false);
    const ask = { status: "confirmation_required" as const, requirement: "exception", operation_id: "op-1" };
    const control = vi.fn(async () => ask);
    expect(await sendClockIn(control, {})).toEqual({ result: ask, late: false });
    expect(control).toHaveBeenCalledTimes(1);
  });
});
