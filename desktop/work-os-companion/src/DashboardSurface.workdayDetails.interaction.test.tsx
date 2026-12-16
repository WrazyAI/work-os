// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { ActiveWorkdayDashboard } from "./DashboardSurface";
import { buildWorkdayDashboardModel } from "./dashboardModel";
import { shiftPulse } from "./shiftPulse";
import type { WorkSession } from "./types";

const shift = { startsAt: "2026-08-26T15:00:00Z", endsAt: "2026-08-26T20:00:00Z", timezone: "UTC", breaks: [] };
const attendance = {
  source: "worktivity" as const,
  state: "active" as const,
  status: "working" as const,
  observedAt: "2026-08-26T17:00:00Z",
  clockedInAt: shift.startsAt,
  clockedOutAt: null,
  stale: false,
  fallbackAllowed: false,
  message: "Worktivity activity observed.",
};
const task = { id: "task-1", title: "Make the first task visible", description: "", due_date: "2026-08-26", priority: "high", completed: false };
const noop = () => undefined;

afterEach(() => vi.unstubAllGlobals());

it("shows total break and inactive time beside elapsed and remaining", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const now = Date.parse("2026-08-26T17:00:00Z");
  const session = {
    id: "session-1",
    state: "active",
    clocked_in_at: shift.startsAt,
    clocked_out_at: null,
    paused_seconds: 1_800,
    provider_break_seconds: 0,
  } as unknown as WorkSession;
  const model = buildWorkdayDashboardModel({
    active: true,
    paused: false,
    currentDate: "2026-08-26",
    shift,
    session,
    attendance,
    pulse: shiftPulse(session, shift, new Date(now), false, attendance),
    tasks: [task],
    carryover: [],
    focus: "First move",
    focusSource: "Suggested by Otto",
  }, now);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => {
      root.render(
        <ActiveWorkdayDashboard
          model={model}
          tasks={[task]}
          previousTasks={[]}
          otherTasks={[]}
          currentDate="2026-08-26"
          onOpenTasks={noop}
          onOpenCarryover={noop}
          onOpenFocus={noop}
          onOpenTask={noop}
          onToggleTask={noop}
        />,
      );
    });
    const trigger = host.querySelector<HTMLButtonElement>('[aria-label="Open workday details"]');
    expect(trigger).not.toBeNull();
    await act(async () => { trigger!.click(); });
    expect(document.body.textContent).toContain("Break + inactive");
    expect(document.body.textContent).toContain("30m");
    expect(document.body.textContent).toContain("Elapsed");
    expect(document.body.textContent).toContain("Remaining");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("portals help tips to the document body and dismisses them with Escape", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const now = Date.parse("2026-08-26T17:00:00Z");
  const model = buildWorkdayDashboardModel({
    active: true,
    paused: false,
    currentDate: "2026-08-26",
    shift,
    attendance,
    pulse: shiftPulse(null, shift, new Date(now), false, attendance),
    tasks: [task],
    carryover: [],
    focus: "First move",
    focusSource: "Suggested by Otto",
  }, now);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => {
      root.render(
        <ActiveWorkdayDashboard
          model={model}
          tasks={[task]}
          previousTasks={[]}
          otherTasks={[]}
          currentDate="2026-08-26"
          nextCheckIn="5:00 PM"
          nextCheckInRequired
          onOpenTasks={noop}
          onOpenCarryover={noop}
          onOpenFocus={noop}
          onOpenTask={noop}
          onToggleTask={noop}
        />,
      );
    });
    const trigger = host.querySelector<HTMLButtonElement>('[aria-label="Worktivity observation details"]');
    expect(trigger).not.toBeNull();
    await act(async () => { trigger!.click(); });
    const tip = document.body.querySelector<HTMLElement>(".dashboard-help-tip");
    expect(tip?.textContent).toContain("Last observed");
    expect(tip?.parentElement).toBe(document.body);
    expect(host.querySelector(".dashboard-help-tip")).toBeNull();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(document.body.querySelector(".dashboard-help-tip")).toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("clamps help tips inside the viewport beside the trigger", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const now = Date.parse("2026-08-26T17:00:00Z");
  const model = buildWorkdayDashboardModel({
    active: true,
    paused: false,
    currentDate: "2026-08-26",
    shift,
    attendance,
    pulse: shiftPulse(null, shift, new Date(now), false, attendance),
    tasks: [task],
    carryover: [],
    focus: "First move",
    focusSource: "Suggested by Otto",
  }, now);
  const rect = (left: number, top: number, width: number, height: number) => ({
    x: left, y: top, left, top, width, height, right: left + width, bottom: top + height, toJSON: () => ({}),
  }) as DOMRect;
  const originalRect = HTMLElement.prototype.getBoundingClientRect;
  const originalInnerWidth = Object.getOwnPropertyDescriptor(window, "innerWidth");
  const originalInnerHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 400 });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: 300 });
  HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
    if (this.classList.contains("dashboard-help-tip")) return rect(0, 0, 260, 64);
    if (this.getAttribute("aria-label") === "Next check-in details") return rect(360, 250, 20, 20);
    return originalRect.call(this);
  };
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => {
      root.render(
        <ActiveWorkdayDashboard
          model={model}
          tasks={[task]}
          previousTasks={[]}
          otherTasks={[]}
          currentDate="2026-08-26"
          nextCheckIn="5:00 PM"
          nextCheckInRequired
          onOpenTasks={noop}
          onOpenCarryover={noop}
          onOpenFocus={noop}
          onOpenTask={noop}
          onToggleTask={noop}
        />,
      );
    });
    const trigger = host.querySelector<HTMLButtonElement>('[aria-label="Next check-in details"]');
    expect(trigger).not.toBeNull();
    await act(async () => { trigger!.click(); });
    const tip = document.body.querySelector<HTMLElement>(".dashboard-help-tip");
    expect(tip?.parentElement).toBe(document.body);
    expect(tip?.style.left).toBe("128px");
    expect(tip?.style.top).toBe("178px");
  } finally {
    HTMLElement.prototype.getBoundingClientRect = originalRect;
    if (originalInnerWidth) Object.defineProperty(window, "innerWidth", originalInnerWidth);
    if (originalInnerHeight) Object.defineProperty(window, "innerHeight", originalInnerHeight);
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
