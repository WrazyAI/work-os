import { unreadNotificationKeys } from "@wrazy/work-os-shared/engagement";
import type { ActivityInterval, MemoryFact } from "./types";

/** Review notifications derive from live query data only. The panel always
 * reflects what is waiting right now; the seen registries below only decide
 * whether a NEW arrival may pop a flyout or a system toast, so a reload never
 * re-announces something the employee already saw. */
export const MEMORY_SEEN_KEY = "work-os.notifications.memory-seen.v1";
/** Kept until the daily digest replaces the one-shot App effect. */
export const OVERDUE_NOTIFIED_KEY = "work-os.notifications.overdue-notified.v1";

/** Cap on retained seen ids so the registry cannot grow without bound. */
const SEEN_LIMIT = 120;

export function memoryCandidateIds(facts: readonly MemoryFact[] | undefined): string[] {
  return (facts ?? [])
    .filter((fact) => fact.review_status === "candidate")
    .map((fact) => fact.id)
    .sort();
}

/** The current candidate ids that were never announced before. */
export function unseenMemoryIds(candidateIds: readonly string[], seenIds: readonly string[]): string[] {
  const seen = new Set(seenIds);
  return candidateIds.filter((id) => !seen.has(id));
}

/** Merge the current candidate ids into the seen registry, newest last. */
export function mergeSeenIds(seenIds: readonly string[], candidateIds: readonly string[]): string[] {
  const merged = [...seenIds];
  const known = new Set(merged);
  for (const id of candidateIds) {
    if (!known.has(id)) {
      known.add(id);
      merged.push(id);
    }
  }
  return merged.slice(-SEEN_LIMIT);
}

/** The recap the employee has not decided yet: the newest ready interval whose
 * review is still inferred. Confirmed, amended, preparing, or failed intervals
 * are never surfaced as a review notification. */
export function readyRecap(intervals: readonly ActivityInterval[] | undefined): ActivityInterval | null {
  const latest = latestReadyRecap(intervals);
  return latest?.reviewStatus === "inferred" ? latest : null;
}

export type RecapWatermark = Pick<ActivityInterval, "windowEnd" | "id">;
export function scopedPendingRecap<T extends { reviewStatus: string }>(scope: string | null, owner: string | null, prompt: T | null, turns: readonly T[]): T | null {
  if (!scope || owner !== scope) return null;
  return prompt?.reviewStatus === "inferred" ? prompt : [...turns].reverse().find(item => item.reviewStatus === "inferred") ?? null;
}
function compareRecaps(a: RecapWatermark, b: RecapWatermark) {
  return Date.parse(a.windowEnd) - Date.parse(b.windowEnd) || (a.id > b.id ? 1 : a.id < b.id ? -1 : 0);
}

/** The newest ready recap regardless of review state. Launch surfacing uses
 * this so an approved newest recap suppresses older unapproved ones instead of
 * cascading down the queue. */
export function latestReadyRecap(intervals: readonly ActivityInterval[] | undefined): ActivityInterval | null {
  const ready = (intervals ?? [])
    .filter((interval) => interval.generationStatus === "ready")
    .sort((left, right) => compareRecaps(right, left));
  return ready[0] ?? null;
}

/** Decides whether the latest recap should replace the mascot card. The
 * watermark is the highest window this app session already surfaced; it keeps
 * an older recap from appearing after the newer one is approved. */
export function recapSurfaceDecision(input: {
  latest: Pick<ActivityInterval, "id" | "windowEnd" | "reviewStatus"> | null;
  watermark: RecapWatermark | null;
  pendingRecap: RecapWatermark | null;
}): { surface: boolean; watermark: RecapWatermark | null; reason: "surface" | "approved" | "not_newer" | "already_pending" | "none" } {
  const { latest, watermark, pendingRecap } = input;
  const later = (candidate: RecapWatermark) => watermark && compareRecaps(watermark, candidate) >= 0 ? watermark : { windowEnd: candidate.windowEnd, id: candidate.id };
  if (!latest) return { surface: false, watermark, reason: "none" };
  if (watermark && compareRecaps(watermark, latest) > 0) return { surface: false, watermark, reason: "not_newer" };
  if (latest.reviewStatus !== "inferred") return { surface: false, watermark: later(latest), reason: "approved" };
  if (pendingRecap && compareRecaps(pendingRecap, latest) >= 0) {
    return { surface: false, watermark: later(pendingRecap), reason: "already_pending" };
  }
  if (watermark && compareRecaps(watermark, latest) >= 0) return { surface: false, watermark, reason: "not_newer" };
  return { surface: true, watermark: later(latest), reason: "surface" };
}

/** One compact bubble state for the post-approval queue. The approved recap
 * event never clears a bubble that is already showing; only an empty queue,
 * opening the queue, or a newer recap does. */
export type RecapQueueBubbleState = { prompt: boolean; awaitingBeat: boolean };
export type RecapQueueBubbleEvent =
  | { type: "approved" }
  | { type: "celebration-ended"; pendingCount: number }
  | { type: "pending-count"; pendingCount: number }
  | { type: "opened" }
  | { type: "surfaced" };

