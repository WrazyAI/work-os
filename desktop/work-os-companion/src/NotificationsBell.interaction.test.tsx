// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NotificationsBell, type AdminNotificationFeed } from "./NotificationsBell";
import { adminPreviewConcernSummary, adminPreviewOverview } from "./admin/adminFixtures";
import type { OutstandingEodDay } from "./types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Props = Parameters<typeof NotificationsBell>[0];
const day: OutstandingEodDay = { date: "2026-09-10", status: "changes_requested", reportId: "r-1", observedMinutes: 290, completedTasks: 10, hasPlan: true };
const EOD_KEY = "eod:2026-09-10:changes_requested";
const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;
let reveal: () => void = () => undefined;

beforeEach(() => {
  vi.useFakeTimers();
  const frame = (run: FrameRequestCallback) => setTimeout(() => run(0), 16) as unknown as number;
  vi.stubGlobal("requestAnimationFrame", frame);
  vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
  vi.stubGlobal("IntersectionObserver", class {
    rows: Element[] = [];
    constructor(run: (entries: unknown[]) => void) { reveal = () => run(this.rows.map((target) => ({ target, isIntersecting: true, intersectionRatio: 1 }))); }
    observe(row: Element) { this.rows.push(row); }
    disconnect() { this.rows = []; }
  });
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });

/** The shell's part: it owns open state and the persisted read keys, and hands
 * down new callbacks on every render. */
function mount(overrides: Partial<Props> = {}, initiallyRead: string[] = []) {
  const spies = { onSeen: vi.fn(), onSelect: vi.fn(), onOpenMemory: vi.fn(), onOpenRecap: vi.fn(), onOpenOverdue: vi.fn(), onRetry: vi.fn(), onClose: vi.fn() };
  let rerender: () => void = () => undefined;
  function Shell() {
    const [open, setOpen] = useState(false);
    const [read, setRead] = useState(() => new Set(initiallyRead));
    const [, tick] = useState(0);
    rerender = () => tick((value) => value + 1);
    return <NotificationsBell
      memoryCandidates={2} recap={{ id: "recap-1", label: "2:00–3:00 PM" }} overdueTasks={0} days={[day]}
      memoryKeys={["memory:1", "memory:2"]} recapKey="recap:1" eodKeys={[EOD_KEY]} readKeys={read}
      loading={false} error={null} open={open} {...spies}
      onToggle={() => setOpen((value) => !value)}
      onClose={() => { spies.onClose(); setOpen(false); }}
      onSeen={(keys, clicked) => { spies.onSeen([...keys], clicked); setRead((current) => new Set([...current, ...keys])); }}
      {...overrides}
    />;
  }
  act(() => root.render(<Shell />));
  return { ...spies, rerender: () => act(() => rerender()) };
}
const bell = () => document.querySelector<HTMLElement>(".notifications-bell")!;
const panel = () => document.querySelector<HTMLElement>("[role=dialog]");
const button = (text: string) => {
  const all = [...document.querySelectorAll<HTMLElement>("button")];
  return (all.find((item) => item.textContent?.trim() === text) ?? all.find((item) => item.textContent?.includes(text)))!;
};
// Effects flush when act ends, so the panel's opening frame runs in its own.
const click = (element: Element) => {
  act(() => { element.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
  act(() => { vi.advanceTimersByTime(20); });
};
const rows = () => [...document.querySelectorAll(".notifications-row")];
const unreadRows = () => document.querySelectorAll(".notifications-row.is-unread").length;

describe("reading notifications", () => {
  it("records a row on screen for a second, but keeps it marked new until the panel closes", () => {
    const spies = mount();
    expect(bell().getAttribute("aria-label")).toBe("Notifications, 4 unread");
    click(bell());
    act(() => { reveal(); vi.advanceTimersByTime(900); });
    expect(spies.onSeen).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(200); });
    expect(spies.onSeen).toHaveBeenCalledWith(["memory:1", "memory:2", "recap:1", EOD_KEY], false);
    expect(unreadRows()).toBe(3);
    expect(bell().getAttribute("aria-label")).toBe("Notifications, 4 unread");
    click(bell());
    expect(bell().getAttribute("aria-label")).toBe("Notifications");
    click(bell());
    expect(unreadRows()).toBe(0);
    expect(rows()).toHaveLength(3);
    expect(panel()!.textContent).toContain("All read");
    expect(panel()!.textContent).toContain("4 items still open");
  });

  it("marks only the unread keys read, through the persisted record, and resolves nothing", () => {
    const spies = mount({}, ["memory:1"]);
    click(bell());
    click(button("Mark all read"));
    expect(spies.onSeen).toHaveBeenCalledTimes(1);
    expect(spies.onSeen).toHaveBeenCalledWith(["memory:2", "recap:1", EOD_KEY], false);
    expect(unreadRows()).toBe(0);
    expect(rows()).toHaveLength(3);
    expect(button("Mark all read").getAttribute("aria-disabled")).toBe("true");
    click(button("Mark all read"));
    expect(spies.onSeen).toHaveBeenCalledTimes(1);
    for (const action of [spies.onSelect, spies.onOpenMemory, spies.onOpenRecap]) expect(action).not.toHaveBeenCalled();
  });

  it("filters to unread and says so when nothing is", () => {
    mount({}, ["memory:1", "memory:2"]);
    click(bell());
    expect(rows()).toHaveLength(3);
    click(button("Unread"));
    expect(rows()).toHaveLength(2);
    click(button("Mark all read"));
    expect(rows()).toHaveLength(0);
    expect(panel()!.textContent).toContain("No unread notifications.");
  });

  it("offers no read controls where the shell keeps no read record", () => {
    mount({ onSeen: undefined, memoryKeys: undefined, recapKey: undefined, eodKeys: undefined, readKeys: undefined });
    click(bell());
    expect(button("Mark all read")).toBeUndefined();
  });

  it("opens the exact day from an EOD row", () => {
    const spies = mount();
    click(bell());
    click(button("EOD needs changes"));
    expect(spies.onSeen).toHaveBeenCalledWith([EOD_KEY], true);
    expect(spies.onSelect).toHaveBeenCalledWith(day);
  });
});

