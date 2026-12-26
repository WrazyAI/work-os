import { emit as tauriEmit, listen as tauriListen, type EventCallback, type Options as ListenOptions } from "@tauri-apps/api/event";
import { isTauri } from "@tauri-apps/api/core";

// Only non-secret presentation/debug events are bridged in browser DEV fixtures.
// Auth, message bodies, queue and business mutation events remain native-only;
// ids-only conversation coordination is allowed because the server remains the
// source of every transcript and mutation.
const PREVIEW_EVENTS = new Set([
  "work-os://debug-current", "work-os://debug-scenario", "work-os://debug-request",
  "work-os://debug-show-page-guide", "work-os://debug-page-guide-result",
  "work-os://debug-stage",
  "work-os://mascot-activity", "work-os://mascot-resolved", "work-os://mascot-request",
  "work-os://otto-audio-request", "work-os://otto-audio-revoke", "work-os://otto-audio-stopped",
  "work-os://otto-audio-grant", "work-os://otto-audio-deny", "work-os://otto-audio-release",
  // Follow changes carry only scope, mode, opaque person ids, and revision.
  "work-os://admin-otto-follow-changed",
  "work-os://sound-feedback-setting",
  // Carry nothing: the window was closed to the tray; a recap reminder.
  "work-os://main-window-closed", "avatar://open-recaps",
  // View and conversation coordination carry only scoped modes,
  // epochs/revisions, opaque ids, and capability flags. Conversation content
  // stays server-side.
  "work-os://otto-view-state", "work-os://otto-view-request", "work-os://otto-view-result",
  "work-os://otto-conversation", "work-os://otto-conversation-request", "work-os://otto-conversation-result",
]);
const handlers = new Map<string, Set<(payload: unknown) => void>>();
let channel: BroadcastChannel | null = null;
function previewAllowed(event: string): boolean {
  return import.meta.env.DEV && typeof window !== "undefined" && PREVIEW_EVENTS.has(event);
}
function dispatch(event: string, payload: unknown) {
  for (const handler of handlers.get(event) ?? []) handler(payload);
}
function previewChannel() {
  if (!channel && typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel("work-os.mascot-preview.v1");
    channel.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (!data || typeof data !== "object") return;
      const value = data as { event?: unknown; payload?: unknown };
      if (typeof value.event === "string" && previewAllowed(value.event)) dispatch(value.event, value.payload);
    };
  }
  return channel;
}
export function listen<T>(
  event: string,
  handler: EventCallback<T>,
  options?: ListenOptions,
): Promise<() => void> {
  /* The target matters: a listener registered without one is stored as
     `EventTarget::Any`, and Tauri's own emit filter short-circuits on that, so
     a *targeted* emit would reach every window. */
  if (isTauri()) return tauriListen<T>(event, handler, options);
  if (!previewAllowed(event)) return Promise.resolve(() => undefined);
  previewChannel();
  const callback = (payload: unknown) => handler({ event, id: 0, payload: payload as T });
  const group = handlers.get(event) ?? new Set();
  group.add(callback);
  handlers.set(event, group);
  return Promise.resolve(() => {
    group.delete(callback);
    if (!group.size) handlers.delete(event);
    if (!handlers.size) { channel?.close(); channel = null; }
  });
}
export function emit(event: string, payload?: unknown): Promise<void> {
  if (isTauri()) return tauriEmit(event, payload as never);
  if (!previewAllowed(event)) return Promise.resolve();
  dispatch(event, payload);
  // BroadcastChannel does not echo to its sender; dispatch handles this window.
  previewChannel()?.postMessage({ event, payload });
  return Promise.resolve();
}
