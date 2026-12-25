import type { ReviewedRecap } from "@wrazy/work-os-shared/admin-otto/contracts";
import { recapReviewLabel } from "@wrazy/work-os-shared/recap-review";
import { formatWorkOsDateTime, formatWorkOsDay, formatWorkOsTime } from "../dateFormat";

/** The one vocabulary administration uses for a reviewed recap. */
export function adminReviewStatusLabel(status: ReviewedRecap["reviewStatus"], source?: ReviewedRecap["reviewSource"]): string {
  return recapReviewLabel(status, source);
}

export const adminRecapDate = (iso: string | null | undefined, timezone?: string | null) => formatWorkOsDay(iso && new Date(iso), { timezone });

/** "Oct 26, 10:00 AM – 11:00 AM", never a raw timestamp. */
export function adminRecapWindow(recap: ReviewedRecap): string {
  const start = formatWorkOsDateTime(recap.windowStart, recap.timezone, { fallback: "" });
  const end = formatWorkOsTime(recap.windowEnd, recap.timezone, "");
  return start && end ? `${start} – ${end}` : adminRecapDate(recap.windowStart, recap.timezone);
}

export const adminRecapReviewLine = (recap: ReviewedRecap) => formatWorkOsDateTime(recap.reviewedAt, recap.timezone);
