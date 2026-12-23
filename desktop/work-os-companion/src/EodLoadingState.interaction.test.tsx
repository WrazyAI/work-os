// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EodLoadingState } from "./taskSurfaces";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });

const notes = [{ after: 0, text: "First note." }, { after: 6, text: "Later note." }];
const show = (props: Partial<Parameters<typeof EodLoadingState>[0]>) => act(() => root.render(<EodLoadingState title="Analyzing" detail="Detail" notes={notes} {...props} />));

it("changes its message and shows the time waited, keeping the ticking time out of announcements", () => {
  show({});
  expect(host.textContent).toContain("First note.");
  expect(host.textContent).not.toContain("so far");
  act(() => { vi.advanceTimersByTime(7_000); });
  expect(host.textContent).toContain("Later note.");
  expect(host.querySelector("[aria-hidden] , .eod-loading-elapsed")).not.toBeNull();
  expect(host.querySelector(".eod-loading-elapsed")?.textContent).toBe("7 seconds so far");
  expect(host.querySelector(".eod-loading-elapsed")?.getAttribute("aria-hidden")).toBe("true");
});

it("restarts the notes when progress arrives but keeps the total time waited", () => {
  show({ stage: "0" });
  act(() => { vi.advanceTimersByTime(7_000); });
  show({ stage: "6", progress: "6 of 40 frames analyzed.", meter: { value: 6, max: 40 } });
  expect(host.textContent).toContain("First note.");
  expect(host.querySelector(".eod-loading-elapsed")?.textContent).toBe("7 seconds so far");
  const bar = host.querySelector('[role="progressbar"]');
  expect([bar?.getAttribute("aria-valuenow"), bar?.getAttribute("aria-valuemax")]).toEqual(["6", "40"]);
});

it("starts the clock again for a different wait", () => {
  show({});
  act(() => { vi.advanceTimersByTime(9_000); });
  show({ title: "Drafting" });
  expect(host.querySelector(".eod-loading-elapsed")).toBeNull();
});
