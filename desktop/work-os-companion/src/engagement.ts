import {
  engagementPromptKey,
  type EngagementEventType,
  type EngagementSurface,
} from "@wrazy/work-os-shared/engagement";

const DEVICE_ID_KEY = "work-os.device-id.v1";
const MAX_BATCH = 50;

let fallbackDeviceId: string | null = null;
let appVersionPromise: Promise<string | null> | null = null;

export type EngagementEventDraft = {
  eventType: EngagementEventType;
  occurredAt: string;
  localDate?: string | null;
  subjectKind?: string | null;
  subjectId?: string | null;
  promptKey?: string | null;
  surface?: EngagementSurface | null;
  appVersion?: string | null;
  platform?: string | null;
  deviceId: string;
  permissionState?: string | null;
  metadata?: Record<string, unknown>;
  idempotencyKey: string;
};

type StorageLike = Pick<Storage, "getItem" | "setItem">;

/** One id per installed companion, not per window or launch. */
export function readOrCreateDeviceId(storage?: StorageLike | null): string {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  try {
    const existing = store?.getItem(DEVICE_ID_KEY)?.trim();
    if (existing) return existing;
    const created = globalThis.crypto?.randomUUID?.() ?? `device-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    store?.setItem(DEVICE_ID_KEY, created);
    fallbackDeviceId = created;
    return created;
  } catch {
    if (!fallbackDeviceId) fallbackDeviceId = globalThis.crypto?.randomUUID?.() ?? `device-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    return fallbackDeviceId;
  }
}

function platformLabel(): string | null {
  if (typeof navigator === "undefined") return null;
  return navigator.platform?.trim() || navigator.userAgent.slice(0, 80) || null;
}

async function resolveAppVersion(): Promise<string | null> {
  if (appVersionPromise) return appVersionPromise;
  appVersionPromise = (async () => {
    try {
      const { isTauri } = await import("@tauri-apps/api/core");
      if (!isTauri()) return null;
      const { getVersion } = await import("@tauri-apps/api/app");
      return await getVersion();
    } catch {
      return null;
    }
  })();
  return appVersionPromise;
}

export function engagementEvent(
  eventType: EngagementEventType,
  input: Partial<Omit<EngagementEventDraft, "eventType" | "occurredAt" | "idempotencyKey" | "deviceId">> & {
    idempotencyKey?: string;
    occurredAt?: string;
    deviceId?: string;
  } = {},
): EngagementEventDraft {
  return {
    eventType,
    occurredAt: input.occurredAt ?? new Date().toISOString(),
    localDate: input.localDate ?? null,
    subjectKind: input.subjectKind ?? null,
    subjectId: input.subjectId ?? null,
    promptKey: input.promptKey ?? null,
    surface: input.surface ?? null,
    appVersion: input.appVersion ?? null,
    platform: input.platform ?? platformLabel(),
    deviceId: input.deviceId ?? readOrCreateDeviceId(),
    permissionState: input.permissionState ?? null,
    metadata: input.metadata ?? {},
    idempotencyKey: input.idempotencyKey ?? globalThis.crypto?.randomUUID?.() ?? `event-${Date.now()}-${Math.random().toString(16).slice(2)}`,
  };
}

/** Keep the newest events when a caller hands us more than one server batch. */
export function mergeEngagementBatch(
  current: readonly EngagementEventDraft[],
  next: readonly EngagementEventDraft[],
  max = MAX_BATCH,
): EngagementEventDraft[] {
  return [...current, ...next].slice(-Math.max(1, max));
}

/** Best-effort: telemetry must never block or fail a prompt, a click, or a
 * session transition. The shared offline queue retries retryable failures. */
export async function recordEngagementEvents(events: readonly EngagementEventDraft[]): Promise<void> {
  if (!events.length) return;
  try {
    const version = await resolveAppVersion();
    const batch = mergeEngagementBatch([], events).map((event) => ({
      ...event,
      appVersion: event.appVersion ?? version,
      platform: event.platform ?? platformLabel(),
      deviceId: event.deviceId || readOrCreateDeviceId(),
    }));
    const { sendOrQueue } = await import("./api");
    await sendOrQueue("/api/work-os/me/engagement-events", "POST", { events: batch });
  } catch (error) {
    try {
      const { diagnostics } = await import("./diagnostics");
      diagnostics.warn("engagement.event_failed", error instanceof Error ? error.message : "Engagement event failed", { count: events.length });
    } catch { /* diagnostics is best-effort */ }
  }
}

export function recordPromptEvent(
  eventType: EngagementEventType,
  input: { promptKey: string; subjectKind: string; subjectId?: string | null; surface: EngagementSurface; localDate?: string | null; permissionState?: string | null; metadata?: Record<string, unknown>; idempotencyKey?: string },
): void {
  void recordEngagementEvents([engagementEvent(eventType, input)]);
}

/** The visible mascot period. Heartbeats are deliberately not queued: an
 * offline heartbeat would claim the mascot was open when it was not. */
export async function recordCompanionPresence(
  state: "open" | "heartbeat" | "close",
  options: { closeReason?: "user_hidden" | "app_exit" | "unknown" } = {},
): Promise<void> {
  try {
    const version = await resolveAppVersion();
    const { apiRequest } = await import("./api");
    await apiRequest("/api/work-os/me/companion-presence", {
      method: "POST",
      body: JSON.stringify({
        state,
        deviceId: readOrCreateDeviceId(),
        occurredAt: new Date().toISOString(),
        appVersion: version,
        platform: platformLabel(),
        closeReason: options.closeReason ?? null,
      }),
    });
  } catch { /* presence is best-effort */ }
}

export async function markNotificationReads(keys: readonly string[], clicked = false): Promise<void> {
  if (!keys.length) return;
  try {
    const { sendOrQueue } = await import("./api");
    await sendOrQueue("/api/work-os/me/notification-reads", "POST", {
      keys,
      clicked,
      seenAt: new Date().toISOString(),
      surface: "bell",
      deviceId: readOrCreateDeviceId(),
    });
  } catch { /* read state is best-effort */ }
}

export { engagementPromptKey };
