// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TasksWorkspace } from "./app/views/TasksWorkspace";
import { DEFAULT_TASK_SORT, type TaskRow } from "./taskWorkspace";
import type { UpNextController } from "./useUpNext";
import type { DailyPlan } from "./types";

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { callback(16); return 1; });
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const today = "2026-08-21";
const taskA: TaskRow = { id: "task-a", title: "Ship unified workspace", due_date: today, completed: false };
const taskB: TaskRow = { id: "task-b", title: "Review provider sync failures", due_date: "2026-08-20", completed: false, assignee_person_ids: ["person-1"] };
const taskC: TaskRow = { id: "task-c", title: "Follow up on launch notes", due_date: "2026-08-19", completed: false };

const plan: DailyPlan = {
  id: "plan",
  status: "draft",
  freeform_intent: "Ship the unified workspace.",
  goal_provenance: "employee",
  shift_date: today,
  revision: 2,
  items: [
    { id: "item-a", task_id: "task-a", source: "due_today", disposition: "selected", rank: 0, title_snapshot: "Ship unified workspace", blocker: null, item_kind: "nifty_task", completion_state: "open" },
    { id: "item-b", task_id: "task-b", source: "carry_over", disposition: "selected", rank: 1, title_snapshot: "Review provider sync failures", blocker: null, item_kind: "nifty_task", completion_state: "open" },
  ],
};

function controller(overrides: Partial<UpNextController> = {}): UpNextController {
  return {
    task: null,
    source: null,
    reason: undefined,
    status: "ready",
    canPin: (task: TaskRow) => task.completed !== true,
    pin: vi.fn(),
    unpin: vi.fn(),
    dismiss: vi.fn(),
    retry: vi.fn(),
    confirmRemoval: vi.fn(),
    ...overrides,
  } as UpNextController;
}

function props(upNext: UpNextController | undefined, extra: Record<string, any> = {}) {
  return {
    upNext,
    currentDate: today,
    historyDate: today,
    currentPlan: plan,
    historicalPlan: null,
    historicalTasks: [],
    goal: "Ship the unified workspace.",
    goalProvenance: "employee" as const,
    suggestion: null,
    saveState: "saved" as const,
    taskView: "today" as const,
    taskSort: DEFAULT_TASK_SORT,
    todayTasks: [taskA, taskB],
    focusTasks: [taskA, taskB, taskC],
    taskHistory: [taskA, taskB, taskC],
    carryOver: [],
    carryOverOpen: false,
    loadingMore: false,
    hasMore: false,
    busy: false,
    onTaskView: () => undefined,
    onTaskSort: () => undefined,
    onDate: async () => undefined,
    onEditFocus: () => undefined,
    onAddTask: vi.fn(),
    onOpenTask: vi.fn(),
    onEditTask: () => undefined,
    onArchiveTask: () => undefined,
    onDeleteTask: () => undefined,
    onSurfaceTask: () => undefined,
    onTaskCompletion: vi.fn(),
    onCarryOverOpen: () => undefined,
    onLoadMore: () => undefined,
    ...extra,
  };
}

function render(next: UpNextController | undefined, extra: Record<string, any> = {}) {
  const p = props(next, extra);
  act(() => root.render(<TasksWorkspace {...p} />));
  return p;
}

function ticketTitle() {
  return host.querySelector(".paper-ticket .paper-title span")?.textContent ?? "";
}

