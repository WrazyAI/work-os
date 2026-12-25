// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AppTimePanel, ComparePeriodsPanel, DailyBreakdownPanel, DayRecordPanel } from "./InsightPressDialogs";
import type { InsightDay, InsightsData } from "./types";

function day(date: string, overrides: Partial<InsightDay> = {}): InsightDay {
  return {
    date,
    observedSeconds: 3600,
    pausedSeconds: 300,
    planStatus: "confirmed",
    planned: 2,
    plannedCompleted: 1,
    carryOver: 0,
    overdue: 0,
    updates: 1,
    updatesByKind: { progress: 1, starting: 0, completionClaim: 0, blocked: 0, priorityChange: 0, unplannedWork: 0 },
    outputEvidence: 0,
    activityContext: 0,
    trackedMinutes: 30,
    topApps: [{ name: "Figma", minutes: 30 }],
    tasksCompleted: 1,
    tasksOpen: 1,
    outcomesOnTime: 1,
    outcomesLate: 0,
    sessionCorrections: 0,
    sessionQuality: { status: "valid", message: null },
    planAdherence: { selected: overrides.planStatus === "none" ? 0 : overrides.planned ?? 2, selectedCompleted: overrides.planStatus === "none" ? 0 : overrides.plannedCompleted ?? 1, deferred: 0, removalProposed: 0 },
    completedOutsidePlan: overrides.planStatus === "none" ? null : 0,
    references: [],
    ...overrides,
  };
}

function dataWith(days: InsightDay[], comparison?: InsightsData["comparison"]): InsightsData {
  const sum = (key: keyof InsightDay) => days.reduce((total, row) => total + Number(row[key] ?? 0), 0);
  const totals = {
    observedSeconds: sum("observedSeconds"), pausedSeconds: sum("pausedSeconds"), planned: sum("planned"), plannedCompleted: sum("plannedCompleted"),
    carryOver: sum("carryOver"), overdue: sum("overdue"), updates: sum("updates"), outputEvidence: sum("outputEvidence"),
    activityContext: sum("activityContext"), trackedMinutes: sum("trackedMinutes"), tasksCompleted: sum("tasksCompleted"), tasksOpen: sum("tasksOpen"),
    completed: sum("completed"), progressed: sum("progressed"), deferred: sum("deferred"), carried: sum("carried"), unplanned: sum("unplanned"),
    outcomesOnTime: sum("outcomesOnTime"), outcomesLate: sum("outcomesLate"), sessionCorrections: sum("sessionCorrections"),
  };
  return {
    range: days.length === 1 ? "day" : days.length === 7 ? "7d" : "30d",
    from: days[0]?.date ?? "2026-09-01",
    through: days.at(-1)?.date ?? "2026-09-30",
    days,
    totals: totals as InsightsData["totals"],
    comparison,
    brief: { generated: false, summary: "", wins: [], attention: [], nextFocus: [], referenceIds: [] },
    freshness: { niftySyncedAt: null, worktivityObservedAt: null },
  };
}

const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

it("maps every date in a 30-day newest-first daily breakdown to its exact record", async () => {
  const days = Array.from({ length: 30 }, (_, index) => day(`2026-09-${String(index + 1).padStart(2, "0")}`, { tasksCompleted: index % 5 }));
  const data = dataWith(days);
  const select = vi.fn();
  await act(async () => root.render(<DailyBreakdownPanel data={data} selectedDate={days.at(-1)!.date} onSelectDay={select} />));
  const rows = Array.from(host.querySelectorAll<HTMLButtonElement>("button[data-date]"));
  expect(rows).toHaveLength(30);
  expect(rows.map((row) => row.dataset.date)).toEqual([...days].reverse().map((item) => item.date));
  for (const row of rows) {
    select.mockClear();
    const expected = row.dataset.date!;
    await act(async () => row.click());
    expect(select).toHaveBeenCalledTimes(1);
    expect(select).toHaveBeenCalledWith(expected);
    expect(row.getAttribute("aria-label")).toContain(`${expected.slice(0, 4)}`);
  }
  expect(rows[0]!.getAttribute("aria-label")).toContain("September 30, 2026");
  expect(rows[15]!.getAttribute("aria-label")).toContain("September 15, 2026");
  expect(rows[29]!.getAttribute("aria-label")).toContain("September 1, 2026");
});

