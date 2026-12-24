import { check, type DownloadEvent, type Update } from "@tauri-apps/plugin-updater";

/* Update-channel rules for the internal companion builds. Automatic checks
 * stay silent until an update is ready to install, and Settings can turn them
 * off entirely. How a pending update is shown lives in updateNotice.ts. */

/** Server origin that owns the signed internal update catalog. */
export function updateChannelOrigin(): string {
  return new URL(import.meta.env.VITE_WORK_OS_UPDATE_ORIGIN || "https://app.wrazyhq.com").origin;
}

/** True when the signed-in server manages updates itself, so the
 * companion catalog must not be consulted. */
export function isManagedUpdateChannel(apiBase: string): boolean {
  try {
    return new URL(apiBase).origin !== updateChannelOrigin();
  } catch {
    return true;
  }
}

export type UpdateChannel = "stable" | "nightly";

export function normalizeUpdateChannel(value: unknown): UpdateChannel {
  return value === "nightly" ? "nightly" : "stable";
}

export function updateAuthHeaders(session: {
  token: string;
  organizationId: string;
  updateChannel?: UpdateChannel;
}): Record<string, string> {
  return {
    Authorization: `Bearer ${session.token}`,
    "X-Work-OS-Organization-Id": session.organizationId,
    ...(session.updateChannel === "nightly" ? { "X-Work-OS-Update-Channel": "nightly" } : {}),
  };
}

export type UpdateQuery =
  | { status: "managed" }
  | { status: "current" }
  | { status: "available"; update: Update; headers: Record<string, string> };

export async function queryAvailableUpdate(session: {
  apiBase: string;
  token: string;
  organizationId: string;
  updateChannel?: UpdateChannel;
}): Promise<UpdateQuery> {
  if (isManagedUpdateChannel(session.apiBase)) return { status: "managed" };
  const headers = updateAuthHeaders(session);
  const update = await check({ headers, timeout: UPDATE_CHECK_TIMEOUT_MS });
  if (!update) return { status: "current" };
  return { status: "available", update, headers };
}

/** Launch auto-check gate: real native runtime, no debug scenario, a
 * signed-in session, and the Settings opt-out left on. */
export function shouldAutoCheckUpdate(input: {
  supported: boolean;
  debugEnabled: boolean;
  hasSession: boolean;
  autoCheckUpdates: boolean;
}): boolean {
  return input.supported && !input.debugEnabled && input.hasSession && input.autoCheckUpdates;
}

/** Background update checks run on this cadence while the companion is up.
 * The companion is a long-lived tray app, so a launch-only check misses
 * releases dropped mid-session. Internal builds ship a few per day at most,
 * so twenty minutes keeps discovery quick without pointless traffic. */
export const UPDATE_CHECK_INTERVAL_MS = 20 * 60 * 1000;

/** How often the app asks whether a check is due. Timers stop while a computer
 * sleeps, so the wall clock decides, and a wake-up catches up within a minute. */
export const UPDATE_DUE_TICK_MS = 60_000;

/** A request that dies during sleep may never answer. While it is pending no
 * other check can start, so both the check and the download must end. */
export const UPDATE_CHECK_TIMEOUT_MS = 60_000;
export const UPDATE_DOWNLOAD_TIMEOUT_MS = 30 * 60_000;

/** Whether the next background check is due. Half a tick of slack keeps the
 * cadence at twenty minutes when a tick lands just short of it. A clock that
 * moved backwards counts as due rather than waiting for it to catch up. */
export function isUpdateCheckDue(lastCheckAt: number, now: number): boolean {
  const elapsed = now - lastCheckAt;
  return elapsed < 0 || elapsed >= UPDATE_CHECK_INTERVAL_MS - UPDATE_DUE_TICK_MS / 2;
}

/** Human cadence used in settings copy, derived so the text cannot drift
 * from the constant above. */
export const UPDATE_CHECK_CADENCE_COPY = (() => {
  const minutes = Math.round(UPDATE_CHECK_INTERVAL_MS / 60_000);
  return minutes === 1 ? "every minute" : `every ${minutes} minutes`;
})();

/** Every status the shared update flow can be in, mirrored here so the
 * background-check gate stays a pure, unit-testable decision. */
export type UpdateFlowStatus =
  | "idle"
  | "checking"
  | "available"
  | "downloading"
  | "downloaded"
  | "failed"
  | "installing";

/** Whether a silent background check may start from the current flow status.
 * A downloaded installer is safe to re-check: the catalog query does not
 * touch it, and a newer release can replace it. Downloading and installing
 * own native resources and must finish first; `checking` already has a check
 * in flight. */
