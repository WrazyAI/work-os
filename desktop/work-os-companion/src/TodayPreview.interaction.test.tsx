// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import TodayPreview from "./TodayPreview";

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

async function renderPreview() {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  window.history.replaceState({}, "", "/");
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => { root.render(<TodayPreview />); });
  return { host, root };
}

it("focuses the preview metric dialog, traps Tab, and restores focus on Escape", async () => {
  const { host, root } = await renderPreview();
  try {
    const trigger = host.querySelector<HTMLButtonElement>('button[aria-label*="open today"]');
    expect(trigger).not.toBeNull();
    trigger!.focus();
    await act(async () => { trigger!.click(); });
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain("Open today");
    const close = Array.from(dialog!.querySelectorAll<HTMLButtonElement>("button")).find((button) => button.textContent === "Close")!;
    expect(document.activeElement).toBe(close);

    const controls = Array.from(dialog!.querySelectorAll<HTMLButtonElement>("button"));
    const last = controls[controls.length - 1]!;
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true }));
    });
    expect(document.activeElement).toBe(last);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
    });
    expect(document.activeElement).toBe(close);

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("keeps the metric dialog open after reopening and returns focus to Close", async () => {
  const { host, root } = await renderPreview();
  try {
    const trigger = host.querySelector<HTMLButtonElement>('button[aria-label*="completed"]');
    expect(trigger).not.toBeNull();
    trigger!.focus();
    await act(async () => { trigger!.click(); });
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog?.textContent).toContain("Completed");
    const taskButton = dialog!.querySelector<HTMLButtonElement>(".preview-metric-task-title");
    expect(taskButton).not.toBeNull();
    await act(async () => { taskButton!.click(); });
    const reopen = Array.from(dialog!.querySelectorAll<HTMLButtonElement>("button")).find((button) => button.textContent === "Reopen task");
    expect(reopen).not.toBeNull();
    await act(async () => { reopen!.click(); });
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Nothing in this view.");
    const close = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')).find((button) => button.textContent === "Close")!;
    expect(document.activeElement).toBe(close);
    await act(async () => { close.click(); });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(host.querySelector(".work-queue-header [aria-selected='true']"));
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("dismisses on backdrop click and restores focus to the queue when the opener was not retained", async () => {
  const { host, root } = await renderPreview();
  try {
    const trigger = host.querySelector<HTMLButtonElement>('button[aria-label*="open today"]');
    expect(trigger).not.toBeNull();
    expect(document.activeElement).toBe(document.body);
    await act(async () => { trigger!.click(); });
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    const backdrop = document.querySelector<HTMLElement>(".preview-metric-backdrop");
    expect(backdrop).not.toBeNull();
    await act(async () => {
      backdrop!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(host.querySelector(".work-queue-header [aria-selected='true']"));
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
