// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { act, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MascotMark } from "../chat/MascotMark";
import { MascotPet } from "../MascotPet";
import { chooseSnow, SNOW_CHOICE_KEY } from "./season";
import { forgetSnow } from "./snowEngine";
import { SnowToggle, WinterSnow } from "./WinterSnow";

let host: HTMLElement;
let root: ReturnType<typeof createRoot>;
let still = false;

const Page = ({ view = "day" }: { view?: string }) => <div className="stage">
  <WinterSnow view={view} />
  <header className="page-header"><SnowToggle /></header>
  <section className="up-next">Up next</section>
  <ul><li className="task-row">Row</li></ul>
  <MascotPet isolated />
  <MascotMark />
</div>;
const show = (view?: string) => act(() => root.render(<StrictMode><Page view={view} /></StrictMode>));
const button = () => host.querySelector<HTMLButtonElement>(".snow-toggle");
const count = (selector: string) => host.querySelectorAll(selector).length;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 20, 12));
  vi.stubGlobal("matchMedia", () => ({ matches: still, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 100, 600, 180));
  localStorage.clear();
  chooseSnow(true);
  forgetSnow();
  still = false;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("shows nothing outside the season", () => {
  vi.setSystemTime(new Date(2027, 0, 8, 9));
  show();
  expect(count(".winter-snow, .winter-drift, .snow-toggle, .studio-winter")).toBe(0);
});

it("anchors the snow to the page, so it scrolls with the panels in the app window", () => {
  const style = document.head.appendChild(document.createElement("style"));
  style.textContent = readFileSync("src/winter/winter.css", "utf8");
  show();
  // The app window scrolls a box around the page, so the page itself must hold
  // the snow; a layer placed against anything further out stays behind.
  expect(getComputedStyle(host.querySelector(".stage")!).position).toBe("relative");
  style.remove();
  expect(host.querySelector(".stage > .winter-snow")).not.toBeNull();
  expect(host.querySelector(".stage > .winter-snow .winter-drift")).not.toBeNull();
});

it("settles on panels and never on rows", () => {
  show();
  expect(count(".winter-drift")).toBe(1);
  expect(count(".winter-sky")).toBe(1);
  expect(count(".task-row .winter-drift")).toBe(0);
  expect(host.querySelector(".winter-snow")?.getAttribute("aria-hidden")).toBe("true");
});

it("turns off and on from the header, remembers it, and leaves Otto dressed", () => {
  show();
  expect(button()?.getAttribute("aria-label")).toBe("Turn off snow");
  act(() => button()?.click());
  expect(count(".winter-snow, .winter-drift, .winter-sky")).toBe(0);
  expect(localStorage.getItem(SNOW_CHOICE_KEY)).toBe("off");
  expect(button()?.getAttribute("aria-label")).toBe("Turn on snow");
  expect(count(".studio-beanie")).toBe(2);
  act(() => button()?.click());
  expect(count(".winter-drift")).toBe(1);
});

it("keeps settled snow but nothing falling under reduced motion", () => {
  still = true;
  show();
  expect(count(".winter-drift")).toBe(1);
  expect(count(".winter-sky")).toBe(0);
});

/** Counts how often a drift is painted; the DOM here has no real canvas. */
function countPaints() {
  let paints = 0;
  const nothing = () => undefined;
  const context = new Proxy({}, { get: (_, name) => name === "clearRect" ? () => { paints += 1; } : String(name).endsWith("Gradient") ? () => ({ addColorStop: nothing }) : nothing, set: () => true });
  vi.stubGlobal("Path2D", class { moveTo() {} lineTo() {} quadraticCurveTo() {} closePath() {} });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
  return () => paints;
}

it("keeps building the drift under reduced motion, low on the page too", () => {
  still = true;
  const paints = countPaints();
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
  show();
  const first = paints();
  act(() => { vi.advanceTimersByTime(20_000); });
  expect(paints()).toBeGreaterThan(first + 5);
});

it("paints nothing while unfocused, then catches up on return", () => {
  still = true;
  const paints = countPaints();
  const focus = vi.spyOn(document, "hasFocus").mockReturnValue(false);
  show();
  const first = paints();
  act(() => { vi.advanceTimersByTime(30 * 60_000); });
  expect(paints()).toBe(first);
  focus.mockReturnValue(true);
  act(() => { window.dispatchEvent(new Event("focus")); });
  expect(paints()).toBe(first + 1);
});

it("obeys the button even when the choice cannot be saved", () => {
  show();
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
  act(() => button()?.click());
  expect(count(".winter-snow")).toBe(0);
  expect(button()?.getAttribute("aria-label")).toBe("Turn on snow");
});

it("starts and ends at midnight while the app stays open", () => {
  vi.setSystemTime(new Date(2026, 11, 14, 23, 59));
  show();
  expect(button()).toBeNull();
  act(() => { vi.advanceTimersByTime(2 * 60_000); });
  expect(button()).not.toBeNull();
  vi.setSystemTime(new Date(2027, 0, 8, 0, 1));
  act(() => { window.dispatchEvent(new Event("focus")); });
  expect(count(".winter-snow, .winter-drift, .snow-toggle, .studio-winter")).toBe(0);
});

it("cleans up when the page changes or closes", () => {
  show("day");
  show("tasks");
  expect(count(".winter-drift")).toBe(1);
  expect(count(".winter-sky")).toBe(1);
  const removed = vi.spyOn(window, "removeEventListener");
  act(() => root.render(<div className="stage" />));
  expect(count(".winter-drift, .winter-sky")).toBe(0);
  expect(removed.mock.calls.map(([name]) => name)).toEqual(expect.arrayContaining(["pointermove", "resize", "keydown", "wheel", "focus"]));
});
