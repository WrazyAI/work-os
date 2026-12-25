/** Chat message timing: the local clock beside an agent turn's hover actions,
 * and the centered session divider that marks a conversation's opening and any
 * pause longer than twenty minutes. Times come only from recorded turn
 * timestamps — a turn without one never receives an invented time. */

import { formatWorkOsDateTime, formatWorkOsTime, formatWorkOsWeekday, workOsDayKey } from "../dateFormat";

export const CHAT_DIVIDER_GAP_MS = 20 * 60 * 1000;

/** The minimum a rendered turn must expose for timing. */
export interface ChatTimedEntry {
  role: string;
  createdAt?: string | null;
}

export interface ChatTimeOptions {
  /** Testing seam. Production always formats in the employee's local zone. */
  timeZone?: string;
}

function parseTime(value?: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Local calendar-day ordinal, so "today"/"yesterday" comparisons survive DST. */
const dayOrdinal = (date: Date, timeZone?: string) => Date.parse(workOsDayKey(date, timeZone) ?? "") / 86_400_000;

/** "5:48 PM" in the employee's local timezone, or null when the value is
 * missing or malformed. */
export function formatChatClock(value?: string | null, options: ChatTimeOptions = {}): string | null {
  return formatWorkOsTime(value, options.timeZone, "") || null;
}

/** "Today 5:48 PM" / "Yesterday 9:03 AM" / "Wednesday 9:03 PM" /
 * "Sep 30, 5:48 PM" — the centered session-divider label. */
export function formatChatDividerLabel(value?: string | null, now: Date = new Date(), options: ChatTimeOptions = {}): string | null {
  const date = parseTime(value);
  const clock = formatChatClock(value, options);
  if (!date || !clock) return null;
  const day = workOsDayKey(date, options.timeZone);
  const days = dayOrdinal(now, options.timeZone) - dayOrdinal(date, options.timeZone);
  if (days <= 0) return `Today ${clock}`;
  if (days === 1) return `Yesterday ${clock}`;
  if (days <= 6) return `${formatWorkOsWeekday(day)} ${clock}`;
  return formatWorkOsDateTime(date, options.timeZone, { now });
}

/** Full tooltip for a hover time: "Wednesday, Oct 7, 9:03 AM". */
export function formatChatTimeTitle(value?: string | null, now: Date = new Date(), options: ChatTimeOptions = {}): string | null {
  return formatWorkOsDateTime(value, options.timeZone, { now, weekday: "long", fallback: "" }) || null;
}

/** Whether the employee message at `index` opens a session: the conversation's
 * first employee message always carries its time marker, and every later one
 * carries one when it follows the nearest timestamped turn by more than twenty
 * minutes. Agent turns never receive a divider. */
export function shouldShowChatDivider(entries: readonly ChatTimedEntry[], index: number): boolean {
  const turn = entries[index];
  if (!turn || turn.role !== "user") return false;
  const time = parseTime(turn.createdAt);
  if (!time) return false;
  let previousUser = false;
  let previousTime: Date | null = null;
  for (let i = 0; i < index; i += 1) {
    const entry = entries[i]!;
    if (entry.role === "user") previousUser = true;
    const candidate = parseTime(entry.createdAt);
    if (candidate) previousTime = candidate;
  }
  if (!previousUser || !previousTime) return true;
  return time.getTime() - previousTime.getTime() > CHAT_DIVIDER_GAP_MS;
}
