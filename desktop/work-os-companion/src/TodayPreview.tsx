import { isMacOS } from "./platform";
import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { ProgressComposer } from "./App";
import { ActiveWorkdayDashboard, OffShiftDashboard } from "./DashboardSurface";
import { buildWorkdayDashboardModel } from "./dashboardModel";
import { WorktivityControlNotice, type WorktivityControlNoticeState } from "./WorktivityControlNotice";
import { shiftPulse } from "./shiftPulse";
import type { InsightsData, InsightDay } from "./types";
import { isOverdueTask, type TaskRow } from "./taskWorkspace";
import { TaskDetailsModal } from "./taskSurfaces";
import { useModalFocusTrap } from "./app/hooks/useModalFocusTrap";
import SidebarNav, { type SidebarNavProps } from "./SidebarNav";
import { taskCapabilities } from "@wrazy/work-os-shared/task-permissions";
import { formatWorkOsDate } from "./dateFormat";

const initialTasks: TaskRow[] = [
  { id: "today-1", title: "Finalize the active workday experience", description: "Ship the KPI strip and the top-task cards for the pre-shift dashboard.", priority: "high", due_date: "2026-08-25", completed: false, subtask_total: 4, subtask_completed: 2 },
  { id: "today-2", title: "Verify the progress update conversation", description: "Confirm receipts and classification for every composer intent.", priority: "medium", due_date: "2026-08-25", completed: false },
  { id: "today-3", title: "Review responsive task states", description: "Rows must stay legible at 390px without horizontal scroll.", priority: "low", due_date: "2026-08-25", completed: true },
];

const previousTasks: TaskRow[] = [
  { id: "previous-1", title: "Reconcile yesterday’s sync notes", due_date: "2026-08-24", completed: false },
  { id: "previous-2", title: "Close the remaining desktop QA item", due_date: "2026-08-24", completed: false },
];

const otherTasks: TaskRow[] = [
  { id: "older-1", title: "Document the provider retry behavior", due_date: "2026-08-21", completed: false, priority: "medium" },
  { id: "older-2", title: "Resolve the remaining installer follow-up", due_date: "2026-08-19", completed: false, priority: "low" },
];

/** The preview's seven-day record; the live dashboard reads the same shape from
 *  the insights endpoint. Completed counts rise across the week so the margin
 *  chart and reliability bars both have something truthful-looking to draw. */
