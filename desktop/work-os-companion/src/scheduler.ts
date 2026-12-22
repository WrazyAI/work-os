import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import { invoke } from "@tauri-apps/api/core";
import { diagnostics } from "./diagnostics";
import type { DayData } from "./types";

let timer: number | null = null;

export function cancelScheduledPrompt() {
  if (timer !== null) window.clearTimeout(timer);
  timer = null;
}

/** Sends an OS notification once the user has granted permission. Resolves to
 * whether the system accepted it. */
export async function sendOSNotification(title: string, body: string, cause: string): Promise<boolean> {
  try {
    return await deliverOSNotification(title, body, cause);
  } catch (error) {
    // Outside Tauri (or before the plugin is ready) OS delivery is simply
    // unavailable — the in-app persistent flyout remains the surface.
    diagnostics.warn("notification.unavailable", error instanceof Error ? error.message : "OS notification unavailable", { cause });
    return false;
  }
}

/** Shows a companion notification that can deep-link when clicked. Windows
 * toasts go through the click-to-focus command ("memory" opens the review
 * modal); other platforms fall back to the notification plugin. Resolves to
 * whether either accepted it. */
export async function fireCompanionToast(input: { title: string; body: string; target: "main" | "avatar" | "eod" | "memory" | "overdue" }): Promise<boolean> {
  try {
    await invoke("notify_focus", { title: input.title, body: input.body, target: input.target });
    diagnostics.info("notification.sent", "Showing companion notification", { cause: `companion:${input.target}` });
    return true;
  } catch {
    return sendOSNotification(input.title, input.body, `companion:${input.target}`);
  }
}

async function deliverOSNotification(title: string, body: string, cause: string) {
  let granted = await isPermissionGranted();
  if (!granted) granted = (await requestPermission()) === "granted";
  if (!granted) {
    diagnostics.warn("notification.permission_denied", "Notification permission was not granted", { cause });
    return false;
  }
  diagnostics.info("notification.sent", "Showing companion notification", { cause });
  sendNotification({ title, body });
  return true;
}

/**
 * Arms the server-computed prompt timer. When it fires, the companion tick in
 * App re-evaluates the machine (refreshing the day first) and decides whether
 * a notification should surface — the scheduler no longer notifies on its own.
 */
export function schedulePrompt(day: DayData, onDue: () => void | Promise<void>) {
  cancelScheduledPrompt();
  if (!day.prompt?.nextPromptAt) return;
  const triggerAt = day.prompt.nextPromptAt;
  const delay = new Date(triggerAt).getTime() - Date.now();
  diagnostics.info("scheduler.prompt.armed", "Prompt timer armed", { kind: day.prompt?.kind ?? null, triggerAt, delayMs: delay });
  if (delay <= 0) {
    void onDue();
    return;
  }
  timer = window.setTimeout(() => {
    void Promise.resolve(onDue()).catch((error) => {
      diagnostics.warn("scheduler.prompt.tick_failed", error instanceof Error ? error.message : "Companion tick failed");
    });
  }, Math.min(delay, 2_147_000_000));
}
