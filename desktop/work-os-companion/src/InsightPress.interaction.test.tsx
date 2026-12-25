// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PersonalInsights } from "./InsightsView";
import { NotificationProvider } from "./NotificationFlyouts";
import type { InsightDay, InsightsData } from "./types";

function pressDay(overrides: Partial<InsightDay> & { date: string }): InsightDay {
  return {
    observedSeconds: 7200,
    pausedSeconds: 600,
    planStatus: "confirmed",
    planned: 3,
    plannedCompleted: 2,
    carryOver: 0,
    overdue: 0,
    updates: 1,
    updatesByKind: { progress: 1, starting: 0, completionClaim: 0, blocked: 0, priorityChange: 0, unplannedWork: 0 },
    outputEvidence: 1,
    activityContext: 1,
    trackedMinutes: 90,
    topApps: [{ name: "Figma", minutes: 50 }, { name: "Chrome", minutes: 40 }],
    tasksCompleted: 2,
    tasksOpen: 1,
    goal: { text: "Move the work forward", provenance: "employee" },
    goalSet: true,
    completed: 2,
    progressed: 1,
    deferred: 0,
    carried: 0,
    unplanned: 0,
    outcomesOnTime: 1,
    outcomesLate: 0,
    sessionCorrections: 0,
    sessionQuality: { status: "valid", message: null },
    planAdherence: { selected: overrides.planStatus === "none" ? 0 : overrides.planned ?? 3, selectedCompleted: overrides.planStatus === "none" ? 0 : overrides.plannedCompleted ?? 2, deferred: 0, removalProposed: 0 },
    completedOutsidePlan: overrides.planStatus === "none" ? null : Math.max(0, (overrides.tasksCompleted ?? 2) - (overrides.plannedCompleted ?? 2)),
    references: [],
    ...overrides,
  };
}

