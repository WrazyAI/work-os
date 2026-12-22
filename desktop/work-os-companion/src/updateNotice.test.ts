import { describe, expect, it } from "vitest";
import {
  ALERT_MIN_GAP_MS,
  LATER_DEADLINE_MS,
  LATER_SNOOZE_MS,
  nextNoticeChangeAt,
  parseUpdateNoticeRecord,
  QUIET_FAILURES_BEFORE_NOTICE,
  resolveUpdateNotice,
  shouldAlertHiddenWindow,
  snoozeUpdateNotice,
  trackPendingUpdate,
  type UpdateNoticeRecord,
} from "./updateNotice";

const T0 = Date.UTC(2026, 11, 22, 9);
const HOUR = 3_600_000;
const waiting = (over: Partial<UpdateNoticeRecord> = {}): UpdateNoticeRecord => ({ ...trackPendingUpdate(null, "0.5.73", T0), ...over });
const ready = { status: "downloaded", version: "0.5.74" } as const;

describe("update strip", () => {
  it("states the ready update, what restarting does, and both choices", () => {
    const notice = resolveUpdateNotice(ready, waiting(), T0);
    expect(notice).toMatchObject({
      kind: "strip",
      state: "ready",
      title: "Update 0.5.74 is ready",
      message: "Work OS will close and reopen. Your saved work stays put.",
      primary: { label: "Restart and update", action: "install" },
      canSnooze: true,
    });
  });

  it("collapses to the title-bar tab after Later and returns 20 hours on", () => {
    const record = snoozeUpdateNotice(waiting(), T0);
    expect(resolveUpdateNotice(ready, record, T0 + 1)).toEqual({ kind: "tab", version: "0.5.74", label: "Update ready" });
    expect(resolveUpdateNotice(ready, record, T0 + LATER_SNOOZE_MS - 1)?.kind).toBe("tab");
    expect(resolveUpdateNotice(ready, record, T0 + LATER_SNOOZE_MS)?.kind).toBe("strip");
  });

  it("stops offering Later after three days, even in the middle of a snooze", () => {
    const deadline = T0 + LATER_DEADLINE_MS;
    const record = snoozeUpdateNotice(waiting(), deadline - HOUR);
    expect(resolveUpdateNotice(ready, record, deadline - 1)?.kind).toBe("tab");
    const notice = resolveUpdateNotice(ready, record, deadline);
    expect(notice).toMatchObject({ kind: "strip", canSnooze: false });
    expect(notice?.kind === "strip" && notice.message).toContain("waiting for 3 days");
  });

  it("keeps the three-day clock running when a newer version replaces the offer", () => {
    const record = waiting();
    expect(trackPendingUpdate(record, "0.5.73", T0 + 48 * HOUR)).toBe(record);
    expect(resolveUpdateNotice({ status: "downloaded", version: "0.5.75" }, record, T0 + LATER_DEADLINE_MS)).toMatchObject({ canSnooze: false });
  });

  it("starts a fresh clock once an update installs", () => {
    const next = trackPendingUpdate(snoozeUpdateNotice(waiting(), T0), "0.5.74", T0 + 72 * HOUR);
    expect(next).toMatchObject({ installedVersion: "0.5.74", waitingSince: T0 + 72 * HOUR, snoozedUntil: 0 });
  });

  it("does not trust a clock that moved backwards", () => {
    const future = waiting({ waitingSince: T0 + 400 * HOUR, snoozedUntil: T0 + 400 * HOUR });
    expect(resolveUpdateNotice(ready, future, T0)?.kind).toBe("strip");
    expect(trackPendingUpdate(future, "0.5.73", T0).waitingSince).toBe(T0);
  });
});

