// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PaperRangeCalendar } from "./PaperCalendar";
import { PaperRangePicker } from "./PaperDatePicker";

// The fixtures are from 2026, and a date leaves out only the current year.
vi.setSystemTime("2026-12-23T12:00:00Z");

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => { run(16); return 1; });
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  window.matchMedia = vi.fn((query: string) => ({ matches: query.includes("reduced-motion") })) as unknown as typeof window.matchMedia;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

const PRESETS = [{ label: "Today", from: "2026-12-24", to: "2026-12-24" }, { label: "7 days", from: "2026-12-18", to: "2026-12-24" }];
const show = (props: Partial<Parameters<typeof PaperRangePicker>[0]> = {}) => {
  const onChange = vi.fn();
  act(() => root.render(<PaperRangePicker from="2026-12-18" to="2026-12-24" today="2026-12-24" max="2026-12-24" label="Dates" presets={PRESETS} onChange={onChange} {...props}>Dates</PaperRangePicker>));
  act(() => host.querySelector("button")!.click());
  return onChange;
};
const panel = () => document.querySelector<HTMLElement>(".paper-datepicker");
const day = (iso: string) => panel()!.querySelector<HTMLButtonElement>(`[data-date="${iso}"]`)!;
const press = (node: HTMLElement) => act(() => { node.focus(); node.click(); });
const named = (words: string) => [...panel()!.querySelectorAll("button")].find((node) => node.textContent === words)!;
const inSpan = () => [...panel()!.querySelectorAll<HTMLElement>("[data-in-span]")].map((node) => node.dataset.date);

it("shades the span, and applies a new one only on the second day", () => {
  const onChange = show();
  expect(inSpan()).toHaveLength(7);
  press(day("2026-12-10"));
  expect(onChange).not.toHaveBeenCalled();
  expect(panel()!.querySelector('[role="status"]')!.textContent).toBe("Dec 10 – choose the last day");
  press(day("2026-12-14"));
  expect(onChange).toHaveBeenCalledExactlyOnceWith({ from: "2026-12-10", to: "2026-12-14" });
  expect(panel()).toBeNull();
  expect(document.activeElement).toBe(host.querySelector("button"));
});

it("takes the two days in either order, and one day twice", () => {
  const onChange = show();
  press(day("2026-12-14"));
  press(day("2026-12-10"));
  expect(onChange).toHaveBeenLastCalledWith({ from: "2026-12-10", to: "2026-12-14" });
  act(() => host.querySelector("button")!.click());
  press(day("2026-12-09"));
  press(day("2026-12-09"));
  expect(onChange).toHaveBeenLastCalledWith({ from: "2026-12-09", to: "2026-12-09" });
});

it("previews the span on the way to the second day, by pointer and by keyboard", () => {
  show();
  press(day("2026-12-10"));
  act(() => { day("2026-12-12").dispatchEvent(new MouseEvent("mouseover", { bubbles: true })); });
  expect(inSpan()).toEqual(["2026-12-10", "2026-12-11", "2026-12-12"]);
  act(() => { day("2026-12-10").focus(); day("2026-12-10").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })); });
  expect(inSpan()).toEqual(["2026-12-09", "2026-12-10"]);
});

it("drops a half-chosen span on Escape", () => {
  const onChange = show();
  press(day("2026-12-10"));
  act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  expect(panel()).toBeNull();
  expect(onChange).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(host.querySelector("button"));
});

it("puts quick ranges first, marks the one in use, and applies one at once", () => {
  const onChange = show();
  const quick = panel()!.querySelector('[aria-label="Quick ranges"]')!;
  expect(quick.compareDocumentPosition(panel()!.querySelector(".paper-datepicker-grid")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(quick.querySelector('[aria-pressed="true"]')!.textContent).toBe("7 days");
  press(named("Today"));
  expect(onChange).toHaveBeenCalledWith({ from: "2026-12-24", to: "2026-12-24" });
  expect(panel()).toBeNull();
});

it("can leave one side open, or clear both, where a filter allows it", () => {
  const onChange = show({ openEnded: true, clearLabel: "Any time" });
  press(day("2026-12-10"));
  press(named("Dec 10 and later"));
  expect(onChange).toHaveBeenLastCalledWith({ from: "2026-12-10", to: "" });
  act(() => host.querySelector("button")!.click());
  press(day("2026-12-10"));
  press(named("Dec 10 and earlier"));
  expect(onChange).toHaveBeenLastCalledWith({ from: "", to: "2026-12-10" });
  act(() => host.querySelector("button")!.click());
  press(named("Any time"));
  expect(onChange).toHaveBeenLastCalledWith({ from: "", to: "" });
});

it("tells a form that the old span no longer stands once a new first day is chosen", () => {
  const onChange = vi.fn();
  const onStart = vi.fn();
  act(() => root.render(<PaperRangeCalendar from="2026-12-01" to="2026-12-15" today="2026-12-24" max="2026-12-24" label="Audit dates" onStart={onStart} onChange={onChange} />));
  const at = (iso: string) => host.querySelector<HTMLButtonElement>(`[data-date="${iso}"]`)!;
  act(() => at("2026-12-03").click());
  expect(onStart).toHaveBeenCalledWith("2026-12-03");
  expect(onChange).not.toHaveBeenCalled();
  act(() => at("2026-12-05").click());
  expect(onChange).toHaveBeenCalledWith({ from: "2026-12-03", to: "2026-12-05" });
});
