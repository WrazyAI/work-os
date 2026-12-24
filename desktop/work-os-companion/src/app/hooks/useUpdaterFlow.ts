import { rememberedUpdateChannel, rememberUpdateChannel } from "../../bootReveal";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import type { Update } from "@tauri-apps/plugin-updater";
import { errorMessage } from "../../auth";
import { markCleanExit } from "../../bootTrace";
import { diagnostics } from "../../diagnostics";
import type { useNotifications } from "../../NotificationFlyouts";
import type { DesktopSession } from "../../types";
import {
  UPDATE_CHECK_CADENCE_COPY,
  UPDATE_DOWNLOAD_TIMEOUT_MS,
  UPDATE_DUE_TICK_MS,
  applyDownloadEvent,
  canRunBackgroundUpdateCheck,
  displayUpdateVersion,
  isUpdateCheckDue,
  INITIAL_UPDATE_DOWNLOAD_PROGRESS,
  queryAvailableUpdate,
  resolvePendingUpdate,
  updateProgressDetails,
  type UpdateChannel,
  type UpdateDownloadProgress,
  type UpdateRowCopyInput,
} from "../../updater";
import { secureState } from "../../vault";
import { readAnnouncedVersion, shouldAnnounceUpdate, updateInstalledCopy, WHATS_NEW_ANNOUNCE_KEY, writeAnnouncedVersion } from "../../whatsNew";
import { QUIET_FAILURES_BEFORE_NOTICE, type UpdateNoticeFlow } from "../../updateNotice";
import type { UpdateFixture } from "../../updateNoticeFixture";
import type { UpdateFlow } from "../types";
import { useUpdateNotice } from "./useUpdateNotice";