function previewWeek(through: string): InsightsData {
  const completed = [3, 5, 2, 6, 4, 7, 2];
  const days: InsightDay[] = completed.map((tasksCompleted, index) => {
    const date = new Date(`${through}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() - (completed.length - 1 - index));
    return {
      date: date.toISOString().slice(0, 10),
      observedSeconds: 21_600,
      pausedSeconds: 1_800,
      planStatus: "confirmed" as const,
      planned: 7,
      plannedCompleted: tasksCompleted,
      planAdherence: { selected: 7, selectedCompleted: tasksCompleted, deferred: 0, removalProposed: 0 },
      carryOver: 1,
      overdue: 0,
      updates: 3,
      outputEvidence: 2,
      activityContext: 4,
      tasksCompleted,
      tasksOpen: Math.max(0, 7 - tasksCompleted),
      goalSet: true,
      completed: tasksCompleted,
      progressed: 1,
      deferred: 0,
      carried: 1,
      unplanned: 0,
      outcomesOnTime: Math.max(0, tasksCompleted - 1),
      outcomesLate: tasksCompleted > 0 ? 1 : 0,
      sessionCorrections: 0,
      breakFreshness: "observed" as const,
      references: [],
    };
  });
  const total = (key: "observedSeconds" | "pausedSeconds" | "planned" | "plannedCompleted" | "carryOver" | "overdue" | "updates" | "outputEvidence" | "activityContext" | "tasksCompleted" | "tasksOpen") =>
    days.reduce((sum, day) => sum + Number(day[key] ?? 0), 0);
  return {
    range: "7d",
    from: days[0]?.date ?? through,
    through,
    days,
    totals: {
      observedSeconds: total("observedSeconds"),
      pausedSeconds: total("pausedSeconds"),
      planned: total("planned"),
      plannedCompleted: total("plannedCompleted"),
      carryOver: total("carryOver"),
      overdue: total("overdue"),
      updates: total("updates"),
      outputEvidence: total("outputEvidence"),
      activityContext: total("activityContext"),
      tasksCompleted: total("tasksCompleted"),
      tasksOpen: total("tasksOpen"),
    },
    consistency: {
      dayCount: days.length,
      daysWithGoal: 6,
      daysWithUpdate: 5,
      daysWithCompletion: 7,
      currentStreak: 3,
      commitmentRate: 0.8,
      bestDay: { date: days[5]?.date ?? through, tasksCompleted: 7 },
    },
    brief: { generated: true, summary: "", wins: [], attention: [], nextFocus: [], referenceIds: [] },
    freshness: { niftySyncedAt: null, worktivityObservedAt: null },
  };
}

/** What a host page adds to the sample sidebar. The app itself always has both. */
type PreviewRailExtras = Pick<SidebarNavProps, "identity" | "notifications">;

function PreviewRail({ extras }: { extras?: PreviewRailExtras | undefined }) {
  const expanded = new URLSearchParams(window.location.search).get("sidebar") === "expanded";
  return <SidebarNav activeView="day" onNavigate={() => undefined} onNewChat={() => undefined} initiallyCollapsed={!expanded} {...extras} />;
}

type MetricKey = "planned" | "open" | "completed" | "overdue" | "carryover";

const metricTitles: Record<MetricKey, string> = {
  planned: "Planned tasks",
  open: "Open today",
  completed: "Completed",
  overdue: "Overdue",
  carryover: "Carried over",
};

/** Local-only preview panel so Day overview counts behave like their live
 * destinations: each opens the matching tasks with details and reopening. */
function PreviewMetricPanel({ title, tasks, onClose, onReopen }: {
  title: string; tasks: TaskRow[]; onClose: () => void; onReopen: (task: TaskRow) => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const panel = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const active = document.activeElement;
    restoreFocus.current = active instanceof HTMLElement
      && active !== document.body && active !== document.documentElement
      && active.matches('button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])')
      ? active : null;
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onCloseRef.current(); return; }
      if (event.key !== "Tab" || !panel.current) return;
      const controls = Array.from(panel.current.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'));
      if (!controls.length) { event.preventDefault(); return; }
      const first = controls[0]!;
      const last = controls[controls.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !panel.current.contains(active))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (active === last || !panel.current.contains(active))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const target = restoreFocus.current?.isConnected
        ? restoreFocus.current
        : document.querySelector<HTMLElement>(".work-queue-tabs .active, .work-queue-header button");
      target?.focus();
    };
  }, []);
  useEffect(() => {
    if (expanded && !tasks.some((task) => String(task.id) === expanded)) {
      setExpanded(null);
      closeButton.current?.focus();
    }
  }, [expanded, tasks]);
  return <div className="preview-metric-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onCloseRef.current(); }}>
    <section ref={panel} className="preview-metric-panel" role="dialog" aria-modal="true" aria-labelledby="preview-metric-title">
      <header>
        <div><small>Day overview</small><h2 id="preview-metric-title">{title}</h2></div>
        <button ref={closeButton} type="button" onClick={onCloseRef.current}>Close</button>
      </header>
      {tasks.length ? <div className="preview-metric-list">{tasks.map((task) => {
        const id = String(task.id);
        const open = expanded === id;
        const completed = task.completed === true;
        const due = typeof task.due_date === "string" ? formatWorkOsDate(task.due_date.slice(0, 10), "—", new Date(`${task.due_date.slice(0, 10)}T12:00:00Z`)) : "No date";
        return <article key={id} className="preview-metric-task">
          <button type="button" className="preview-metric-task-title" aria-expanded={open} onClick={() => setExpanded(open ? null : id)}>
            <strong>{task.title ?? "Untitled task"}</strong>
            <span>{completed ? "Completed" : `Due ${due}`}</span>
          </button>
          {open && <div className="preview-metric-details">
            <p>{task.description || "No description."}</p>
            <dl>
              <div><dt>Status</dt><dd>{completed ? "Completed" : "Open"}</dd></div>
              <div><dt>Priority</dt><dd>{task.priority ? String(task.priority) : "None"}</dd></div>
              <div><dt>Due</dt><dd>{due}</dd></div>
            </dl>
            {completed && <button type="button" onClick={() => onReopen(task)}>Reopen task</button>}
          </div>}
        </article>;
      })}</div> : <p className="preview-metric-empty">Nothing in this view.</p>}
    </section>
  </div>;
}

export default function TodayPreview({ rail }: { rail?: PreviewRailExtras | undefined } = {}) {
  const params = new URLSearchParams(window.location.search);
  const previewState = params.get("preview-state");
  const attendanceControlsSupported = params.get("platform") !== "macos" && !isMacOS();
  const observedOnly = previewState?.startsWith("worktivity-active") === true;
  const conversationPreview = previewState === "conversation";
  const goalPreview = previewState === "goal";
  const [tasks, setTasks] = useState<TaskRow[]>(() => initialTasks.map((task) => ({ ...task, assignee_person_ids: ["preview-person"] })));
  const currentDate = previewState?.startsWith("pre-shift") ? "2026-08-26" : "2026-08-25";
  const [pin, setPin] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const add = () => setTasks(current => [...current, { id: crypto.randomUUID(), title: "New task for today", due_date: currentDate, completed: false, assignee_person_ids: ["preview-person"] }]);
  // My Day opens the same task panel as Tasks, with the same body scope App sets.
  const [openTask, setOpenTask] = useState<TaskRow | null>(null);
  useEffect(() => {
    document.body.classList.add("paper-tasks-open");
    return () => document.body.classList.remove("paper-tasks-open");
  }, []);
  useModalFocusTrap({ modalOpen: openTask !== null, taskFinderOpen: false, dismissTopLayer: () => setOpenTask(null) });
  const taskPanel = openTask && <TaskDetailsModal details={{ task: openTask as unknown as Record<string, unknown>, subtasks: [], moveTargets: [] }} loading={false} readOnly={false} currentDate={currentDate} busy={false}
    subtaskTitle="" subtaskDescription="" subtaskMenuId={null} moveMenuId={null} loadEvidence={async () => new Blob()} onAttachEvidence={() => undefined}
    onSubtaskTitle={() => undefined} onSubtaskDescription={() => undefined} onSubtaskMenu={() => undefined} onMoveMenu={() => undefined} onSubtaskCreate={() => undefined} onEditTask={() => undefined}
    onCompleteTask={(completed) => { setTasks((current) => current.map((item) => item.id === openTask.id ? { ...item, completed } : item)); setOpenTask(null); }} onMoveSubtask={() => undefined} onToggleSubtask={() => undefined} onArchiveSubtask={() => undefined} onDeleteSubtask={() => undefined} onClose={() => setOpenTask(null)} />;
  const taskRows = tasks.map((task) => ({ ...task, capabilities: taskCapabilities(task, { role: "employee", personId: "preview-person" }, currentDate) }));
  const picked = [...taskRows, ...previousTasks, ...otherTasks].find((task: TaskRow) => !task.completed && task.id === (pin ?? (!dismissed ? "today-1" : null)));
  const actionProps = {
    upNext: {
      confirmRemoval: () => undefined,
      task: picked ?? null, source: pin ? "pin" as const : "otto" as const, status: "ready", reason: "In today’s plan.",
      canPin: (task: TaskRow) => !task.pending_status, pin: (task: TaskRow) => setPin(task.id),
      unpin: () => { setPin(null); setDismissed(true); }, dismiss: () => setDismissed(true), retry: () => undefined,
    },
    onStatusTask: (task: TaskRow, workflow_status: "pending" | "in_progress") => setTasks((current) => current.map((row) => row.id === task.id ? { ...row, workflow_status } : row)),
    onEditTask: (task: TaskRow) => {
      const title = window.prompt("Task name", String(task.title));
      if (title?.trim()) setTasks((current) => current.map((row) => row.id === task.id ? { ...row, title: title.trim() } : row));
    },
    onArchiveTask: (task: TaskRow) => setTasks((current) => current.filter((row) => row.id !== task.id)),
    onDeleteTask: (task: TaskRow) => setTasks((current) => current.filter((row) => row.id !== task.id)),
    // The live surfaces open the task drawer, where the scoped assignee control
    // lives; the preview has no drawer, so it only exercises the menu item.
    onAssignTask: () => undefined,
  };

  const pendingMode = params.get("pending");
  const pendingRows: TaskRow[] = pendingMode ? [{ id: "pending-dash", title: "Draft the onboarding checklist", description: "Optimistic add awaiting confirmation.", completed: false, due_date: "2026-08-25", pending_status: pendingMode, pending_error: pendingMode === "failed" ? "The workspace timed out" : undefined }] : [];
  const [metricPanel, setMetricPanel] = useState<MetricKey | null>(null);
  const allToday = [...pendingRows, ...tasks];
  const allCarryOver = [...previousTasks, ...otherTasks];
  const openTasksView = (nextView: "today" | "unfinished" | "completed" = "today") => {
    if (nextView === "completed") setMetricPanel("completed");
    else if (nextView === "unfinished") setMetricPanel("carryover");
    else setMetricPanel(previewState?.startsWith("pre-shift") ? "planned" : "open");
  };
  const panelTasks = metricPanel === "planned" ? allToday
    : metricPanel === "open" ? allToday.filter((task) => task.completed !== true)
      : metricPanel === "completed" ? allToday.filter((task) => task.completed === true)
        : metricPanel === "carryover" ? allCarryOver.filter((task) => task.completed !== true)
          : metricPanel === "overdue" ? [...allToday, ...allCarryOver].filter((task) => task.completed !== true && isOverdueTask(task, currentDate))
            : [];
  const reopenPreviewTask = (task: TaskRow) => setTasks((current) => current.map((row) => row.id === task.id ? { ...row, completed: false, completed_at: null } : row));
  const worktivityControlMode = params.get("worktivity-control");
  const watchMode = params.get("watch") === "clock-out" ? "clock-out" as const : params.get("watch") === "clock-in" ? "clock-in" as const : null;
  const [worktivityControlPreview, setWorktivityControlPreview] = useState<WorktivityControlNoticeState | null>(() =>
    worktivityControlMode === "pending"
      ? { status: "pending", message: "Worktivity has not confirmed the change yet. This preview has not contacted a provider account." }
      : worktivityControlMode === "starting"
        ? { status: "starting", phase: "desktop" }
        : null,
  );
  const worktivityControlBusy = worktivityControlPreview !== null;
  const checkWorktivityPreviewStatus = () => setWorktivityControlPreview({
    status: "pending",
    message: "Preview only: a read-only Worktivity status check was requested. No provider account was contacted.",
  });
  const worktivityControlNotice = worktivityControlPreview
    ? <WorktivityControlNotice state={worktivityControlPreview} onCheckStatus={checkWorktivityPreviewStatus} />
    : null;
  const [goal, setGoal] = useState("Ship a clear, dependable workday experience.");
  const [input, setInput] = useState("");
  const [open, setOpen] = useState(conversationPreview || goalPreview);
  const [panel, setPanel] = useState<"update" | "goal">(goalPreview ? "goal" : "update");
  const [pending, setPending] = useState(conversationPreview ? "I finished the active-day layout and fixed the task transitions." : "");
  const [receipt, setReceipt] = useState<{ text: string; message: string; kind: "material_progress" | "completion_claim" | "blocked" | "priority_change" | "new_task"; createdAt: string } | null>(null);
  if (previewState?.startsWith("pre-shift")) {
    const now = new Date("2026-08-26T12:08:00Z");
    const shift = { startsAt: "2026-08-26T15:00:00Z", endsAt: "2026-08-26T20:00:00Z", timezone: "UTC", breaks: [] };
    const attendance = { source: "worktivity" as const, state: "off_shift" as const, status: "yet_to_start" as const, observedAt: "2026-08-26T12:08:00Z", clockedInAt: null, clockedOutAt: null, stale: false, fallbackAllowed: false, message: "Worktivity reports no active attendance; Work OS attendance remains explicit." };
    const pulse = shiftPulse(null, shift, now, true, attendance);
    const previewTasks = [...pendingRows, ...taskRows];
    const model = buildWorkdayDashboardModel({ active: false, paused: false, holiday: params.get("holiday") ? { date: "2026-08-26", name: params.get("holiday")! } : null, currentDate: "2026-08-26", shift, attendance, activityWatch: watchMode, pulse, tasks: previewTasks, carryover: previousTasks, focus: goal, focusSource: "Written by you", niftySync: { fresh: true, syncedAt: "2026-08-26T12:06:00Z" } }, now.getTime());
    const submitAgendaUpdate = () => {
      const text = input.trim();
      if (!text) return;
      setPending(text); setReceipt(null); setInput(""); setPanel("update"); setOpen(true);
    };
    return <div className="workspace my-day today-preview">{taskPanel}<PreviewRail extras={rail} /><div className="stage"><header className="masthead"><div><p>August 26</p><h1>My Day</h1></div><div className="mast-actions"><button className="dashboard-primary-action day-add" onClick={add}>+ Add task</button><button className="icon" aria-label="Refresh"><RefreshCw size={17} /></button><button className="avatar">DZ</button></div></header>{worktivityControlNotice}<OffShiftDashboard {...actionProps} attendanceControlsSupported={attendanceControlsSupported} model={model} tasks={previewTasks} currentDate="2026-08-26" busy={worktivityControlBusy} week={previewWeek("2026-08-26")} nextCheckIn="4:30 PM" canClockIn={!worktivityControlBusy} onClockIn={() => setWorktivityControlPreview({ status: "starting", phase: "desktop" })} onOpenTasks={openTasksView} onOpenCarryover={() => setMetricPanel("carryover")} onOpenOverdue={() => setMetricPanel("overdue")} onOpenFocus={() => { setPanel("goal"); setOpen(true); }} onOpenTask={(task) => setOpenTask(task)} onToggleTask={(task, completed) => setTasks((current) => current.map((item) => item.id === task.id ? { ...item, completed } : item))} onRetryPendingTask={() => undefined} onDismissPendingTask={() => undefined} /><ProgressComposer mode="agenda" input={input} open={open} panel={panel} pending={pending} receipt={receipt} busy={false} required={false} goal={goal} goalProvenance="employee" goalSuggestion={null} saveState="saved" onInput={setInput} onOpen={() => { setPanel("update"); setOpen(true); }} onOpenGoal={() => { setPanel("goal"); setOpen(true); }} onClose={() => { setOpen(false); setPending(""); }} onSubmit={submitAgendaUpdate} onClassify={(kind) => { const text = pending; if (kind === "new_task") setTasks((current) => [...current, { id: crypto.randomUUID(), title: text, due_date: "2026-08-26", completed: false }]); setReceipt({ text, kind, createdAt: new Date().toISOString(), message: kind === "new_task" ? `Added “${text}” to today’s agenda.` : `Recorded “${text}” as ${kind.replaceAll("_", " ")} for today.` }); setPending(""); }} onApplyGoal={setGoal} />{metricPanel && <PreviewMetricPanel key={metricPanel} title={metricTitles[metricPanel]} tasks={panelTasks} onClose={() => setMetricPanel(null)} onReopen={reopenPreviewTask} />}</div></div>;
  }
  const activeNow = new Date("2026-08-25T13:46:00Z");
  const activeShift = { startsAt: "2026-08-25T09:00:00Z", endsAt: "2026-08-25T17:00:00Z", timezone: "UTC", breaks: [] };
  const activeAttendance = { source: "worktivity" as const, state: "active" as const, status: "working" as const, observedAt: "2026-08-25T13:46:00Z", clockedInAt: "2026-08-25T09:00:00Z", clockedOutAt: null, stale: false, fallbackAllowed: false, message: "Activity observed" };
  const activeSession = { id: "preview-session", state: "active" as const, scheduled_starts_at: activeShift.startsAt, scheduled_ends_at: activeShift.endsAt, clocked_in_at: activeShift.startsAt, clocked_out_at: null, paused_seconds: 1_800 };
  const activePulse = shiftPulse(activeSession, activeShift, activeNow, false, activeAttendance);
  const activeTasks = [...pendingRows, ...taskRows];
  const activeModel = buildWorkdayDashboardModel({ active: true, paused: false, observedOnly, currentDate: "2026-08-25", shift: activeShift, attendance: activeAttendance, activityWatch: watchMode, pulse: activePulse, tasks: activeTasks, carryover: [...previousTasks, ...otherTasks], focus: goal, focusSource: "Your focus note", niftySync: { fresh: true, syncedAt: "2026-08-25T13:42:00Z" } }, activeNow.getTime());
  return <div className="workspace my-day today-preview">{taskPanel}
    <PreviewRail extras={rail} />
    <div className="stage"><header className="masthead"><div><p>{formatWorkOsDate(currentDate, "—", new Date(`${currentDate}T12:00:00Z`))}</p><h1>My Day</h1></div><div className="mast-actions"><button className="dashboard-primary-action day-add" onClick={add}>+ Add task</button><button className="avatar">DZ</button></div></header>
      {worktivityControlNotice}
      <ActiveWorkdayDashboard {...actionProps} attendanceControlsSupported={attendanceControlsSupported} model={activeModel} tasks={activeTasks} previousTasks={previousTasks} otherTasks={otherTasks} currentDate="2026-08-25" busy={worktivityControlBusy} week={previewWeek("2026-08-25")} nextCheckIn="12:00 PM" canPause={!observedOnly} canClockOut={!observedOnly} observedOnly={observedOnly} onOpenTasks={openTasksView} onOpenCarryover={() => setMetricPanel("carryover")} onOpenOverdue={() => setMetricPanel("overdue")} onOpenFocus={() => { setPanel("goal"); setOpen(true); }} onOpenTask={(task) => setOpenTask(task)} onToggleTask={(task, completed) => setTasks((current) => current.map((item) => item.id === task.id ? { ...item, completed } : item))} onPause={() => setWorktivityControlPreview({ status: "starting", phase: "desktop" })} onClockOut={() => setWorktivityControlPreview({ status: "starting", phase: "desktop" })} onAddTask={() => setTasks((current) => [...current, { id: crypto.randomUUID(), title: "New task for today", due_date: "2026-08-25", completed: false }])} onRetryPendingTask={() => undefined} onDismissPendingTask={() => undefined} />
      <ProgressComposer input={input} open={open} panel={panel} pending={pending} receipt={receipt} busy={false} required={false} goal={goal} goalProvenance="employee" goalSuggestion={null} saveState="saved" onInput={setInput} onOpen={() => { setPanel("update"); setOpen(true); }} onOpenGoal={() => { setPanel("goal"); setOpen(true); }} onClose={() => { setOpen(false); setPending(""); }} onSubmit={() => { if (!input.trim()) return; setPending(input.trim()); setReceipt(null); setInput(""); setPanel("update"); setOpen(true); }} onClassify={(kind) => { const text = pending; if (kind === "new_task") setTasks((current) => [...current, { id: crypto.randomUUID(), title: text, due_date: "2026-08-25", completed: false }]); setReceipt({ text, kind, createdAt: new Date().toISOString(), message: kind === "new_task" ? `Added “${text}” to today’s tasks and recorded the update.` : `Recorded “${text}” as ${kind.replaceAll("_", " ")} for today.` }); setPending(""); }} onApplyGoal={setGoal} />
      {metricPanel && <PreviewMetricPanel key={metricPanel} title={metricTitles[metricPanel]} tasks={panelTasks} onClose={() => setMetricPanel(null)} onReopen={reopenPreviewTask} />}
    </div>
  </div>;
}
