// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useWelcome } from "./useWelcome";

vi.mock("./RedesignWelcome", () => ({ default: () => null }));

type Input = Parameters<typeof useWelcome>[0];
let welcome: ReturnType<typeof useWelcome>, root: Root;
const record = vi.fn();
// Someone who set up after the redesign, so no welcome is theirs.
const base: Input = { surface: "workspace", home: true, available: true, accountId: "a", account: { guides: {}, autoOpen: false } as Input["account"], submittedAt: "2099-01-01T00:00:00Z", record, canSetUp: false };
const Probe = (props: Partial<Input>) => { welcome = useWelcome({ ...base, ...props }); return null; };
const show = (props: Partial<Input> = {}) => act(async () => { root.render(<Probe {...props} />); await vi.dynamicImportSettled(); });
beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); localStorage.clear(); record.mockClear(); root = createRoot(document.createElement("div")); });
afterEach(async () => { await act(async () => root.unmount()); vi.unstubAllGlobals(); });

it("plays the debugger's welcome as often as asked and never records it", async () => {
  await show(); expect(welcome.playing).toBeNull(); const before = JSON.stringify({ ...localStorage });
  for (const take of [1, 2]) {
    await show({ staged: { which: "employee", take } }); expect([take, welcome.playing]).toEqual([take, "employee"]);
    await act(async () => { welcome.seen(); welcome.end(); }); expect(welcome.playing).toBeNull();
  }
  expect(record).not.toHaveBeenCalled(); expect(JSON.stringify({ ...localStorage })).toBe(before);
});

it("waits for the page it belongs to, and stops when the scenario is reset", async () => {
  const staged = { which: "admin" as const, take: 1 };
  await show({ staged }); expect(welcome.playing).toBeNull();
  await show({ staged, surface: "admin" }); expect(welcome.playing).toBe("admin");
  await show({ surface: "admin" }); expect(welcome.playing).toBeNull();
  expect(record).not.toHaveBeenCalled();
});
