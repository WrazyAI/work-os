// @vitest-environment happy-dom
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PREVIEW_DATA } from "../onboardingFixture";
import type { OnboardingData } from "../types";
import type { FirstRunHost } from "./useFirstRun";
import { simulatedStore } from "./desk/store";

/** What goes wrong with the drawing or its motion, and when. */
const trouble = vi.hoisted(() => ({ when: "" as "" | "drawing" | "cue" | "motion", report: (_: unknown) => {} }));
vi.mock("./assembly2/stage", async (real) => {
  const actual = await real<typeof import("./assembly2/stage")>();
  return { ...actual, Stage: class extends actual.Stage {
    constructor(...args: ConstructorParameters<typeof actual.Stage>) { super(...args); trouble.report = args[0].broken; }
    attach(...args: Parameters<InstanceType<typeof actual.Stage>["attach"]>) { if (trouble.when === "drawing") throw new Error("no canvas"); super.attach(...args); }
    cue(...args: Parameters<InstanceType<typeof actual.Stage>["cue"]>) { if (trouble.when === "cue" && args[0].step === "work") throw new Error("bad pose"); super.cue(...args); }
  } };
});
/** A page of Administration's setup that can't be drawn, however often it is tried. */
const broken = vi.hoisted(() => ({ teams: false }));
vi.mock("./desk/setup", async (real) => {
  const actual = await real<typeof import("./desk/setup")>();
  return { ...actual, teamsOf: (...args: Parameters<typeof actual.teamsOf>) => { if (broken.teams) throw new Error("bad team"); return actual.teamsOf(...args); } };
});
import FirstRun from "./FirstRun";

