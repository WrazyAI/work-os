// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { EodDateJump } from "./EodDateJump";
import { formatWorkOsLetterDate } from "./dateFormat";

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
    expect(trigger?.textContent).toContain(formatWorkOsLetterDate("2026-09-14"));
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

it("keeps one tab stop and remains navigable after maxDate", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<EodDateJump value="2026-09-14" today="2026-09-16" onChange={() => undefined} />));
    await act(async () => host.querySelector<HTMLButtonElement>(".eod-date-jump-trigger")?.click());
    const prev = host.querySelector<HTMLButtonElement>('.eod-date-jump-nav[aria-label="Previous month"]');
    await act(async () => prev?.click());
    expect(host.querySelector(".eod-date-jump-title")?.textContent).toBe("August 2026");
    const stops = [...host.querySelectorAll<HTMLButtonElement>(".eod-date-jump-day")].filter((day) => day.tabIndex === 0);
    expect(stops).toHaveLength(1);
    expect(stops[0]?.disabled).toBe(false);
    await act(async () => root.unmount());
    const secondHost = document.createElement("div");
    document.body.append(secondHost);
    const secondRoot = createRoot(secondHost);
    await act(async () => secondRoot.render(<EodDateJump value="2026-10-05" today="2026-09-16" onChange={() => undefined} />));
    await act(async () => secondHost.querySelector<HTMLButtonElement>(".eod-date-jump-trigger")?.click());
    const prevAfterMax = secondHost.querySelector<HTMLButtonElement>('.eod-date-jump-nav[aria-label="Previous month"]');
    expect(prevAfterMax?.disabled).toBe(false);
    expect(secondHost.querySelector<HTMLButtonElement>('.eod-date-jump-nav[aria-label="Next month"]')?.disabled).toBe(true);
    await act(async () => prevAfterMax?.click());
    expect(secondHost.querySelector(".eod-date-jump-title")?.textContent).toBe("September 2026");
    await act(async () => secondRoot.unmount());
    secondHost.remove();
    host.remove();
    return;
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("leaves Enter on the month buttons to those buttons", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const onChange = vi.fn();
  try {
    await act(async () => root.render(<EodDateJump value="2026-09-14" today="2026-09-16" onChange={onChange} />));
    await act(async () => host.querySelector<HTMLButtonElement>(".eod-date-jump-trigger")?.click());
    const previous = host.querySelector<HTMLButtonElement>('[aria-label="Previous month"]');
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Enter" });
    await act(async () => { previous?.dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
    expect(host.querySelector(".eod-date-jump-panel")).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