export function useUpdaterFlow({
  session,
  apiBase,
  notifications,
  showError,
  onDeferredInstall,
  fixture = null,
}: {
  session: DesktopSession | null;
  apiBase: string;
  notifications: ReturnType<typeof useNotifications>;
  showError: (error: unknown, fallback: string, title?: string) => void;
  /** Restart and update was pressed during a background check that has now
   * settled. The caller asks again about unsaved work, which may be newer than
   * the press, before installing. */
  onDeferredInstall: (version: string | undefined) => void;
  /** Dev-only: starts the flow at a pending update with a scripted installer. */
  fixture?: UpdateFixture | null;
}) {
  const [updateFlow, setUpdateFlow] = useState<UpdateFlow>(() => fixture?.flow ?? { status: "idle" });
  const updateFlowRef = useRef<UpdateFlow>(updateFlow);
  /** The ref answers event handlers before React commits, so both move together. */
  const publishFlow = useCallback((flow: UpdateFlow) => {
    updateFlowRef.current = flow;
    setUpdateFlow(flow);
  }, []);
  const activeCheckEpochRef = useRef<number | null>(null);
  const replacingRef = useRef(false);
  const lastCheckAtRef = useRef(Date.now());
  const deferredInstallRef = useRef<{ version: string | undefined } | null>(null);
  const updatePaintRef = useRef<number | null>(null);
  const launchUpdateCheckRef = useRef(false);
  const [autoCheckUpdates, setAutoCheckUpdatesState] = useState(true);
  const autoCheckRef = useRef(true);
  const setAutoCheckUpdates = useCallback((enabled: boolean) => {
    autoCheckRef.current = enabled;
    setAutoCheckUpdatesState(enabled);
  }, []);
  const [updateChannel, setUpdateChannelState] = useState<UpdateChannel>(() => rememberedUpdateChannel() ?? "stable");
  const updateChannelRef = useRef<UpdateChannel>(updateChannel);
  const savedUpdateChannelRef = useRef<UpdateChannel>(updateChannel);
  // The splash reveal already drew a remembered channel's icon.
  const iconChannelRef = useRef<UpdateChannel | null>(rememberedUpdateChannel());
  const channelEpochRef = useRef(0);
  const channelOpRef = useRef(0);
  const channelSaveInFlightRef = useRef(0);
  const [installedVersion, setInstalledVersion] = useState("Reading installed version…");

  useEffect(() => {
    if (!isTauri()) return;
    // The bundle keeps the stable icon so Stable promotion can reuse the
    // Windows installer verbatim; swap the live window/tray/Dock icon instead.
    // Windows caches the taskbar icon when the window first appears, so the
    // reveal itself (bootReveal.ts) sets the icon before showing the window.
    if (iconChannelRef.current === updateChannel) return;
    iconChannelRef.current = updateChannel;
    void invoke("set_update_channel_icon", { channel: updateChannel, reveal: false }).catch(() => undefined);
  }, [updateChannel]);

  const applyUpdateChannel = useCallback((channel: UpdateChannel) => {
    if (updateChannelRef.current !== channel) {
      channelEpochRef.current += 1;
    }
    updateChannelRef.current = channel;
    setUpdateChannelState(channel);
  }, []);

  const setUpdateChannel = useCallback((channel: UpdateChannel) => {
    savedUpdateChannelRef.current = channel;
    rememberUpdateChannel(channel);
    applyUpdateChannel(channel);
  }, [applyUpdateChannel]);
  const [installedVersionRaw, setInstalledVersionRaw] = useState<string | null>(fixture?.installedVersion ?? null);
  const [whatsNew, setWhatsNew] = useState<{ version: string } | null>(null);

  const markUpdateAnnounced = useCallback((version: string) => {
    writeAnnouncedVersion(version);
    notifications.clearPersistent(WHATS_NEW_ANNOUNCE_KEY);
  }, [notifications]);

  const updateRowSummary: UpdateRowCopyInput =
    updateFlow.status === "available" ? { status: "available", version: updateFlow.update.version }
    : updateFlow.status === "downloading" ? { status: "downloading", version: updateFlow.update.version, progress: updateFlow.progress }
    : updateFlow.status === "downloaded" ? { status: "downloaded", version: updateFlow.update.version }
    : updateFlow.status === "failed" ? { status: "failed", version: updateFlow.update.version, message: updateFlow.message }
    : updateFlow.status === "installing" ? { status: "installing", version: updateFlow.update.version }
    : { status: updateFlow.status };

  const noticeFlow = useMemo<UpdateNoticeFlow>(() => {
    switch (updateFlow.status) {
      case "available":
      case "installing":
        return { status: updateFlow.status, version: updateFlow.update.version };
      case "downloading":
        return { status: "downloading", version: updateFlow.update.version, progress: updateFlow.progress, quiet: updateFlow.quiet };
      case "downloaded":
        return { status: "downloaded", version: updateFlow.update.version, installError: updateFlow.installError };
      case "failed":
        return { status: "failed", version: updateFlow.update.version, message: updateFlow.message, quietFailures: updateFlow.quietFailures };
      default:
        return { status: updateFlow.status };
    }
  }, [updateFlow]);
  const { notice: updateNotice, snooze: snoozeUpdate, reopen: reopenUpdateNotice, alertIfHidden } = useUpdateNotice({
    flow: noticeFlow,
    // An unreadable version must not hide a ready update.
    installedVersion: installedVersionRaw ?? (installedVersion === "Unavailable" ? "" : null),
    storage: !fixture,
  });

  /** Closes the plugin's native download resource when a pending entry is
   * replaced, so superseded installers cannot pin memory. Downloaded entries
   * hold the same native resource as available/failed ones. */
  function discardUpdateEntry(flow: UpdateFlow) {
    if (flow.status === "available" || flow.status === "failed" || flow.status === "downloaded") {
      void flow.update.close().catch(() => undefined);
    }
  }

  /** `quiet` marks a download nobody asked for by hand: it runs without a
   * notice, and its failures wait for the next check. */
  async function beginUpdateDownload({ quiet = false }: { quiet?: boolean } = {}) {
    if (channelSaveInFlightRef.current > 0) return;
    const flow = updateFlowRef.current;
    if (flow.status !== "available" && flow.status !== "failed") return;
    const downloadEpoch = channelEpochRef.current;
    const { update, headers } = flow;
    const priorFailures = flow.status === "failed" ? flow.quietFailures ?? 0 : 0;
    // Once the failure is on screen, its retry shows progress in the same place.
    const silent = quiet && priorFailures < QUIET_FAILURES_BEFORE_NOTICE;
    let progress = INITIAL_UPDATE_DOWNLOAD_PROGRESS;
    updatePaintRef.current = null;
    publishFlow({ status: "downloading", update, headers, progress, quiet: silent });
    const abandon = () => {
      void update.close().catch(() => undefined);
      if (updateFlowRef.current.status === "downloading") publishFlow({ status: "idle" });
    };
    try {
      await update.download((event) => {
        if (channelEpochRef.current !== downloadEpoch) return;
        progress = applyDownloadEvent(progress, event);
        // The installer arrives in thousands of chunks and this state lives at
        // the top of the app, so only a visible step may re-render it.
        const paintKey = updateProgressDetails(progress).percent ?? Math.floor(progress.receivedBytes / (256 * 1024));
        if (updatePaintRef.current === paintKey || updateFlowRef.current.status !== "downloading") return;
        updatePaintRef.current = paintKey;
        publishFlow({ ...updateFlowRef.current, progress });
      }, { headers, timeout: UPDATE_DOWNLOAD_TIMEOUT_MS });
    } catch (value) {
      if (channelEpochRef.current !== downloadEpoch) return abandon();
      const message = errorMessage(value, "The download did not finish.");
      diagnostics.warn("updater.download_failed", message);
      publishFlow({ status: "failed", update, headers, message, quietFailures: quiet ? priorFailures + 1 : undefined });
      return;
    }
    if (channelEpochRef.current !== downloadEpoch) return abandon();
    publishFlow({ status: "downloaded", update });
  }

  /** A newer release never takes away an update that is ready to install: it
   * downloads beside it and swaps in only once it is ready too. */
  async function replaceReadyUpdate(ready: Update, newer: Update, headers: Record<string, string>) {
    if (replacingRef.current) {
      void newer.close().catch(() => undefined);
      return;
    }
    replacingRef.current = true;
    const epoch = channelEpochRef.current;
    try {
      await newer.download(undefined, { headers, timeout: UPDATE_DOWNLOAD_TIMEOUT_MS });
      const current = updateFlowRef.current;
      // Installed, switched away, or mid-check: leave it be, the next check
      // offers this release again.
      if (channelEpochRef.current !== epoch || current.status !== "downloaded" || current.update !== ready) {
        void newer.close().catch(() => undefined);
        return;
      }
      publishFlow({ status: "downloaded", update: newer });
      void ready.close().catch(() => undefined);
    } catch (value) {
      diagnostics.warn("updater.replace_failed", errorMessage(value, "The newer update did not finish downloading."));
      void newer.close().catch(() => undefined);
    } finally {
      replacingRef.current = false;
    }
  }

  /** `version` is the release the person agreed to. If a newer one took its
   * place meanwhile, nothing installs and the strip asks about that one. */
  async function installDownloadedUpdate(version?: string) {
    const flow = updateFlowRef.current;
    // The strip stays up through a background check, so a press during one
    // waits for it to settle instead of doing nothing.
    if (flow.status === "checking") deferredInstallRef.current = { version };
    if (flow.status !== "downloaded") return;
    if (version !== undefined && version !== flow.update.version) return;
    // Installing ends any Later, so a failure is shown rather than folded away.
    reopenUpdateNotice();
    publishFlow({ status: "installing", update: flow.update });
    markCleanExit();
    let watchdogArmed = false;
    try {
      await invoke("arm_update_exit_watchdog");
      watchdogArmed = true;
    } catch (value) {
      diagnostics.warn("updater.watchdog_unavailable", errorMessage(value, "The exit watchdog could not be armed."));
    }
    try {
      await flow.update.install();
    } catch (value) {
      if (watchdogArmed) await invoke("disarm_update_exit_watchdog").catch(() => undefined);
      const message = errorMessage(value, "The update could not be installed.");
      diagnostics.warn("updater.install_failed", message);
      publishFlow({ status: "downloaded", update: flow.update, installError: message });
      return;
    }
    await relaunch();
  }

  useEffect(() => {
    const deferred = deferredInstallRef.current;
    if (updateFlow.status === "checking" || !deferred) return;
    deferredInstallRef.current = null;
    if (updateFlow.status === "downloaded") onDeferredInstall(deferred.version);
    // Only the flow settling matters; the caller's guard is current either way.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [updateFlow]);

  async function checkForUpdates({ silent = false, channel }: { silent?: boolean; channel?: UpdateChannel } = {}) {
    const checkEpoch = channelEpochRef.current;
    if (activeCheckEpochRef.current === checkEpoch || channelSaveInFlightRef.current > 0) return;
    const previous = updateFlowRef.current;
    if (!canRunBackgroundUpdateCheck(previous.status)) return;
    const activeChannel = channel ?? updateChannelRef.current;
    activeCheckEpochRef.current = checkEpoch;
    lastCheckAtRef.current = Date.now();
    const checkingFlow: UpdateFlow = { status: "checking" };
    publishFlow(checkingFlow);
    try {
      const saved = await secureState.session();
      if (channelEpochRef.current !== checkEpoch) {
        discardUpdateEntry(previous);
        if (activeCheckEpochRef.current === checkEpoch) {
          if (updateFlowRef.current.status === "checking") {
            publishFlow({ status: "idle" });
          }
        }
        return;
      }
      if (!saved) {
        publishFlow(previous);
        if (!silent) notifications.info("Sign in first, then check for updates.", "Not signed in");
        return;
      }
      const result = await queryAvailableUpdate({ ...saved, updateChannel: activeChannel });
      if (channelEpochRef.current !== checkEpoch) {
        discardUpdateEntry(previous);
        if (result.status === "available") void result.update.close().catch(() => undefined);
        if (activeCheckEpochRef.current === checkEpoch) {
          if (updateFlowRef.current.status === "checking") {
            publishFlow({ status: "idle" });
          }
        }
        return;
      }
      if (result.status === "managed") {
        publishFlow(previous);
        if (!silent) notifications.info("Updates are managed by your Wrazy HQ server.", "Managed update channel");
        return;
      }
      if (result.status === "current") {
        if (previous.status === "available" || previous.status === "failed" || previous.status === "downloaded") discardUpdateEntry(previous);
        publishFlow({ status: "idle" });
        if (!silent) {
          notifications.success(
            activeChannel === "nightly"
              ? "You already have the latest Nightly build."
              : "You already have the latest Stable build.",
            "Work OS is up to date",
          );
        }
        return;
      }
      let repeatedFailure: { message: string; quietFailures: number } | null = null;
      if (previous.status === "available" || previous.status === "failed" || previous.status === "downloaded") {
        const resolution = resolvePendingUpdate({ status: previous.status, version: previous.update.version }, result.update.version);
        const retry = resolution === "keep" && autoCheckRef.current;
        if (resolution !== "replace" && !retry) {
          void result.update.close().catch(() => undefined);
          publishFlow(previous);
          if (resolution === "re-raise") void alertIfHidden(previous.update.version);
          return;
        }
        // The fresh entry carries current credentials; the count stays with
        // the version so repeated failures still surface.
        if (retry && previous.status === "failed") repeatedFailure = { message: previous.message, quietFailures: previous.quietFailures ?? QUIET_FAILURES_BEFORE_NOTICE };
        if (previous.status === "downloaded" && autoCheckRef.current) {
          publishFlow(previous);
          void replaceReadyUpdate(previous.update, result.update, result.headers);
          return;
        }
        discardUpdateEntry(previous);
      }
      publishFlow(repeatedFailure
        ? { status: "failed", update: result.update, headers: result.headers, ...repeatedFailure }
        : { status: "available", update: result.update, headers: result.headers });
      if (autoCheckRef.current) void beginUpdateDownload({ quiet: silent });
    } catch (value) {
      if (channelEpochRef.current !== checkEpoch) {
        discardUpdateEntry(previous);
        if (activeCheckEpochRef.current === checkEpoch) {
          if (updateFlowRef.current.status === "checking") {
            publishFlow({ status: "idle" });
          }
        }
        return;
      }
      const message = errorMessage(value, "The update catalog could not be checked.");
      diagnostics.warn("updater.check_failed", message);
      const keepPrevious = previous.status === "available" || previous.status === "failed" || previous.status === "downloaded";
      const nextFlow = keepPrevious ? previous : { status: "idle" as const };
      publishFlow(nextFlow);
      if (!silent) showError(message, message, "Update failed");
    } finally {
      if (activeCheckEpochRef.current === checkEpoch) activeCheckEpochRef.current = null;
    }
  }

  async function toggleAutoCheckUpdates(enabled: boolean) {
    const previous = autoCheckUpdates;
    setAutoCheckUpdates(enabled);
    try {
      await secureState.saveSettings({ apiBase, autoCheckUpdates: enabled });
      notifications.success(enabled ? `Work OS will check for updates on launch and ${UPDATE_CHECK_CADENCE_COPY}.` : "Work OS will no longer check for updates automatically.", "Update setting saved");
    } catch (value) {
      setAutoCheckUpdates(previous);
      showError(errorMessage(value, "The update setting could not be saved."), "The update setting could not be saved.", "Setting not saved");
    }
  }

  function clearChannelPendingUpdate() {
    const pending = updateFlowRef.current;
    if (pending.status === "available" || pending.status === "failed" || pending.status === "downloaded") {
      discardUpdateEntry(pending);
      publishFlow({ status: "idle" });
    } else if (pending.status === "checking") {
      publishFlow({ status: "idle" });
    }
  }

  async function chooseUpdateChannel(channel: UpdateChannel) {
    const pending = updateFlowRef.current;
    if (pending.status === "downloading" || pending.status === "installing") return;
    if (channel === updateChannelRef.current) return;
    const opId = ++channelOpRef.current;
    channelSaveInFlightRef.current += 1;
    applyUpdateChannel(channel);
    clearChannelPendingUpdate();
    let saved = false;
    try {
      await secureState.saveSettings({ apiBase, updateChannel: channel });
      savedUpdateChannelRef.current = channel;
      rememberUpdateChannel(channel);
      saved = true;
      if (channelOpRef.current !== opId) return;
      notifications.success(
        channel === "nightly"
          ? "Switched to Nightly updates. Checking for the latest developer build…"
          : "Switched to Stable updates. You will receive tested Stable builds.",
        "Release channel saved",
      );
    } catch (value) {
      if (channelOpRef.current === opId) {
        clearChannelPendingUpdate();
        applyUpdateChannel(savedUpdateChannelRef.current);
        showError(errorMessage(value, "The release channel could not be saved."), "The release channel could not be saved.", "Setting not saved");
      }
    } finally {
      channelSaveInFlightRef.current = Math.max(0, channelSaveInFlightRef.current - 1);
    }
    if (saved && channelOpRef.current === opId && isTauri() && session) {
      void checkForUpdates({ silent: true, channel });
    }
  }

  useEffect(() => {
    if (!isTauri()) {
      setInstalledVersion("Unavailable in browser preview");
      return;
    }
    void getVersion().then((value) => {
      setInstalledVersionRaw(value);
      setInstalledVersion(displayUpdateVersion(value));
      if (!shouldAnnounceUpdate(value, readAnnouncedVersion())) return;
      const copy = updateInstalledCopy(value);
      notifications.persistent(WHATS_NEW_ANNOUNCE_KEY, copy.message, copy.title, "success", {
        actions: [
          { label: copy.changelogLabel, kind: "primary", onClick: () => { markUpdateAnnounced(value); setWhatsNew({ version: value }); } },
          { label: copy.dismissLabel, kind: "quiet", onClick: () => markUpdateAnnounced(value) },
        ],
      });
    }).catch(() => setInstalledVersion("Unavailable"));
  }, [markUpdateAnnounced, notifications]);

  useEffect(() => {
    if (!isTauri() || !session || !autoCheckUpdates) return;
    const timer = window.setInterval(() => {
      if (!isUpdateCheckDue(lastCheckAtRef.current, Date.now())) return;
      if (!canRunBackgroundUpdateCheck(updateFlowRef.current.status)) return;
      void checkForUpdates({ silent: true });
    }, UPDATE_DUE_TICK_MS);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoCheckUpdates, session]);

  return {
    updateFlow,
    updateRowSummary,
    updateNotice,
    snoozeUpdate,
    reopenUpdateNotice,
    autoCheckUpdates,
    setAutoCheckUpdates,
    updateChannel,
    setUpdateChannel,
    chooseUpdateChannel,
    installedVersion,
    installedVersionRaw,
    whatsNew,
    setWhatsNew,
    launchUpdateCheckRef,
    beginUpdateDownload,
    installDownloadedUpdate,
    checkForUpdates,
    toggleAutoCheckUpdates,
  };
}
