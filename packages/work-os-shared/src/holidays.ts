/** Company holidays: the one rule every surface shares.
 *
 * A holiday behaves like a day off for everything the product *expects* of a
 * person: no shift, no check-ins, no report, no flag. It never changes what was
 * *recorded*. Clock-ins keep their scheduled hours and payroll reads its own
 * records, so a holiday says nothing about pay.
 *
 * Dependency-free: the server, the web bundle, and the companion import it. */

export interface CompanyHoliday {
  id: string;
  name: string;
  /** First and last calendar day, both included. Equal for a single day. */
  startsOn: string;
  endsOn: string;
}

/** The holiday covering one calendar day, as an employee sees it. */
export interface HolidayDay {
  date: string;
  name: string;
}

export const HOLIDAY_NAME_MAX = 80;
/** Long enough for a seasonal closure, short enough that a mistyped year
 * cannot silence a whole workspace. */
export const HOLIDAY_MAX_DAYS = 31;

export type HolidayField = "name" | "startsOn" | "endsOn";
export type ParsedHoliday =
  | { ok: true; holiday: Omit<CompanyHoliday, "id"> }
  | { ok: false; field: HolidayField; error: string };

const DAY_MS = 86_400_000;
const pad = (value: number) => String(value).padStart(2, "0");

/** Postgres date columns can arrive as a Date at local midnight. */
function dateKey(value: unknown): string | null {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime())
      ? `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
      : null;
  }
  return typeof value === "string" ? value.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null : null;
}

function calendarDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return null;
  const date = value.trim();
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
}

const utcDay = (date: string) => Date.parse(`${date}T00:00:00.000Z`);

/** Calendar days in a holiday, first and last included. */
export function holidayLength(holiday: Pick<CompanyHoliday, "startsOn" | "endsOn">): number {
  return Math.round((utcDay(holiday.endsOn) - utcDay(holiday.startsOn)) / DAY_MS) + 1;
}

export function parseHoliday(value: unknown): ParsedHoliday {
  const input = (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, unknown>;
  const name = typeof input.name === "string" ? input.name.replace(/\s+/g, " ").trim() : "";
  if (!name) return { ok: false, field: "name", error: "Enter a name for the holiday." };
  if (name.length > HOLIDAY_NAME_MAX) return { ok: false, field: "name", error: `Use ${HOLIDAY_NAME_MAX} characters or fewer.` };
  const startsOn = calendarDate(input.startsOn);
  if (!startsOn) return { ok: false, field: "startsOn", error: "Choose a date." };
  const last = input.endsOn;
  const endsOn = last === undefined || last === null || last === "" ? startsOn : calendarDate(last);
  if (!endsOn) return { ok: false, field: "endsOn", error: "Choose a valid last day." };
  if (endsOn < startsOn) return { ok: false, field: "endsOn", error: "The last day can’t be before the first day." };
  if (holidayLength({ startsOn, endsOn }) > HOLIDAY_MAX_DAYS) {
    return { ok: false, field: "endsOn", error: `A holiday can be up to ${HOLIDAY_MAX_DAYS} days.` };
  }
  return { ok: true, holiday: { name, startsOn, endsOn } };
}

export function holidayOn(
  holidays: readonly Pick<CompanyHoliday, "name" | "startsOn" | "endsOn">[],
  date: string,
): HolidayDay | null {
  const holiday = holidays.find((item) => item.startsOn <= date && item.endsOn >= date);
  return holiday ? { date, name: holiday.name } : null;
}

/** Schedule exceptions as expectations should read them: every holiday date is
 * a day off for everyone, whatever a personal exception says about it. The
 * schedule resolvers already understand a day off, so this is the only place
 * a holiday enters them. */
export function restOnHolidays<T extends { exception_date: string }>(
  exceptions: readonly T[],
  holidays: readonly Pick<CompanyHoliday, "startsOn" | "endsOn">[],
): Array<T | { exception_date: string; kind: "leave" }> {
  if (!holidays.length) return [...exceptions];
  const dates = new Set<string>();
  for (const holiday of holidays) {
    const days = Math.min(HOLIDAY_MAX_DAYS, holidayLength(holiday));
    for (let offset = 0; offset < days; offset += 1) {
      dates.add(new Date(utcDay(holiday.startsOn) + offset * DAY_MS).toISOString().slice(0, 10));
    }
  }
  return [
    ...exceptions.filter((item) => !dates.has(dateKey(item.exception_date) ?? "")),
    ...[...dates].map((date) => ({ exception_date: date, kind: "leave" as const })),
  ];
}

/** "Fri, Dec 25, 2026", or both ends of a range. */
export function holidayRangeLabel(holiday: Pick<CompanyHoliday, "startsOn" | "endsOn">): string {
  const format = (date: string, year: boolean) => new Intl.DateTimeFormat("en-US", {
    weekday: "short", month: "short", day: "numeric", timeZone: "UTC", ...(year ? { year: "numeric" as const } : {}),
  }).format(new Date(utcDay(date)));
  if (holiday.startsOn === holiday.endsOn) return format(holiday.startsOn, true);
  const sameYear = holiday.startsOn.slice(0, 4) === holiday.endsOn.slice(0, 4);
  return `${format(holiday.startsOn, !sameYear)} – ${format(holiday.endsOn, true)}`;
}
