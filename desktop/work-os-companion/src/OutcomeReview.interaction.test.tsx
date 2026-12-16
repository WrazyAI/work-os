// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OutcomeReview } from "./OutcomeReview";
import { applyDayScenario, DEFAULT_DEBUG_SCENARIO, insightsFixture } from "./scenarios";
import type { DayData } from "./types";

const fixture = () => insightsFixture(applyDayScenario(null, {
  ...DEFAULT_DEBUG_SCENARIO, enabled: true, dayState: "clocked_in",
}) as DayData, "7d");
const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

it("opens the selected day's record and keeps the closing overdue count independent of selection", () => {
  const data = fixture();
  const first = data.days[0];
  first.references = [{ id: "x", type: "task", label: "Review invoice", date: first.date, target: "x" }];
  first.overdue = 9;
  data.days.at(-1)!.overdue = 2;
  const open = vi.fn();
  act(() => root.render(<OutcomeReview data={data} onReference={open} />));
  expect(host.textContent).not.toContain("Review invoice");
  act(() => host.querySelector<HTMLButtonElement>('button[aria-label="Previous day"]')!.click());
  act(() => host.querySelector('button[aria-pressed="true"]')!.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true })));
  expect(host.textContent).toContain("2 overdue");
  act(() => Array.from(host.querySelectorAll("button")).find(b => b.textContent?.includes("Review invoice"))!.click());
  expect(open).toHaveBeenCalledWith(first.references[0]);
});

it("keeps updates and evidence inline when destinations cannot open a historical record", () => {
  const data = fixture();
  const day = data.days.at(-1)!;
  day.references = [
    { type: "check_in", id: "1", date: day.date, label: "Sent the draft", target: "day" },
    { type: "evidence", id: "2", date: day.date, label: "Draft PDF", target: "evidence" },
  ];
  act(() => root.render(<OutcomeReview data={data} onReference={vi.fn()} />));
  const records = host.querySelector("details")!;
  expect(records.textContent).toContain("Sent the draft");
  expect(records.textContent).toContain("Draft PDF");
  expect(records.querySelectorAll("button")).toHaveLength(0);
});

it("does not score undated work, missing plans or an incomplete comparison", () => {
  const data = fixture();
  data.comparison!.days.pop();
  data.totals.planned = 0;
  data.days.forEach(day => { day.outcomesLate = 0; day.outcomesOnTime = 0; });
  act(() => root.render(<OutcomeReview data={data} onReference={vi.fn()} />));
  expect(host.textContent).toContain("No due dates");
  expect(host.textContent).toContain("No planned tasks");
  expect(host.textContent).not.toMatch(/previous|NaN|Infinity/i);
});
