// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Update } from "@tauri-apps/plugin-updater";
import AppMenuBar from "./AppMenuBar";
import { useUpdaterFlow } from "./app/hooks/useUpdaterFlow";
import { LATER_DEADLINE_MS, LATER_SNOOZE_MS, UPDATE_NOTICE_KEY } from "./updateNotice";
import { UpdateStrip } from "./UpdateStrip";
import { UPDATE_CHECK_INTERVAL_MS, UPDATE_CHECK_TIMEOUT_MS, UPDATE_DOWNLOAD_TIMEOUT_MS } from "./updater";

const native = vi.hoisted(() => ({
  check: vi.fn(),
  invoke: vi.fn(async (_command: string, _args?: unknown): Promise<unknown> => undefined),
  relaunch: vi.fn(async () => undefined),
  visible: true,
  minimized: false,
}));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke: native.invoke }));
vi.mock("@tauri-apps/api/app", () => ({ getVersion: async () => "0.5.73" }));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({
  isVisible: async () => native.visible, isMinimized: async () => native.minimized, isMaximized: async () => false, onResized: async () => () => undefined,
}) }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: native.relaunch }));
vi.mock("@tauri-apps/plugin-updater", () => ({ check: native.check }));
vi.mock("@tauri-apps/plugin-notification", () => ({ isPermissionGranted: async () => false, requestPermission: async () => "denied", sendNotification: vi.fn() }));
vi.mock("./vault", () => ({ secureState: { session: async () => ({ apiBase: "https://app.wrazyhq.com", token: "t", organizationId: "o" }), saveSettings: async () => undefined } }));

const T0 = Date.UTC(2026, 11, 22, 9);
const session = { apiBase: "https://app.wrazyhq.com", token: "t", organizationId: "o" } as never;
const notifications = { success: vi.fn(), error: vi.fn(), info: vi.fn(), notify: vi.fn(), persistent: vi.fn(), clearPersistent: vi.fn() };

function offer(version: string, over: Partial<Pick<Update, "download" | "install">> = {}) {
  return { version, close: vi.fn(async () => undefined), download: vi.fn(async () => undefined), install: vi.fn(async () => undefined), ...over } as unknown as Update & { close: ReturnType<typeof vi.fn>; download: ReturnType<typeof vi.fn>; install: ReturnType<typeof vi.fn> };
}

