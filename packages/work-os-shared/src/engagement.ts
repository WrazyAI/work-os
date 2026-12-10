/** Shared engagement vocabulary for the server, web routes, and the desktop
 * companion. This module is intentionally free of server-only imports so the
 * companion can derive the same stable notification keys the server stores. */

/** Every event the companion may report. Completion is deliberately absent:
 * the admin read derives recap/EOD/SOD completion from their owning tables so
 * a retried client event can never rewrite a business outcome. */
export const ENGAGEMENT_EVENT_TYPES = [
  "prompt.claimed",
  "prompt.shown",
  "prompt.fired",
  "prompt.failed",
  "prompt.permission_denied",
  "prompt.clicked",
  "prompt.dismissed",
  "prompt.snoozed",
  "bell.opened",
  "bell.closed",
  "bell.tab_viewed",
  "bell.item_seen",
  "bell.item_clicked",
  "flyout.shown",
  "flyout.action_clicked",
  "flyout.dismissed",
] as const;

export type EngagementEventType = (typeof ENGAGEMENT_EVENT_TYPES)[number];

const EVENT_TYPE_SET = new Set<string>(ENGAGEMENT_EVENT_TYPES);

export function isEngagementEventType(value: unknown): value is EngagementEventType {
  return typeof value === "string" && EVENT_TYPE_SET.has(value);
}

/** The surface names shared by prompt and bell events. A missing surface is
 * allowed for server-owned events such as `prompt.claimed`. */
export const ENGAGEMENT_SURFACES = [
  "server",
  "desktop_toast",
  "avatar_bubble",
  "avatar_panel",
  "main_window",
  "bell",
  "flyout",
] as const;

export type EngagementSurface = (typeof ENGAGEMENT_SURFACES)[number];

const SURFACE_SET = new Set<string>(ENGAGEMENT_SURFACES);

export function isEngagementSurface(value: unknown): value is EngagementSurface {
  return typeof value === "string" && SURFACE_SET.has(value);
}

export const NOTIFICATION_KEY_PREFIXES = ["memory", "recap", "overdue", "eod", "admin"] as const;
export type NotificationKeyPrefix = (typeof NOTIFICATION_KEY_PREFIXES)[number];

const NOTIFICATION_KEY_PATTERN = /^(memory|recap|overdue|eod|admin):[A-Za-z0-9._:-]{1,180}$/;

/** A stable identity for one bell row. Memory and overdue rows aggregate many
 * keys; each underlying record keeps its own key so a new record can arrive
 * unread while an earlier one stays read. */
export function memoryNotificationKey(factId: string): string {
  return `memory:${factId}`;
}

export function recapNotificationKey(intervalId: string, revision: number | null | undefined): string {
  return `recap:${intervalId}:${Number.isFinite(revision) ? Math.max(0, Math.trunc(revision as number)) : 0}`;
}

export function overdueNotificationKey(taskId: string, dueDate: string): string {
  return `overdue:${taskId}:${dueDate}`;
}

/** One bell-row key per local workday. The row rotates to unread each day
 * without inventing an extra task item. */
export function overdueDigestNotificationKey(localDate: string): string {
  return `overdue:digest:${localDate}`;
}

export function eodNotificationKey(date: string, status: string): string {
  return `eod:${date}:${status}`;
}

export function adminNotificationKey(code: string): string {
  return `admin:${code}`;
}

export function isNotificationItemKey(value: unknown): value is string {
  return typeof value === "string" && NOTIFICATION_KEY_PATTERN.test(value);
}

export function notificationKeyPrefix(value: string): NotificationKeyPrefix | null {
  const prefix = value.slice(0, value.indexOf(":"));
  return NOTIFICATION_KEY_PREFIXES.includes(prefix as NotificationKeyPrefix) ? prefix as NotificationKeyPrefix : null;
}

/** Current keys not present in the read set, preserving the caller's order. */
export function unreadNotificationKeys(currentKeys: readonly string[], readKeys: ReadonlySet<string> | readonly string[]): string[] {
  const read = readKeys instanceof Set ? readKeys : new Set(readKeys);
  return currentKeys.filter((key) => !read.has(key));
}

/** A prompt key stable across surfaces and retries. Recap uses the server's
 * activity slot; EOD and the morning plan use their local day. */
export function engagementPromptKey(kind: "recap" | "eod" | "sod", value: string): string {
  if (kind === "recap") return `recap:${value}`;
  if (kind === "eod") return `eod:${value}`;
  return `sod:${value}`;
}
