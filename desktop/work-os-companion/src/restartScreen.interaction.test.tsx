// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const native = vi.hoisted(() => ({ relaunch: vi.fn(), invoke: vi.fn(async () => undefined), tauri: true, windows: true }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: native.invoke, isTauri: () => native.tauri }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: native.relaunch }));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({
  isMaximized: async () => false, onResized: async () => () => undefined, minimize: vi.fn(), toggleMaximize: vi.fn(), close: vi.fn(), startDragging: vi.fn(),
}) }));
vi.mock("./platform", async (original) => ({ ...await original<typeof import("./platform")>(), isWindows: () => native.windows, isMacOS: () => false }));

import ErrorBoundary from "./ErrorBoundary";
import { NotificationProvider } from "./NotificationFlyouts";
import RestartScreen, { crashNote } from "./RestartScreen";
import { LoadingScreen } from "./app/views/LoadingScreen";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;
const button = (name: string) => [...host.querySelectorAll("button")].find((item) => item.textContent === name);
function Crash(): never { throw new Error("Failed to fetch dynamically imported module: http://localhost/admin.js"); }

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  native.relaunch.mockReset().mockResolvedValue(undefined);
  native.invoke.mockClear();
  native.windows = true;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks(); });

async function crashMainWindow() {
  await act(async () => { root.render(<NotificationProvider><ErrorBoundary fallback={(error) => <RestartScreen error={error} />}><Crash /></ErrorBoundary></NotificationProvider>); });
}

describe("the main window after a crash", () => {
  it("restarts Work OS from the screen that asks for it", async () => {
    await crashMainWindow();
    expect(document.activeElement?.textContent).toBe("Work OS needs a restart");
    await act(async () => button("Restart Work OS")!.click());
    expect(native.relaunch).toHaveBeenCalledOnce();
  });

  it("keeps window controls on Windows, where the app's title bar crashed too", async () => {
    await crashMainWindow();
    expect(host.querySelector('button[aria-label*="Close" i]')).not.toBeNull();
    expect(host.querySelector('button[aria-label*="Minimize" i]')).not.toBeNull();
  });

  it("keeps the raw error in the details, not in a pop-up", async () => {
    await crashMainWindow();
    expect(host.querySelector<HTMLDetailsElement>(".stop-details")!.open).toBe(false);
    expect(host.querySelector(".stop-details pre")!.textContent).toContain("admin.js");
    expect(document.body.textContent).not.toContain("Application error");
  });

  it("offers Quit when the restart itself fails", async () => {
    native.relaunch.mockRejectedValue(new Error("denied"));
    await crashMainWindow();
    await act(async () => button("Restart Work OS")!.click());
    expect(host.querySelector(".stop-hint")!.textContent).toContain("couldn’t restart itself");
    expect(button("Restart Work OS")!.disabled).toBe(false);
    act(() => button("Quit Work OS")!.click());
    expect(native.invoke).toHaveBeenCalledWith("quit_app");
  });

  it("tells missing code apart from any other crash", () => {
    for (const message of ["Failed to fetch dynamically imported module: x", "Importing a module script failed.", "Unable to preload CSS for /x.css"]) {
      expect(crashNote(new Error(message))).toContain("didn’t load");
    }
    expect(crashNote(new Error("x is undefined"))).toContain("Something went wrong");
  });
});

it("gives small windows a reload note with nothing on top of it", async () => {
  await act(async () => { root.render(<NotificationProvider><ErrorBoundary><Crash /></ErrorBoundary></NotificationProvider>); });
  expect(host.querySelector(".window-stop")!.textContent).toContain("This window stopped");
  expect(button("Reload window")).toBeDefined();
  expect(document.body.textContent).not.toContain("Application error");
});

describe("saved data that will not open", () => {
  it("deletes local data only on the second click, and says what goes first", async () => {
    const onReset = vi.fn(async () => undefined);
    act(() => root.render(<LoadingScreen failed retry={() => undefined} onReset={onReset} onDebug={() => undefined} />));
    act(() => button("Start fresh on this device")!.click());
    expect(onReset).not.toHaveBeenCalled();
    expect(host.querySelector('.stop-hint[role="status"]')!.textContent).toContain("deletes this device's saved session");
    await act(async () => button("Delete local data and start fresh")!.click());
    expect(onReset).toHaveBeenCalledOnce();
  });

  it("shows what was checked instead of the cards", () => {
    act(() => root.render(<LoadingScreen failed cause="data_mismatch" retry={() => undefined} onDebug={() => undefined} />));
    expect(host.querySelector(".stop-cards")).toBeNull();
    expect([...host.querySelectorAll(".stop-check > div")].map((row) => [row.getAttribute("data-state"), row.querySelector("dt")!.textContent, row.querySelector("dd")!.textContent])).toEqual([
      ["ok", "Saved key", "Read"],
      ["stopped", "This device’s data", "Doesn’t open with this key"],
      ["ok", "Work already sent", "Safe on the server"],
    ]);
  });

  it("offers no reset or offline mode unless the caller can honor it", () => {
    const retry = vi.fn();
    act(() => root.render(<LoadingScreen failed retry={retry} onDebug={() => undefined} />));
    expect([...host.querySelectorAll("button")].map((item) => item.textContent)).toEqual(["Try again", "Diagnostics"]);
    act(() => button("Try again")!.click());
    expect(retry).toHaveBeenCalledOnce();
  });
});