let flow: ReturnType<typeof useUpdaterFlow>;
/** Stands in for the app's unsaved-profile guard: null lets every install through. */
let guard: ((run: () => void) => void) | null = null;
const requestInstall = (version?: string) => {
  const run = () => void flow.installDownloadedUpdate(version);
  if (guard) guard(run); else run();
};
let host: HTMLDivElement;
let root: Root;
function Shell() {
  flow = useUpdaterFlow({ session, apiBase: "", notifications: notifications as never, showError: vi.fn(), onDeferredInstall: requestInstall });
  const tab = flow.updateNotice?.kind === "tab" ? { label: flow.updateNotice.label, onOpen: flow.reopenUpdateNotice } : null;
  return <>
    <AppMenuBar pageLabel="My Day" menuGroups={[]} onQuit={() => undefined} variant="windows" updateTab={tab} />
    <UpdateStrip notice={flow.updateNotice} reopened={0} onInstall={() => requestInstall(flow.updateNotice?.version)} onDownload={() => void flow.beginUpdateDownload()} onLater={flow.snoozeUpdate} />
  </>;
}
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(50); });
const launchCheck = async () => { await act(async () => { await flow.checkForUpdates({ silent: true }); }); await settle(); };
const nextCheck = () => act(async () => { await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS); });
const strip = () => host.querySelector(".update-strip");
const press = async (label: string) => {
  const button = [...host.querySelectorAll("button")].find((candidate) => candidate.textContent === label);
  if (!button) throw new Error(`No button reads ${label}`);
  await act(async () => { button.click(); });
  await settle();
};
const alerts = () => native.invoke.mock.calls.filter(([command]) => command === "notify_focus");

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers({ now: T0 });
  localStorage.clear();
  vi.clearAllMocks();
  native.invoke.mockImplementation(async () => undefined);
  native.visible = true;
  native.minimized = false;
  guard = null;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root.render(<Shell />));
  await settle();
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("update flow", () => {
  it("downloads quietly, then asks once, and never through a pop-up card", async () => {
    let finish!: () => void;
    const update = offer("0.5.74", { download: vi.fn(() => new Promise<void>((resolve) => { finish = resolve; })) as never });
    native.check.mockResolvedValue(update);
    await launchCheck();
    expect(update.download).toHaveBeenCalledTimes(1);
    expect(strip()).toBeNull();
    await act(async () => finish());
    await settle();
    expect(strip()?.textContent).toContain("Update 0.5.74 is ready");
    expect(notifications.persistent.mock.calls.filter(([key]) => String(key).includes("available"))).toHaveLength(0);
    await press("Restart and update");
    expect(update.install).toHaveBeenCalledTimes(1);
    expect(native.relaunch).toHaveBeenCalledTimes(1);
  });

  it("folds into the title bar on Later, takes focus there, and comes back for the next workday", async () => {
    native.check.mockImplementation(async () => offer("0.5.74"));
    await launchCheck();
    await press("Later");
    expect(strip()).toBeNull();
    const tab = host.querySelector<HTMLButtonElement>(".wc-update-tab");
    expect(tab?.textContent).toBe("Update ready");
    expect(document.activeElement).toBe(tab);
    await nextCheck();
    expect(strip()).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(LATER_SNOOZE_MS); });
    expect(strip()).not.toBeNull();
  });

  it("withdraws Later after three days", async () => {
    native.check.mockImplementation(async () => offer("0.5.74"));
    await launchCheck();
    await act(async () => { await vi.advanceTimersByTimeAsync(LATER_DEADLINE_MS); });
    expect(strip()?.textContent).toContain("waiting for 3 days");
    expect(strip()?.textContent).not.toContain("Later");
  });

  it("holds the strip still while a background check runs", async () => {
    native.check.mockResolvedValueOnce(offer("0.5.74"));
    await launchCheck();
    native.check.mockReturnValueOnce(new Promise(() => undefined));
    await nextCheck();
    expect(flow.updateFlow.status).toBe("checking");
    expect(strip()?.textContent).toContain("0.5.74 is ready");
  });

  it("honours Restart and update pressed while a background check runs", async () => {
    const update = offer("0.5.74");
    native.check.mockResolvedValueOnce(update);
    await launchCheck();
    let answer!: (value: Update) => void;
    native.check.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    await nextCheck();
    await press("Restart and update");
    expect(update.install).not.toHaveBeenCalled();
    await act(async () => answer(offer("0.5.74")));
    await settle();
    expect(update.install).toHaveBeenCalledTimes(1);
    expect(native.relaunch).toHaveBeenCalledTimes(1);
  });

  it("checks for unsaved work again before an install that had to wait", async () => {
    const update = offer("0.5.74");
    native.check.mockResolvedValueOnce(update);
    await launchCheck();
    let answer!: (value: Update) => void;
    native.check.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    await nextCheck();
    await press("Restart and update");
    const held: Array<() => void> = [];
    guard = (run) => { held.push(run); };
    await act(async () => answer(offer("0.5.74")));
    await settle();
    expect(update.install).not.toHaveBeenCalled();
    expect(held).toHaveLength(1);
    await act(async () => held[0]!());
    expect(update.install).toHaveBeenCalledTimes(1);
  });

  it("asks again when a newer version replaced the one the person agreed to", async () => {
    native.check.mockResolvedValueOnce(offer("0.5.74"));
    await launchCheck();
    const held: Array<() => void> = [];
    guard = (run) => { held.push(run); };
    await press("Restart and update");
    const newer = offer("0.5.75");
    native.check.mockResolvedValueOnce(newer);
    await nextCheck();
    await act(async () => held[0]!());
    expect(newer.install).not.toHaveBeenCalled();
    expect(strip()?.textContent).toContain("0.5.75 is ready");
  });

  it("shows a failed install even if the update had been put off", async () => {
    native.check.mockResolvedValue(offer("0.5.74", { install: vi.fn(async () => { throw new Error("Blocked"); }) as never }));
    await launchCheck();
    await press("Later");
    await act(async () => { await flow.installDownloadedUpdate(); });
    expect(strip()?.textContent).toContain("Blocked.");
  });

  it("starts the three-day clock when there is something to act on, not on hidden failures", async () => {
    native.check.mockImplementationOnce(async () => offer("0.5.74", { download: vi.fn(async () => { throw new Error("Offline"); }) as never }));
    await launchCheck();
    expect(localStorage.getItem(UPDATE_NOTICE_KEY)).toBeNull();
    vi.setSystemTime(T0 + LATER_DEADLINE_MS);
    native.check.mockImplementation(async () => offer("0.5.74"));
    await nextCheck();
    expect(strip()?.textContent).toContain("Later");
  });

  it("keeps a ready update on offer until its replacement is ready too", async () => {
    const first = offer("0.5.74");
    native.check.mockResolvedValueOnce(first);
    await launchCheck();
    const broken = offer("0.5.75", { download: vi.fn(async () => { throw new Error("offline"); }) as never });
    native.check.mockResolvedValueOnce(broken);
    await nextCheck();
    expect(strip()?.textContent).toContain("0.5.74 is ready");
    expect(first.close).not.toHaveBeenCalled();
    expect(broken.close).toHaveBeenCalled();
    native.check.mockResolvedValueOnce(offer("0.5.75"));
    await nextCheck();
    expect(strip()?.textContent).toContain("0.5.75 is ready");
    expect(first.close).toHaveBeenCalledTimes(1);
  });

  it("retries quietly and speaks up after the third failure", async () => {
    native.check.mockImplementation(async () => offer("0.5.74", { download: vi.fn(async () => { throw new Error("The connection was lost"); }) as never }));
    await launchCheck();
    expect(strip()).toBeNull();
    await nextCheck();
    expect(strip()).toBeNull();
    await nextCheck();
    expect(strip()?.textContent).toContain("couldn’t download");
    expect(strip()?.textContent).toContain("The connection was lost. Check your connection");
    native.check.mockImplementation(async () => offer("0.5.74"));
    await nextCheck();
    expect(strip()?.textContent).toContain("0.5.74 is ready");
  });

  it("says why an install failed and offers it again", async () => {
    const update = offer("0.5.74", { install: vi.fn().mockRejectedValueOnce(new Error("Blocked")).mockResolvedValueOnce(undefined) as never });
    native.check.mockResolvedValue(update);
    await launchCheck();
    await press("Restart and update");
    expect(strip()?.textContent).toContain("Blocked.");
    expect(native.invoke).toHaveBeenCalledWith("disarm_update_exit_watchdog");
    await press("Try again");
    expect(native.relaunch).toHaveBeenCalledTimes(1);
  });

  it("waits for permission when automatic checks are off", async () => {
    const update = offer("0.5.74");
    native.check.mockResolvedValue(update);
    await act(async () => { await flow.toggleAutoCheckUpdates(false); });
    await act(async () => { await flow.checkForUpdates(); });
    await settle();
    expect(update.download).not.toHaveBeenCalled();
    await press("Download update");
    expect(strip()?.textContent).toContain("0.5.74 is ready");
  });
});

