// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SidebarNav, { type SidebarNavProps } from "./SidebarNav";
import { SIDEBAR_TOGGLE_EVENT } from "./windowChrome";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;
let narrow = false;
beforeEach(() => {
  narrow = false;
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: narrow && query.includes("560px"), media: query, addEventListener() {}, removeEventListener() {} }));
  window.matchMedia = globalThis.matchMedia;
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

function mount(props: Partial<SidebarNavProps> = {}) {
  const spies = { onNavigate: vi.fn(), onNewChat: vi.fn(), onSignOut: vi.fn(), onAdminNavigate: vi.fn(), onOpenConcerns: vi.fn() };
  act(() => root.render(<SidebarNav activeView="day" {...spies} {...props} />));
  return spies;
}
const byLabel = (label: string) => document.querySelector<HTMLElement>(`[aria-label="${label}"]`)!;
const click = (element: Element) => act(() => { element.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
const key = (name: string) => act(() => { (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })); });
const hover = (element: Element, pointerType = "mouse") => act(() => { element.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType })); });
const tooltip = () => document.querySelector<HTMLElement>(".rail-tooltip");
const rail = () => document.querySelector<HTMLElement>(".sidebar-nav")!;

describe("compact rail labels", () => {
  it("renders the hovered label outside the rail, with its count spelled out", () => {
    mount({ counts: { tasks: { count: 3, label: "3 pending tasks" } } });
    expect(tooltip()).toBeNull();
    hover(byLabel("Tasks & Recaps, 3 pending tasks"));
    expect(tooltip()?.textContent).toBe("Tasks & Recaps · 3 pending tasks");
    expect(rail().contains(tooltip())).toBe(false);
    expect(tooltip()?.getAttribute("aria-hidden")).toBe("true");
    expect(byLabel("Tasks & Recaps, 3 pending tasks").hasAttribute("title")).toBe(false);
    key("Escape");
    expect(tooltip()).toBeNull();
  });

  it("stays out of the way of touch and of the expanded rail", () => {
    mount();
    hover(byLabel("Tasks & Recaps"), "touch");
    expect(tooltip()).toBeNull();
    act(() => root.unmount());
    root = createRoot(host);
    mount({ initiallyCollapsed: false });
    hover(byLabel("Tasks & Recaps"));
    expect(tooltip()).toBeNull();
  });
});

