const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/;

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

function yearInTimezone(date: Date, timezone?: string) {
  try {
    const year = new Intl.DateTimeFormat("en-US", { timeZone: timezone, year: "numeric" })
      .formatToParts(date)
      .find((part) => part.type === "year")?.value;
    return year ? Number(year) : date.getFullYear();
  } catch {
    return null;
  }
}

function contextualDate(date: Date, timezone: string | undefined, referenceDate: Date) {
  try {
    const rendered = new Intl.DateTimeFormat("en-US", { timeZone: timezone, month: "long", day: "numeric" }).format(date);
    const year = yearInTimezone(date, timezone);
    const referenceYear = yearInTimezone(referenceDate, timezone);
    if (year === null || referenceYear === null) return null;
    return year === referenceYear ? rendered : `${rendered} ’${String(year).slice(-2)}`;
  } catch {
    return null;
  }
}

/** Formats a Work OS calendar date without allowing the local timezone to shift its day. */
export function formatWorkOsDate(value?: string | null, fallback = "—", referenceDate = new Date()) {
  if (!value) return fallback;
  const dateOnly = dateOnlyValue(value);
  if (DATE_ONLY_PATTERN.test(value) && !dateOnly) return fallback;
  const date = dateOnly ?? new Date(value);
  if (Number.isNaN(date.getTime()) || Number.isNaN(referenceDate.getTime())) return fallback;
  return contextualDate(date, dateOnly ? "UTC" : undefined, referenceDate) ?? fallback;
}

/** Formats a full Work OS calendar date in the explicit short-month form
 * ("Oct 16, 2026") used by headers, table cells, records, and schedule lines.
 * Date-only values and SQL dates serialized as an instant stay on their
 * recorded calendar day instead of shifting with the viewer's timezone. */
export function formatWorkOsFullDate(value?: string | null, fallback = "—") {
  if (!value) return fallback;
  const dateOnly = dateOnlyValue(value);
  if (DATE_ONLY_PATTERN.test(value) && !dateOnly) return fallback;
  const date = dateOnly ?? new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: dateOnly ? "UTC" : undefined,
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(date);
  } catch {
    return fallback;
  }
}

const readableDay = (value: string | null | undefined, timezone?: string) => {
  if (!value) return null;
  const dateOnly = dateOnlyValue(value);
  if (DATE_ONLY_PATTERN.test(value) && !dateOnly) return null;
  const date = dateOnly ?? new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: dateOnly ? "UTC" : timezone, month: "short", day: "numeric", year: "numeric" }).formatToParts(date);
    const read = (type: string) => parts.find((part) => part.type === type)!.value;
    return { month: read("month"), day: read("day"), year: Number(read("year")) };
  } catch {
    return null;
  }
};

/** "Dec 24" this year, "Dec 24, 2025" in any other. */
export function formatWorkOsDay(value?: string | null, { timezone, now = new Date(), fallback = "—" }: { timezone?: string; now?: Date; fallback?: string } = {}) {
  const parts = readableDay(value, timezone);
  if (!parts) return fallback;
  return `${parts.month} ${parts.day}${parts.year === yearInTimezone(now, timezone) ? "" : `, ${parts.year}`}`;
}

/** "Dec 18–24", "Nov 28 – Dec 3", "Dec 28, 2025 – Jan 3, 2026". An open side reads
 * "From Dec 18" or "Until Dec 24". */
export function formatWorkOsRange(from?: string | null, to?: string | null, now = new Date()) {
  const first = readableDay(from);
  const last = readableDay(to);
  if (!first && !last) return "—";
  if (!last) return `From ${formatWorkOsDay(from, { now })}`;
  if (!first) return `Until ${formatWorkOsDay(to, { now })}`;
  const year = last.year === yearInTimezone(now) ? "" : `, ${last.year}`;
  if (first.year !== last.year) return `${first.month} ${first.day}, ${first.year} – ${last.month} ${last.day}, ${last.year}`;
  if (first.month !== last.month) return `${first.month} ${first.day} – ${last.month} ${last.day}${year}`;
  return first.day === last.day ? `${last.month} ${last.day}${year}` : `${first.month} ${first.day}–${last.day}${year}`;
}

/** Editorial full date for the Letter EOD stationery: "Monday, September 14",
 * with the year only when it differs from the reader's current year. Date-only
 * and serialized SQL dates keep their recorded calendar day. */
export function formatWorkOsLetterDate(value?: string | null, fallback = "—", referenceDate = new Date()) {
  if (!value) return fallback;
  const dateOnly = dateOnlyValue(value);
  if (DATE_ONLY_PATTERN.test(value) && !dateOnly) return fallback;
  const date = dateOnly ?? new Date(value);
  if (Number.isNaN(date.getTime()) || Number.isNaN(referenceDate.getTime())) return fallback;
  try {
    const zone = dateOnly ? "UTC" : undefined;
    const weekday = new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "long" }).format(date);
    const monthDay = new Intl.DateTimeFormat("en-US", { timeZone: zone, month: "long", day: "numeric" }).format(date);
    const year = yearInTimezone(date, zone);
    const referenceYear = yearInTimezone(referenceDate, undefined);
    const yearSuffix = year !== null && referenceYear !== null && year !== referenceYear ? `, ${year}` : "";
    return `${weekday}, ${monthDay}${yearSuffix}`;
  } catch {
    return fallback;
  }
}

/** Formats a timestamp with the shared Work OS date and the employee-local time. */
export function formatWorkOsDateTime(value?: string | null, timezone?: string, fallback = "—", referenceDate = new Date()) {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || Number.isNaN(referenceDate.getTime())) return fallback;
  const dateLabel = contextualDate(date, timezone, referenceDate);
  if (!dateLabel) return fallback;
  const timeLabel = formatWorkOsTime(value, timezone, fallback);
  return timeLabel === fallback ? fallback : `${dateLabel}, ${timeLabel}`;
}

/** Formats a timestamp without allowing malformed provider values to break rendering. */
export function formatWorkOsTime(value?: string | null, timezone?: string, fallback = "—") {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  } catch {
    return fallback;
  }
}

/** Moves a strict Work OS calendar date while returning a safe fallback for invalid input. */
export function shiftWorkOsDate(value?: string | null, amount = 0, fallback = "") {
  if (!value || !Number.isInteger(amount)) return fallback;
  const date = dateOnlyValue(value);
  if (!date) return fallback;
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
