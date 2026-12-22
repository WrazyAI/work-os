import { displayUpdateVersion, updateProgressDetails, type UpdateDownloadProgress } from "./updater";

/* When and how a pending update is shown. The notice is a strip under the
 * title bar, or, after Later, a tab inside it: never a pop-up card, so no
 * receipt can cover it and no cap can evict it. Pure rules only; the hook that
 * runs them is app/hooks/useUpdateNotice.ts. */

/** Later hides the strip for 20 hours rather than 24, so it is back for the
 * next workday even when that day starts a little earlier. */
export const LATER_SNOOZE_MS = 20 * 3_600_000;
/** How long an install may put updates off before Later is withdrawn. */
export const LATER_DEADLINE_MS = 72 * 3_600_000;
/** Several Nightly builds can ship in a day; the desktop hears about one. */
export const ALERT_MIN_GAP_MS = 24 * 3_600_000;
/** Automatic downloads retry on every check. One failure is usually a dropped
 * connection; about an hour of them is worth saying. */
export const QUIET_FAILURES_BEFORE_NOTICE = 3;

export const UPDATE_NOTICE_KEY = "work-os.update.notice.v1";

/** The clock belongs to the installed version, not the offered one: a steady
 * stream of releases must not keep resetting the three days. */
export type UpdateNoticeRecord = {
  installedVersion: string;
  waitingSince: number;
  snoozedUntil: number;
  alertedVersion: string | null;
  alertedAt: number;
};

export type UpdateNoticeFlow =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "available"; version: string }
  | { status: "downloading"; version: string; progress: UpdateDownloadProgress; quiet?: boolean }
  | { status: "downloaded"; version: string; installError?: string }
  | { status: "failed"; version: string; message: string; quietFailures?: number }
  | { status: "installing"; version: string };

export type UpdateNoticeState = "available" | "downloading" | "ready" | "failed" | "install_failed" | "installing";
export type UpdateNotice =
  | {
      kind: "strip";
      state: UpdateNoticeState;
      version: string;
      title: string;
      message: string;
      progress: { percent: number | null; valueText: string } | null;
      primary: { label: string; action: "install" | "download" } | null;
      canSnooze: boolean;
    }
  | { kind: "tab"; version: string; label: string };

/** Native errors arrive without closing punctuation. */
function sentence(text: string): string {
  const clean = text.trim();
  return /[.!?…]$/.test(clean) ? clean : `${clean}.`;
}

const RESTART_COPY = "Work OS will close and reopen. Your saved work stays put.";

export function trackPendingUpdate(record: UpdateNoticeRecord | null, installedVersion: string, now: number): UpdateNoticeRecord {
  if (record && record.installedVersion === installedVersion && record.waitingSince <= now) return record;
  const sameInstall = record?.installedVersion === installedVersion;
  return {
    installedVersion,
    waitingSince: now,
    snoozedUntil: 0,
    alertedVersion: sameInstall ? record.alertedVersion : null,
    alertedAt: sameInstall ? Math.min(record.alertedAt, now) : 0,
  };
}

export function snoozeUpdateNotice(record: UpdateNoticeRecord, now: number): UpdateNoticeRecord {
  return { ...record, snoozedUntil: now + LATER_SNOOZE_MS };
}

/** A quiet download that failed is still being retried behind the scenes. */
function isHiddenFailure(flow: UpdateNoticeFlow): boolean {
  return flow.status === "failed" && flow.quietFailures !== undefined && flow.quietFailures < QUIET_FAILURES_BEFORE_NOTICE;
}

/** Whether the person has something to act on, or to put off with Later. */
export function awaitsPerson(flow: UpdateNoticeFlow): boolean {
  return flow.status === "available" || flow.status === "downloaded" || (flow.status === "failed" && !isHiddenFailure(flow));
}