it("keeps missing plans, zero numerators, and outside-plan work distinct in a day record", async () => {
  const reference = vi.fn();
  const selectDate = vi.fn();
  const noPlan = day("2026-09-10", { planStatus: "none", planned: 3, plannedCompleted: 2, tasksCompleted: 2 });
  await act(async () => root.render(<DayRecordPanel day={noPlan} days={[noPlan]} onSelectDate={selectDate} onReference={reference} onCorrect={vi.fn()} onOpenDailyBreakdown={vi.fn()} onOpenAppTime={vi.fn()} />));
  expect(host.textContent).toContain("No plan recorded for this day.");
  const focusSection = () => host.querySelector(".ip-record-section")!.textContent;
  expect(focusSection()).not.toContain("0%");
  expect(focusSection()).not.toContain("0 of");
  expect(host.querySelector('button[aria-label="Previous day"]')?.getAttribute("aria-disabled")).toBe("true");
  expect(host.querySelector('button[aria-label="Next day"]')?.getAttribute("aria-disabled")).toBe("true");

  const zero = day("2026-09-11", { planStatus: "confirmed", planned: 4, plannedCompleted: 0, tasksCompleted: 1, completedOutsidePlan: 1, deferred: 2, sessionQuality: { status: "needs_correction", message: "Missing end.", sessionId: null } });
  await act(async () => root.render(<DayRecordPanel day={zero} days={[zero]} onSelectDate={selectDate} onReference={reference} onCorrect={vi.fn()} onOpenDailyBreakdown={vi.fn()} onOpenAppTime={vi.fn()} />));
  expect(host.textContent).toContain("Confirmed plan");
  expect(host.textContent).toContain("0 of 4 planned tasks completed (0%)");
  expect(host.textContent).toContain("1 additional task completed outside the plan.");
  expect(host.textContent).toContain("2 plan items deferred.");
  expect(host.textContent).toContain("Needs correction");
  expect(host.textContent).toContain("Missing end.");
  expect(host.textContent).not.toContain("Correct session");

  const empty = day("2026-09-12", { planStatus: "draft", planned: 0, plannedCompleted: 0, tasksCompleted: 2, completedOutsidePlan: 2 });
  await act(async () => root.render(<DayRecordPanel day={empty} days={[empty]} onSelectDate={selectDate} onReference={reference} onCorrect={vi.fn()} onOpenDailyBreakdown={vi.fn()} onOpenAppTime={vi.fn()} />));
  expect(host.textContent).toContain("Draft plan");
  expect(host.textContent).toContain("No planned tasks recorded for this plan.");
  expect(host.textContent).toContain("2 additional tasks completed outside the plan.");
  expect(focusSection()).not.toContain("0%");
});

it("keeps check-ins and evidence inline while task and plan references stay actionable", async () => {
  const open = vi.fn();
  const current = day("2026-09-12", {
    goal: { text: "Ship the handoff", provenance: "employee" },
    references: [
      { type: "plan", id: "plan-1", date: "2026-09-12", label: "Plan for the day", target: "plan" },
      { type: "task", id: "task-1", date: "2026-09-12", label: "Close the review", target: "task" },
      { type: "check_in", id: "check-1", date: "2026-09-12", label: "Sent the review note", target: "inline" },
      { type: "evidence", id: "ev-1", date: "2026-09-12", label: "Handoff notes", target: "inline" },
    ],
  });
  await act(async () => root.render(<DayRecordPanel day={current} days={[current]} onSelectDate={vi.fn()} onReference={open} onCorrect={vi.fn()} onOpenDailyBreakdown={vi.fn()} onOpenAppTime={vi.fn()} />));
  expect(host.textContent).toContain("Sent the review note");
  expect(host.textContent).toContain("Handoff notes");
  expect(host.textContent).toContain("Linked records · 3");
  const actionButtons = Array.from(host.querySelectorAll<HTMLButtonElement>(".record-links button"));
  expect(actionButtons).toHaveLength(2);
  await act(async () => actionButtons[0]!.click());
  expect(open).toHaveBeenCalledWith(current.references[0]);
  await act(async () => actionButtons[1]!.click());
  expect(open).toHaveBeenCalledWith(current.references[1]);
});

