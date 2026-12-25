import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Plus, Search, X } from "lucide-react";
import type { TaskEvidenceRecord } from "@wrazy/work-os-shared/completion-evidence";
import { apiRequestBlob } from "../api";
import { TaskListSkeleton } from "../LoadingUi";
import { useNotifications } from "../NotificationFlyouts";
import { toggleAssigneeIds } from "../taskSurfaces";
import {
  adminTaskEditPatch,
  nextTaskSort,
  parseTaskLabels,
  sortTaskRows,
  TASK_SORT_COLUMNS,
  TASK_VIEWS,
  taskAssigneeIds,
  taskDueDateSeed,
  taskEffectiveDueDate,
  taskInView,
  taskMatchesSearch,
  taskTitle,
  trimmedText,
  type TaskFilter,
  type TaskSortState,
} from "./adminTaskModel";
import {
  adminKeys,
  ADMIN_STALE_MS,
  attachAdminAssigneeNames,
  completeAdminTask,
  createAdminTask,
  deleteAdminTask,
  fetchAdminTaskCalendar,
  fetchAdminTaskDetails,
  fetchAdminTasks,
  fetchPeople,
  fetchProjects,
  normalizeAdminTaskDetails,
  normalizePeople,
  normalizeProjects,
  todayIso,
  updateAdminTask,
  type AdminTaskRow,
} from "./data";
import { ClearPrint, LedgerPrint } from "./DocketArt";
import { formatDay, shiftDay, weekDays, weekLabel, weekStart } from "./docketDates";
import { LayoutSwitch, WeekCalendar, type DayCount, type DocketLayout } from "./DocketWeek";
import { PersonPrint } from "./DispatchArt";
import { FilterField, FilterSheet, useCompactAdmin } from "./FilterSheet";
import { Picker } from "./Picker";
import RecapLedger from "./RecapLedger";
import { TaskDrawer } from "./TaskDrawer";
import { EMPTY_TASK_DRAFT, TaskFormDrawer, TaskRemovalDialog, type TaskDraft } from "./TaskForms";
import { taskPeople, taskRoster } from "./TaskPeople";
import { recordState, useCloseIfGone, useKept, useSection, type SectionMemory } from "./sectionMemory";
import { TaskRecordViewSwitch, useTaskRecordView } from "./TaskRecordView";
import { TaskRow, TaskTableHead, type TaskRowActions } from "./TaskRow";
import { AdminButton, Notice } from "./ui";
import "./docket.css";

export * from "./adminTaskModel";
export { AdminTaskMenuItems, TaskTableHead } from "./TaskRow";

/** Completion evidence is read through the authenticated file route. The
 * preview fixtures use data URLs so rendered QA can open the same preview
 * without a live session. Kept outside the page so thumbnails do not reload on
 * every filter or menu render. */
async function loadTaskEvidenceFile(evidence: TaskEvidenceRecord) {
  if (evidence.url.startsWith("data:")) {
    const response = await fetch(evidence.url);
    if (!response.ok) throw new Error(`The evidence file failed (${response.status}).`);
    return response.blob();
  }
  return apiRequestBlob(evidence.url, "Evidence file");
}

const messageOf = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback);

const SORT_VALUES = TASK_SORT_COLUMNS.flatMap((column) =>
  ([column.firstDirection, column.firstDirection === "asc" ? "desc" : "asc"] as const).map((direction) => ({ key: column.key, direction, label: column.label, hint: column.directions[direction] })));

interface TasksPageProps {
  initialTaskId?: string;
  initialPersonId?: string;
  initialFilter?: TaskFilter;
  initialSort?: TaskSortState | null;
  initialRecapId?: string | null;
  initialRecapView?: boolean;
  viewerPersonId?: string;
  onOpenEvidence?: (personId: string) => void;
  memory?: SectionMemory;
  recapsMemory?: SectionMemory;
}

/** The week on screen belongs to the day it was opened. */
const newDay = (values: SectionMemory["values"]) => { values.delete("week"); values.delete("day"); };

/** Tasks & Recaps: the Docket. One ledger with a summary above it, or the same
 * records on a week calendar. Filters and sorting belong to the page, so they
 * hold while the layout changes. */
