import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLiftController, LIFT_LAND_MS, resolveMascotMoment, shiftEdge, type ShiftObservation } from "./mascotMoments";

const seen = (open: boolean, over: Partial<ShiftObservation> = {}): ShiftObservation => ({ scope: "org/person", ready: true, open, ...over });

describe("shift edges", () => {
  it("greets a shift that opens and waves off one that closes", () => {
    expect(shiftEdge(seen(false), seen(true))).toBe("greet");
    expect(shiftEdge(seen(true), seen(false))).toBe("farewell");
    expect(shiftEdge(seen(true), seen(true))).toBeNull();
  });
  it("never replays restored state, a reconnect, or another person's shift", () => {
    expect(shiftEdge(null, seen(true))).toBeNull();
    expect(shiftEdge(seen(false, { ready: false }), seen(true))).toBeNull();
    expect(shiftEdge(seen(true), seen(false, { ready: false }))).toBeNull();
    expect(shiftEdge(seen(false), seen(true, { scope: "org/other" }))).toBeNull();
    expect(shiftEdge(seen(false, { scope: "" }), seen(true, { scope: "" }))).toBeNull();
  });
});

describe("moment priority", () => {
  const rest = { lifted: false, pose: "focus", edge: null, recap: false } as const;
  it("plays nothing when nothing happened", () => expect(resolveMascotMoment(rest)).toBeNull());
  it("puts a pick-up above every state", () => {
    for (const pose of ["think", "alert", "celebrate", "recover", "sleep"] as const) {
      expect(resolveMascotMoment({ lifted: true, pose, edge: "greet", recap: true })).toBe("lift");
    }
  });
  it("waves for one beat before a waiting ask, because opening a shift usually raises one", () => {
    expect(resolveMascotMoment({ ...rest, pose: "alert", edge: "greet" })).toBe("greet");
    expect(resolveMascotMoment({ ...rest, pose: "alert", edge: "farewell" })).toBe("farewell");
    expect(resolveMascotMoment({ ...rest, pose: "alert", recap: true })).toBeNull();
  });
  it("lets real activity suppress a moment", () => {
    for (const pose of ["think", "celebrate", "recover"] as const) {
      expect(resolveMascotMoment({ lifted: false, pose, edge: "greet", recap: true })).toBeNull();
    }
  });
  it("greets before it offers a recap, and only offers one while he is awake", () => {
    expect(resolveMascotMoment({ ...rest, edge: "greet", recap: true })).toBe("greet");
    expect(resolveMascotMoment({ ...rest, recap: true })).toBe("recap");
    for (const pose of ["sleep", "rest"] as const) expect(resolveMascotMoment({ ...rest, pose, recap: true })).toBeNull();
    expect(resolveMascotMoment({ ...rest, pose: "sleep", edge: "farewell" })).toBe("farewell");
  });
});

describe("pick-up", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("needs the handle and then movement, and lands when movement stops", () => {
    const onChange = vi.fn();
    const lift = createLiftController(onChange);
    lift.arm();
    expect(onChange).not.toHaveBeenCalled();
    lift.moved();
    expect(onChange.mock.calls).toEqual([[true]]);
    vi.advanceTimersByTime(LIFT_LAND_MS - 1);
    lift.moved();
    vi.advanceTimersByTime(LIFT_LAND_MS - 1);
    expect(onChange.mock.calls).toEqual([[true]]);
    vi.advanceTimersByTime(1);
    expect(onChange.mock.calls).toEqual([[true], [false]]);
  });
  it("ignores a window the app moves itself, including the snap after a drag", () => {
    const onChange = vi.fn();
    const lift = createLiftController(onChange);
    lift.moved();
    expect(onChange).not.toHaveBeenCalled();
    lift.arm(); lift.moved();
    vi.advanceTimersByTime(LIFT_LAND_MS);
    onChange.mockClear();
    lift.moved();
    expect(onChange).not.toHaveBeenCalled();
  });
  it("forgets a press that never moved him", () => {
    const onChange = vi.fn();
    const lift = createLiftController(onChange);
    lift.arm();
    vi.advanceTimersByTime(3_000);
    lift.moved();
    expect(onChange).not.toHaveBeenCalled();
  });
  it("stops its timers when he is unmounted", () => {
    const onChange = vi.fn();
    const lift = createLiftController(onChange);
    lift.arm(); lift.moved(); lift.dispose();
    vi.runAllTimers();
    lift.arm(); lift.moved();
    expect(onChange.mock.calls).toEqual([[true]]);
  });
});