export function reduceRecapQueueBubble(state: RecapQueueBubbleState, event: RecapQueueBubbleEvent): RecapQueueBubbleState {
  switch (event.type) {
    case "approved":
      return { ...state, awaitingBeat: true };
    case "celebration-ended":
      return {
        prompt: event.pendingCount > 0 && (state.prompt || state.awaitingBeat),
        awaitingBeat: false,
      };
    case "pending-count":
      return event.pendingCount <= 0 ? { ...state, prompt: false } : state;
    case "opened":
    case "surfaced":
      return { ...state, prompt: false };
    default:
      return state;
  }
}

export function unapprovedRecapsBubbleVisible(state: RecapQueueBubbleState, pendingCount: number, bubble: string | null) {
  return state.prompt && pendingCount > 0 && bubble === null;
}

/** "3 tasks are overdue" / "1 task is overdue". */
export function overdueSummary(count: number): string {
  return count === 1 ? "1 task is overdue" : `${count} tasks are overdue`;
}

export type OverdueDigestState = { account: string; date: string };

const OVERDUE_DIGEST_ACCOUNT_LIMIT = 200;
const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The local registry is best-effort: a malformed or partial record simply
 * means the day may be announced once more, never that the bell is suppressed. */
export function parseOverdueDigestState(value: unknown): OverdueDigestState | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const account = typeof record.account === "string" ? record.account.trim() : "";
  const date = typeof record.date === "string" ? record.date.trim() : "";
  if (!account || account.length > OVERDUE_DIGEST_ACCOUNT_LIMIT || !CALENDAR_DATE.test(date)) return null;
  return { account, date };
}

/** One digest per account and workday. The record is kept only when the digest
 * actually shows, so a zero count at launch never burns the day. */
export function overdueDigestDecision(input: {
  account: string | null;
  date: string | null;
  count: number;
  digestKey: string | null;
  readKeys: ReadonlySet<string>;
  state: OverdueDigestState | null;
}): boolean {
  if (!input.account || !input.date || !input.digestKey || input.count <= 0) return false;
  if (input.readKeys.has(input.digestKey)) return false;
  return !(input.state?.account === input.account && input.state.date === input.date);
}

/** The one-shot announcement helpers stay until Task 8 removes their last
 * App consumer. The daily digest above is their replacement. */
export function overdueNotifyKey(task: { id: string; dueDate: string }): string {
  return `overdue:${task.id}:${task.dueDate}`;
}

export function unseenOverdueKeys(keys: readonly string[], seenIds: readonly string[]): string[] {
  const seen = new Set(seenIds);
  return keys.filter((key) => !seen.has(key));
}

export function mergeOverdueKeys(seenIds: readonly string[], currentKeys: readonly string[]): string[] {
  const current = new Set(currentKeys);
  const older = seenIds.filter((id) => !current.has(id));
  const keepOlder = Math.max(0, Math.max(SEEN_LIMIT, currentKeys.length) - currentKeys.length);
  return [...older.slice(-keepOlder), ...currentKeys].slice(-Math.max(SEEN_LIMIT, currentKeys.length));
}

export type EmployeeBellItemKeys = {
  memory: readonly string[];
  recap: string | null;
  overdue: readonly string[];
  /** The row marker that rotates once per workday, not another task item. */
  overdueDigest?: string | null;
  eod: readonly string[];
};

/** Every current employee bell key in panel order. Aggregate rows contribute
 * each underlying record so a later arrival stays unread. */
export function employeeBellItemKeys(input: EmployeeBellItemKeys): string[] {
  return [
    ...input.memory,
    ...(input.recap ? [input.recap] : []),
    ...input.overdue,
    ...(input.overdueDigest ? [input.overdueDigest] : []),
    ...input.eod,
  ];
}

/** The overdue row contributes its unread tasks, or one row while only the
 * daily marker is unread. The marker never adds a fourth item to three tasks. */
export function unreadBellCount(input: EmployeeBellItemKeys, readKeys: ReadonlySet<string> | readonly string[]): number {
  const read = readKeys instanceof Set ? readKeys : new Set(readKeys);
  const overdueUnread = Math.max(
    unreadNotificationKeys(input.overdue, read).length,
    input.overdueDigest && !read.has(input.overdueDigest) ? 1 : 0,
  );
  return unreadNotificationKeys([
    ...input.memory,
    ...(input.recap ? [input.recap] : []),
    ...input.eod,
  ], read).length + overdueUnread;
}

/** Everything the badge counts: memories waiting for review, one recap slot,
 * overdue tasks, and the outstanding EOD days the bell already tracked. */
export function notificationsBadgeCount(input: {
  memoryCandidates: number;
  recapReady: boolean;
  overdueTasks: number;
  outstandingEodDays: number;
}): number {
  return Math.max(0, input.memoryCandidates) + (input.recapReady ? 1 : 0) + Math.max(0, input.overdueTasks) + Math.max(0, input.outstandingEodDays);
}