it("leads with the finished tasks by name and moves the counts below them", async () => {
  const open = vi.fn();
  const current = day("2026-09-12", {
    tasksCompleted: 3,
    references: [
      { type: "task", id: "done-1", date: "2026-09-12", label: "Fixed the client portal", target: "task", completed: true },
      { type: "task", id: "done-2", date: "2026-09-12", label: "Verified the dashboard", target: "task", completed: true },
      { type: "task", id: "open-1", date: "2026-09-12", label: "Still in progress", target: "task", completed: false },
    ],
  });
  await act(async () => root.render(<DayRecordPanel day={current} days={[current]} onSelectDate={vi.fn()} onReference={open} onCorrect={vi.fn()} onOpenDailyBreakdown={vi.fn()} onOpenAppTime={vi.fn()} />));
  const headings = Array.from(host.querySelectorAll("h3")).map((heading) => heading.textContent);
  expect(headings.slice(0, 4)).toEqual(["Workday focus", "Tasks completed · 3", "Check-ins · 1", "Session time · 1h 00m"]);
  const done = Array.from(host.querySelectorAll<HTMLButtonElement>(".ip-done-list button"));
  expect(done.map((button) => button.textContent)).toEqual(["Fixed the client portal", "Verified the dashboard"]);
  expect(host.textContent).toContain("1 more completed task is not listed here.");
  expect(host.textContent).toContain("Linked records · 1");
  await act(async () => done[1]!.click());
  expect(open).toHaveBeenCalledWith(current.references[1]);
});

it("does not point to linked records that are not there", async () => {
  const panel = (current: InsightDay) => <DayRecordPanel day={current} days={[current]} onSelectDate={vi.fn()} onReference={vi.fn()} onCorrect={vi.fn()} onOpenDailyBreakdown={vi.fn()} onOpenAppTime={vi.fn()} />;
  await act(async () => root.render(panel(day("2026-09-12", { tasksCompleted: 2, references: [] }))));
  expect(host.textContent).toContain("Completed task names are not included in this day's record.");
  await act(async () => root.render(panel(day("2026-09-12", { tasksCompleted: 1, references: [{ type: "task", id: "t", date: "2026-09-12", label: "Older server row", target: "task" }] }))));
  expect(host.textContent).toContain("Task names are in the linked records below.");
});

it("shows days without a Worktivity record as not recorded", async () => {
  const days = [day("2026-09-10", { activityContext: 0, trackedMinutes: 0, topApps: [] }), day("2026-09-11", { activityContext: 1, trackedMinutes: 0, topApps: [] }), day("2026-09-12", { activityContext: 1 })];
  await act(async () => root.render(<AppTimePanel data={{ ...dataWith(days), freshness: { niftySyncedAt: null, worktivityObservedAt: "2026-09-12T17:00:00.000Z" } }} />));
  expect(host.querySelector(".ip-app-day.is-missing")?.textContent).toBe("Sep 10Not recorded");
  expect(host.querySelector(".ip-app-day.is-zero")?.textContent).toContain("Sep 110h 00m");
  expect(host.textContent).toContain("Attendance last observed");
});

it("shows current values without inventing comparisons when no earlier period exists", async () => {
  const current = [
    day("2026-09-10", { tasksCompleted: 3, planned: 0, plannedCompleted: 0, outcomesOnTime: 0, outcomesLate: 0 }),
    day("2026-09-11", { tasksCompleted: 0, observedSeconds: 0, planned: 0, plannedCompleted: 0, updates: 0, outcomesOnTime: 0, outcomesLate: 0 }),
  ];
  await act(async () => root.render(<ComparePeriodsPanel data={dataWith(current)} />));
  expect(host.textContent).toContain("No earlier period available to compare");
  expect(host.textContent).toContain("Tasks completed");
  expect(host.textContent).toContain("No planned tasks");
  expect(host.textContent).toContain("No dated completions");
  expect(host.textContent).not.toMatch(/NaN|Infinity|percentage points/i);
  expect(host.querySelectorAll(".ip-compare-line.is-previous strong")[0]?.textContent).toBe("—");
});

it("treats missing Worktivity time differently from recorded zero and keeps session time separate", async () => {
  const missing = dataWith([day("2026-09-10", { trackedMinutes: undefined, topApps: undefined, observedSeconds: 7200 })]);
  await act(async () => root.render(<AppTimePanel data={missing} />));
  expect(host.textContent).toContain("No Worktivity app or site time recorded");
  expect(host.textContent).toContain("2h 00m");
  expect(host.textContent).toContain("separate from clocked sessions");
  expect(host.textContent).not.toContain("Not connected");
  expect(host.textContent).not.toContain("Not recorded for this day");

  const zero = dataWith([day("2026-09-10", { trackedMinutes: 0, topApps: [], observedSeconds: 3600 })]);
  await act(async () => root.render(<AppTimePanel data={zero} />));
  expect(host.textContent).toContain("No Worktivity app or site time recorded");
  expect(host.textContent).not.toContain("Not connected");
});
