/** The one place that writes dates, times and durations for people. A page never
 * builds its own, so the same day, time or length reads the same everywhere and
 * the person's 12 or 24-hour setting reaches all of them. dateFormatGuard.test.ts
 * fails on any other formatter. */

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/;

type When = string | number | Date | null | undefined;
type Zone = string | null | undefined;

function dateOnlyValue(value: string): Date | null {
  const match = DATE_ONLY_PATTERN.exec(value);
  if (!match) return null;
  const [, year, month, day] = match;
  const numericYear = Number(year);
  const numericMonth = Number(month) - 1;
  const numericDay = Number(day);
  const date = new Date(Date.UTC(numericYear, numericMonth, numericDay, 12));
  return date.getUTCFullYear() === numericYear && date.getUTCMonth() === numericMonth && date.getUTCDate() === numericDay ? date : null;
}

/** Building a formatter costs far more than using one, and a full ledger asks
 * for several hundred dates at once. */
const formatters = new Map<string, Intl.DateTimeFormat>();

/** The named parts of a moment, or null for a value or timezone that cannot be read. */
function partsOf(at: Date, timezone: Zone, options: Intl.DateTimeFormatOptions) {
  if (Number.isNaN(at.getTime())) return null;
  try {
    const key = `${timezone ?? ""} ${JSON.stringify(options)}`;
    let formatter = formatters.get(key);
    if (!formatter) formatters.set(key, formatter = new Intl.DateTimeFormat("en-US", { ...options, timeZone: timezone || undefined }));
    return Object.fromEntries(formatter.formatToParts(at).map((part) => [part.type, part.value])) as Record<Intl.DateTimeFormatPartTypes, string>;
  } catch {
    return null;
  }
}

const instant = (value: When) => value === null || value === undefined || value === "" ? null : new Date(value);

/** A calendar date, or a SQL date sent as midnight UTC, keeps its recorded day.
 * A Date or a number is a moment, read in the timezone. */
