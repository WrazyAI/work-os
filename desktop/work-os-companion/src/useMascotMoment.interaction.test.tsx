// @vitest-environment happy-dom
import { act, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EDGE_MOMENT_MS, LIFT_LAND_MS } from "./mascotMoments";
import type { MascotMoment } from "./mascotTypes";
import { useMascotLift, useMascotMoment } from "./useMascotMoment";

type Input = Omit<Parameters<typeof useMascotMoment>[0], "lifted">;
const closed: Input = { shift: { scope: "org/me/today", ready: true, open: false }, pose: "sleep", recap: false };
const open: Input = { shift: { ...closed.shift, open: true }, pose: "focus", recap: false };
let moment: MascotMoment | null;
let lift: ReturnType<typeof useMascotLift>;
let root: ReturnType<typeof createRoot>;
function Otto(input: Input) {
  lift = useMascotLift();
  moment = useMascotMoment({ ...input, lifted: lift.lifted });
  return null;
}
const show = (input: Input) => act(() => root.render(<StrictMode><Otto {...input} /></StrictMode>));
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  root = createRoot(document.createElement("div"));
});
afterEach(() => { act(() => root.unmount()); vi.useRealTimers(); vi.unstubAllGlobals(); });

it("greets once when the shift opens and waves once when it closes", () => {
  show(closed);
  expect(moment).toBeNull();
  show(open);
  expect(moment).toBe("greet");
  act(() => vi.advanceTimersByTime(EDGE_MOMENT_MS));
  expect(moment).toBeNull();
  show(closed);
  expect(moment).toBe("farewell");
});

it("stays quiet for a shift that was already open, and after a reconnect", () => {
  show({ ...open, shift: { ...open.shift, ready: false, open: false } });
  show(open);
  expect(moment).toBeNull();
  show({ ...open, shift: { ...open.shift, ready: false, open: false } });
  show(open);
  expect(moment).toBeNull();
});

it("drops a greeting that real work interrupted instead of queueing it", () => {
  show(closed);
  show({ ...open, pose: "alert" });
  expect(moment).toBeNull();
  act(() => vi.advanceTimersByTime(EDGE_MOMENT_MS));
  show(open);
  expect(moment).toBeNull();
});

it("can be picked up under Strict Mode and lands on its own", () => {
  show(open);
  act(() => { lift.armLift(); lift.windowMoved(); });
  expect(moment).toBe("lift");
  act(() => vi.advanceTimersByTime(LIFT_LAND_MS));
  expect(moment).toBeNull();
});
