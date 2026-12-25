import type { DayData } from "./types";
import type { WorktivityControlResult } from "./worktivityControl";

const LATE_AFTER_MS = 15 * 60_000;
const EARLY_GRACE_MS = 30 * 60_000;
/** Recorded by Work OS, never typed by the employee: the server keeps a note on
 * any start outside the shift window, and a shift that already ended is one. */
const SHIFT_ENDED_NOTE = "Clocked in late, after the scheduled shift ended.";

export type ClockInTiming =
  | { kind: "on_time"; body: Record<string, unknown> }
  | { kind: "late"; startsAt: string; body: Record<string, unknown> }
  | { kind: "off_schedule" };

export type LateClockIn = { startsAt: string | null; clockedInAt: string };

function localDate(at: string, timezone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(at));
}

/** How a clock-in at `now` sits against the day's schedule. Late is only ever
 * something to tell the employee about; it never asks for a reason. */
export function clockInTiming(day: Pick<DayData, "shift" | "dayShift" | "arrangement" | "shiftDate" | "holiday"> | null | undefined, now: number): ClockInTiming {
  // Nobody is expected on a holiday, so a start is never late or unexplained.
  if (day?.holiday || day?.arrangement?.kind === "flexible") return { kind: "on_time", body: {} };
  const shift = day?.shift;
  if (shift) {
    const starts = Date.parse(shift.startsAt);
    if (now >= starts - EARLY_GRACE_MS && now < Date.parse(shift.endsAt)) {
      return now > starts + LATE_AFTER_MS
        ? { kind: "late", startsAt: shift.startsAt, body: { late_acknowledged: true } }
        : { kind: "on_time", body: {} };
    }
  }
  // Once today's shift ends, `shift` is already the next one. `dayShift` still
  // names today's, or yesterday's on a day off, which is not a late start.
  const ended = day?.dayShift;
  const timezone = shift?.timezone ?? day?.arrangement?.timezone;
  if (ended && timezone && now >= Date.parse(ended.endsAt) && localDate(ended.startsAt, timezone) === day?.shiftDate) {
    return { kind: "late", startsAt: ended.startsAt, body: { exception_acknowledged: true, exception_reason: SHIFT_ENDED_NOTE } };
  }
  return { kind: "off_schedule" };
}

/** Whether to tell the employee they started late: Worktivity confirmed this
 * request, and it was sent as a late one. A start Worktivity already had is not
 * this click's doing. */
export function confirmedLate(result: WorktivityControlResult, body: Record<string, unknown> | undefined) {
  return result.status === "confirmed" && !("already_target" in result && result.already_target)
    && (body?.late_acknowledged === true || body?.exception_reason === SHIFT_ENDED_NOTE);
}

/** Clocks in without stopping a late start to ask about it. The server has the
 * last word: when only it sees a late start, the acknowledgement it needs is
 * sent under the same operation. */
export async function sendClockIn(
  control: (body: Record<string, unknown>, operationId?: string) => Promise<WorktivityControlResult>,
  body: Record<string, unknown>,
  operationId?: string,
) {
  const result = await control(body, operationId);
  if (result.status !== "confirmation_required" || result.requirement !== "late") return { result, late: confirmedLate(result, body) };
  const acknowledged = { ...body, late_acknowledged: true };
  const retried = await control(acknowledged, result.operation_id);
  return { result: retried, late: confirmedLate(retried, acknowledged) };
}
