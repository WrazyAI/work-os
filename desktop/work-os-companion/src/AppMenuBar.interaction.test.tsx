// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AppMenuBar from "./AppMenuBar";
import { views } from "./app/constants";
import { buildAppMenu } from "./appMenu";

const native = vi.hoisted(() => ({ tauri: false, maximized: false, toggleMaximize: vi.fn(async () => undefined), minimize: vi.fn(async () => undefined), close: vi.fn(async () => undefined) }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async () => undefined), isTauri: () => native.tauri }));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ ...native, isMaximized: async () => native.maximized, onResized: async () => () => undefined }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;
const onNavigate = vi.fn();
const onQuit = vi.fn();

const trigger = () => host.querySelector<HTMLButtonElement>(".wc-trigger")!;
const menu = () => host.querySelector<HTMLElement>('[role="menu"]');
const item = (label: string) => [...host.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find((row) => row.textContent?.startsWith(label))!;
const press = (key: string) => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });
const frame = () => act(async () => { await new Promise((done) => window.requestAnimationFrame(done)); });

async function show(props: Partial<Parameters<typeof AppMenuBar>[0]> = {}) {
  const groups = buildAppMenu({
    admin: false, mac: false, organizationName: "Wrazy Labs", destinations: views.filter((view) => view.id !== "evidence"), current: "tasks",
    onNavigate, onSwitchWorkspace: vi.fn(), otto: { visible: true, onToggle: vi.fn() }, onGuide: vi.fn(), onWhatsNew: vi.fn(), onDiagnostics: vi.fn(),
  });
  await act(async () => root.render(<AppMenuBar pageLabel="Tasks & Recaps" statusLabel="On shift" menuGroups={groups} onQuit={onQuit} variant="windows" {...props} />));
}

beforeEach(() => {
  vi.clearAllMocks();
  native.tauri = false;
  native.maximized = false;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe("title bar menu", () => {
  it("opens on the current page, says where that is, and closes when it is chosen again", async () => {
    await show();
    trigger().focus();
    await press("ArrowDown");
    expect(menu()?.getAttribute("aria-label")).toBe("Work OS menu, Wrazy Labs");
    expect(document.activeElement).toBe(item("Tasks & Recaps"));
    expect(item("Tasks & Recaps").getAttribute("aria-current")).toBe("page");
    await act(async () => item("Tasks & Recaps").click());
    expect(menu()).toBeNull();
    expect(onNavigate).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger());
  });

  it("names the workspace once, as a heading rather than a dead row", async () => {
    await show();
    await act(async () => trigger().click());
    expect(host.querySelector(".wc-menu-heading")?.textContent).toBe("Wrazy LabsMy workspace");
    expect(item("Wrazy Labs")).toBeUndefined();
    expect(host.querySelectorAll('[role="menuitem"]:disabled')).toHaveLength(0);
  });

  it("walks every row with the arrows, stops at both ends, and jumps with Home and End", async () => {
    await show();
    trigger().focus();
    await press("ArrowDown");
    await press("Home");
    const seen = [document.activeElement?.textContent];
    for (let step = 0; step < 20; step += 1) {
      await press("ArrowDown");
      if (document.activeElement?.textContent !== seen.at(-1)) seen.push(document.activeElement?.textContent);
    }
    expect(seen).toEqual(["My Day", "Tasks & Recaps", "EOD Review", "Insights", "SettingsCtrl ,", "Switch to Administration", "Toggle sidebarCtrl B", "Hide Otto", "How Work OS works", "What’s new", "Diagnostics", "Quit Work OSCtrl Q"]);
    await press("Home");
    await press("ArrowUp");
    expect(document.activeElement).toBe(item("My Day"));
    await press("End");
    expect(document.activeElement).toBe(item("Quit"));
  });

  it("crosses to the nearest row beside it, and stays put when the panes are stacked", async () => {
    await show();
    trigger().focus();
    await press("ArrowDown");
    await press("ArrowRight");
    expect(document.activeElement).toBe(item("Tasks & Recaps"));
    const place = (label: string, left: number, top: number) => { item(label).getBoundingClientRect = () => ({ left, top, width: 200 }) as DOMRect; };
    [...host.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].forEach((row, index) => place(row.textContent!, index < 5 ? 0 : 230, index < 5 ? index * 34 : (index - 5) * 34));
    await press("ArrowRight");
    expect(document.activeElement).toBe(item("Toggle sidebar"));
    await press("ArrowLeft");
    expect(document.activeElement).toBe(item("Tasks & Recaps"));
  });

  it("returns focus to its button on Escape and on Tab", async () => {
    await show();
    trigger().focus();
    await press("ArrowDown");
    await press("Escape");
    await frame();
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger());
    await press("ArrowDown");
    await press("Tab");
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it("closes on a press outside, but not on one inside", async () => {
    await show();
    await act(async () => trigger().click());
    await act(async () => { host.querySelector(".wc-menu-heading")!.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
    expect(menu()).not.toBeNull();
    await act(async () => { document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
    expect(menu()).toBeNull();
  });

  it("still offers Quit when the app has no menu of its own", async () => {
    await show({ menuGroups: [] });
    await act(async () => trigger().click());
    expect(host.querySelector(".wc-menu-places")).toBeNull();
    await act(async () => item("Quit Work OS").click());
    expect(onQuit).toHaveBeenCalledOnce();
  });
});

describe("title bar state and window buttons", () => {
  it("never shows off shift with the on-shift mark", async () => {
    await show({ statusLabel: "Off shift", statusTone: "off" });
    expect(host.querySelector(".wc-status")?.className).toBe("wc-status is-off");
  });

  it("keeps the Windows order and offers Restore while maximized", async () => {
    native.tauri = true;
    native.maximized = true;
    await show();
    const buttons = [...host.querySelectorAll<HTMLButtonElement>(".wc-controls button")];
    expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual(["Minimize", "Restore", "Close window"]);
    for (const button of buttons) await act(async () => button.click());
    expect([native.minimize, native.toggleMaximize, native.close].map((call) => call.mock.calls.length)).toEqual([1, 1, 1]);
  });

  it("drags from the page name and status, never from the open menu", async () => {
    await show();
    await act(async () => trigger().click());
    const region = (selector: string) => host.querySelector(selector)!.closest("[data-tauri-drag-region]")!.getAttribute("data-tauri-drag-region");
    expect(region(".wc-page")).toBe("deep");
    expect(region(".wc-status")).toBe("deep");
    // The bare attribute answers only for the bar itself, not what is inside it.
    expect(region(".wc-menu")).not.toBe("deep");
  });
});