export default function TasksPage({ initialRecapId, initialRecapView = false, viewerPersonId, memory, recapsMemory, ...tasks }: TasksPageProps = {}) {
  const recordView = useTaskRecordView(initialRecapView || initialRecapId ? "recaps" : "tasks");
  const { slot, returning } = useSection(memory, newDay);
  const { slot: recapSlot, returning: recapsReturning } = useSection(recapsMemory, newDay);
  const [layout, setLayout] = useKept<DocketLayout>(slot, "layout", "list");
  const [creating, setCreating] = useState(false);
  // Held here so an unfinished task also survives a visit to Recaps.
  const [draft, setDraft] = useState<TaskDraft>(EMPTY_TASK_DRAFT);
  const recaps = recordView.view === "recaps";

  // A form belongs to the view it was opened from.
  useEffect(() => { if (recaps) setCreating(false); }, [recaps]);

  return (
    <div className="dk" data-layout={layout}>
      <div className="dk-tools">
        <TaskRecordViewSwitch view={recordView.view} onChange={recordView.setView} />
        <LayoutSwitch layout={layout} onChange={setLayout} />
        {recaps ? null : <button type="button" className="dk-add" onClick={() => setCreating(true)}><Plus size={18} aria-hidden /><span>Add task</span></button>}
      </div>
      {recaps
        ? <RecapLedger viewerPersonId={viewerPersonId} layout={layout} initialRecapId={initialRecapId} initialPersonId={tasks.initialPersonId} memory={recapSlot} returning={recapsReturning} />
        : <Tasks {...tasks} slot={slot} returning={returning} layout={layout} creating={creating} onCreating={setCreating} draft={draft} onDraft={setDraft} />}
    </div>
  );
}

