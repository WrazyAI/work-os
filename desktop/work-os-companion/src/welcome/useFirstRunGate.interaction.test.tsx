// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { BootSurface } from "../bootSurface";
import { useFirstRunGate } from "./useFirstRunGate";

let gate: ReturnType<typeof useFirstRunGate>, root: Root;
const Probe = (props: { surface: BootSurface; available: boolean; take?: number }) => { gate = useFirstRunGate(props); return null; };
const show = (surface: BootSurface, available = true, take = 0) => act(async () => { root.render(<Probe surface={surface} available={available} take={take} />); });
beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); localStorage.clear(); root = createRoot(document.createElement("div")); });
afterEach(async () => { await act(async () => root.unmount()); vi.unstubAllGlobals(); });

it("stays one scene from signing in, through loading, to the workspace, until it ends itself", async () => {
  await show("vault_loading"); expect(gate.up).toBe(false);
  for (const surface of ["connect", "data_loading", "onboarding", "data_loading", "workspace"] as const) { await show(surface); expect([surface, gate.up]).toEqual([surface, true]); }
  await act(async () => gate.end());
  expect(gate.up).toBe(false);
  await show("connect"); expect(gate).toMatchObject({ up: true, known: true });
});

it("never appears over a finished setup, or in the administration preview", async () => {
  await show("data_loading"); await show("workspace"); expect(gate.up).toBe(false);
  await show("onboarding", false); expect(gate.up).toBe(false);
});

it("gives way when the saved session can't be opened", async () => {
  await show("connect"); await show("vault_failed"); expect(gate.up).toBe(false);
});

it("starts over for each take of a scenario, and leaves no trace of it", async () => {
  await show("connect", true, 1); await show("workspace", true, 1); expect(gate.up).toBe(true);
  // Something else was loaded while it was still up.
  await show("workspace", true, 2); expect(gate.up).toBe(false);
  await show("connect", true, 3); expect(gate).toMatchObject({ up: true, known: false });
  expect(localStorage.length).toBe(0);
});