describe("panel focus and dismissal", () => {
  it("keeps focus where the reader put it while the shell refreshes behind it", () => {
    const { rerender } = mount();
    bell().focus();
    click(bell());
    expect(document.activeElement).toBe(rows()[0]);
    button("Unread").focus();
    rerender();
    expect(document.activeElement).toBe(button("Unread"));
  });

  it("closes on Escape and returns focus, unless a layer above took the key", () => {
    const { onClose } = mount();
    bell().focus();
    click(bell());
    const taken = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    taken.preventDefault();
    act(() => { document.dispatchEvent(taken); });
    expect(onClose).not.toHaveBeenCalled();
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(bell());
  });

  it("keeps the keyboard in the panel when the pressed control gives way to its result", () => {
    const empty = { memoryCandidates: 0, recap: null, days: [], memoryKeys: [], recapKey: null, eodKeys: [] };
    const failed: Partial<Props> = { ...empty, error: "Could not load notifications." };
    const { rerender } = mount(failed);
    click(bell());
    button("Try again").focus();
    failed.error = null;
    rerender();
    expect(panel()!.textContent).toContain("caught up");
    expect(document.activeElement).toBe(panel());
    act(() => { panel()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true })); });
    expect(panel()!.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(panel());
  });

  it("closes on a press outside", () => {
    mount();
    click(bell());
    act(() => { document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); });
    expect(panel()).toBeNull();
  });
});

describe("administrator concerns", () => {
  const concerns = adminPreviewConcernSummary("dense");
  const feed = () => ({ overview: adminPreviewOverview("dense"), loading: false, error: null, onRetry: vi.fn(), onNavigate: vi.fn(), concerns, onAcknowledgeConcerns: vi.fn() }) satisfies AdminNotificationFeed;

  it("dismisses through the latest concern shown and opens nothing", () => {
    const admin = feed();
    const spies = mount({ admin, defaultTab: "admin", placement: "rail" });
    click(bell());
    click(button("Dismiss"));
    expect(admin.onAcknowledgeConcerns).toHaveBeenCalledWith(concerns.latestPendingAt);
    expect(admin.onNavigate).not.toHaveBeenCalled();
    expect(spies.onSeen).not.toHaveBeenCalled();
  });

  it("opens the concerns view, and sends each decision to its own place", () => {
    const admin = feed();
    mount({ admin, defaultTab: "admin", placement: "rail" });
    click(bell());
    click(button("View concerns"));
    expect(admin.onNavigate).toHaveBeenCalledWith("people", expect.objectContaining({ peopleView: "concerns" }));
    click(button("EOD reports are waiting for review"));
    expect(admin.onNavigate.mock.lastCall?.[0]).toBe("review");
  });

  it("keeps the two audiences' counts apart", () => {
    mount({ admin: feed(), defaultTab: "admin", placement: "rail" });
    click(bell());
    const count = (tab: string) => document.querySelector(`[data-tab="${tab}"] .notifications-tab-count`)?.textContent;
    expect(count("employee")).toBe("4");
    expect(count("admin")).toBe("11");
    click(document.querySelector('[data-tab="employee"]')!);
    expect(bell().getAttribute("aria-label")).toBe("Notifications, 4 unread");
  });
});