function Tasks({ slot, returning, layout, creating, onCreating, draft, onDraft: setDraft, initialTaskId, initialPersonId, initialFilter, initialSort = null, onOpenEvidence }: Omit<TasksPageProps, "viewerPersonId" | "initialRecapId" | "initialRecapView" | "memory" | "recapsMemory"> & {
  slot: SectionMemory;
  returning: boolean;
  layout: DocketLayout;
  creating: boolean;
  onCreating: (open: boolean) => void;
  draft: TaskDraft;
  onDraft: (draft: TaskDraft) => void;
}) {
  const queryClient = useQueryClient();
  const notifications = useNotifications();
  // The stated day drives both the server's exact overdue count and the rows'
  // effective-due status, so the summary and the pills cannot disagree.
  const today = todayIso();
  const calendar = layout === "calendar";
  const compact = useCompactAdmin();

  const [filter, setFilter] = useKept<TaskFilter>(slot, "filter", initialFilter ?? "open");
  const [personId, setPersonId] = useKept(slot, "personId", initialPersonId ?? "");
  const [projectId, setProjectId] = useKept(slot, "projectId", "");
  const [search, setSearch] = useKept(slot, "search", "");
  const [query, setQuery] = useState(search.trim());
  const [sort, setSort] = useKept<TaskSortState | null>(slot, "sort", initialSort);
  const [week, setWeek] = useKept(slot, "week", () => weekStart(today));
  const [day, setDay] = useKept(slot, "day", "");
  /** The open task, last; its parents before it, so a subtask can go back. */
  const [trail, setTrail] = useKept<string[]>(slot, "trail", initialTaskId ? [initialTaskId] : []);
  const [assigning, setAssigning] = useState(false);
  const [assigneeDraft, setAssigneeDraft] = useState<string[] | null>(null);
  /** Changes whenever another assignee edit begins, so a slow save can only
   * close the one it came from. */
  const assignSession = useRef(0);
  const [menuTaskId, setMenuTaskId] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ task: AdminTaskRow; draft: TaskDraft; initial: TaskDraft } | null>(null);
  const [removal, setRemoval] = useState<{ task: AdminTaskRow; mode: "archive" | "delete" } | null>(null);
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());
  const [actionError, setActionError] = useState<{ id: string; message: string } | null>(null);
  const selectedId = trail.at(-1) ?? null;

  // Loaded rows answer a keystroke at once; the whole record is asked after a pause.
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), search.trim() ? 260 : 0);
    return () => window.clearTimeout(timer);
  }, [search]);

  const people = useQuery({ queryKey: adminKeys.people(), queryFn: fetchPeople, select: normalizePeople, staleTime: ADMIN_STALE_MS });
  const projects = useQuery({ queryKey: adminKeys.projects(), queryFn: fetchProjects, select: normalizeProjects, staleTime: ADMIN_STALE_MS });
  const roster = useMemo(() => taskRoster(people.data?.people ?? []), [people.data]);

  const range = calendar ? (day ? { from: day, to: day } : { from: week, to: shiftDay(week, 6) }) : null;
  const scope: Record<string, string> = { personId, projectId, ...(query ? { q: query } : {}) };
  const taskFilters: Record<string, string> = {
    filter,
    ...scope,
    limit: "100",
    completed: filter === "completed" ? "true" : filter === "all" ? "" : "false",
    date: today,
    ...(filter === "overdue" ? { overdue: "true" } : {}),
    ...(range ? { dueFrom: range.from, dueTo: range.to } : {}),
  };
  const tasks = useInfiniteQuery({
    queryKey: adminKeys.tasks(taskFilters),
    initialPageParam: 0,
    queryFn: ({ pageParam }) => fetchAdminTasks({ ...taskFilters, offset: String(pageParam) }),
    getNextPageParam: (page, _pages, offset) =>
      page.nextOffset !== null && page.nextOffset > offset ? page.nextOffset : undefined,
    staleTime: 30_000,
    // Rows stay in place while a filter loads. `taskInView` and the range below
    // still decide which of them may show, so none poses as a match.
    placeholderData: keepPreviousData,
  });
  const calendarFilters: Record<string, string> = { ...scope, from: week, to: shiftDay(week, 6), date: today };
  const counts = useQuery({
    queryKey: adminKeys.taskCalendar(calendarFilters),
    queryFn: () => fetchAdminTaskCalendar(calendarFilters),
    enabled: calendar,
    staleTime: 30_000,
  });
  const detail = useQuery({
    queryKey: adminKeys.taskDetails(selectedId ?? ""),
    queryFn: () => fetchAdminTaskDetails(selectedId!),
    select: normalizeAdminTaskDetails,
    enabled: !!selectedId,
    staleTime: 30_000,
  });

  useCloseIfGone(returning, selectedId, recordState(detail), () => setTrail([]));

  const loadedTasks = useMemo(() => {
    // An insert during offset paging can move a row across the page boundary.
    const byId = new Map<string, AdminTaskRow>();
    for (const page of tasks.data?.pages ?? []) {
      for (const task of page.tasks) if (!byId.has(String(task.id))) byId.set(String(task.id), task);
    }
    return attachAdminAssigneeNames([...byId.values()], people.data?.people ?? []);
  }, [people.data, tasks.data]);

  const rangeFrom = range?.from;
  const rangeTo = range?.to;
  const rows = useMemo(() => {
    const kept = loadedTasks.filter((task) => {
      if (!taskInView(task, filter, today) || !taskMatchesSearch(task, search)) return false;
      if (personId && Array.isArray(task.assignee_person_ids) && tasks.isPlaceholderData && !task.assignee_person_ids.includes(personId)) return false;
      if (projectId && tasks.isPlaceholderData && String(task.project?.id ?? "") !== projectId) return false;
      if (!rangeFrom || !rangeTo) return true;
      const due = taskEffectiveDueDate(task);
      return !!due && due >= rangeFrom && due <= rangeTo;
    });
    return sortTaskRows(kept, sort ?? (rangeFrom ? { key: "due", direction: "asc" } : null), today);
  }, [filter, loadedTasks, personId, projectId, rangeFrom, rangeTo, search, sort, tasks.isPlaceholderData, today]);
  // Three hundred rows must not hold up a keystroke or a menu.
  const shownRows = useDeferredValue(rows);

  /** Every task write invalidates the record, its counts and the one open
   * detail: all of them carry the same task, status and capabilities. */
  const refreshTask = (taskId?: string | null) => {
    void queryClient.invalidateQueries({ queryKey: ["work-os", "admin", "tasks"] });
    // The overview owns the rail's overdue count, so a task write refreshes it
    // with the record instead of waiting for the 60s poll.
    void queryClient.invalidateQueries({ queryKey: ["work-os", "admin", "overview"] });
    // A subtask's own change also moves its parent's progress.
    for (const id of new Set([taskId, ...trail])) if (id) void queryClient.invalidateQueries({ queryKey: adminKeys.taskDetails(id) });
  };
  const rowTitle = (taskId: string) => {
    const open = detail.data?.task;
    return taskTitle(loadedTasks.find((task) => String(task.id) === taskId) ?? (String(open?.id) === taskId ? open : null), "The task");
  };
  const settle = {
    // An offline write fails and says so. Queued writes would sit on "Saving…"
    // and then land on a record someone else has since changed.
    networkMode: "always" as const,
    onMutate: ({ id }: { id: string }) => { setActionError(null); setBusyIds((ids) => new Set(ids).add(id)); },
    onSettled: (_result: unknown, _error: unknown, { id }: { id: string }) => setBusyIds((ids) => { const next = new Set(ids); next.delete(id); return next; }),
  };
  /** A failed action stays with its task: in the drawer when that is where it
   * was asked for, otherwise in a notice that names the task. */
  const failed = (id: string, error: unknown, title: string) => {
    const message = messageOf(error, "The change was not saved.");
    if (selectedId === id) setActionError({ id, message });
    else notifications.error(`“${rowTitle(id)}”: ${message}`, title);
  };

  const complete = useMutation({
    ...settle,
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) => completeAdminTask(id, completed),
    onSuccess: (result, variables) => {
      refreshTask(variables.id);
      const title = String(result?.task?.title ?? result?.task?.name ?? rowTitle(variables.id));
      notifications.success(`“${title}” was ${variables.completed ? "marked complete" : "reopened"}.`, variables.completed ? "Task completed" : "Task reopened");
    },
    onError: (error, { id, completed }) => failed(id, error, completed ? "Task not completed" : "Task not reopened"),
  });
  const statusChange = useMutation({
    ...settle,
    mutationFn: ({ id, status }: { id: string; status: "pending" | "in_progress" }) => updateAdminTask(id, { workflow_status: status }),
    onSuccess: (_result, variables) => {
      refreshTask(variables.id);
      notifications.success(`“${rowTitle(variables.id)}” is now ${variables.status === "in_progress" ? "In progress" : "Pending"}.`, "Task status updated");
    },
    onError: (error, { id }) => failed(id, error, "Status not changed"),
  });
  const assigneeChange = useMutation({
    ...settle,
    mutationFn: ({ id, personIds }: { id: string; personIds: string[]; session: number }) => updateAdminTask(id, { assignee_person_ids: personIds }),
    onSuccess: (_result, variables) => {
      refreshTask(variables.id);
      if (variables.session === assignSession.current) {
        setAssigneeDraft(null);
        setAssigning(false);
      }
      const title = rowTitle(variables.id);
      const count = variables.personIds.length;
      notifications.success(count ? `“${title}” is assigned to ${count === 1 ? "1 person" : `${count} people`}.` : `“${title}” is unassigned.`, "Task assignment updated");
    },
    onError: (error, { id }) => failed(id, error, "Assignment not changed"),
  });
  /** Runs only after the operator confirms; archiving is reversible and says so. */
  const removeTask = useMutation({
    ...settle,
    mutationFn: ({ id, mode }: { id: string; mode: "archive" | "delete" }) => deleteAdminTask(id, mode),
    onSuccess: (result, variables) => {
      const title = String(result?.task?.title ?? result?.task?.name ?? rowTitle(variables.id));
      setRemoval(null);
      // Close the removed task before refreshing, or its detail would refetch
      // a record that no longer exists. A parent it was opened from remains.
      setTrail((ids) => ids.filter((id) => id !== variables.id));
      queryClient.removeQueries({ queryKey: adminKeys.taskDetails(variables.id) });
      void queryClient.invalidateQueries({ queryKey: ["work-os", "admin"], predicate: ({ queryKey }) => ["tasks", "overview", "task"].includes(String(queryKey[2])) });
      notifications.success(
        variables.mode === "delete" ? `“${title}” was permanently deleted.` : `“${title}” was archived. It can be restored from the record.`,
        variables.mode === "delete" ? "Task deleted" : "Task archived",
      );
    },
  });
  const saveEdit = useMutation({
    networkMode: "always",
    mutationFn: ({ task, draft: form }: { task: AdminTaskRow; draft: TaskDraft }) =>
      updateAdminTask(String(task.id), adminTaskEditPatch(task, { ...form, assignee: form.assignees[0] ?? "" })),
    onSuccess: (result, { task }) => {
      refreshTask(String(task.id));
      setEdit(null);
      notifications.success(`“${String(result?.task?.title ?? result?.task?.name ?? taskTitle(task))}” was updated.`, "Task updated");
    },
  });
  const projectRows = projects.data?.projects ?? [];
  // TASKS is the one project that owns organization work. It stays out of the
  // form: the admin is choosing a person and a task, not a bucket.
  const tasksProjectId = projectRows.find((project) => String(project.name ?? "").trim().toUpperCase() === "TASKS")?.id;
  const create = useMutation({
    networkMode: "always",
    mutationFn: (form: TaskDraft) => createAdminTask({
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      project_id: tasksProjectId ? String(tasksProjectId) : undefined,
      assignee_person_ids: form.assignees,
      due_date: form.dueDate || undefined,
      priority: form.priority || undefined,
      ...(parseTaskLabels(form.labels).length ? { labels: parseTaskLabels(form.labels) } : {}),
    }),
    onSuccess: (result, form) => {
      onCreating(false);
      setDraft(EMPTY_TASK_DRAFT);
      refreshTask();
      notifications.success(`“${String(result?.task?.title ?? result?.task?.name ?? form.name.trim())}” was added to the organization task record.`, "Task created");
    },
  });

  const downloadEvidence = async (evidence: TaskEvidenceRecord) => {
    try {
      const objectUrl = URL.createObjectURL(await loadTaskEvidenceFile(evidence));
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = evidence.fileName || "completion-evidence";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
    } catch (error) {
      notifications.error(messageOf(error, "The evidence file could not be downloaded."), "Download unavailable");
    }
  };

  const openTask = useCallback((ids: string[], assign = false) => {
    setTrail(ids);
    assignSession.current += 1;
    setAssigning(assign);
    setAssigneeDraft(null);
    setActionError(null);
  }, [setTrail]);
  /** Seed the editor from the record acted on. The due date is the recorded
   * one, never the day-after-creation default the row displays. */
  const openEdit = useCallback((task: AdminTaskRow) => {
    const seed: TaskDraft = {
      name: taskTitle(task, ""),
      description: trimmedText(task.description),
      dueDate: taskDueDateSeed(task.due_date),
      priority: trimmedText(task.priority),
      assignees: taskAssigneeIds(task).length === 1 ? taskAssigneeIds(task) : [],
      labels: (task.labels ?? []).join(", "),
    };
    saveEdit.reset();
    setEdit({ task, draft: seed, initial: seed });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `reset` is stable; the mutation object is not
  }, [saveEdit.reset]);
  const requestRemoval = useCallback((task: AdminTaskRow, mode: "archive" | "delete") => {
    removeTask.reset();
    setRemoval({ task, mode });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `reset` is stable; the mutation object is not
  }, [removeTask.reset]);
  const { mutate: mutateStatus } = statusChange;
  const { mutate: mutateComplete } = complete;
  const actions = useMemo<TaskRowActions>(() => ({
    open: (id) => openTask([id]),
    assign: (id) => openTask([id], true),
    menu: setMenuTaskId,
    status: (id, status) => mutateStatus({ id, status }),
    complete: (id, completed) => mutateComplete({ id, completed }),
    edit: openEdit,
    remove: requestRemoval,
  }), [mutateComplete, mutateStatus, openEdit, openTask, requestRemoval]);

  const summary = tasks.data?.pages[0]?.summary;
  const dayCounts = useMemo(() => {
    if (!counts.data) return null;
    return new Map(counts.data.days.map((entry): [string, DayCount] => [entry.date, {
      total: filter === "open" ? entry.open : filter === "overdue" ? entry.overdue : filter === "completed" ? entry.completed : entry.open + entry.completed,
      alert: filter === "completed" ? 0 : entry.overdue,
    }]));
  }, [counts.data, filter]);
  /** Exact size of each view in the current scope; a figure the server did not
   * supply is left out rather than counted from the loaded rows. */
  const totals = useMemo<Partial<Record<TaskFilter, number>>>(() => {
    if (calendar) {
      if (!counts.data) return {};
      const days = counts.data.days.filter((entry) => !day || entry.date === day);
      const sum = (key: "open" | "overdue" | "completed") => days.reduce((total, entry) => total + entry[key], 0);
      return { open: sum("open"), overdue: sum("overdue"), completed: sum("completed"), all: sum("open") + sum("completed") };
    }
    if (!summary) return {};
    return {
      open: summary.open,
      overdue: summary.overdue,
      completed: summary.completed,
      all: summary.completed === undefined ? undefined : summary.open + summary.completed,
    };
  }, [calendar, counts.data, day, summary]);

  const scoped = Boolean(personId || projectId || search.trim());
  const total = totals[filter];
  // The caption counts the rows beneath it, so it waits for them to be drawn.
  const updating = tasks.isPlaceholderData || search.trim() !== query || shownRows !== rows;
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const unavailable = tasks.isLoadingError || (tasks.isPending && tasks.fetchStatus === "paused");
  const viewLabel = TASK_VIEWS.find((view) => view.value === filter)!.label.toLowerCase();
  const nouns = filter === "all" ? "tasks" : `${viewLabel} tasks`;
  const selected = detail.data?.task;
  const selectedBusy = selectedId ? busyIds.has(selectedId) : false;

  const clearFilters = () => { setPersonId(""); setProjectId(""); setSearch(""); setQuery(""); };
  const pickToday = () => { setWeek(weekStart(today)); setDay(today); };
  const moveWeek = (direction: -1 | 1) => { setWeek(shiftDay(week, direction * 7)); setDay(""); };
  // Leaving the calendar must not strand a day filter nobody can see; coming
  // back restores the same week.
  const priorLayout = useRef(layout);
  useEffect(() => {
    if (priorLayout.current !== layout) { priorLayout.current = layout; setDay(""); setMenuTaskId(null); }
  }, [layout]);

  const personOptions = useMemo(() => [
    { value: "", label: "All people" },
    ...roster.people.map((person) => ({ value: person.id, label: person.name, hint: person.active ? undefined : "Deactivated", lead: <PersonPrint personId={person.id} name={person.name} /> })),
  ], [roster]);
  const projectOptions = [{ value: "", label: "All projects" }, ...projectRows.map((project) => ({ value: String(project.id), label: String(project.name ?? "Project") }))];
  const sortOptions = [
    { value: "", label: calendar ? "Earliest due" : "Newest first" },
    ...SORT_VALUES.map((option) => ({ value: `${option.key}:${option.direction}`, label: option.label, hint: option.hint })),
  ];

  const emptyCopy = () => {
    if (scoped) return { title: "No tasks match these filters.", body: "Try a different search, person, or project." };
    if (day) return { title: `Nothing ${filter === "all" ? "due" : viewLabel} on ${formatDay(day, { weekday: "long", month: "long", day: "numeric" })}.`, body: "Pick another day, or look at the whole week." };
    if (calendar) return { title: `No ${nouns} fall in this week.`, body: "Move to another week, or switch to the list for everything." };
    if (filter === "overdue") return { title: "Nothing is overdue.", body: "Every open task still has time on its due date." };
    if (filter === "open") return { title: "The docket is clear.", body: "Add a task and it appears here for the whole organization." };
    if (filter === "completed") return { title: "No completed tasks yet.", body: "Finished work is kept here." };
    return { title: "No tasks yet.", body: "Add the first one to start the organization record." };
  };

  return <>
    {calendar ? (
      <WeekCalendar
        title={filter === "overdue" ? "Overdue by due date" : filter === "completed" ? "Completed, by due date" : "Due dates"}
        unit={["task", "tasks"]}
        start={week}
        today={today}
        day={day}
        counts={dayCounts}
        loading={counts.isFetching && !counts.data}
        onStart={moveWeek}
        onPick={setDay}
        onToday={pickToday}
      />
    ) : (
      <section className="dk-hero" aria-label="Organization tasks" aria-busy={tasks.isPending || (tasks.isPlaceholderData && scoped)}>
        <LedgerPrint />
        <div className="dk-hero-count">
          <strong>{summary ? summary.open.toLocaleString("en-US") : "–"}</strong>
          <span>{summary?.open === 1 ? "Open task" : "Open tasks"}
            <small>{scoped ? "Matching your filters" : summary ? `${summary.completedWeek} completed in the last 7 days` : unavailable ? "Counts unavailable" : "Counting…"}</small>
          </span>
        </div>
        {summary ? (
          <button type="button" className="dk-hero-action" aria-pressed={filter === "overdue"} onClick={() => setFilter(filter === "overdue" ? "open" : "overdue")}>
            <span>
              <b>{summary.overdue.toLocaleString("en-US")} overdue</b>
              <small>{filter === "overdue" ? "Back to all open tasks"
                : !summary.overdue ? "Nothing has passed its due date"
                  : summary.overdueRecorded === undefined ? "See which ones"
                    : `${summary.overdueRecorded} by recorded date · ${summary.overdue - summary.overdueRecorded} by default`}</small>
            </span>
            <ArrowUpRight size={20} aria-hidden />
          </button>
        ) : null}
      </section>
    )}

    <div className={`dk-toolbar${compact ? " is-compact" : ""}`}>
      <div className="dk-views" role="group" aria-label="Task views">
        {TASK_VIEWS.map((view) => (
          <button key={view.value} type="button" aria-pressed={filter === view.value} onClick={() => setFilter(view.value)}>
            {view.label}{totals[view.value] === undefined ? null : <span>{totals[view.value]!.toLocaleString("en-US")}</span>}
          </button>
        ))}
      </div>
      <label className="dk-search">
        <Search size={16} aria-hidden />
        <input type="search" value={search} placeholder="Search tasks" aria-label="Search tasks" autoComplete="off" onChange={(event) => setSearch(event.target.value)} />
      </label>
      <FilterSheet compact={compact} count={[personId, projectId].filter(Boolean).length} onClear={clearFilters}>
      <FilterField label="Person"><Picker ariaLabel="Filter by person" searchLabel="Find a person" value={personId} options={personOptions} onChange={setPersonId} /></FilterField>
      <FilterField label="Project"><Picker ariaLabel="Filter by project" searchLabel={projectRows.length > 7 ? "Find a project" : undefined} value={projectId} options={projectOptions} onChange={setProjectId} /></FilterField>
      <FilterField label="Order"><Picker
        ariaLabel="Sort tasks"
        className="is-sort"
        align="right"
        value={sort ? `${sort.key}:${sort.direction}` : ""}
        options={sortOptions}
        onChange={(value) => {
          const option = SORT_VALUES.find((entry) => `${entry.key}:${entry.direction}` === value);
          setSort(option ? { key: option.key, direction: option.direction } : null);
        }}
      /></FilterField>
      </FilterSheet>
    </div>

    {calendar && counts.isError ? (
      <Notice tone="warn" action={<AdminButton onClick={() => void counts.refetch()}>Retry</AdminButton>}>The daily counts couldn’t be loaded. The tasks below are still correct.</Notice>
    ) : null}

    {tasks.data ? (
      <div className="dk-result">
        <span role="status">
          {updating ? "Updating…" : (
            <>
              {rows.length.toLocaleString("en-US")}{total !== undefined && total > rows.length ? ` of ${total.toLocaleString("en-US")}` : ""} {rows.length === 1 && total === 1 ? nouns.slice(0, -1) : nouns}
              {calendar ? ` · ${day ? formatDay(day, { weekday: "long", month: "long", day: "numeric" }) : weekLabel(week, today)}` : ""}
              {tasks.hasNextPage && sort ? " · Sorting applies to the tasks loaded so far" : ""}
            </>
          )}
        </span>
        {day ? <button type="button" onClick={() => setDay("")}>Whole week <X size={14} aria-hidden /></button> : null}
        {scoped ? <button type="button" onClick={clearFilters}>Clear filters <X size={14} aria-hidden /></button> : null}
      </div>
    ) : null}

    {tasks.isRefetchError && !tasks.isFetchNextPageError ? (
      <Notice tone="warn" action={<AdminButton disabled={tasks.isFetching} onClick={() => void tasks.refetch()}>Refresh</AdminButton>}>
        Couldn’t refresh the loaded tasks. You’re seeing them as of {new Date(tasks.dataUpdatedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}.
      </Notice>
    ) : null}

    {unavailable ? (
      <div className="dk-empty" role="alert">
        <h3>{offline ? "You’re offline." : "Couldn’t load tasks."}</h3>
        <p>{offline ? "Tasks will load when the connection returns." : messageOf(tasks.error, "The task list didn’t respond.")}</p>
        <AdminButton onClick={() => void tasks.refetch()}>Retry</AdminButton>
      </div>
    ) : tasks.isPending || (tasks.isPlaceholderData && !rows.length) ? (
      <div className="dk-sheet is-loading"><TaskListSkeleton /></div>
    ) : rows.length ? (
      <div className="dk-sheet" aria-busy={updating}>
        <table>
          <TaskTableHead sort={sort} onSort={(key) => setSort((current) => nextTaskSort(current, key))} />
          <tbody>
            {shownRows.map((task) => (
              <TaskRow key={String(task.id)} task={task} today={today} roster={roster} busy={busyIds.has(String(task.id))} menuOpen={menuTaskId === String(task.id)} selected={trail[0] === String(task.id)} actions={actions} />
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <div className="dk-empty">
        <ClearPrint />
        <h3>{emptyCopy().title}</h3>
        <p>{emptyCopy().body}</p>
        {scoped ? <AdminButton onClick={clearFilters}>Clear filters</AdminButton>
          : day ? <AdminButton onClick={() => setDay("")}>Show the whole week</AdminButton>
            : filter === "open" && !calendar ? <AdminButton variant="primary" onClick={() => onCreating(true)}>Add task</AdminButton> : null}
      </div>
    )}

    {tasks.isFetchNextPageError ? <Notice tone="err">Couldn’t load more tasks.</Notice> : null}
    {tasks.hasNextPage && !tasks.isPlaceholderData ? (
      <div className="dk-more">
        <AdminButton disabled={tasks.isFetching} onClick={() => void tasks.fetchNextPage({ cancelRefetch: false })}>
          {tasks.isFetchingNextPage ? "Loading…" : tasks.isFetchNextPageError ? "Retry" : "Show more"}
        </AdminButton>
      </div>
    ) : null}
    {rows.length ? <p className="dk-note">A task with no recorded due date counts as due the day after it was created.</p> : null}

    {selectedId ? (
      <TaskDrawer
        key={selectedId}
        detail={detail.data}
        loading={detail.isPending && detail.fetchStatus !== "paused"}
        refreshing={detail.isFetching}
        error={detail.data ? null : detail.error ? messageOf(detail.error, "The task could not be loaded.") : detail.fetchStatus === "paused" ? "You’re offline. The task will load when the connection returns." : null}
        roster={roster}
        today={today}
        busy={selectedBusy}
        actionError={actionError?.id === selectedId ? actionError.message : null}
        assigning={assigning}
        assigneeDraft={assigneeDraft}
        onAssigning={(open) => { assignSession.current += 1; setAssigning(open); setAssigneeDraft(null); setActionError(null); }}
        onToggleAssignee={(id) => { if (selected) setAssigneeDraft((ids) => toggleAssigneeIds(ids ?? taskAssigneeIds(selected), id)); }}
        onAssign={(personIds) => assigneeChange.mutate({ id: selectedId, personIds, session: assignSession.current })}
        onRetry={() => void detail.refetch()}
        onBack={trail.length > 1 ? () => openTask(trail.slice(0, -1)) : undefined}
        onClose={() => openTask([])}
        onOpenTask={(id) => openTask([...trail, id])}
        onStatus={(status) => statusChange.mutate({ id: selectedId, status })}
        onComplete={(completed) => complete.mutate({ id: selectedId, completed })}
        onEdit={() => { if (selected) openEdit(selected); }}
        onRemove={(mode) => { if (selected) requestRemoval(selected, mode); }}
        onOpenEvidence={onOpenEvidence}
        loadEvidence={loadTaskEvidenceFile}
        onDownload={(evidence) => void downloadEvidence(evidence)}
      />
    ) : null}

    {creating ? (
      <TaskFormDrawer
        mode="create"
        draft={draft}
        initial={EMPTY_TASK_DRAFT}
        onDraft={setDraft}
        roster={roster}
        today={today}
        saving={create.isPending}
        error={create.error ? messageOf(create.error, "The task was not added.") : null}
        onSubmit={() => create.mutate(draft)}
        onClose={() => { create.reset(); onCreating(false); }}
      />
    ) : null}

    {/* The editor sits over the detail drawer; the drawer stack keeps Escape
        closing only the top layer. */}
    {edit ? (
      <TaskFormDrawer
        mode="edit"
        task={edit.task}
        draft={edit.draft}
        initial={edit.initial}
        onDraft={(next) => setEdit((current) => (current ? { ...current, draft: next } : current))}
        roster={roster}
        multiAssigneeNames={taskAssigneeIds(edit.task).length > 1 ? taskPeople(edit.task, roster).map((person) => person.name) : undefined}
        today={today}
        saving={saveEdit.isPending}
        error={saveEdit.error ? messageOf(saveEdit.error, "The changes were not saved.") : null}
        onSubmit={() => saveEdit.mutate({ task: edit.task, draft: edit.draft })}
        onClose={() => setEdit(null)}
      />
    ) : null}

    {removal ? (
      <TaskRemovalDialog
        task={removal.task}
        mode={removal.mode}
        pending={removeTask.isPending}
        error={removeTask.error ? messageOf(removeTask.error, "The task was not removed.") : null}
        onConfirm={() => { if (!removeTask.isPending) removeTask.mutate({ id: String(removal.task.id), mode: removal.mode }); }}
        onClose={() => setRemoval(null)}
      />
    ) : null}
  </>;
}
