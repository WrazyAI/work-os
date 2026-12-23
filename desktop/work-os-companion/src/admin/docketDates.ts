import { addAdminTaskDays } from "@wrazy/work-os-shared/admin-task-model";

/** Calendar-day arithmetic for the week view. Every value is a plain
 * YYYY-MM-DD day and every step is taken in UTC, so a daylight-saving change
 * in the reader's timezone can never repeat or skip a day. Weeks start on
 * Monday, like the shared date picker. */

export function shiftDay(day: string, amount: number): string {
  return addAdminTaskDays(day, amount) ?? day;
}

export function weekStart(day: string): string {
  const index = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
  return shiftDay(day, -index);
}

export function weekDays(start: string): string[] {
  return Array.from({ length: 7 }, (_, index) => shiftDay(start, index));
}

/** Building a formatter costs far more than using one, and a full ledger asks
 * for several hundred dates at once. */
const formatters = new Map<string, Intl.DateTimeFormat>();

export const FULL_DATE: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" };

export function formatDay(day: string, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }): string {
  const at = new Date(`${day}T12:00:00Z`);
  if (!Number.isFinite(at.getTime())) return "—";
  const key = JSON.stringify(options);
  let formatter = formatters.get(key);
  if (!formatter) formatters.set(key, formatter = new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }));
  return formatter.format(at);
}

/** "December 21 – 27", "Dec 28 – Jan 3" across months, and both years when the
 * week crosses into a new one or sits outside the current year. */
export function weekLabel(start: string, today: string): string {
  const end = shiftDay(start, 6);
  const year = (day: string) => day.slice(0, 4);
  if (year(start) !== year(end)) {
    return `${formatDay(start, FULL_DATE)} – ${formatDay(end, FULL_DATE)}`;
  }
  const suffix = year(start) === year(today) ? "" : `, ${year(start)}`;
  if (start.slice(0, 7) === end.slice(0, 7)) {
    return `${formatDay(start, { month: "long", day: "numeric" })} – ${Number(end.slice(-2))}${suffix}`;
  }
  return `${formatDay(start)} – ${formatDay(end)}${suffix}`;
}

/** A due date the way the ledger states it: the near days by name, the rest by
 * date, with the year only when it is not this one. */
export function dueLabel(day: string | null, today: string): string {
  if (!day) return "No date";
  if (day === today) return "Today";
  if (day === shiftDay(today, 1)) return "Tomorrow";
  if (day === shiftDay(today, -1)) return "Yesterday";
  return formatDay(day, day.slice(0, 4) === today.slice(0, 4)
    ? { month: "short", day: "numeric" }
    : FULL_DATE);
}