describe("noticing a release without a refresh", () => {
  const minutes = (count: number) => act(async () => { await vi.advanceTimersByTimeAsync(count * 60_000); });

  it("finds, downloads and announces a release that lands while minimised", async () => {
    native.minimized = true;
    native.check.mockResolvedValue(null);
    await launchCheck();
    expect(strip()).toBeNull();
    const update = offer("0.5.74");
    native.check.mockResolvedValue(update);
    await nextCheck();
    await settle();
    expect(update.download).toHaveBeenCalledTimes(1);
    expect(strip()?.textContent).toContain("Update 0.5.74 is ready");
    expect(alerts()).toHaveLength(1);
  });

  it("catches up within a minute of waking from sleep", async () => {
    native.check.mockResolvedValue(null);
    await launchCheck();
    await minutes(5);
    expect(native.check).toHaveBeenCalledTimes(1);
    // Sleep: the clock moves on, the timers do not.
    vi.setSystemTime(Date.now() + 8 * 3_600_000);
    await minutes(1);
    expect(native.check).toHaveBeenCalledTimes(2);
  });

  it("keeps to one check every twenty minutes", async () => {
    native.check.mockResolvedValue(null);
    await launchCheck();
    await minutes(19);
    expect(native.check).toHaveBeenCalledTimes(1);
    await minutes(42);
    expect(native.check).toHaveBeenCalledTimes(4);
  });

  it("puts a time limit on checks and downloads, so a dead connection cannot end them for good", async () => {
    const update = offer("0.5.74");
    native.check.mockResolvedValue(update);
    await launchCheck();
    expect(native.check.mock.calls[0]?.[0]).toMatchObject({ timeout: UPDATE_CHECK_TIMEOUT_MS });
    expect(update.download.mock.calls[0]?.[1]).toMatchObject({ timeout: UPDATE_DOWNLOAD_TIMEOUT_MS });
  });
});

