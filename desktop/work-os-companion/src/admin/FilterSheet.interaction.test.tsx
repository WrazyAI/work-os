// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COMPACT_ADMIN, FilterField, FilterSheet, useCompactAdmin } from "./FilterSheet";
import { DateRangePopup } from "./ReportRange";

let host: HTMLElement;
let root: Root;
let narrow: boolean;
let changed: Set<() => void>;

beforeEach(() => {
  narrow = true;
  changed = new Set();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() { return query === COMPACT_ADMIN && narrow; },
    addEventListener: (_: string, run: () => void) => changed.add(run),
    removeEventListener: (_: string, run: () => void) => changed.delete(run),
  }));
  window.matchMedia = globalThis.matchMedia;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function Page() {
  const compact = useCompactAdmin();
  const [person, setPerson] = useState("");
  return (
    <FilterSheet compact={compact} count={person ? 1 : 0} onClear={() => setPerson("")}>
      <FilterField label="Person"><button type="button" data-person onClick={() => setPerson("p1")}>{person || "All people"}</button></FilterField>
      <FilterField label="Dates"><DateRangePopup from="2026-10-01" to="2026-10-14" onChange={() => undefined} className="dates" label="Dates" title="Dates" content="Dates" dialogLabel="Choose dates" fromLabel="From date" toLabel="To date" /></FilterField>
    </FilterSheet>
  );
}

const $ = (selector: string) => document.querySelector<HTMLElement>(selector);
const click = (target: HTMLElement | null) => act(async () => { target!.focus(); target!.click(); });
const escape = () => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
const sheet = () => $('[role="dialog"][aria-label="Filters"]');

describe("filters in a narrow window", () => {
  it("wait behind one button that counts what is applied, and clear from the sheet", async () => {
    await act(async () => root.render(<Page />));
    const button = $(".dk-filter-button")!;
    expect(button.getAttribute("aria-label")).toBe("Filters");
    expect($("[data-person]")).toBeNull();
    await click(button);
    expect(sheet()!.textContent).toContain("Person");
    await click($("[data-person]"));
    expect(button.getAttribute("aria-label")).toBe("Filters, 1 applied");
    await click(Array.from(sheet()!.querySelectorAll("button")).find((entry) => entry.textContent === "Clear filters") ?? null);
    expect(button.getAttribute("aria-label")).toBe("Filters");
    // Clear goes away with the last filter; focus must not go with it.
    expect(document.activeElement?.textContent).toBe("Done");
    await escape();
    expect(sheet()).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("Escape closes open dates first and keeps the sheet", async () => {
    await act(async () => root.render(<Page />));
    await click($(".dk-filter-button"));
    await click($(".dates"));
    expect($('[role="dialog"][aria-label="Choose dates"]')).not.toBeNull();
    await escape();
    expect($('[role="dialog"][aria-label="Choose dates"]')).toBeNull();
    expect(sheet()).not.toBeNull();
  });

  it("return to the page when the window has room", async () => {
    await act(async () => root.render(<Page />));
    await click($(".dk-filter-button"));
    await act(async () => { narrow = false; changed.forEach((run) => run()); });
    expect(sheet()).toBeNull();
    expect($(".dk-filter-button")).toBeNull();
    expect(host.querySelector("[data-person]")).not.toBeNull();
    expect(document.activeElement).toBe(host.querySelector("[data-person]"));
    expect(host.textContent).not.toContain("Person");
  });
});
