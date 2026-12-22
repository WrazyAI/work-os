// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { InsightDialog } from "./InsightDialog";

const tab = (shiftKey = false) => {
  const event = new KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true });
  document.activeElement!.dispatchEvent(event);
  return event.defaultPrevented;
};

it("keeps disclosure rows in the tab loop and skips what a closed row hides", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(
      <InsightDialog open onClose={vi.fn()} title="App time">
        <details><summary>Sep 13</summary><button type="button">Hidden action</button></details>
      </InsightDialog>,
    ));
    const region = document.querySelector<HTMLElement>('[role="region"]')!;
    const summary = document.querySelector<HTMLElement>("summary")!;
    const close = document.querySelector<HTMLElement>('[aria-label="Close"]')!;
    region.focus();
    expect(tab()).toBe(false);
    summary.focus();
    expect(tab()).toBe(true);
    expect(document.activeElement).toBe(close);
    expect(tab(true)).toBe(true);
    expect(document.activeElement).toBe(summary);
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
