import { describe, expect, it } from "vitest";
import { startVisibleTicker } from "./visibleTicker";

function harness(hidden: boolean) {
  const state = { hidden, ticks: 0, timers: new Map<number, () => void>(), next: 1, listener: null as null | (() => void) };
  const stop = startVisibleTicker({
    intervalMs: 30_000,
    isHidden: () => state.hidden,
    onTick: () => { state.ticks += 1; },
    setInterval: (fn) => { const id = state.next++; state.timers.set(id, fn); return id; },
    clearInterval: (id) => { state.timers.delete(id); },
    onVisibilityChange: (fn) => { state.listener = fn; return () => { state.listener = null; }; },
  });
  return { state, stop };
}

describe("startVisibleTicker", () => {
  it("schedules while visible without an extra first tick", () => {
    const { state } = harness(false);
    expect(state.ticks).toBe(0);
    expect(state.timers.size).toBe(1);
  });

  it("does not schedule while hidden", () => {
    const { state } = harness(true);
    expect(state.ticks).toBe(0);
    expect(state.timers.size).toBe(0);
  });

  it("pauses on hide and refreshes at once on show", () => {
    const { state } = harness(false);
    state.hidden = true; state.listener!();
    expect(state.timers.size).toBe(0);
    state.hidden = false; state.listener!();
    expect(state.ticks).toBe(1);
    expect(state.timers.size).toBe(1);
  });

  it("never stacks intervals on repeated show events", () => {
    const { state } = harness(false);
    state.listener!(); state.listener!();
    expect(state.timers.size).toBe(1);
  });

  it("ticks on each interval", () => {
    const { state } = harness(false);
    [...state.timers.values()][0]();
    [...state.timers.values()][0]();
    expect(state.ticks).toBe(2);
  });

  it("cleans up its timer and listener", () => {
    const { state, stop } = harness(false);
    stop();
    expect(state.timers.size).toBe(0);
    expect(state.listener).toBeNull();
  });
});