describe("hidden window", () => {
  it.each([["in the tray", false, false], ["minimised", true, true]])("sends one system notification while %s", async (_, visible, minimized) => {
    native.visible = visible;
    native.minimized = minimized;
    native.check.mockImplementation(async () => offer("0.5.74"));
    await launchCheck();
    await nextCheck();
    await nextCheck();
    expect(alerts()).toEqual([["notify_focus", expect.objectContaining({ title: "Work OS update 0.5.74 is ready", target: "main" })]]);
    expect(JSON.parse(localStorage.getItem(UPDATE_NOTICE_KEY)!)).toMatchObject({ alertedVersion: "0.5.74" });
  });

  it("speaks up when Later runs out, even with automatic checks off", async () => {
    native.check.mockResolvedValue(offer("0.5.74"));
    await act(async () => { await flow.toggleAutoCheckUpdates(false); });
    await act(async () => { await flow.checkForUpdates(); });
    await settle();
    await press("Download update");
    await press("Later");
    native.visible = false;
    await act(async () => { await vi.advanceTimersByTimeAsync(LATER_SNOOZE_MS); });
    expect(alerts()).toHaveLength(1);
  });

  it("tries again when the system refused the notification", async () => {
    native.visible = false;
    native.invoke.mockImplementation(async (command) => { if (command === "notify_focus") throw new Error("unavailable"); });
    native.check.mockImplementation(async () => offer("0.5.74"));
    await launchCheck();
    expect(JSON.parse(localStorage.getItem(UPDATE_NOTICE_KEY)!).alertedVersion).toBeNull();
    native.invoke.mockImplementation(async () => undefined);
    await nextCheck();
    expect(JSON.parse(localStorage.getItem(UPDATE_NOTICE_KEY)!).alertedVersion).toBe("0.5.74");
    await nextCheck();
    expect(alerts()).toHaveLength(2);
  });

  it("stays quiet while the window is on screen, or after Later", async () => {
    native.check.mockImplementation(async () => offer("0.5.74"));
    await launchCheck();
    expect(alerts()).toHaveLength(0);
    await press("Later");
    native.visible = false;
    await nextCheck();
    expect(alerts()).toHaveLength(0);
  });
});
