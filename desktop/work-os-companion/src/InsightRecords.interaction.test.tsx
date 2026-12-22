// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { EvidenceSources } from "./InsightRecords";
import { applyDayScenario, DEFAULT_DEBUG_SCENARIO, insightsFixture } from "./scenarios";
import type { DayData } from "./types";

const fixture = () => insightsFixture(applyDayScenario(null, {
  ...DEFAULT_DEBUG_SCENARIO, enabled: true, dayState: "clocked_in",
}) as DayData, "7d");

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
    data.freshness.worktivityObservedAt = "2026-09-13T17:00:00.000Z";
    render();
    expect(host.textContent).toContain("Attendance last observed");
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