describe("download states", () => {
  const progress = { receivedBytes: 5, totalBytes: 10, status: "downloading" } as const;

  it("stays silent while an automatic download runs", () => {
    expect(resolveUpdateNotice({ status: "downloading", version: "0.5.74", progress, quiet: true }, waiting(), T0)).toBeNull();
  });

  it("shows progress for a download the person started", () => {
    expect(resolveUpdateNotice({ status: "downloading", version: "0.5.74", progress }, waiting(), T0)).toMatchObject({
      state: "downloading", progress: { percent: 50 }, primary: null, canSnooze: false,
    });
  });

  it("asks before downloading when automatic checks are off", () => {
    expect(resolveUpdateNotice({ status: "available", version: "0.5.74" }, waiting(), T0)).toMatchObject({
      state: "available", primary: { label: "Download update", action: "download" },
    });
  });

  it("reports quiet failures only once they repeat, and always lets them wait", () => {
    const failed = (quietFailures?: number) => resolveUpdateNotice({ status: "failed", version: "0.5.74", message: "Offline.", quietFailures }, waiting(), T0 + LATER_DEADLINE_MS);
    expect(failed(1)).toBeNull();
    expect(failed(QUIET_FAILURES_BEFORE_NOTICE)).toMatchObject({ state: "failed", primary: { label: "Try again", action: "download" }, canSnooze: true });
    expect(failed(undefined)).toMatchObject({ state: "failed" });
  });

  it("names a failed install and offers it again", () => {
    expect(resolveUpdateNotice({ ...ready, installError: "The installer was blocked." }, waiting(), T0)).toMatchObject({
      state: "install_failed", primary: { label: "Try again", action: "install" }, message: expect.stringContaining("The installer was blocked."),
    });
  });

  it("offers nothing to press while installing", () => {
    expect(resolveUpdateNotice({ status: "installing", version: "0.5.74" }, waiting(), T0)).toMatchObject({ state: "installing", primary: null, canSnooze: false });
  });

  it("has no notice for the quiet states", () => {
    expect(resolveUpdateNotice({ status: "idle" }, waiting(), T0)).toBeNull();
    expect(resolveUpdateNotice({ status: "checking" }, waiting(), T0)).toBeNull();
  });
});

describe("hidden-window alert", () => {
  const input = { version: "0.5.74", record: waiting(), now: T0, hidden: true, notice: resolveUpdateNotice(ready, waiting(), T0) };

  it("alerts once per version, only while hidden", () => {
    expect(shouldAlertHiddenWindow(input)).toBe(true);
    expect(shouldAlertHiddenWindow({ ...input, hidden: false })).toBe(false);
    expect(shouldAlertHiddenWindow({ ...input, record: waiting({ alertedVersion: "0.5.74", alertedAt: T0 - 90 * HOUR }) })).toBe(false);
  });

  it("holds a second version to one alert a day", () => {
    const record = waiting({ alertedVersion: "0.5.73", alertedAt: T0 });
    expect(shouldAlertHiddenWindow({ ...input, record, now: T0 + ALERT_MIN_GAP_MS - 1 })).toBe(false);
    expect(shouldAlertHiddenWindow({ ...input, record, now: T0 + ALERT_MIN_GAP_MS })).toBe(true);
  });

  it("respects Later", () => {
    const record = snoozeUpdateNotice(waiting(), T0);
    expect(shouldAlertHiddenWindow({ ...input, record, notice: resolveUpdateNotice(ready, record, T0) })).toBe(false);
  });
});

describe("notice timing and storage", () => {
  it("wakes at the snooze end, then at the deadline, then never", () => {
    const record = snoozeUpdateNotice(waiting(), T0);
    expect(nextNoticeChangeAt(record, T0)).toBe(T0 + LATER_SNOOZE_MS);
    expect(nextNoticeChangeAt(record, T0 + LATER_SNOOZE_MS)).toBe(T0 + LATER_DEADLINE_MS);
    expect(nextNoticeChangeAt(record, T0 + LATER_DEADLINE_MS)).toBeNull();
  });

  it("ignores damaged storage", () => {
    expect(parseUpdateNoticeRecord(null)).toBeNull();
    expect(parseUpdateNoticeRecord("{")).toBeNull();
    expect(parseUpdateNoticeRecord('{"installedVersion":"1","waitingSince":"soon"}')).toBeNull();
    expect(parseUpdateNoticeRecord(JSON.stringify(waiting()))).toEqual(waiting());
  });
});