describe("Tasks Up next ticket", () => {
  it("lists the plan-ranked queue and navigates in both directions", () => {
    const upNext = controller();
    render(upNext);
    expect(host.querySelector(".paper-ticket")?.getAttribute("aria-label")).toBe("Up next");
    expect(ticketTitle()).toBe("Ship unified workspace");
    const next = host.querySelector<HTMLButtonElement>('.paper-ticket button[aria-label="Next task"]')!;
    act(() => next.click());
    expect(ticketTitle()).toBe("Review provider sync failures");
    const prev = host.querySelector<HTMLButtonElement>('.paper-ticket button[aria-label="Previous task"]')!;
    act(() => prev.click());
    expect(ticketTitle()).toBe("Ship unified workspace");
  });

  it("pins the displayed queue task through the shared controller and unpins a pin", () => {
    const upNext = controller();
    const p = render(upNext);
    act(() => host.querySelector<HTMLButtonElement>('.paper-ticket button[aria-label="Next task"]')!.click());
    expect(ticketTitle()).toBe("Review provider sync failures");
    act(() => host.querySelector<HTMLButtonElement>('.paper-ticket button[aria-label="Pin task"]')!.click());
    expect(upNext.pin).toHaveBeenCalledWith(taskB);

    const pinned = controller({ task: taskB, source: "pin" });
    act(() => root.render(<TasksWorkspace {...p} upNext={pinned} />));
    const unpin = host.querySelector<HTMLButtonElement>('.paper-ticket button[aria-label="Unpin task"]')!;
    expect(unpin.getAttribute("aria-pressed")).toBe("true");
    act(() => unpin.click());
    expect(pinned.unpin).toHaveBeenCalledOnce();
  });

  it("surfaces Otto's grounded reason and lets the suggestion be dismissed", () => {
    const upNext = controller({ task: taskC, source: "otto", reason: "Past its due date." });
    render(upNext, { todayTasks: [taskA, taskB], taskHistory: [taskA, taskB, taskC] });
    expect(ticketTitle()).toBe("Follow up on launch notes");
    expect(host.querySelector(".paper-ticket-reason")?.textContent).toContain("Suggested by Otto");
    expect(host.querySelector(".paper-ticket-reason")?.textContent).toContain("Past its due date.");
    act(() => host.querySelector<HTMLButtonElement>(".paper-ticket-reason button")!.click());
    expect(upNext.dismiss).toHaveBeenCalledOnce();
  });

  it("completes the displayed task and advances to the next open one when it leaves", () => {
    const upNext = controller();
    const p = render(upNext);
    expect(ticketTitle()).toBe("Ship unified workspace");
    act(() => host.querySelector<HTMLButtonElement>('.paper-ticket .paper-tick')!.click());
    expect(p.onTaskCompletion).toHaveBeenCalledWith(taskA, true);
    // The completion is reflected in the live day list; the ticket advances.
    const completedA = { ...taskA, completed: true };
    const nextPlan: DailyPlan = { ...plan, items: plan.items.map((item) => item.task_id === "task-a" ? { ...item, completion_state: "completed" as const } : item) };
    act(() => root.render(<TasksWorkspace {...p} todayTasks={[completedA, taskB]} focusTasks={[completedA, taskB, taskC]} currentPlan={nextPlan} />));
    expect(ticketTitle()).toBe("Review provider sync failures");
  });

  it("shows loading, failure and empty-queue states with a recovery path", () => {
    const loading = controller({ status: "loading" });
    render(loading, { todayTasks: [], currentPlan: null, taskHistory: [], focusTasks: [] });
    expect(host.querySelector(".paper-ticket")?.textContent).toContain("Loading Up next");

    const failed = controller({ status: "error", retry: vi.fn() });
    const p = props(failed, { todayTasks: [], currentPlan: null, taskHistory: [], focusTasks: [] });
    act(() => root.render(<TasksWorkspace {...p} />));
    expect(host.querySelector(".paper-ticket")?.textContent).toContain("Couldn’t load Up next.");
    act(() => host.querySelector<HTMLButtonElement>(".paper-ticket-status .ui-button")!.click());
    expect(failed.retry).toHaveBeenCalledOnce();

    const empty = controller();
    const emptyProps = props(empty, { todayTasks: [], currentPlan: null, taskHistory: [], focusTasks: [] });
    act(() => root.render(<TasksWorkspace {...emptyProps} />));
    expect(host.querySelector(".paper-ticket")?.textContent).toContain("Add a task to your day");
    act(() => host.querySelector<HTMLButtonElement>(".paper-ticket .paper-title")!.click());
    expect(emptyProps.onAddTask).toHaveBeenCalledOnce();
  });

  it("keeps the ticket out of historical days", () => {
    render(controller(), { historyDate: "2026-08-20", historicalPlan: null, historicalTasks: [taskB] });
    expect(host.querySelector(".paper-ticket")).toBeNull();
  });
});