function pressFixture(overrides: Partial<InsightsData> = {}): InsightsData {
  const days: InsightDay[] = [
    pressDay({
      date: "2026-09-07", planStatus: "confirmed", planned: 3, plannedCompleted: 3, tasksCompleted: 3, observedSeconds: 12000, updates: 2,
      goal: { text: "Ship checkout", provenance: "employee" },
      references: [
        { type: "plan", id: "plan-7", date: "2026-09-07", label: "Goal for 2026-09-07", target: "/work-os?view=tasks&date=2026-09-07" },
        { type: "task", id: "task-7", date: "2026-09-07", label: "Close the checkout review", target: "/work-os?view=tasks&date=2026-09-07&task=7" },
        { type: "check_in", id: "checkin-7", date: "2026-09-07", label: "Finished the checkout review", target: "inline" },
        { type: "evidence", id: "evidence-7", date: "2026-09-07", label: "Checkout notes", target: "inline" },
      ],
      updatesByKind: { progress: 1, starting: 0, completionClaim: 1, blocked: 0, priorityChange: 0, unplannedWork: 0 },
    }),
    pressDay({
      date: "2026-09-08", planStatus: "confirmed", planned: 3, plannedCompleted: 1, tasksCompleted: 2, observedSeconds: 7200, updates: 1,
      goal: { text: "Review portal changes", provenance: "ai_draft" },
    }),
    pressDay({
      date: "2026-09-09", planStatus: "confirmed", planned: 3, plannedCompleted: 0, tasksCompleted: 1, observedSeconds: 0, updates: 0, trackedMinutes: 0, topApps: [], updatesByKind: undefined,
      outcomesOnTime: 0, outcomesLate: 1,
    }),
    pressDay({
      date: "2026-09-10", planStatus: "none", planned: 2, plannedCompleted: 1, tasksCompleted: 2, observedSeconds: 5400, updates: 1,
    }),
    pressDay({
      date: "2026-09-11", planStatus: "draft", planned: 0, plannedCompleted: 0, tasksCompleted: 2, observedSeconds: 3600, updates: 0, updatesByKind: undefined,
    }),
    pressDay({
      date: "2026-09-12", planStatus: "confirmed", planned: 2, plannedCompleted: 2, tasksCompleted: 2, observedSeconds: 8000, updates: 2,
    }),
    pressDay({
      date: "2026-09-13", planStatus: "confirmed", planned: 3, plannedCompleted: 1, tasksCompleted: 2, observedSeconds: 7200, updates: 4,
      goal: { text: "Finish the checkout revisions", provenance: "employee" },
      sessionQuality: { status: "needs_correction", message: "Session end was not observed.", sessionId: "session-13" },
      sessionCorrections: 1,
    }),
  ];
  const sum = (rows: InsightDay[], key: keyof InsightDay) => rows.reduce((total, row) => total + Number(row[key] ?? 0), 0);
  const totalsOf = (rows: InsightDay[]) => ({
    observedSeconds: sum(rows, "observedSeconds"), pausedSeconds: sum(rows, "pausedSeconds"),
    planned: sum(rows, "planned"), plannedCompleted: sum(rows, "plannedCompleted"),
    carryOver: sum(rows, "carryOver"), overdue: sum(rows, "overdue"), updates: sum(rows, "updates"),
    outputEvidence: sum(rows, "outputEvidence"), activityContext: sum(rows, "activityContext"),
    trackedMinutes: sum(rows, "trackedMinutes"), tasksCompleted: sum(rows, "tasksCompleted"),
    tasksOpen: sum(rows, "tasksOpen"), completed: sum(rows, "completed"), progressed: sum(rows, "progressed"),
    deferred: sum(rows, "deferred"), carried: sum(rows, "carried"), unplanned: sum(rows, "unplanned"),
    outcomesOnTime: sum(rows, "outcomesOnTime"), outcomesLate: sum(rows, "outcomesLate"),
    sessionCorrections: sum(rows, "sessionCorrections"),
  });
  const previousDays: InsightDay[] = [
    pressDay({ date: "2026-08-31", planStatus: "confirmed", planned: 2, plannedCompleted: 1, tasksCompleted: 1, observedSeconds: 3600, updates: 0, trackedMinutes: 30, topApps: [{ name: "Figma", minutes: 30 }] }),
    pressDay({ date: "2026-09-01", planStatus: "confirmed", planned: 2, plannedCompleted: 2, tasksCompleted: 2, observedSeconds: 5400, updates: 1, trackedMinutes: 45, topApps: [{ name: "Figma", minutes: 45 }] }),
    pressDay({ date: "2026-09-02", planStatus: "none", planned: 1, plannedCompleted: 0, tasksCompleted: 1, observedSeconds: 3600, updates: 0, trackedMinutes: 0, topApps: [] }),
    pressDay({ date: "2026-09-03", planStatus: "confirmed", planned: 3, plannedCompleted: 1, tasksCompleted: 1, observedSeconds: 7200, updates: 2, trackedMinutes: 60, topApps: [{ name: "Chrome", minutes: 60 }] }),
    pressDay({ date: "2026-09-04", planStatus: "confirmed", planned: 3, plannedCompleted: 2, tasksCompleted: 2, observedSeconds: 4800, updates: 1, trackedMinutes: 40, topApps: [{ name: "Chrome", minutes: 40 }] }),
    pressDay({ date: "2026-09-05", planStatus: "none", planned: 0, plannedCompleted: 0, tasksCompleted: 0, observedSeconds: 0, updates: 0, trackedMinutes: 0, topApps: [] }),
    pressDay({ date: "2026-09-06", planStatus: "none", planned: 0, plannedCompleted: 0, tasksCompleted: 0, observedSeconds: 0, updates: 0, trackedMinutes: 0, topApps: [] }),
  ];
  return {
    range: "7d",
    from: "2026-09-07",
    through: "2026-09-13",
    days,
    totals: totalsOf(days) as InsightsData["totals"],
    updateKinds: { progress: 3, starting: 0, completionClaim: 1, blocked: 1, priorityChange: 0, unplannedWork: 0 },
    consistency: { dayCount: 7, daysWithGoal: 7, daysWithUpdate: 4, daysWithCompletion: 6, currentStreak: 2, commitmentRate: 57, bestDay: { date: "2026-09-07", tasksCompleted: 3 } },
    comparison: { range: "7d", from: "2026-08-31", through: "2026-09-06", days: previousDays, totals: totalsOf(previousDays) as NonNullable<InsightsData["comparison"]>["totals"] },
    evidenceSources: [
      { provider: "github", connected: true, enabled: true, verifiedForPerson: true, evidenceCount: 4 },
      { provider: "ghl", connected: false, enabled: false, verifiedForPerson: false, evidenceCount: 0 },
    ],
    brief: { generated: false, summary: "A steady week.", wins: ["3 tasks completed."], attention: ["1 session needs correction."], nextFocus: ["Follow up on the remaining task."], referenceIds: [] },
    freshness: { niftySyncedAt: "2026-09-13T18:00:00.000Z", worktivityObservedAt: "2026-09-13T17:00:00.000Z", stale: false, staleAt: null, error: null },
    ...overrides,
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
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

function renderInsights(data: InsightsData | null, props: Partial<React.ComponentProps<typeof PersonalInsights>> = {}) {
  return act(() => root.render(
    <NotificationProvider>
      <PersonalInsights
        data={data}
        loading={false}
        range={data?.range ?? "7d"}
        onRange={vi.fn()}
        onOpenToday={vi.fn()}
        onReference={vi.fn()}
        onCorrect={vi.fn()}
        {...props}
      />
    </NotificationProvider>,
  ));
}

function buttonByText(scope: ParentNode, text: string | RegExp): HTMLButtonElement {
  const button = Array.from(scope.querySelectorAll<HTMLButtonElement>("button")).find((item) => {
    const label = item.getAttribute("aria-label") ?? item.textContent ?? "";
    return typeof text === "string" ? label.includes(text) : text.test(label);
  });
  if (!button) throw new Error(`Button not found: ${String(text)}`);
  return button;
}

describe("Press Insights production experience", () => {
  it("keeps the period total stable while day selection updates daily plan progress", async () => {
    const data = pressFixture();
    await renderInsights(data);
    expect(host.textContent).toContain("14");
    expect(host.textContent).toContain("Tasks completed");
    expect(host.textContent).toContain("1 of 3 planned tasks completed");
    expect(host.textContent).toContain("33%");
    expect(host.textContent).toContain("1 additional task completed outside the plan");
    expect(host.textContent).toContain("Sunday, Sep 13");

    await act(async () => buttonByText(host, "Saturday, September 12, 2026: 2 tasks completed").click());
    expect(host.textContent).toContain("2 of 2 planned tasks completed");
    expect(host.textContent).toContain("100%");
    expect(host.textContent).not.toContain("1 additional task completed outside the plan");
    expect(host.querySelector(".ip-total strong")?.textContent).toBe("14");
    expect(host.textContent).toContain("Saturday, Sep 12");

    await act(async () => buttonByText(host, "Thursday, September 10, 2026: 2 tasks completed").click());
    expect(host.textContent).toContain("No plan recorded");
    expect(host.querySelector(".ip-seal b")?.textContent).toBe("—");
    expect(host.querySelector(".ip-plan")?.textContent).not.toContain("0%");

    await act(async () => buttonByText(host, "Wednesday, September 9, 2026: 1 task completed").click());
    expect(host.textContent).toContain("0 of 3 planned tasks completed");
    expect(host.querySelector(".ip-seal b")?.textContent).toBe("0%");

    await act(async () => buttonByText(host, "Friday, September 11, 2026: 2 tasks completed").click());
    expect(host.textContent).toContain("No planned tasks recorded");
    expect(host.textContent).toContain("2 additional tasks completed outside the plan");
    expect(host.querySelector(".ip-seal b")?.textContent).toBe("—");
  });

  it("switches metrics and keeps comparison copy truthful when comparison data is missing or zero", async () => {
    const data = pressFixture();
    await renderInsights(data);
    await act(async () => buttonByText(host, "Session time").click());
    expect(host.querySelector(".ip-total strong")?.textContent).toBe("12h 03m");
    expect(host.textContent).toContain("more than the previous 7 days");
    await act(async () => buttonByText(host, "Check-ins").click());
    expect(host.querySelector(".ip-total strong")?.textContent).toBe("10");

    const missing = pressFixture({ comparison: undefined });
    await renderInsights(missing);
    expect(host.textContent).toContain("No earlier period available to compare");
    expect(host.textContent).not.toContain("previous 7 days");

    const zeroPrevious = pressFixture();
    zeroPrevious.comparison = {
      ...zeroPrevious.comparison!,
      totals: { ...zeroPrevious.comparison!.totals, tasksCompleted: 0 },
    };
    await renderInsights(zeroPrevious);
    await act(async () => buttonByText(host, "Tasks completed").click());
    expect(host.textContent).toContain("Up from 0 compared with the previous 7 days");
  });

  it("supports arrow, Home and End keyboard chart navigation with roving focus", async () => {
    await renderInsights(pressFixture());
    const last = buttonByText(host, "Sunday, September 13, 2026");
    expect(last.getAttribute("aria-pressed")).toBe("true");
    expect(last.tabIndex).toBe(0);
    await act(async () => {
      last.focus();
      last.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    });
    expect(buttonByText(host, "Saturday, September 12, 2026").getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(buttonByText(host, "Saturday, September 12, 2026"));
    await act(async () => document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true })));
    expect(buttonByText(host, "Monday, September 7, 2026").getAttribute("aria-pressed")).toBe("true");
    await act(async () => document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true })));
    expect(buttonByText(host, "Sunday, September 13, 2026").getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector(".ip-sr-only table")?.textContent).toContain("Sunday, September 13");
  });

  it("opens the selected day record, navigates days, runs correction and restores focus", async () => {
    const open = vi.fn();
    const correct = vi.fn();
    await renderInsights(pressFixture(), { onReference: open, onCorrect: correct });
    const trigger = buttonByText(host, "View day");
    trigger.focus();
    await act(async () => trigger.click());
    let dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.textContent).toContain("Day record");
    expect(dialog.textContent).toContain("Sunday, September 13");
    expect(dialog.textContent).toContain("Workday focus");
    expect(dialog.textContent).toContain("Finish the checkout revisions");
    expect(dialog.textContent).toContain("Confirmed plan");
    expect(dialog.textContent).toContain("1 of 3 planned tasks completed (33%)");
    expect(dialog.textContent).toContain("Needs correction");
    expect(dialog.textContent).toContain("Session end was not observed.");
    expect(dialog.querySelector('[role="region"]')?.getAttribute("aria-label")).toBe("Day record content");
    expect(dialog.querySelector('[role="region"]')?.getAttribute("tabindex")).toBe("0");

    await act(async () => buttonByText(dialog, "Previous day").click());
    expect(dialog.textContent).toContain("Saturday, September 12");
    expect(host.querySelector(".ip-total strong")?.textContent).toBe("14");

    await act(async () => buttonByText(dialog, "Next day").click());
    expect(dialog.textContent).toContain("Sunday, September 13");
    await act(async () => buttonByText(dialog, "Correct session").click());
    expect(correct).toHaveBeenCalledWith(expect.objectContaining({ status: "needs_correction", sessionId: "session-13" }), "2026-09-13");
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    await act(async () => trigger.click());
    dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
    await act(async () => buttonByText(dialog, "Previous day").click());
    await act(async () => buttonByText(dialog, "Previous day").click());
    await act(async () => buttonByText(dialog, "Previous day").click());
    await act(async () => buttonByText(dialog, "Previous day").click());
    await act(async () => buttonByText(dialog, "Previous day").click());
    await act(async () => buttonByText(dialog, "Previous day").click());
    expect(dialog.textContent).toContain("Monday, September 7");
    expect(buttonByText(dialog, "Previous day").getAttribute("aria-disabled")).toBe("true");
    await act(async () => buttonByText(dialog, "Close the checkout review").click());
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ type: "task", id: "task-7" }));
  });

  it("opens the exact matching day from the newest-first daily breakdown for every day", async () => {
    const data = pressFixture();
    await renderInsights(data);
    await act(async () => buttonByText(host, "Daily breakdown").click());
    let dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.textContent).toContain("Daily breakdown");
    expect(dialog.textContent).toContain("Newest first");
    expect(dialog.textContent).toContain("7 of 14 planned tasks completed (50%)");
    const ordered = [...data.days].reverse().map((day) => day.date);
    expect(Array.from(dialog.querySelectorAll<HTMLButtonElement>("button[data-date]")).map((row) => row.dataset.date)).toEqual(ordered);
    for (const date of ordered) {
      const row = dialog.querySelector<HTMLButtonElement>(`button[data-date="${date}"]`)!;
      await act(async () => row.click());
      dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
      expect(dialog.textContent).toContain(`${date.slice(0, 4)}`);
      expect(dialog.querySelector(".ip-record-date")?.textContent).toContain(
        new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`)),
      );
      await act(async () => buttonByText(dialog, "All days").click());
      dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
    }
  }, 20000);

  it("renders truthful period comparisons with raw values, ratios and missing comparisons", async () => {
    const data = pressFixture();
    await renderInsights(data);
    await act(async () => buttonByText(host, "Compare periods").click());
    let dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.textContent).toContain("Sep 7 – Sep 13, 2026");
    expect(dialog.textContent).toContain("Aug 31 – Sep 6, 2026");
    expect(dialog.textContent).toContain("Tasks completed");
    expect(dialog.textContent).toContain("Plan completion");
    expect(dialog.textContent).toContain("7 of 14 (50%)");
    expect(dialog.textContent).toContain("6 of 10 (60%)");
    expect(dialog.textContent).toContain("10 percentage points lower");
    expect(dialog.textContent).toContain("On-time completion");
    expect(dialog.textContent).toContain("Blockers reported");
    expect(dialog.textContent).toContain("not confirmed unresolved blockers");

    const missing = pressFixture({ comparison: undefined });
    await renderInsights(missing);
    await act(async () => buttonByText(host, "Compare periods").click());
    dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.textContent).toContain("No earlier period available to compare");
    expect(dialog.textContent).not.toMatch(/NaN|Infinity|percentage points/i);
  });

  it("keeps app time separate from session time and shows missing provider data honestly", async () => {
    await renderInsights(pressFixture());
    await act(async () => buttonByText(host, "App time").click());
    let dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.textContent).toContain("Worktivity");
    expect(dialog.textContent).toContain("Figma");
    expect(dialog.textContent).toContain("Chrome");
    expect(dialog.textContent).toContain("separate from clocked sessions");
    expect(dialog.textContent).toContain("9h 00m");
    expect(dialog.textContent).toContain("12h 03m");
    expect(dialog.textContent).toContain("Attendance last observed");
    expect(dialog.textContent).not.toContain("Not connected");

    const noTracking = pressFixture();
    noTracking.days = noTracking.days.map((day) => ({ ...day, trackedMinutes: 0, topApps: [] }));
    noTracking.totals = { ...noTracking.totals, trackedMinutes: 0 };
    await renderInsights(noTracking);
    await act(async () => buttonByText(host, "App time").click());
    dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.textContent).toContain("No Worktivity app or site time recorded");
    expect(dialog.textContent).not.toContain("Not connected");
  });


  it("ignores a superseded synthesis failure after switching periods and returning", async () => {
    const dataA = pressFixture();
    const dataB = { ...dataA, through: "2026-09-20" };
    const pending: Array<{ through: string; resolve: (value: { synthesis: string; mode: "ai" }) => void; reject: (error: Error) => void }> = [];
    const synthesizeRequest = vi.fn((args: { range: "day" | "7d" | "30d"; through: string }) => new Promise<{ synthesis: string; mode: "ai" }>((resolve, reject) => {
      pending.push({ through: args.through, resolve, reject });
    }));
    const render = (data: InsightsData) => act(() => root.render(
      <NotificationProvider>
        <PersonalInsights
          data={data}
          loading={false}
          range="7d"
          onRange={vi.fn()}
          onOpenToday={vi.fn()}
          onReference={vi.fn()}
          onCorrect={vi.fn()}
          synthesizeRequest={synthesizeRequest}
        />
      </NotificationProvider>,
    ));
    await render(dataA);
    await act(async () => buttonByText(host, "Synthesize with AI").click());
    expect(pending).toHaveLength(1);
    await render(dataB);
    await render(dataA);
    await act(async () => buttonByText(host, "Synthesize with AI").click());
    expect(pending).toHaveLength(2);
    await act(async () => pending[1]!.resolve({ synthesis: "**What went well**\n\nFresh grounded reading.", mode: "ai" }));
    expect(host.textContent).toContain("Fresh grounded reading.");
    await act(async () => pending[0]!.reject(new Error("late failure")));
    expect(host.textContent).toContain("Fresh grounded reading.");
    expect(host.textContent).not.toContain("The assistant is unavailable");
  });

  it("navigates periods through the real through-date callback and date picker", async () => {
    const through = vi.fn();
    await renderInsights(pressFixture(), { through: "2026-09-13", currentDate: "2026-09-13", onThrough: through });
    expect(buttonByText(host, "Next period").getAttribute("aria-disabled")).toBe("true");
    await act(async () => buttonByText(host, "Previous period").click());
    expect(through).toHaveBeenLastCalledWith("2026-09-06");

    const picker = buttonByText(host, "Choose period end date");
    await act(async () => picker.click());
    const calendar = document.querySelector<HTMLElement>(".paper-datepicker")!;
    expect(calendar).not.toBeNull();
    expect(calendar.querySelector("[role=group]")!.getAttribute("aria-label")).toContain("September 2026");
    const day = calendar.querySelector<HTMLButtonElement>('button[data-date="2026-09-04"]')!;
    await act(async () => day.click());
    expect(through).toHaveBeenLastCalledWith("2026-09-04");
    expect(document.querySelector(".paper-datepicker")).toBeNull();
  });

  it("keeps the metric, selected day and focus when the range changes", async () => {
    const change = vi.fn();
    const data = pressFixture();
    await renderInsights(data, { onViewChange: change });
    await act(async () => buttonByText(host, "Session time").click());
    await act(async () => buttonByText(host, "Saturday, September 12, 2026").click());
    expect(change).toHaveBeenLastCalledWith({ metric: "session", date: "2026-09-12" });
    const month = buttonByText(host, "30 days");
    month.focus();
    await renderInsights(null, { range: "30d", loading: true, onViewChange: change });
    await renderInsights({ ...data, range: "30d" }, { range: "30d", onViewChange: change });
    expect(document.activeElement).toBe(buttonByText(host, "30 days"));
    expect(buttonByText(host, "Session time").getAttribute("aria-checked")).toBe("true");
    expect(host.querySelector(".ip-pick b")?.textContent).toBe("Saturday, Sep 12");
  });

  it("keeps focus on a day step that reaches the end of the range", async () => {
    await renderInsights(pressFixture());
    const ticketNext = () => host.querySelector<HTMLButtonElement>('.ip-pick [aria-label="Next day"]')!;
    await act(async () => host.querySelector<HTMLButtonElement>('.ip-pick [aria-label="Previous day"]')!.click());
    ticketNext().focus();
    await act(async () => ticketNext().click());
    expect(ticketNext().getAttribute("aria-disabled")).toBe("true");
    expect(ticketNext().disabled).toBe(false);
    expect(document.activeElement).toBe(ticketNext());
    await act(async () => ticketNext().click());
    expect(host.querySelector(".ip-pick b")?.textContent).toBe("Sunday, Sep 13");
  });

  it("lets a finger slide across the narrow 30-day bars to choose a day", async () => {
    const days = Array.from({ length: 30 }, (_, index) => pressDay({ date: new Date(Date.UTC(2026, 7, 15 + index, 12)).toISOString().slice(0, 10) }));
    await renderInsights(pressFixture({ range: "30d", from: days[0]!.date, through: days.at(-1)!.date, days, comparison: undefined }));
    const plot = host.querySelector<HTMLElement>(".ip-plot")!;
    plot.querySelectorAll<HTMLElement>("button[data-day-index]").forEach((button, index) => {
      button.getBoundingClientRect = () => new DOMRect(index * 10, 0, 10, 100);
    });
    const slide = (type: string, clientX: number, pointerType = "touch") => act(async () => {
      plot.dispatchEvent(new PointerEvent(type, { clientX, pointerType, buttons: 1, bubbles: true }));
    });
    const picked = () => plot.querySelector<HTMLElement>('[aria-pressed="true"]')!.dataset.dayIndex;
    await slide("pointerdown", 45);
    expect(picked()).toBe("4");
    await slide("pointermove", 128);
    expect(picked()).toBe("12");
    await slide("pointermove", 900);
    expect(picked()).toBe("29");
    await slide("pointermove", 45, "mouse");
    expect(picked()).toBe("29");
  });

  it("only says Today for today, and Today always returns there", async () => {
    const onRange = vi.fn();
    const onThrough = vi.fn();
    const nav = { currentDate: "2026-09-20", onRange, onThrough };
    await renderInsights(pressFixture(), { through: "2026-09-13", ...nav });
    await act(async () => buttonByText(host, "Today").click());
    expect(onRange).toHaveBeenCalledWith("day");
    expect(onThrough).toHaveBeenCalledWith("2026-09-20");

    const single = (date: string) => pressFixture({ range: "day", from: date, through: date, days: [pressDay({ date })], comparison: undefined });
    await renderInsights(single("2026-09-13"), { range: "day", through: "2026-09-13", ...nav });
    const pressed = () => host.querySelector('[aria-label="Insight range"] [aria-checked="true"]')?.textContent;
    expect(pressed()).toBe("Day");
    onThrough.mockClear();
    await act(async () => buttonByText(host, "Go to today").click());
    expect(onThrough).toHaveBeenCalledWith("2026-09-20");
    expect(host.querySelectorAll('[aria-label="Previous day"]')).toHaveLength(1);

    await renderInsights(single("2026-09-20"), { range: "day", through: "2026-09-20", ...nav });
    expect(pressed()).toBe("Today");
    expect(host.textContent).not.toContain("Go to today");
  });

  it("renders single-day composition, empty state and unavailable retry", async () => {
    const day = pressFixture({
      range: "day", from: "2026-09-13", through: "2026-09-13",
      days: [pressFixture().days.at(-1)!],
      totals: { ...pressFixture().totals, tasksCompleted: 2, observedSeconds: 7200, updates: 4 },
      comparison: { range: "day", from: "2026-09-12", through: "2026-09-12", days: [pressFixture().days[5]!], totals: pressFixture().totals },
    });
    await renderInsights(day, { range: "day" });
    expect(host.querySelector(".trend-chart-wrap")).toBeNull();
    expect(host.querySelector(".daily-rhythm-strip")).toBeNull();
    expect(host.textContent).toContain("Sunday, Sep 13");

    const empty = pressFixture({ days: pressFixture().days.map((item) => ({ ...item, observedSeconds: 0, tasksCompleted: 0, planned: 0, plannedCompleted: 0, updates: 0, outputEvidence: 0, trackedMinutes: 0, topApps: [], goal: undefined, goalSet: false, planStatus: "none", carried: 0, carryOver: 0, overdue: 0, sessionQuality: { status: "valid", message: null }, references: [] })) });
    empty.totals = { ...empty.totals, tasksCompleted: 0, observedSeconds: 0, planned: 0, plannedCompleted: 0, updates: 0, outputEvidence: 0, trackedMinutes: 0, carried: 0, carryOver: 0, overdue: 0 };
    await renderInsights(empty);
    expect(host.textContent).toContain("No work recorded in this range");
    expect(host.querySelector(".ip-state-card svg[aria-hidden='true']")).toBeTruthy();
    expect([...host.querySelectorAll(".ip-state-card button")].map((button) => button.textContent)).toEqual(["Open My Day"]);

    const retry = vi.fn();
    await renderInsights(null, { onRetry: retry });
    expect(host.querySelector(".ip-state-card h2")?.textContent).toBe("Insights couldn’t load");
    expect(host.querySelector(".ip-state-card p")?.textContent).toBe("Check your connection.");
    expect(host.querySelector(".ip-state-card")?.getAttribute("role")).toBe("alert");
    expect(host.querySelector(".ip-state-card svg[aria-hidden='true']")).toBeTruthy();
    await act(async () => buttonByText(host, "Try again").click());
    expect(retry).toHaveBeenCalled();
  });
});
