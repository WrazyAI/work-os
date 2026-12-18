// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { BootOverlay, BOOT_STAGE_COPY } from "./BootHandoff";

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

it("keeps one deck through both waits, renders ready content immediately and ignores child animation events", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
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
    const lift = host.querySelector('[data-phase="exit"]')!;
    expect(lift.getAttribute("aria-hidden")).toBe("true");
    await act(async () => { deck.dispatchEvent(new Event("animationend", { bubbles: true })); });
    expect(host.contains(lift)).toBe(true);
    await act(async () => { lift.dispatchEvent(new Event("animationend", { bubbles: true })); });
    expect(host.contains(lift)).toBe(false);
    expect(host.querySelector("button")).toBe(day);
    await render("vault_loading");
    expect(host.querySelector("button")).toBeNull();
    expect(host.textContent).toContain(BOOT_STAGE_COPY.vault_loading);
    await render("workspace");
    expect(host.querySelector("button")).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
  }
});
