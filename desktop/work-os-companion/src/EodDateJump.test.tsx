// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { EodDateJump } from "./EodDateJump";

it("lets the employee pick a past workday with the keyboard and disables future dates", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const onChange = vi.fn();
  try {
    await act(async () => root.render(<EodDateJump value="2026-09-14" today="2026-09-16" onChange={onChange} />));
    const trigger = host.querySelector<HTMLButtonElement>(".eod-date-jump-trigger");
    expect(trigger?.getAttribute("aria-expanded")).toBe("false");
    expect(trigger?.textContent).toContain("Monday, September 14");
    await act(async () => trigger?.click());
    expect(trigger?.getAttribute("aria-expanded")).toBe("true");
    const panel = host.querySelector<HTMLElement>(".eod-date-jump-panel");
    expect(panel).not.toBeNull();
    expect(panel?.textContent).toContain("September 2026");
    const future = [...panel!.querySelectorAll<HTMLButtonElement>(".eod-date-jump-day")].find((day) => day.textContent === "17");
    expect(future?.disabled).toBe(true);
    const selected = panel!.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    expect(selected?.textContent).toBe("14");
    expect(selected?.classList.contains("is-today")).toBe(false);
    await act(async () => {
      selected?.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "ArrowLeft" }));
    });
    const focused = panel!.querySelector<HTMLButtonElement>(".eod-date-jump-day:focus");
    expect(focused?.textContent).toBe("13");
    await act(async () => {
      focused?.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
    });
    expect(onChange).toHaveBeenCalledWith("2026-09-13");
    await act(async () => trigger?.click());
    const previous = host.querySelector<HTMLButtonElement>(".eod-date-jump-panel .eod-date-jump-nav:first-child");
    const next = host.querySelector<HTMLButtonElement>(".eod-date-jump-panel .eod-date-jump-nav:last-child");
    expect(previous?.disabled).toBe(false);
    expect(next?.disabled).toBe(true);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("closes on Escape and returns focus to its trigger", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<EodDateJump value="" today="2026-09-16" onChange={() => undefined} />));
    const trigger = host.querySelector<HTMLButtonElement>(".eod-date-jump-trigger");
    await act(async () => trigger?.click());
    expect(host.querySelector(".eod-date-jump-panel")).not.toBeNull();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Escape" }));
    });
    expect(host.querySelector(".eod-date-jump-panel")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
