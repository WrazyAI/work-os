// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { shiftCalendarMonth } from "./PaperCalendar";
import { PaperDatePicker } from "./PaperDatePicker";

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const originalMatchMedia = window.matchMedia;
const originalRaf = globalThis.requestAnimationFrame;
const originalCancelRaf = globalThis.cancelAnimationFrame;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { callback(16); return 1; });
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes("prefers-reduced-motion"),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.querySelectorAll(".paper-datepicker").forEach((node) => node.remove());
  window.matchMedia = originalMatchMedia;
  vi.stubGlobal("requestAnimationFrame", originalRaf);
  vi.stubGlobal("cancelAnimationFrame", originalCancelRaf);
  vi.unstubAllGlobals();
});

function change(name: string, props: Partial<Parameters<typeof PaperDatePicker>[0]> = {}) {
  const onChange = vi.fn();
  act(() => root.render(<PaperDatePicker value="2026-08-21" onChange={onChange} label={name} max="2026-08-21" today="2026-08-21" clearable {...props} />));
  return onChange;
}

describe("PaperDatePicker", () => {
  it("opens on the selected day and bounds unavailable future dates", () => {
    change("Workspace date");
    const trigger = host.querySelector<HTMLButtonElement>("button.paper-date-trigger")!;
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    act(() => trigger.click());
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const dialog = document.querySelector<HTMLElement>(".paper-datepicker")!;
    expect(dialog.getAttribute("role")).toBe("dialog");
    expect(dialog.getAttribute("aria-label")).toBe("Workspace date calendar");
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-08-21");
    const selected = dialog.querySelector<HTMLButtonElement>('[data-date="2026-08-21"]')!;
    expect(selected.getAttribute("aria-pressed")).toBe("true");
    expect(selected.getAttribute("aria-current")).toBe("date");
    const future = dialog.querySelector<HTMLButtonElement>('[data-date="2026-08-22"]')!;
    expect(future.disabled).toBe(true);
    expect(future.getAttribute("aria-label")).toContain("unavailable");
    expect(dialog.querySelector('button[aria-label="Next month"]')!.getAttribute("aria-disabled")).toBe("true");
  });

  it("moves through days and months from the keyboard before selecting", () => {
    const onChange = change("From", { max: "2026-12-31" });
    act(() => host.querySelector<HTMLButtonElement>("button.paper-date-trigger")!.click());
    const selected = document.activeElement as HTMLButtonElement;
    act(() => { selected.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })); });
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-08-20");
    act(() => { (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true })); });
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-08-13");
    act(() => { (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent("keydown", { key: "PageDown", bubbles: true })); });
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-09-13");
    const month = document.querySelector<HTMLSelectElement>('select[aria-label="Month"]')!;
    expect(month.value).toBe("8");
    act(() => { (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    // Buttons with keyboard Enter activate on keyup in a real browser; click delegates the same selection.
    act(() => { (document.activeElement as HTMLButtonElement).click(); });
    expect(onChange).toHaveBeenCalledWith("2026-09-13");
    expect(document.querySelector(".paper-datepicker")).toBeNull();
    expect(document.activeElement).toBe(host.querySelector("button.paper-date-trigger"));
  });

  it("declines disabled dates and selects an available one", () => {
    const onChange = change("Workspace date");
    act(() => host.querySelector<HTMLButtonElement>("button.paper-date-trigger")!.click());
    const future = document.querySelector<HTMLButtonElement>('[data-date="2026-08-22"]')!;
    act(() => future.click());
    expect(onChange).not.toHaveBeenCalled();
    const available = document.querySelector<HTMLButtonElement>('[data-date="2026-08-20"]')!;
    act(() => available.click());
    expect(onChange).toHaveBeenCalledWith("2026-08-20");
    expect(document.querySelector(".paper-datepicker")).toBeNull();
  });

  it("clears a chosen date from the calendar footer and closes on Escape", () => {
    const onChange = change("Due date");
    act(() => host.querySelector<HTMLButtonElement>("button.paper-date-trigger")!.click());
    act(() => document.querySelector<HTMLButtonElement>(".paper-datepicker-foot [data-kind=quiet]")!.click());
    expect(onChange).toHaveBeenCalledWith("");
    expect(document.querySelector(".paper-datepicker")).toBeNull();

    act(() => host.querySelector<HTMLButtonElement>("button.paper-date-trigger")!.click());
    act(() => { (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(document.querySelector(".paper-datepicker")).toBeNull();
    expect(document.activeElement).toBe(host.querySelector("button.paper-date-trigger"));
  });

  it("closes on Escape even when Escape arrives before the focus frame lands", () => {
    change("From");
    act(() => host.querySelector<HTMLButtonElement>("button.paper-date-trigger")!.click());
    act(() => { host.querySelector<HTMLButtonElement>("button.paper-date-trigger")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(document.querySelector(".paper-datepicker")).toBeNull();
  });

  it("closes on an outside press without stealing focus and reopens on Today", () => {
    const onChange = change("To", { value: "", min: "2026-08-01", max: undefined, clearable: false });
    act(() => host.querySelector<HTMLButtonElement>("button.paper-date-trigger")!.click());
    // Any time opens on the workday's month with the current day focused.
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-08-21");
    act(() => { document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
    expect(document.querySelector(".paper-datepicker")).toBeNull();
    act(() => host.querySelector<HTMLButtonElement>("button.paper-date-trigger")!.click());
    act(() => document.querySelector<HTMLButtonElement>(".paper-datepicker-today")!.click());
    expect(onChange).toHaveBeenCalledWith("2026-08-21");
  });

  it("stops at the first and last allowed day when paging", () => {
    change("Period end", { value: "2026-07-30", min: "2026-06-05", max: "2026-08-21" });
    act(() => host.querySelector<HTMLButtonElement>("button.paper-date-trigger")!.click());
    const page = (key: string) => act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); });
    page("PageDown");
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-08-21");
    page("PageUp"); page("PageUp"); page("PageUp");
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-06-05");
  });

  it("keeps the month button's focus at the last month, and one tab stop", () => {
    change("Report date", { value: "2026-07-14" });
    act(() => host.querySelector<HTMLButtonElement>("button.paper-date-trigger")!.click());
    const next = document.querySelector<HTMLButtonElement>('button[aria-label="Next month"]')!;
    act(() => { next.focus(); next.click(); });
    expect(document.querySelector<HTMLSelectElement>('select[aria-label="Month"]')!.value).toBe("7");
    act(() => next.click());
    expect(document.activeElement).toBe(next);
    expect(document.querySelectorAll('.paper-datepicker-day[tabindex="0"]:not(:disabled)')).toHaveLength(1);
  });

  it("closes when focus leaves it and leaves the focus where it went", () => {
    const after = document.body.appendChild(document.createElement("button"));
    change("Due date");
    act(() => host.querySelector<HTMLButtonElement>("button.paper-date-trigger")!.click());
    act(() => after.focus());
    expect(document.querySelector(".paper-datepicker")).toBeNull();
    expect(document.activeElement).toBe(after);
    after.remove();
  });
});

it("moves between months of different lengths", () => {
  expect(shiftCalendarMonth("2028-01-31", 1)).toBe("2028-02-29");
  expect(shiftCalendarMonth("2028-02-29", -12)).toBe("2027-02-28");
  expect(shiftCalendarMonth("2027-01-01", -1)).toBe("2026-12-01");
});
