import { describe, expect, it } from "vitest";
import { brushDrift, createDrift, crossing, DRIFT_FILL_SECONDS, DRIFT_MAX, DRIFT_STEP, driftSeed, growDrift, landOnDrift, resizeDrift } from "./snowDrift";

const seed = driftSeed("day|.up-next|0");
const total = (values: Float32Array) => values.reduce((sum, value) => sum + value, 0);

describe("snow drift", () => {
  it("starts as a dusting and builds up over time without passing its limit", () => {
    const drift = createDrift(600, seed);
    const first = total(drift.height);
    expect(first).toBeGreaterThan(0);
    growDrift(drift, DRIFT_FILL_SECONDS / 4);
    const later = total(drift.height);
    expect(later).toBeGreaterThan(first);
    growDrift(drift, DRIFT_FILL_SECONDS * 5);
    expect(Math.max(...drift.height)).toBeLessThanOrEqual(DRIFT_MAX);
    expect(total(drift.height)).toBeCloseTo(total(drift.full), 3);
    expect(growDrift(drift, 60)).toBe(false);
  });

  it("tapers to nothing at both ends", () => {
    const drift = createDrift(600, seed);
    growDrift(drift, DRIFT_FILL_SECONDS);
    expect(drift.height[0]).toBe(0);
    expect(drift.height[drift.height.length - 1]).toBeLessThan(1);
  });

  it("clears only where the pointer passed, then fills in again", () => {
    const drift = createDrift(600, seed);
    growDrift(drift, DRIFT_FILL_SECONDS);
    const before = Float32Array.from(drift.height);
    expect(brushDrift(drift, 340, 300)).toBeGreaterThan(0);
    expect(drift.height[Math.round(320 / DRIFT_STEP)]).toBe(0);
    expect(drift.height[Math.round(200 / DRIFT_STEP)]).toBe(before[Math.round(200 / DRIFT_STEP)]);
    expect(drift.height[Math.round(440 / DRIFT_STEP)]).toBe(before[Math.round(440 / DRIFT_STEP)]);
    growDrift(drift, DRIFT_FILL_SECONDS);
    expect(total(drift.height)).toBeCloseTo(total(before), 3);
  });

  it("ignores a pointer outside the panel", () => {
    const drift = createDrift(300, seed);
    expect(brushDrift(drift, -200, -100)).toBe(0);
    expect(brushDrift(drift, 900, 1000)).toBe(0);
  });

  it("limits a steep swipe to where it crosses the snow", () => {
    expect(crossing({ x: 0, y: 0 }, { x: 400, y: 400 }, 190, 210)).toEqual([190, 210]);
    expect(crossing({ x: 400, y: 400 }, { x: 0, y: 0 }, 190, 210)).toEqual([210, 190]);
    expect(crossing({ x: 10, y: 200 }, { x: 300, y: 200 }, 190, 210)).toEqual([10, 300]);
    expect(crossing({ x: 0, y: 0 }, { x: 400, y: 100 }, 190, 210)).toBeNull();
  });

  it("lets a landing flake add a little, never past the outline", () => {
    const drift = createDrift(300, seed);
    const before = total(drift.height);
    landOnDrift(drift, 150, 2);
    expect(total(drift.height)).toBeGreaterThan(before);
    for (let count = 0; count < 500; count += 1) landOnDrift(drift, 150, 2.8);
    drift.height.forEach((value, index) => expect(value).toBeLessThanOrEqual(drift.full[index]));
    expect(() => { landOnDrift(drift, -40, 2); landOnDrift(drift, 4000, 2); }).not.toThrow();
  });

  it("keeps its depth when the panel changes width", () => {
    const drift = createDrift(600, seed);
    growDrift(drift, DRIFT_FILL_SECONDS);
    const narrow = resizeDrift(drift, 320, seed);
    expect(narrow.width).toBe(320);
    expect(total(narrow.height)).toBeCloseTo(total(narrow.full), 1);
    expect(resizeDrift(narrow, 320.4, seed)).toBe(narrow);
    narrow.height.forEach((value) => expect(Number.isFinite(value)).toBe(true));
  });
});
