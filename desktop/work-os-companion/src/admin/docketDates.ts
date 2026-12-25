import { addAdminTaskDays } from "@wrazy/work-os-shared/admin-task-model";
import { formatWorkOsDay } from "../dateFormat";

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

const noon = (day: string) => new Date(`${day}T12:00:00Z`);

/** A due date the way the ledger states it: the near days by name, the rest by
 * date, with the year only when it is not this one. */
export function dueLabel(day: string | null, today: string): string {
  if (!day) return "No date";
  if (day === today) return "Today";
  if (day === shiftDay(today, 1)) return "Tomorrow";
  if (day === shiftDay(today, -1)) return "Yesterday";
  return formatWorkOsDay(day, { now: noon(today) });
}

/** "Today · Thursday, Dec 24", "Yesterday · …", then the weekday and date alone. */
export function namedDay(day: string, today: string): string {
  const name = formatWorkOsDay(day, { weekday: "long", fallback: day, now: noon(today) });
  return day && day === today ? `Today · ${name}` : day && day === shiftDay(today, -1) ? `Yesterday · ${name}` : name;
}