export function resolveUpdateNotice(flow: UpdateNoticeFlow, record: UpdateNoticeRecord, now: number): UpdateNotice | null {
  if (flow.status === "idle" || flow.status === "checking") return null;
  if (flow.status === "downloading" && flow.quiet) return null;
  if (isHiddenFailure(flow)) return null;

  const { version } = flow;
  const display = displayUpdateVersion(version);
  const strip = (state: UpdateNoticeState, title: string, message: string, rest: Partial<Extract<UpdateNotice, { kind: "strip" }>> = {}): UpdateNotice =>
    ({ kind: "strip", state, version, title, message, progress: null, primary: null, canSnooze: false, ...rest });

  if (flow.status === "installing") return strip("installing", `Installing update ${display}`, "Work OS is closing and will reopen on its own.");

  const waitedMs = now - record.waitingSince;
  const troubled = flow.status === "failed" || (flow.status === "downloaded" && flow.installError !== undefined);
  // An update that cannot install is not the person's delay, so it may always wait.
  const canSnooze = troubled || waitedMs < LATER_DEADLINE_MS;
  // A snooze longer than Later ever sets means the clock moved backwards.
  const snoozed = canSnooze && now < record.snoozedUntil && record.snoozedUntil - now <= LATER_SNOOZE_MS;
  if (snoozed) {
    const label = troubled ? "Update needs attention" : flow.status === "downloading" ? "Downloading update" : flow.status === "available" ? "Update available" : "Update ready";
    return { kind: "tab", version, label };
  }

  switch (flow.status) {
    case "available":
      return strip("available", `Update ${display} is available`, "Download it now and keep working. You choose when to restart.", {
        primary: { label: "Download update", action: "download" }, canSnooze,
      });
    case "downloading": {
      const progress = updateProgressDetails(flow.progress);
      return strip("downloading", `Downloading update ${display}`, progress.valueText, { progress });
    }
    case "failed":
      return strip("failed", `Update ${display} couldn’t download`, `${sentence(flow.message)} Check your connection and try again.`, {
        primary: { label: "Try again", action: "download" }, canSnooze,
      });
    case "downloaded":
      if (flow.installError !== undefined) {
        return strip("install_failed", `Update ${display} couldn’t install`, `${sentence(flow.installError)} Try again, or quit Work OS from the system tray and run the setup installer.`, {
          primary: { label: "Try again", action: "install" }, canSnooze,
        });
      }
      return strip("ready", `Update ${display} is ready`, canSnooze ? RESTART_COPY : `You’ve had an update waiting for ${Math.floor(waitedMs / 86_400_000)} days. ${RESTART_COPY}`, {
        primary: { label: "Restart and update", action: "install" }, canSnooze,
      });
  }
}

/** The next moment the same flow would read differently, so one timer can
 * bring the strip back instead of a poll. */
export function nextNoticeChangeAt(record: UpdateNoticeRecord, now: number): number | null {
  const upcoming = [record.snoozedUntil, record.waitingSince + LATER_DEADLINE_MS].filter((at) => at > now);
  return upcoming.length ? Math.min(...upcoming) : null;
}

/** One system notification per version, at most daily, and only when the
 * strip is due but nobody can see the window it sits in. */
export function shouldAlertHiddenWindow(input: {
  notice: UpdateNotice | null;
  record: UpdateNoticeRecord;
  version: string;
  now: number;
  hidden: boolean;
}): boolean {
  return input.hidden
    && input.notice?.kind === "strip"
    && input.notice.state === "ready"
    && input.record.alertedVersion !== input.version
    && input.now - input.record.alertedAt >= ALERT_MIN_GAP_MS;
}

export function updateAlertCopy(version: string): { title: string; body: string } {
  return {
    title: `Work OS update ${displayUpdateVersion(version)} is ready`,
    body: "Open Work OS and choose Restart and update.",
  };
}

export function parseUpdateNoticeRecord(raw: string | null): UpdateNoticeRecord | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<UpdateNoticeRecord> | null;
    if (!value || typeof value.installedVersion !== "string") return null;
    if (![value.waitingSince, value.snoozedUntil, value.alertedAt].every((at) => typeof at === "number" && Number.isFinite(at))) return null;
    return {
      installedVersion: value.installedVersion,
      waitingSince: value.waitingSince!,
      snoozedUntil: value.snoozedUntil!,
      alertedVersion: typeof value.alertedVersion === "string" ? value.alertedVersion : null,
      alertedAt: value.alertedAt!,
    };
  } catch {
    return null;
  }
}

export function readUpdateNoticeRecord(): UpdateNoticeRecord | null {
  try {
    return parseUpdateNoticeRecord(window.localStorage.getItem(UPDATE_NOTICE_KEY));
  } catch {
    return null;
  }
}

export function writeUpdateNoticeRecord(record: UpdateNoticeRecord): void {
  try {
    window.localStorage.setItem(UPDATE_NOTICE_KEY, JSON.stringify(record));
  } catch {
    /* best effort: a rejected write only means the strip returns sooner */
  }
}