export function canRunBackgroundUpdateCheck(status: UpdateFlowStatus): boolean {
  return status === "idle" || status === "available" || status === "failed" || status === "downloaded";
}

/** Statuses that hold a pending update entry the user can still act on. */
export type PendingUpdateStatus = "available" | "downloaded" | "failed";

/** What a fresh catalog result means for an update entry already pending.
 * - `re-raise`: the same version is already downloaded; keep its installer
 *   and give a hidden window its one system notification.
 * - `keep`: the same version is already offered or failed; keep that state
 *   (including its retry affordance) and release the redundant check result.
 * - `replace`: the catalog offers a different, newer release; release the
 *   stale pending entry and surface the new one. */
export type PendingUpdateResolution = "re-raise" | "keep" | "replace";

export function resolvePendingUpdate(
  pending: { status: PendingUpdateStatus; version: string },
  candidateVersion: string,
): PendingUpdateResolution {
  if (pending.version !== candidateVersion) return "replace";
  return pending.status === "downloaded" ? "re-raise" : "keep";
}

/** Human-facing release naming convention: the patch segment renders with
 * two digits (0.3.1 displays as 0.3.01). SemVer itself forbids leading
 * zeros, so canonical versions stay unpadded wherever tools compare them;
 * only UI copy pads. Patches of ten or more keep their natural width. */
export function displayUpdateVersion(version: string): string {
  const match = version.match(/^(\d+)\.(\d+)\.(\d+)(.*)$/);
  if (!match) return version;
  const [, major, minor, patch, suffix] = match;
  return patch.length < 2 ? `${major}.${minor}.0${patch}${suffix}` : version;
}

/** Live download state folded from the updater plugin's event channel. */
export type UpdateDownloadProgress = {
  receivedBytes: number;
  totalBytes: number | null;
  status: "idle" | "downloading" | "downloaded";
};

export const INITIAL_UPDATE_DOWNLOAD_PROGRESS: UpdateDownloadProgress = {
  receivedBytes: 0,
  totalBytes: null,
  status: "idle",
};

/** Folds one plugin download event into progress state. `contentLength` is
 * missing when the server omits it; the UI then reports received bytes only. */
export function applyDownloadEvent(current: UpdateDownloadProgress, event: DownloadEvent): UpdateDownloadProgress {
  switch (event.event) {
    case "Started":
      return { receivedBytes: 0, totalBytes: event.data.contentLength ?? null, status: "downloading" };
    case "Progress":
      return { ...current, receivedBytes: current.receivedBytes + event.data.chunkLength, status: "downloading" };
    case "Finished":
      return { ...current, status: "downloaded" };
  }
}

/** "12.4 MB" — one decimal below 100 MB, whole numbers above. */
export function formatMegabytes(bytes: number): string {
  const megabytes = bytes / (1024 * 1024);
  return megabytes >= 100 ? `${Math.round(megabytes)} MB` : `${megabytes.toFixed(1)} MB`;
}

/** Progress text and bar values shared by the update strip and the settings row. */
export function updateProgressDetails(progress: UpdateDownloadProgress): {
  percent: number | null;
  valueText: string;
} {
  const { receivedBytes, totalBytes } = progress;
  if (!totalBytes || totalBytes <= 0) {
    return { percent: null, valueText: `${formatMegabytes(receivedBytes)} downloaded` };
  }
  const percent = Math.min(100, Math.floor((receivedBytes / totalBytes) * 100));
  return { percent, valueText: `${formatMegabytes(receivedBytes)} of ${formatMegabytes(totalBytes)}` };
}

/** The settings row renders from the same flow state the update strip uses. */
export type UpdateRowCopyInput =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "available"; version: string }
  | { status: "downloading"; version: string; progress: UpdateDownloadProgress }
  | { status: "downloaded"; version: string }
  | { status: "failed"; version: string; message: string }
  | { status: "installing"; version: string };

export function updateRowCopy(input: UpdateRowCopyInput, installedVersion: string): string {
  const installed = `Installed version ${installedVersion}`;
  switch (input.status) {
    case "idle":
      return installed;
    case "checking":
      return `Checking securely… · ${installed}`;
    case "available":
      return `Version ${displayUpdateVersion(input.version)} available · ${installed}`;
    case "downloading":
      return `Downloading ${displayUpdateVersion(input.version)}… ${updateProgressDetails(input.progress).valueText}`;
    case "downloaded":
      return `Version ${displayUpdateVersion(input.version)} downloaded — ready to install`;
    case "failed":
      return `Version ${displayUpdateVersion(input.version)} download failed · ${input.message}`;
    case "installing":
      return `Closing Work OS to install ${displayUpdateVersion(input.version)}…`;
  }
}