function dayParts(value: When, timezone?: Zone) {
  const calendar = typeof value === "string" && DATE_ONLY_PATTERN.test(value);
  const at = calendar ? dateOnlyValue(value) : instant(value);
  return at && partsOf(at, calendar ? "UTC" : timezone, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

const thisYear = (now: Date, timezone?: Zone) => partsOf(now, timezone, { year: "numeric" })?.year;

interface DayOptions {
  timezone?: Zone;
  weekday?: "short" | "long";
  /** False where the year is already on screen, such as a chart's axis. */
  year?: boolean;
  now?: Date;
  fallback?: string;
}

/** "Dec 24" this year, "Dec 24, 2025" in any other; "Thursday, Dec 24" with a weekday. */
export function formatWorkOsDay(value: When, { timezone, weekday, year = true, now = new Date(), fallback = "—" }: DayOptions = {}) {
  const parts = dayParts(value, timezone);
  if (!parts) return fallback;
  const name = weekday ? `${weekday === "short" ? parts.weekday.slice(0, 3) : parts.weekday}, ` : "";
  return `${name}${parts.month.slice(0, 3)} ${parts.day}${year && parts.year !== thisYear(now, timezone) ? `, ${parts.year}` : ""}`;
}

/** "Thursday", or "Thu". */
export function formatWorkOsWeekday(value: When, style: "short" | "long" = "long") {
  const name = dayParts(value)?.weekday ?? "";
  return style === "short" ? name.slice(0, 3) : name;
}

/** "December 2026" as a heading, "Dec" on a chart. */
export function formatWorkOsMonth(value: When, { short = false }: { short?: boolean } = {}) {
  const parts = dayParts(value);
  if (!parts) return "";
  return short ? parts.month.slice(0, 3) : `${parts.month} ${parts.year}`;
}

/** "Dec 18–24", "Nov 28 – Dec 3", "Dec 28, 2025 – Jan 3, 2026". An open side reads
 * "From Dec 18" or "Until Dec 24". */
export function formatWorkOsRange(from?: string | null, to?: string | null, now = new Date()) {
  const first = dayParts(from);
  const last = dayParts(to);
  if (!first && !last) return "—";
  if (!last) return `From ${formatWorkOsDay(from, { now })}`;
  if (!first) return `Until ${formatWorkOsDay(to, { now })}`;
  const short = (value: typeof from) => formatWorkOsDay(value, { year: false });
  if (first.year !== last.year) return `${short(from)}, ${first.year} – ${short(to)}, ${last.year}`;
  if (first.month !== last.month) return `${short(from)} – ${formatWorkOsDay(to, { now })}`;
  if (first.day === last.day) return formatWorkOsDay(to, { now });
  return `${short(from)}–${last.day}${last.year === thisYear(now) ? "" : `, ${last.year}`}`;
}

/* The clock ---------------------------------------------------------------- */

const TIME_FORMAT_KEY = "work-os-time-format";
const storage = typeof window === "undefined" ? undefined : window.localStorage;
const readTimeFormat = (value: string | null | undefined) => value === "24h" || value === "12h" ? value : null;
let timeFormat = readTimeFormat(storage?.getItem(TIME_FORMAT_KEY));

/** Every window keeps the same clock: the main window stores the person's
 * setting, and the others pick it up. */
globalThis.addEventListener?.("storage", (event) => {
  if (event.key === TIME_FORMAT_KEY) timeFormat = readTimeFormat(event.newValue);
});

/** The person's own setting from their profile. No setting reads as 12-hour. */
export function setWorkOsTimeFormat(value: string | null | undefined) {
  const next = readTimeFormat(value);
  if (next === timeFormat) return;
  timeFormat = next;
  if (next) storage?.setItem(TIME_FORMAT_KEY, next);
  else storage?.removeItem(TIME_FORMAT_KEY);
}

/** "3:05 PM", or "15:05" for someone on the 24-hour clock. */
export function formatWorkOsTime(value: When, timezone?: Zone, fallback = "—") {
  const at = instant(value);
  const parts = at && partsOf(at, timezone, timeFormat === "24h"
    ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }
    : { hour: "numeric", minute: "2-digit", hourCycle: "h12" });
  if (!parts) return fallback;
  return `${parts.hour}:${parts.minute}${parts.dayPeriod ? ` ${parts.dayPeriod}` : ""}`;
}

/** The same for a time of day with no date of its own: "09:00" as a schedule
 * stores it, or minutes from midnight. */
export function formatWorkOsClock(time: string | number, fallback = "—") {
  const [hours, minutes] = typeof time === "number" ? [0, Math.round(time)] : time.split(":").map(Number);
  return formatWorkOsTime(Date.UTC(2000, 0, 1, hours, minutes), "UTC", fallback);
}

/** "Dec 24, 3:05 PM". */
export function formatWorkOsDateTime(value: When, timezone?: Zone, { fallback = "—", now, weekday }: Pick<DayOptions, "fallback" | "now" | "weekday"> = {}) {
  const at = instant(value);
  const time = formatWorkOsTime(at, timezone, "");
  return time ? `${formatWorkOsDay(at, { timezone, now, weekday })}, ${time}` : fallback;
}

/** "GMT", "EST": the short name of the timezone at that moment. */
export function formatWorkOsZone(value: When, timezone?: Zone) {
  const at = instant(value);
  return (at && partsOf(at, timezone, { timeZoneName: "short" })?.timeZoneName) ?? "";
}

/* Lengths of time ----------------------------------------------------------- */

const wholeMinutes = (minutes: number) => Math.max(0, Math.round(Number(minutes) || 0));

/** "45m", "7h 05m", "3,271h 39m". */
export function formatWorkOsDuration(minutes: number) {
  const total = wholeMinutes(minutes);
  if (total < 60) return `${total}m`;
  return `${Math.floor(total / 60).toLocaleString("en-US")}h ${String(total % 60).padStart(2, "0")}m`;
}

/** "8h", "1.5h": for a chart's axis and bars, where the full time is written nearby. */
export function formatWorkOsHours(minutes: number) {
  const total = wholeMinutes(minutes);
  if (total < 60) return `${total}m`;
  return `${(total / 60).toLocaleString("en-US", { maximumFractionDigits: total < 6_000 ? 1 : 0 })}h`;
}

/* Days for the computer ----------------------------------------------------- */

/** The YYYY-MM-DD day a moment falls on where the person is. */
export function workOsDayKey(value: When, timezone?: Zone): string | null {
  const at = instant(value);
  const parts = at && partsOf(at, timezone, { year: "numeric", month: "2-digit", day: "2-digit" });
  return parts ? `${parts.year}-${parts.month}-${parts.day}` : null;
}

/** Today, on this device's calendar. */
export const workOsToday = (now = new Date()) => workOsDayKey(now) ?? "";

/** The numbers on the wall clock in a timezone. */
export function workOsLocalParts(at: Date, timezone?: Zone) {
  const parts = partsOf(at, timezone, { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  if (!parts) throw new RangeError(`Cannot read the time in ${timezone}`);
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day), hour: Number(parts.hour), minute: Number(parts.minute), second: Number(parts.second) };
}

/** Moves a strict Work OS calendar date while returning a safe fallback for invalid input. */
export function shiftWorkOsDate(value?: string | null, amount = 0, fallback = "") {
  if (!value || !Number.isInteger(amount)) return fallback;
  const date = dateOnlyValue(value);
  if (!date) return fallback;
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
