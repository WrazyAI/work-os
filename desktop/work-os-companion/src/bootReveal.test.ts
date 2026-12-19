// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const invoke = vi.fn<(command: string, args: unknown) => Promise<void>>();
let native = true;
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => native }));

let frames: FrameRequestCallback[] = [];
const runFrame = () => { const due = frames; frames = []; due.forEach((callback) => callback(0)); };
const waiting = () => document.documentElement.dataset.bootReveal === "waiting";

beforeEach(() => {
  vi.resetModules();
  invoke.mockReset();
  native = true;
  frames = [];
  localStorage.clear();
  delete document.documentElement.dataset.bootReveal;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
});
afterEach(() => vi.unstubAllGlobals());

it("reveals a painted splash with the remembered channel's icon and holds the entrance until it is shown", async () => {
  const boot = await import("./bootReveal");
  boot.rememberUpdateChannel("nightly");
  let show = () => {};
  invoke.mockReturnValue(new Promise<void>((resolve) => { show = resolve; }));
  boot.revealSplashWindow();
  boot.revealSplashWindow();
  expect(waiting()).toBe(true);
  expect(invoke).not.toHaveBeenCalled();
  runFrame();
  runFrame();
  expect(invoke.mock.calls).toEqual([["set_update_channel_icon", { channel: "nightly", reveal: true }]]);
  expect(boot.mainWindowRevealed()).toBe(false);
  show();
  await vi.waitFor(() => expect(waiting()).toBe(false));
  expect(boot.mainWindowRevealed()).toBe(true);
});

it("leaves the reveal to the vault when no channel is remembered, so a Nightly is never shown as Stable", async () => {
  localStorage.setItem("work-os.update-channel", "beta");
  const boot = await import("./bootReveal");
  boot.revealSplashWindow();
  runFrame();
  runFrame();
  expect(invoke).not.toHaveBeenCalled();
  expect(waiting()).toBe(false);
  expect(boot.mainWindowRevealed()).toBe(false);
});

it("releases the entrance and keeps the vault reveal available when showing the window fails", async () => {
  const boot = await import("./bootReveal");
  boot.rememberUpdateChannel("stable");
  invoke.mockRejectedValue(new Error("no window"));
  boot.revealSplashWindow();
  runFrame();
  runFrame();
  await vi.waitFor(() => expect(waiting()).toBe(false));
  expect(boot.mainWindowRevealed()).toBe(false);
});

it("does nothing in a browser", async () => {
  native = false;
  const boot = await import("./bootReveal");
  boot.rememberUpdateChannel("stable");
  boot.revealSplashWindow();
  expect(waiting()).toBe(false);
  expect(frames).toEqual([]);
});
