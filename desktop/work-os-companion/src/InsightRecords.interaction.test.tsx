// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { DailyRecords, EvidenceSources } from "./InsightRecords";
import { applyDayScenario, DEFAULT_DEBUG_SCENARIO, insightsFixture } from "./scenarios";
import type { DayData } from "./types";

const fixture = () => insightsFixture(applyDayScenario(null, {
  ...DEFAULT_DEBUG_SCENARIO, enabled: true, dayState: "clocked_in",
}) as DayData, "7d");

it("opens an earlier day's evidence and correction without navigating updates to today", () => {
  const data = fixture();
  const first = data.days[0];
  first.sessionQuality = { status: "needs_correction", message: "Missing clock-out", sessionId: "early" };
  first.references = [
    { type: "task", label: "Close invoice", id: "t", date: first.date, target: "t" },
    { type: "check_in", label: "Sent invoice", id: "u", date: first.date, target: "u" },
  ];
  const correct = vi.fn(), open = vi.fn();
  const host = document.createElement("div");
  const root = createRoot(host);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  try {
    act(() => root.render(<DailyRecords days={data.days} onReference={open} onCorrect={correct} />));
    expect(host.textContent).not.toContain("Sent invoice");
    act(() => host.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")[6].click());
    expect(host.textContent).toContain("Sent invoice");
    const buttons = Array.from(host.querySelectorAll("button"));
    expect(buttons.some(button => button.textContent?.includes("Sent invoice"))).toBe(false);
    act(() => buttons.find(button => button.textContent === "Correct session")!.click());
    expect(correct).toHaveBeenCalledWith(first.sessionQuality, first.date);
    act(() => buttons.find(button => button.textContent?.includes("Close invoice"))!.click());
    expect(open).toHaveBeenCalledWith(first.references[0]);
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});

it("distinguishes disabled and disconnected providers from verified zero and unavailable history", () => {
  const data = fixture();
  const [github, ghl] = data.evidenceSources!;
  github.evidenceCount = 0;
  const host = document.createElement("div");
  const root = createRoot(host);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  try {
    const render = () => act(() => root.render(<EvidenceSources data={data} />));
    render();
    expect(host.textContent).toContain("GoHighLevel");
    expect(host.textContent).toContain("Not connected");
    expect(host.textContent).toContain("0 records");
    ghl.connected = true;
    render();
    expect(host.textContent).toContain("Evidence disabled");
    data.evidenceSources = undefined;
    render();
    expect(host.textContent).toContain("Source status unavailable");
    expect(host.textContent).not.toContain("Not connected");
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
