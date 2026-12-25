// @vitest-environment happy-dom
import { act, Suspense } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SCENE_LIMIT_MS, useWelcome } from "./useWelcome";
import { RedesignWelcome, loadWelcome } from "./welcomeCode";

vi.mock("./RedesignWelcome", () => ({ default: () => "the welcome" }));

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

describe("the loading screen before a welcome", () => {
  const staged = { which: "employee" as const, take: 1 };
  afterEach(() => vi.useRealTimers());

  it("stays until the old page is drawn, so the new one never shows first", async () => {
    await show({ staged }); expect([welcome.playing, welcome.holding]).toEqual(["employee", true]);
    await act(async () => welcome.drawn()); expect([welcome.playing, welcome.holding]).toEqual(["employee", false]);
  });

  it("lifts anyway when the old page can't be drawn in time, and the welcome carries on", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await show({ staged }); expect(welcome.holding).toBe(true);
    await act(async () => { vi.advanceTimersByTime(SCENE_LIMIT_MS); }); expect([welcome.playing, welcome.holding]).toEqual(["employee", false]);
  });

  it("lifts when the welcome ends without drawing anything", async () => {
    await show({ staged }); await act(async () => welcome.end()); expect([welcome.playing, welcome.holding]).toEqual([null, false]);
  });

  it("draws the welcome in the same frame once its code is here", async () => {
    await loadWelcome();
    const page = document.createElement("div"), at = createRoot(page);
    act(() => at.render(<Suspense fallback="nothing yet"><RedesignWelcome which="admin" page={{ current: null }} employee={null} onDrawn={() => {}} onSeen={() => {}} onEnd={() => {}} /></Suspense>));
    expect(page.textContent).toBe("the welcome");
    act(() => at.unmount());
  });
});
