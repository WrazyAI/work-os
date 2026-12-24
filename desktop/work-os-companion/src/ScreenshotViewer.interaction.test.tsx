// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ActivityIntervalCard } from "./ActivityIntervalCard";
import { EodScreenshotPanel } from "./ScreenshotGallery";
import type { ActivityIntervalCard as Interval, EodScreenshotGallery } from "./types";

const shot = (id: string, minute: string, retained = true) => ({
  summaryId: id, capturedAt: `2026-12-02T14:${minute}:00.000Z`, visibleApp: "Google Chrome", frameSummary: `Details of ${id}`,
  usedInModel: true, rawImageShown: true, selectionReason: "first", retained,
});
const interval = {
  id: "i1", windowStart: "2026-12-02T14:00:00.000Z", windowEnd: "2026-12-02T15:00:00.000Z", label: "2–3 PM", promptKind: "hourly_fallback",
  generationStatus: "ready", reviewStatus: "confirmed", headline: "Headline", detail: null, employeeFeedback: null, failureReason: null,
  generatedAt: "2026-12-02T15:00:00.000Z", reviewedAt: null, evidenceExpired: true, evidenceCount: 3, reviewVersion: 1,
  evidence: [shot("one", "05"), shot("two", "10"), shot("three", "15", false)],
} as unknown as Interval;

let host: HTMLDivElement;
let root: Root;
const press = (key: string) => act(async () => { document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });
const click = (target: Element | null | undefined) => act(async () => { (target as HTMLElement).click(); });
const viewer = () => document.querySelector<HTMLElement>(".shot-viewer");

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("recap screenshots", () => {
  const show = () => act(async () => root.render(<ActivityIntervalCard interval={interval} timezone="UTC" defaultPanel="evidence" resolveSrc={(id, size) => `data:${id}-${size}`} />));

  it("shows only the time under each shot until one is opened", async () => {
    await show();
    const tiles = [...host.querySelectorAll(".shot-tile")];
    expect(tiles.map((tile) => tile.textContent)).toEqual(["2:05 PM", "2:10 PM", "Expired2:15 PM"]);
    expect(host.textContent).not.toContain("Details of");

    await click(tiles[1]);
    expect(viewer()!.textContent).toContain("2:10 PM");
    expect(viewer()!.textContent).toContain("Google Chrome");
    expect(viewer()!.textContent).toContain("Details of two");
    expect(viewer()!.textContent).toContain("2 of 3");
  });

  it("keeps an expired shot's details readable", async () => {
    await show();
    await click(host.querySelectorAll(".shot-tile")[2]);
    expect(viewer()!.querySelector("img")).toBeNull();
    expect(viewer()!.textContent).toContain("This screenshot has expired");
    expect(viewer()!.textContent).toContain("Details of three");
  });

  it("walks with the arrow keys and gives Escape to the preview alone", async () => {
    const outer = vi.fn();
    window.addEventListener("keydown", outer);
    try {
      await show();
      await click(host.querySelector(".shot-tile"));
      await press("ArrowLeft");
      expect(viewer()!.textContent).toContain("1 of 3");
      await press("ArrowRight");
      expect(viewer()!.textContent).toContain("2 of 3");
      outer.mockClear();
      await press("Escape");
      expect(viewer()).toBeNull();
      expect(outer).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(host.querySelectorAll(".shot-tile")[1]);
    } finally {
      window.removeEventListener("keydown", outer);
    }
  });
});

it("opens the day report's screenshots in the same preview, inside its dialog", async () => {
  const dialog = document.createElement("dialog");
  document.body.append(dialog);
  const item = { summaryId: "one", capturedAt: "2026-12-02T14:05:00.000Z", visibleApp: "Slack", summary: "A thread" };
  const gallery = { processed: 1, pending: 0, excludedSensitive: 0, excludedPolicy: 0, unavailable: 0, hours: [], viewable: [item] } as unknown as EodScreenshotGallery;
  try {
    await act(async () => root.render(<EodScreenshotPanel context={null} gallery={gallery} resolveSrc={() => "data:x"} portalTarget={dialog} />));
    await click(host.querySelector(".eod-shot-tile"));
    expect(dialog.querySelector(".shot-viewer")!.textContent).toContain("A thread");
    const cancel = new Event("cancel", { cancelable: true });
    await act(async () => { dialog.dispatchEvent(cancel); });
    expect(cancel.defaultPrevented).toBe(true);
    expect(viewer()).toBeNull();
  } finally {
    dialog.remove();
  }
});

// The preview is portaled to the body. Without its sheet the floating window
// drew it as plain content under the panel and pushed the panel off screen.
it("loads the preview's styles in both windows", () => {
  const read = (name: string) => readFileSync(resolve(import.meta.dirname, name), "utf8");
  expect(read("entries/avatar-entry.css")).toContain('@import "../screenshots.css"');
  expect(read("entries/appEntry.tsx")).toContain('import "../screenshots.css"');
  expect(read("screenshots.css")).toMatch(/\.shot-viewer \{[^}]*position: fixed/);
  const relay = read("chat/relay.css");
  expect(relay.match(/:is\([^)]*\.shot-viewer\)/g)).toHaveLength(2);
});
