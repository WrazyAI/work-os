import { holidayOn, type CompanyHoliday, type HolidayDay } from "@wrazy/work-os-shared/holidays";
import {
  localDateForTimezone,
  resolveUpcomingShiftWindow,
  type WorkOsScheduleException,
  type WorkOsScheduleRule,
} from "@/modules/work-os/companion";

/** What a client may act on while a holiday session is open. The stored session
 * keeps its scheduled hours; without them on the wire nothing counts it as
 * late, overdue for a report, or past its end. */
export function restedSession<T extends Record<string, unknown> | null>(session: T, holiday: HolidayDay | null): T {
  if (!session || !holiday) return session;
  return {
    ...session,
    scheduled_starts_at: null,
    scheduled_ends_at: null,
    state: session.state === "eod_due" ? "active" : session.state,
  };
}

/** The holiday that covers a person's current workday, if any.
 *
 * The workday is the date its shift started: an open session's own date first,
 * then the shift running right now, then the person's local date. A night shift
 * that began before the holiday is still an ordinary shift after midnight, and
 * the holiday's own night shift keeps resting until it ends.
 *
 * `exceptions` are the recorded ones, before `restOnHolidays`. */
export function holidayForWorkday(input: {
  rules: WorkOsScheduleRule[];
  exceptions: WorkOsScheduleException[];
  holidays: readonly CompanyHoliday[];
  timezone: string;
  at: Date;
  sessionShiftDate?: string | null;
}): HolidayDay | null {
  if (!input.holidays.length) return null;
  if (input.sessionShiftDate) return holidayOn(input.holidays, input.sessionShiftDate);
  const window = resolveUpcomingShiftWindow(input.rules, input.exceptions, input.at);
  const running = window && input.at.getTime() >= Date.parse(window.startsAt) ? window.shiftDate : null;
  return holidayOn(input.holidays, running ?? localDateForTimezone(input.at, input.timezone));
}
