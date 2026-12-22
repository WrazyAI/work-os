import { useCallback, useEffect, useRef, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { fireCompanionToast } from "../../scheduler";
import {
  awaitsPerson,
  nextNoticeChangeAt,
  readUpdateNoticeRecord,
  resolveUpdateNotice,
  shouldAlertHiddenWindow,
  snoozeUpdateNotice,
  trackPendingUpdate,
  updateAlertCopy,
  writeUpdateNoticeRecord,
  type UpdateNotice,
  type UpdateNoticeFlow,
  type UpdateNoticeRecord,
} from "../../updateNotice";

/** Unknown visibility counts as visible: the strip is already on screen, and
 * a system notification over an open window is noise. */
async function mainWindowHidden(): Promise<boolean> {
  if (!isTauri()) return document.visibilityState === "hidden";
  try {
    const win = getCurrentWindow();
    return !(await win.isVisible()) || await win.isMinimized();
  } catch {
    return false;
  }
}

/** Turns the update flow into the strip or title-bar tab, and remembers Later
 * on this device. `installedVersion` is null until the running build is known;
 * nothing shows before then, so a snoozed strip cannot flash at launch. */
export function useUpdateNotice({ flow, installedVersion, storage = true }: {
  flow: UpdateNoticeFlow;
  installedVersion: string | null;
  /** Off for the dev fixture, which must not touch a real device's record. */
  storage?: boolean;
}): {
  notice: UpdateNotice | null;
  snooze: () => void;
  reopen: () => void;
  alertIfHidden: (version: string) => Promise<void>;
} {
  const [record, setRecord] = useState<UpdateNoticeRecord | null>(() => storage ? readUpdateNoticeRecord() : null);
  const recordRef = useRef(record);
  // The launch check starts before the running build is known, and its handlers
  // outlive that render, so they read the version when they finish.
  const installedVersionRef = useRef(installedVersion);
  useEffect(() => { installedVersionRef.current = installedVersion; }, [installedVersion]);
  const [now, setNow] = useState(() => Date.now());
  // A background re-check passes through "checking" every twenty minutes; the
  // last settled flow keeps the strip still while it does.
  const [settled, setSettled] = useState(flow);
  if (flow.status !== "checking" && flow !== settled) setSettled(flow);
  const shown = flow.status === "checking" ? settled : flow;

  const save = useCallback((next: UpdateNoticeRecord) => {
    if (next === recordRef.current) return;
    recordRef.current = next;
    setRecord(next);
    if (storage) writeUpdateNoticeRecord(next);
  }, [storage]);

  const track = useCallback((at: number) => {
    const running = installedVersionRef.current;
    if (running === null) return null;
    const next = trackPendingUpdate(recordRef.current, running, at);
    save(next);
    return next;
  }, [save]);

  // The three-day clock starts when there is something to act on.
  const actionable = installedVersion !== null && record !== null
    ? resolveUpdateNotice(shown, record, now)
    : null;
  const pending = awaitsPerson(shown);
  useEffect(() => {
    if (!pending) return;
    const at = Date.now();
    track(at);
    setNow(at);
  }, [installedVersion, pending, shown, track]);

  useEffect(() => {
    if (!record || !pending) return;
    const at = nextNoticeChangeAt(record, Date.now());
    const timer = at === null ? null : window.setTimeout(() => setNow(Date.now()), at - Date.now());
    // Sleep suspends timers, so re-read the clock when the window comes back.
    const onVisible = () => { if (document.visibilityState === "visible") setNow(Date.now()); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [now, pending, record]);

  const snooze = useCallback(() => {
    const at = Date.now();
    const current = track(at);
    if (!current) return;
    save(snoozeUpdateNotice(current, at));
    setNow(at);
  }, [save, track]);

  const reopen = useCallback(() => {
    if (recordRef.current) save({ ...recordRef.current, snoozedUntil: 0 });
    setNow(Date.now());
  }, [save]);

  const alertingRef = useRef(false);
  const alertIfHidden = useCallback(async (version: string) => {
    if (alertingRef.current) return;
    alertingRef.current = true;
    try {
      if (!await mainWindowHidden()) return;
      const at = Date.now();
      const current = track(at);
      if (!current) return;
      const notice = resolveUpdateNotice({ status: "downloaded", version }, current, at);
      if (!shouldAlertHiddenWindow({ notice, record: current, version, now: at, hidden: true })) return;
      // A refused notification stays unrecorded, so the next check tries again.
      if (!await fireCompanionToast({ ...updateAlertCopy(version), target: "main" })) return;
      save({ ...(recordRef.current ?? current), alertedVersion: version, alertedAt: at });
    } finally {
      alertingRef.current = false;
    }
  }, [save, track]);

  // Covers both ways a ready update comes due: it finished downloading, or
  // Later ran out.
  const dueVersion = actionable?.kind === "strip" && actionable.state === "ready" ? actionable.version : null;
  useEffect(() => {
    if (dueVersion !== null) void alertIfHidden(dueVersion);
  }, [alertIfHidden, dueVersion]);

  return { notice: actionable, snooze, reopen, alertIfHidden };
}
