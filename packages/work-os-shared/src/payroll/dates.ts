const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/;

/** Payroll dates are read as words, never as numeric-only strings. This is the
 * one formatter web, Companion, briefs, receipts and agent prompts share. */
export const WORK_OS_DATE_RULE =
  "Write dates as Month D, YYYY (for example, September 19, 2026). Never use ISO or numeric-only dates.";
export const PAYROLL_DATE_RULE = WORK_OS_DATE_RULE;

function dateOnlyValue(value: string): Date | null {
  const match = DATE_ONLY_PATTERN.exec(value);
  if (!match) return null;
  const [, year, month, day] = match;
  const numericYear = Number(year);
  const numericMonth = Number(month) - 1;
  const numericDay = Number(day);
  const date = new Date(Date.UTC(numericYear, numericMonth, numericDay, 12));
  return date.getUTCFullYear() === numericYear
    && date.getUTCMonth() === numericMonth
    && date.getUTCDate() === numericDay ? date : null;
}

function safeFormat(date: Date, options: Intl.DateTimeFormatOptions, fallback: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", options).format(date);
  } catch {
    return fallback;
  }
}

/** A full payroll calendar date: "September 19, 2026". Date-only values keep
 * their recorded calendar day; instants are read in the supplied timezone. */
export function payrollFullDate(value?: string | null, timezone?: string, fallback = "—"): string {
  if (!value) return fallback;
  const dateOnly = dateOnlyValue(value);
  const date = dateOnly ?? new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return safeFormat(date, {
    timeZone: dateOnly ? "UTC" : timezone || undefined,
    month: "long",
    day: "numeric",
    year: "numeric",
  }, fallback);
}

/** A payroll date range with both endpoints spelled out. */
export function payrollDateRange(from?: string | null, through?: string | null, fallback = "—"): string {
  const start = payrollFullDate(from, undefined, fallback);
  const end = payrollFullDate(through, undefined, fallback);
  if (start === fallback || end === fallback) return fallback;
  return `${start} – ${end}`;
}

/** Clock time in the payroll timezone, for example "2:07 PM". */
export function payrollTimeLabel(value?: string | number | null, timezone?: string, fallback = "Unavailable"): string {
  if (value === null || value === undefined || value === "") return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return safeFormat(date, {
    timeZone: timezone || undefined,
    hour: "numeric",
    minute: "2-digit",
  }, fallback);
}

/** Date and clock time for an instant, for example
 * "November 30, 2026 at 5:19 PM". */
export function payrollFullDateTime(value?: string | number | null, timezone?: string, fallback = "Unavailable"): string {
  if (value === null || value === undefined || value === "") return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  const day = safeFormat(date, {
    timeZone: timezone || undefined,
    month: "long",
    day: "numeric",
    year: "numeric",
  }, fallback);
  const time = payrollTimeLabel(date.getTime(), timezone, fallback);
  return day === fallback || time === fallback ? fallback : `${day} at ${time}`;
}
