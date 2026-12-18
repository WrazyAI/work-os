// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { InsightsPreview } from "./InsightsPreview";
import type { SourceScope } from "./insightSources";

afterEach(() => vi.unstubAllGlobals());

function Preview() {
  const [source, setSource] = useState<SourceScope | null>(null);
  return <InsightsPreview snapshot={{ at: new Date(2026, 11, 18, 12), scenario: null }}
    initialRange="30d" initialView="people" initialPerson={null}
    retry={() => {}} source={source} setSource={setSource}/>;
}

it("opens only the employee's selected day and returns to the same check-in link", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const get = (selector: string) => host.querySelector<HTMLElement>(selector)!;
  try {
    await act(async () => root.render(<Preview/>));
    await act(async () => get(".insight-person").click());
    const day = get("dialog details") as HTMLDetailsElement;
    expect(day.querySelector("button")).toBeNull();
    await act(async () => {
      day.open = true;
      day.dispatchEvent(new Event("toggle"));
    });
    const link = get('dialog details button[aria-label^="Check-ins,"]');
    expect(link.getAttribute("aria-label")).toContain("Amara Okafor");
    expect(get(".insight-source")).toBeNull();
    await act(async () => link.click());
    expect(get(".insight-source h2").textContent).toBe("Amara Okafor");
    const dates = Array.from(host.querySelectorAll(".insight-source time"), node => node.getAttribute("datetime"));
    expect(dates).toEqual(["2026-12-18", "2026-12-18", "2026-12-18"]);
    await act(async () => get(".insight-back").click());
    expect(day.open).toBe(true);
    expect(document.activeElement).toBe(link);
    await act(async () => get('dialog article > dl button[aria-label^="Check-ins,"]').click());
    expect(get(".insight-source h3").textContent).toContain("42 total");
    expect(host.querySelectorAll(".insight-source li")).toHaveLength(15);
    await act(async () => get('[aria-label="Next records"]').click());
    expect(get(".insight-page").textContent).toContain("16–30 of 42");
    await act(async () => get(".insight-source .insight-nav button:last-child").click());
    expect(get(".insight-source h3").textContent).toContain("35 total");
    expect(get(".insight-page").textContent).toContain("1–15 of 35");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
