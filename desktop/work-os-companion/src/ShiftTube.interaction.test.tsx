// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createJuiceSlosh, juicePath, TUBE } from "./juiceSlosh";
import { ShiftTube } from "./ShiftTube";

let root: ReturnType<typeof createRoot>;
let host: HTMLElement;
let still = false;
const show = (progress: number | null, slosh = createJuiceSlosh(), label = "3h 20m elapsed") => {
  act(() => root.render(<ShiftTube label={label} progress={progress} slosh={slosh} />));
  return slosh;
};
const front = () => host.querySelector(".avatar-day-time-juice-front")?.getAttribute("d");
/** One quick pull to the right, the way native move events arrive. */
const pull = (slosh: ReturnType<typeof createJuiceSlosh>) => {
  for (const x of [0, 12, 30, 52]) { slosh.carry({ x, y: 0 }); vi.advanceTimersByTime(16); }
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout", "clearTimeout"] });
  still = false;
  vi.stubGlobal("matchMedia", () => ({ matches: still }));
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it("fills from nothing to the whole tube and never spills outside it", () => {
  expect(juicePath(0, 0)).toBe("");
  expect(juicePath(-5, 9)).toBe("");
  expect(juicePath(100, 9)).toBe(`M0 0H${TUBE.width}V${TUBE.height}H0Z`);
  expect(juicePath(130, 0)).toBe(juicePath(100, 0));
  expect(juicePath(1, -400)).not.toContain("-");
});

it("rests at the level, swings when carried, and settles exactly where it was", () => {
  const slosh = show(50);
  const rest = juicePath(50, 0);
  expect(front()).toBe(rest);
  pull(slosh);
  expect(front()).not.toBe(rest);
  vi.advanceTimersByTime(2_500);
  expect(front()).toBe(rest);
  expect(vi.getTimerCount()).toBe(0);
});

it("does not mistake the jump between two separate drags for a swing", () => {
  const slosh = show(50);
  slosh.carry({ x: 0, y: 0 });
  vi.advanceTimersByTime(1_000);
  slosh.carry({ x: 900, y: 400 });
  expect(vi.getTimerCount()).toBe(0);
});

it("stays still under reduced motion", () => {
  still = true;
  const slosh = show(50);
  pull(slosh);
  expect(front()).toBe(juicePath(50, 0));
  expect(vi.getTimerCount()).toBe(0);
});

it("stops at once when reduced motion is turned on mid-swing", () => {
  const slosh = show(50);
  pull(slosh);
  still = true;
  vi.advanceTimersByTime(20);
  expect(front()).toBe(juicePath(50, 0));
  expect(vi.getTimerCount()).toBe(0);
});

it("shows only the time when the day has no fixed end", () => {
  const slosh = show(null);
  expect(front()).toBeUndefined();
  expect(host.textContent).toBe("3h 20m elapsed");
  expect(host.querySelector(".avatar-day-time")!.hasAttribute("data-progress")).toBe(false);
  pull(slosh);
  expect(vi.getTimerCount()).toBe(0);
});

it("stops drawing when he leaves the screen mid-swing", () => {
  const slosh = show(50);
  pull(slosh);
  act(() => root.render(null));
  expect(vi.getTimerCount()).toBe(0);
});
