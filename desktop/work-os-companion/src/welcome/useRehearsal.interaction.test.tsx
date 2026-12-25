// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEBUG_PRESETS, DEFAULT_DEBUG_SCENARIO } from "../scenarios";
import type { DebugScenario } from "../types";
import { useRehearsal, type Rehearsal } from "./useRehearsal";

let now: Rehearsal, root: Root;
const network = vi.fn(), browser = vi.fn();
const Probe = ({ scenario }: { scenario: DebugScenario }) => { now = useRehearsal(scenario, null); return null; };
const play = (id: string, more: Partial<DebugScenario> = {}) => act(async () => {
  const preset = DEBUG_PRESETS.find((entry) => entry.id === id)!;
  root.render(<Probe scenario={{ ...DEFAULT_DEBUG_SCENARIO, ...preset.scenario, ...more }} />);
});
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
/** What a call came to, once the time it takes has gone by. */
const result = async (run: () => Promise<unknown>) => { let out: unknown; await act(async () => { const call = run().then((value) => { out = value; }, (error) => { out = error; }); await vi.advanceTimersByTimeAsync(7000); await call; }); return out; };
const signIn = async () => { await act(async () => now.connect()); await pass(4000); };

beforeEach(() => {
  vi.useFakeTimers(); vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); vi.stubGlobal("fetch", network); vi.stubGlobal("open", browser); localStorage.clear();
  root = createRoot(document.createElement("div"));
});
afterEach(async () => {
  await act(async () => root.unmount());
  // Whatever a scenario did, none of it was real.
  expect(network).not.toHaveBeenCalled(); expect(browser).not.toHaveBeenCalled(); expect(localStorage.length).toBe(0);
  vi.unstubAllGlobals(); vi.useRealTimers();
});

describe("signing in", () => {
  it("opens, waits for approval, and arrives", async () => {
    await play("first_launch"); expect(now).toMatchObject({ take: 1, scenario: { authState: "unauthenticated" } });
    await act(async () => now.connect()); expect(now.auth).toMatchObject({ opening: true, awaiting: false });
    await pass(700); expect(now.auth).toMatchObject({ opening: false, awaiting: true });
    await pass(3000); expect(now.scenario.authState).toBe("real");
  });

  it.each(["browser", "expired", "mismatch", "server", "offline"] as const)("fails once with %s, then works", async (which) => {
    await play(`signin_${which}`);
    await signIn(); expect(now).toMatchObject({ auth: { failure: which, opening: false, awaiting: false }, scenario: { authState: "unauthenticated" } });
    await signIn(); expect(now).toMatchObject({ auth: { failure: null }, scenario: { authState: "real" } });
  });

  it("waits for as long as nobody answers, until the browser is opened again", async () => {
    await play("signin_no_answer"); await signIn(); await pass(60_000); expect(now.auth.awaiting).toBe(true);
    await act(async () => now.reopen()); await pass(4000); expect(now.scenario.authState).toBe("real");
  });

  it("lets go of an approval after stopping or starting over", async () => {
    await play("first_launch"); await act(async () => now.connect()); await pass(700);
    await act(async () => now.stop()); await pass(5000); expect(now.scenario.authState).toBe("unauthenticated");
    await act(async () => now.connect()); await pass(700); await play("first_launch", { run: 9 }); await pass(5000);
    expect(now).toMatchObject({ auth: { awaiting: false }, scenario: { authState: "unauthenticated" } });
  });
});

describe("setting up", () => {
  it("keeps answers and finishes, and forgets them when it starts over", async () => {
    await play("setup_resumed");
    await result(() => now.saveDraft({ preferredName: "Sam", step: "safe" }));
    expect(now.data).toMatchObject({ profile: { displayName: "Sam" }, draft: { step: "safe" }, onboardingRequired: true });
    await result(() => now.submit({ preferredName: "Sam" }));
    expect(now).toMatchObject({ data: { onboardingRequired: false, profile: { displayName: "Sam" } }, scenario: { onboardingState: "complete", missingDetails: [] } });
    const { take } = now; await play("setup_resumed", { run: 2 });
    expect(now.take).toBeGreaterThan(take); expect(now.data?.onboardingRequired).toBe(true); expect(now.data?.profile.displayName).not.toBe("Sam");
  });

  it("holds answers while offline, and can finish once trouble is cleared", async () => {
    await play("setup_offline"); const { take } = now;
    expect(await result(() => now.saveDraft({ preferredName: "Sam" }))).toEqual({ queued: true });
    expect(await result(() => now.saveDraft({ preferredName: "Sam" }))).toEqual({ queued: true });
    expect(await result(() => now.submit({}))).toMatchObject({ status: null }); expect(now.data?.onboardingRequired).toBe(true);
    await play("setup_offline", { setupTrouble: "none" }); expect(now.take).toBe(take);
    expect(await result(() => now.submit({}))).toBeUndefined(); expect(now.data?.onboardingRequired).toBe(false);
  });

  it.each([["setup_save_fails", "saveDraft", 500], ["setup_conflict", "saveDraft", 409], ["setup_submit_fails", "submit", 500], ["setup_wrong_email", "submit", 400]] as const)("%s happens once", async (id, action, status) => {
    await play(id); expect(await result(() => now[action]({}))).toMatchObject({ status });
    expect(await result(() => now[action]({}))).not.toBeInstanceOf(Error);
  });

  it("remembers every trouble met, whatever is chosen in between", async () => {
    await play("setup_save_fails"); expect(await result(() => now.saveDraft({}))).toMatchObject({ status: 500 });
    await play("setup_save_fails", { setupTrouble: "conflict" }); expect(await result(() => now.saveDraft({}))).toMatchObject({ status: 409 });
    await play("setup_save_fails"); expect(await result(() => now.saveDraft({}))).not.toBeInstanceOf(Error);
  });

  it("doesn't let a save from before a restart use up the next one's trouble", async () => {
    await play("setup_save_fails"); const settled = vi.fn();
    await act(async () => { void now.saveDraft({}).then(settled, settled); });
    await play("setup_save_fails", { run: 5 }); await pass(5000); expect(settled).not.toHaveBeenCalled();
    expect(await result(() => now.saveDraft({}))).toMatchObject({ status: 500 });
  });

  it("loses the answer, not the setup", async () => {
    await play("setup_lost_reply"); expect(await result(() => now.submit({}))).toMatchObject({ status: null });
    expect(await result(() => now.reload())).toMatchObject({ onboardingRequired: false });
  });

  it("offers samples, trouble, or nothing for a role described by hand", async () => {
    const ask = () => now.suggest!({ want: "specialties", title: "Stage manager" } as never, new AbortController().signal);
    await play("setup_resumed"); expect(await result(ask)).toMatchObject({ specialties: expect.any(Array) });
    await play("setup_resumed", { suggestions: "down" }); expect(await result(ask)).toMatchObject({ status: 503 });
    await play("setup_resumed", { suggestions: "none" }); expect(now.suggest).toBeUndefined(); expect(now.data?.catalog.customSpecialties).toBe(false);
  });
});

it("is the real thing while no scenario is on", async () => {
  await play("first_launch", { enabled: false }); expect(now).toMatchObject({ take: 0, data: null });
});