describe("rail size", () => {
  it("expands from the brand, collapses from its control, and follows the title bar", () => {
    mount();
    expect(rail().dataset.sidebarCollapsed).toBe("true");
    click(byLabel("Expand sidebar"));
    expect(rail().dataset.sidebarCollapsed).toBe("false");
    click(byLabel("Collapse sidebar"));
    expect(rail().dataset.sidebarCollapsed).toBe("true");
    act(() => { window.dispatchEvent(new Event(SIDEBAR_TOGGLE_EVENT)); });
    expect(rail().dataset.sidebarCollapsed).toBe("false");
  });

  it("opens and closes from the empty rail, and the brand mark previews which", () => {
    mount();
    const empty = document.querySelector(".sidebar-scroll")!;
    const point = (element: Element) => act(() => { element.dispatchEvent(new PointerEvent("pointermove", { bubbles: true })); });
    const icon = () => document.querySelector(".sidebar-workspace-expand-icon")!.getAttribute("class");
    point(empty);
    expect(rail().dataset.sidebarSurfaceHover).toBe("true");
    expect(icon()).toContain("panel-left-open");
    point(byLabel("Tasks & Recaps"));
    expect(rail().dataset.sidebarSurfaceHover).toBe("false");
    click(empty);
    expect(rail().dataset.sidebarCollapsed).toBe("false");
    point(empty);
    expect(rail().dataset.sidebarSurfaceHover).toBe("true");
    expect(icon()).toContain("panel-left-close");
    point(byLabel("Collapse sidebar"));
    expect(rail().dataset.sidebarSurfaceHover).toBe("false");
    click(empty);
    expect(rail().dataset.sidebarCollapsed).toBe("true");
  });

  it("ignores what a menu bubbles, and lets a press outside the menu only dismiss it", () => {
    mount({ initiallyCollapsed: false, identity: { name: "Alex Morgan" } });
    const empty = document.querySelector(".sidebar-scroll")!;
    click(document.querySelector(".sidebar-identity")!);
    click(document.querySelector(".sidebar-menu-heading")!);
    expect(rail().dataset.sidebarCollapsed).toBe("false");
    act(() => { empty.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); });
    click(empty);
    expect(document.querySelector("[data-sidebar-workspace-menu]")).toBeNull();
    expect(rail().dataset.sidebarCollapsed).toBe("false");
  });

  it("drops a running glide when the window becomes narrow", () => {
    let narrowed = () => {};
    window.matchMedia = ((query: string) => ({ get matches() { return narrow && query.includes("560px"); }, media: query, addEventListener: (_: string, listener: () => void) => { if (query.includes("560px")) narrowed = listener; }, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    const cancel = vi.fn();
    const animate = Element.prototype.animate;
    Object.defineProperty(document, "timeline", { configurable: true, value: { currentTime: 0 } });
    Element.prototype.animate = (() => ({ playState: "running", startTime: null, cancel })) as unknown as typeof animate;
    try {
      mount();
      rail().style.setProperty("--sidebar-collapsed-width", "68px");
      rail().getBoundingClientRect = () => ({ width: 222 }) as DOMRect;
      click(byLabel("Expand sidebar"));
      expect(cancel).not.toHaveBeenCalled();
      narrow = true;
      act(() => narrowed());
      expect(cancel).toHaveBeenCalledTimes(1);
    } finally {
      Element.prototype.animate = animate;
    }
  });

  it("is not a control on the narrow bar", () => {
    narrow = true;
    mount();
    click(document.querySelector(".sidebar-scroll")!);
    expect(rail().dataset.sidebarCollapsed).toBe("true");
  });
});

describe("administration rail", () => {
  it("opens the roster and the concerns from two separate controls", () => {
    const spies = mount({ mode: "admin", adminSection: "overview", concernCount: 3 });
    click(byLabel("Open 3 unresolved employee concerns"));
    expect(spies.onOpenConcerns).toHaveBeenCalledTimes(1);
    expect(spies.onAdminNavigate).not.toHaveBeenCalled();
    click(byLabel("People"));
    expect(spies.onAdminNavigate).toHaveBeenCalledWith("people");
    expect(spies.onOpenConcerns).toHaveBeenCalledTimes(1);
  });
});

describe("administration groups", () => {
  it("rules off the records after Payroll, and marks what the narrow bar leaves to More", () => {
    mount({ mode: "admin", adminSection: "overview", initiallyCollapsed: false });
    const names = (selector: string) => [...document.querySelectorAll(selector)].map((row) => row.getAttribute("aria-label"));
    expect(names(".nav-core .sidebar-row")).toEqual(["Overview", "People", "Tasks & Recaps", "EOD Review", "Payroll"]);
    expect(names(".nav-context .sidebar-row")).toEqual(["Insights", "Evidence"]);
    expect(names(".nav-core .is-overflow .sidebar-row")).toEqual(["EOD Review", "Payroll"]);
  });
});

describe("workspace menu", () => {
  const identity = { name: "Alex Morgan", status: { label: "On shift", tone: "on" as const } };

  it("opens from the identity row, moves by arrow key, and returns focus on Escape", () => {
    mount({ initiallyCollapsed: false, identity });
    const row = byLabel("Alex Morgan, On shift. Workspace menu");
    click(row);
    const items = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")];
    expect(items.map((item) => item.textContent)).toEqual(["Workspace settings", "Sign out"]);
    expect(document.activeElement).toBe(items[0]);
    key("ArrowDown");
    expect(document.activeElement).toBe(items[1]);
    key("Escape");
    expect(document.querySelector("[role=menu]")).toBeNull();
    expect(document.activeElement).toBe(row);
  });

  it("offers the workspace switch only to accounts that have one", () => {
    mount({ initiallyCollapsed: false, identity });
    expect(byLabel("Switch to admin view")).toBeNull();
    const onSwitchWorkspace = vi.fn();
    mount({ initiallyCollapsed: false, identity, onSwitchWorkspace, switchLabel: "Switch to admin view" });
    click(byLabel("Switch to admin view"));
    expect(onSwitchWorkspace).toHaveBeenCalledTimes(1);
  });

  it("states no shift status it was not given", () => {
    mount({ initiallyCollapsed: false, identity: { name: "Alex Morgan", status: null } });
    expect(rail().textContent).not.toMatch(/shift/i);
  });

  it("keeps every destination without a bar slot behind More on a narrow window", () => {
    narrow = true;
    const spies = mount({ mode: "admin", adminSection: "payroll", adminCounts: { review: { count: 2, label: "2 EOD reports awaiting review" } } });
    const more = byLabel("More, workspace menu, with pending work");
    expect(more.classList.contains("active")).toBe(true);
    click(more);
    const items = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")];
    expect(items.map((item) => item.querySelector("span")?.textContent)).toEqual(["New chat", "EOD Review", "Payroll", "Insights", "Evidence", "Workspace settings", "Sign out"]);
    expect(byLabel("EOD Review, 2 EOD reports awaiting review")).not.toBeNull();
    click(items[2]!);
    expect(spies.onAdminNavigate).toHaveBeenCalledWith("payroll");
    expect(document.querySelector("[role=menu]")).toBeNull();
  });
});
