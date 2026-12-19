// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BootOverlay, BOOT_STAGE_COPY } from "./BootHandoff";

// Frames run only when a test says so, like a webview that is still painting.
let frames: FrameRequestCallback[] = [];
const runFrame = (now: number) => act(async () => {
  const due = frames;
  frames = [];
  due.forEach((callback) => callback(now));
});

beforeEach(() => {
  frames = [];
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
  vi.stubGlobal("cancelAnimationFrame", (id: number) => { frames[id - 1] = () => undefined; });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

it("keeps one deck through both waits, renders ready content immediately and ignores child animation events", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const render = (surface: "vault_loading" | "data_loading" | "workspace") =>
    act(async () => root.render(<BootOverlay surface={surface}><button>My Day</button></BootOverlay>));
  try {
    await render("vault_loading");
    const deck = host.querySelector(".trail-deck")!;
    expect(host.querySelector("button")).toBeNull();
    await render("data_loading");
    expect(host.querySelector(".trail-deck")).toBe(deck);
    expect(host.textContent).toContain(BOOT_STAGE_COPY.data_loading);
    await render("workspace");
    const day = host.querySelector("button")!;
    expect(day.disabled).toBe(false);
    expect(host.querySelector(".trail-deck")).toBe(deck);
    // Mounted at once; the lift waits out the slow frames that draw it.
    const lift = host.querySelector(".trail-screen")!;
    expect(lift.getAttribute("data-phase")).toBe("ready");
    expect(lift.getAttribute("aria-hidden")).toBe("true");
    for (const now of [0, 10, 260, 270]) {
      await runFrame(now);
      expect(lift.getAttribute("data-phase")).toBe("ready");
    }
    await runFrame(280);
    expect(lift.getAttribute("data-phase")).toBe("exit");
    await act(async () => { deck.dispatchEvent(new Event("animationend", { bubbles: true })); });
    expect(host.contains(lift)).toBe(true);
    await act(async () => { lift.dispatchEvent(new Event("animationend", { bubbles: true })); });
    expect(host.contains(lift)).toBe(false);
    expect(host.querySelector("button")).toBe(day);
    await render("vault_loading");
    expect(host.querySelector("button")).toBeNull();
    expect(host.textContent).toContain(BOOT_STAGE_COPY.vault_loading);
    expect(host.querySelector('[data-phase="loading"]')).not.toBeNull();
    await render("workspace");
    expect(host.querySelector("button")).not.toBeNull();
    expect(host.querySelector('[data-phase="ready"]')).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
  }
});

it("still lifts and clears when the webview never runs a frame", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<BootOverlay surface="data_loading" />));
    await act(async () => root.render(<BootOverlay surface="workspace"><button>My Day</button></BootOverlay>));
    await act(async () => { vi.advanceTimersByTime(400); });
    expect(host.querySelector('[data-phase="exit"]')).not.toBeNull();
    await act(async () => { vi.advanceTimersByTime(650); });
    expect(host.querySelector(".trail-screen")).toBeNull();
    expect(host.querySelector("button")).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
  }
});