let root: Root, box: HTMLElement, page = createRef<HTMLDivElement>(), saves: Record<string, unknown>[] = [], ended = 0;
const person: OnboardingData = { ...PREVIEW_DATA, onboardingRequired: true, draft: { ...PREVIEW_DATA.draft, step: "seen", answers: {}, updatedAt: "2026-12-01T10:00:00Z" } } as OnboardingData;
const host = (over: Partial<FirstRunHost> = {}): FirstRunHost => ({
  surface: "onboarding", data: person, workspaceName: "Wrazy", onShift: false, known: false, simulated: false,
  auth: { opening: false, awaiting: false, failure: null, notice: null, address: "https://app.wrazyhq.com" },
  connect: () => {}, reopen: () => {}, stop: () => {}, signInLink: async () => "", saveServer: async () => "", signOut: () => {},
  saveDraft: async (body) => { saves.push(body); return { ...person, draft: { ...person.draft, revision: person.draft.revision + saves.length } }; },
  reload: async () => person, submit: async () => undefined, refresh: async () => undefined,
  desk: { fresh: false, account: "org:me", workspaceName: "Wrazy", simulated: false, store: simulatedStore(), finish: () => {} }, ...over,
});
const show = (over: Partial<FirstRunHost> = {}) => act(async () => { root.render(<><div ref={page} /><FirstRun host={host(over)} page={page} onEnd={() => { ended += 1; }} /></>); });
const heading = () => box.querySelector("[data-step-heading]")?.textContent ?? "";
const still = () => box.querySelector(".a2.is-still") !== null;
const name = () => box.querySelector<HTMLInputElement>('[data-field="name"]')!;
const type = (node: HTMLInputElement, value: string) => act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(node, value); node.dispatchEvent(new Event("input", { bubbles: true })); });
const press = (text: RegExp) => act(async () => { [...box.querySelectorAll<HTMLButtonElement>(".a2-sheet:not(.is-leaving) button, .a2-start button, .a2-built button")].find((each) => text.test(each.textContent ?? ""))!.click(); });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(console, "error").mockImplementation(() => {});
  trouble.when = ""; broken.teams = false; saves = []; ended = 0;
  box = document.body.appendChild(document.createElement("div")); root = createRoot(box);
});
afterEach(async () => { await act(async () => root.unmount()); box.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("draws the board when it can", async () => {
  await show(); expect(still()).toBe(false); expect(heading()).toBe("What should we call you?");
});

it("asks the same questions standing still when the board can't be drawn", async () => {
  trouble.when = "drawing"; await show();
  expect(still()).toBe(true); expect(heading()).toBe("What should we call you?"); expect(name()).toBeTruthy();
});

it("keeps what was typed when a move between pages breaks", async () => {
  trouble.when = "cue"; await show();
  await type(name(), "Sam Rivera"); name().focus(); await press(/Place it|Next|Continue|Hand/i);
  expect(still()).toBe(true); expect(heading()).toBe("What’s your line of work?");
  await press(/You/); expect(name().value).toBe("Sam Rivera");
});

it("carries on standing still when the motion stops halfway", async () => {
  await show(); await type(name(), "Sam Rivera");
  await act(async () => trouble.report(new Error("lost the frame")));
  expect(still()).toBe(true); expect(name().value).toBe("Sam Rivera");
});

it("signs in without the board", async () => {
  trouble.when = "drawing"; const connect = vi.fn();
  await show({ surface: "connect", data: null, connect });
  expect(still()).toBe(true); await press(/Connect workspace/); expect(connect).toHaveBeenCalledOnce();
});

it("opens the page at the end without the board", async () => {
  vi.useFakeTimers(); trouble.when = "drawing";
  try {
    await show(); await show({ surface: "workspace", data: { ...person, onboardingRequired: false } });
    await act(async () => { await vi.advanceTimersByTimeAsync(4_200); });
    await press(/Open My Day/); await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(ended).toBe(1);
  } finally { vi.useRealTimers(); }
});

const wait = (ms: number) => act(async () => { await new Promise((done) => setTimeout(done, ms)); });
const tap = (text: RegExp) => act(async () => { [...box.querySelectorAll<HTMLButtonElement>(".wd button")].find((each) => text.test(each.textContent ?? ""))!.click(); });
const administrator = (over: Partial<FirstRunHost["desk"]> = {}): Partial<FirstRunHost> => ({ surface: "admin", data: null, desk: { fresh: true, account: "org:me", workspaceName: "Wrazy", simulated: false, store: simulatedStore(), finish: () => { finished += 1; }, ...over } });
let finished = 0;

it("puts the keyboard back in the page when the board breaks under it", async () => {
  document.body.append(box); await show(); name().focus(); expect(document.activeElement).toBe(name());
  await act(async () => { trouble.report(new Error("frame")); }); await wait(30);
  expect(still()).toBe(true); expect(document.activeElement?.hasAttribute("data-step-heading")).toBe(true);
});

it("sets up Administration for someone new to it, and keeps their place", async () => {
  localStorage.clear(); finished = 0;
  await show(administrator()); await wait(20);
  await vi.waitFor(() => { if (!box.querySelector(".wd-choice")) throw new Error("still arriving"); }, 4000);
  await tap(/Get started/);
  expect(box.querySelector(".wd [data-step-heading]")?.textContent).toBe("Who’s on the team?");
  await tap(/^Next/);
  expect(JSON.parse(localStorage.getItem("work-os.desk.v1")!)).toEqual({ account: "org:me", step: "teams" });
  expect(finished).toBe(0);
});

it("lets an administrator who isn't new straight through", async () => {
  await show(administrator({ fresh: false })); await wait(20);
  expect(box.querySelector(".wd")).toBeNull();
});

const stopped = () => box.querySelector("h1")?.textContent === "Setup stopped.";
const choose = (text: string) => act(async () => { [...box.querySelectorAll<HTMLButtonElement>("button")].find((each) => each.textContent === text)!.click(); });
const choices = () => [...box.querySelectorAll(".f-actions button")].map((each) => each.textContent);

it("lets an administrator go on to Overview when a page keeps breaking", async () => {
  localStorage.clear(); finished = 0;
  await show(administrator()); await wait(20);
  await vi.waitFor(() => { if (!box.querySelector(".wd-choice")) throw new Error("still arriving"); }, 4000);
  await tap(/Get started/); broken.teams = true; await tap(/^Next/);
  expect(stopped()).toBe(true); expect(choices()).toEqual(["Try again", "Go to Overview", "Sign out"]); expect(page.current!.inert).toBe(true);
  await choose("Go to Overview");
  expect(localStorage.getItem("work-os.desk.v1")).toBeNull(); expect([finished, ended]).toEqual([1, 1]); expect(page.current!.inert).toBe(false);
});

it("isn't trapped by a page that breaks every time the app opens on it", async () => {
  localStorage.setItem("work-os.desk.v1", JSON.stringify({ account: "org:me", step: "teams" })); finished = 0; broken.teams = true;
  await show(administrator()); await vi.waitFor(() => expect(stopped()).toBe(true), 4000);
  await choose("Try again"); await vi.waitFor(() => expect(stopped()).toBe(true), 4000);
  await choose("Go to Overview");
  expect(localStorage.getItem("work-os.desk.v1")).toBeNull(); expect([finished, ended]).toEqual([1, 1]);
});

it("offers an employee no way past setup, and nothing behind it, when it stops", async () => {
  await show({ data: { ...person, get draft(): never { throw new Error("bad draft"); } } as OnboardingData });
  expect(stopped()).toBe(true); expect(choices()).toEqual(["Try again", "Sign out"]); expect(page.current!.inert).toBe(true);
});
