// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { RecapFilterButton, RecapFilterToast, useRecapFilter } from "./RecapFilter";

function Harness() {
  const filter = useRecapFilter();
  return (
    <div>
      <button type="button" onClick={filter.activate}>Activate unapproved</button>
      <RecapFilterButton state={filter} />
      <RecapFilterToast message={filter.toast} />
    </div>
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it("activates the unapproved queue once without toggling an active filter off", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(<Harness />));
    const activate = host.querySelector<HTMLButtonElement>("button")!;
    const filter = host.querySelector<HTMLButtonElement>(".recap-filter-button")!;
    expect(filter.getAttribute("aria-pressed")).toBe("false");

    await act(async () => activate.click());
    expect(filter.getAttribute("aria-pressed")).toBe("true");
    expect(filter.classList.contains("is-active")).toBe(true);
    expect(host.querySelector(".recap-filter-toast")?.textContent).toBe("Showing only unapproved recaps");

    // A second notification press must not hide the recaps it just asked for.
    await act(async () => activate.click());
    expect(filter.getAttribute("aria-pressed")).toBe("true");
    expect(filter.classList.contains("is-active")).toBe(true);

    await act(async () => filter.click());
    expect(filter.getAttribute("aria-pressed")).toBe("false");
    expect(host.querySelector(".recap-filter-toast")?.textContent).toBe("Showing all recaps");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
