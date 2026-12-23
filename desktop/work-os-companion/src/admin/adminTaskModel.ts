import {
  adminTaskDates,
  adminTaskStatusRank,
  compareAdminTaskDefaultOrder,
} from "@wrazy/work-os-shared/admin-task-model";
import { isCalendarDate } from "@wrazy/work-os-shared/task-permissions";
import { todayIso, type AdminTaskRow } from "./data";

/** Pure rules for the organization task record: which view a row belongs to,
 * how rows order, which dates and status they state, and what an edit writes. */

export type TaskFilter = "open" | "overdue" | "completed" | "all";

export const TASK_VIEWS: ReadonlyArray<{ value: TaskFilter; label: string }> = [
  { value: "open", label: "Open" },
  { value: "overdue", label: "Overdue" },
  { value: "completed", label: "Completed" },
  { value: "all", label: "All" },
];

/* --- Task ordering ------------------------------------------------------
 * The organization task record opens newest-created first — the created date
 * the row shows, provider stamp first — with the most recently updated row as
 * the tiebreak, then the effective due date, so the default order always
 * matches the Created column the operator reads even when every updated
 * timestamp ties or is absent. Every labeled column sorts the fetched list in
 * place: the first activation applies the column's natural direction, a
 * second activation reverses it, and another column starts its own natural
 * order. Missing values stay last in both directions, and ties fall back to
 * title A→Z then id so equal keys never jitter. Status ranks by attention
 * (Overdue → Pending/In progress → Done) exactly as the pill reads the recorded
 * completion flag and the derived due date; a row whose record states no flag
 * claims no rank and stays last. Pure functions, exported for the comparator
 * tests (design.md §16.2 sortable tables). */

export type TaskSortKey = "task" | "assignees" | "created" | "due" | "status";
export type TaskSortDirection = "asc" | "desc";
export interface TaskSortState {
  key: TaskSortKey;
  direction: TaskSortDirection;
}

export const TASK_SORT_COLUMNS: ReadonlyArray<{
  key: TaskSortKey;
  label: string;
  firstDirection: TaskSortDirection;
  directions: Record<TaskSortDirection, string>;
}> = [
  { key: "task", label: "Task", firstDirection: "asc", directions: { asc: "A to Z", desc: "Z to A" } },
  { key: "assignees", label: "Assignees", firstDirection: "asc", directions: { asc: "A to Z", desc: "Z to A" } },
  { key: "created", label: "Created", firstDirection: "desc", directions: { asc: "oldest first", desc: "newest first" } },
  { key: "due", label: "Due", firstDirection: "asc", directions: { asc: "earliest first", desc: "latest first" } },
  { key: "status", label: "Status", firstDirection: "asc", directions: { asc: "overdue first", desc: "done first" } },
];

export function trimmedText(value: unknown) {
  return String(value ?? "").trim();
}

/** The created date the row states: the provider's own creation stamp first,
 * then the local record. Both shapes keep their recorded calendar day instead
 * of shifting with the viewer's timezone. */
export function taskCreatedDate(task: AdminTaskRow): string | null {
  return adminTaskDates(task).createdDate;
}

/** The row's effective due date: the recorded due date when the task has one,
 * otherwise one day after it was created (design.md §16.2). The derived value
 * is the due date everywhere the row is read — the Due cell, the overdue
 * warning and the Overdue/Open/Done pill, and the Due column's sorting —
 * exactly as if it were recorded, and it renders plainly with no "default"
 * marker. Only a task whose created date is also missing has no effective due
 * date and keeps the dash. */
export function taskEffectiveDueDate(task: AdminTaskRow): string | null {
  return adminTaskDates(task).effectiveDueDate;
}

function taskLabel(task: AdminTaskRow): string | null {
  return trimmedText(task.title ?? task.name) || null;
}

/** The joined assignee names the cell renders; an empty or missing embed, or
 * the cell's own "Unassigned" fallback, is a missing value. */
export function assigneeLabel(task: AdminTaskRow): string | null {
  if (!Array.isArray(task.assignees)) return null;
  const names = task.assignees.map((assignee) => trimmedText(assignee?.displayName)).filter(Boolean);
  if (!names.length) return null;
  const joined = names.join(", ");
  return joined.toLowerCase() === "unassigned" ? null : joined;
}

function dayValue(value: unknown): number | null {
  const text = trimmedText(value);
  if (!text) return null;
  const parsed = Date.parse(text.length === 10 ? `${text}T00:00:00Z` : text);
  return Number.isFinite(parsed) ? parsed : null;
}

/** 0 = Overdue, 1 = Pending or In progress, 2 = Done — the same predicate the
 * pill renders from the recorded completion flag, reading the row's effective
 * due date (the created + 1 day default included); a row whose record states no
 * flag has no rank and sorts last in both directions (the pill's Pending is a
 * display default only). */
function statusRank(task: AdminTaskRow, today: string): number | null {
  return adminTaskStatusRank(task, today);
}

function compareText(a: string, b: string) {
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Missing values sort last whichever direction is active; direction only
 * flips the comparison between two present values. */
function compareNullable<T>(a: T | null, b: T | null, direction: 1 | -1, compare: (left: T, right: T) => number) {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return direction * compare(a, b);
}

function compareTiebreak(a: AdminTaskRow, b: AdminTaskRow) {
  return compareNullable(taskLabel(a), taskLabel(b), 1, compareText)
    || compareNullable(trimmedText(a.id) || null, trimmedText(b.id) || null, 1, compareText);
}

/** `sort` null keeps the record's default order: newest created first (the
 * provider stamp, then the local record — the same date the row shows),
 * most recently updated as the tiebreak, then the effective due date; missing
 * values stay last in every step. `today` is the caller's workday for the
 * Status ranks. Created and Due read the date helpers above, so a derived due
 * date orders exactly like a recorded one. */
export function compareAdminTasks(a: AdminTaskRow, b: AdminTaskRow, sort: TaskSortState | null, today = todayIso()) {
  const numeric = (left: number, right: number) => left - right;
  if (!sort) return compareAdminTaskDefaultOrder(a, b);
  const direction: 1 | -1 = sort.direction === "desc" ? -1 : 1;
  const primary = sort.key === "task"
    ? compareNullable(taskLabel(a), taskLabel(b), direction, compareText)
    : sort.key === "assignees"
      ? compareNullable(assigneeLabel(a), assigneeLabel(b), direction, compareText)
      : sort.key === "created"
        ? compareNullable(dayValue(taskCreatedDate(a)), dayValue(taskCreatedDate(b)), direction, numeric)
        : sort.key === "due"
          ? compareNullable(dayValue(taskEffectiveDueDate(a)), dayValue(taskEffectiveDueDate(b)), direction, numeric)
          : compareNullable(statusRank(a, today), statusRank(b, today), direction, numeric);
  return primary || compareTiebreak(a, b);
}

export function sortTaskRows(rows: AdminTaskRow[], sort: TaskSortState | null, today = todayIso()) {
  return [...rows].sort((a, b) => compareAdminTasks(a, b, sort, today));
}

/** First activation applies the column's natural direction and a second
 * reverses it; another column starts its own natural order. */
export function nextTaskSort(current: TaskSortState | null, key: TaskSortKey): TaskSortState {
  if (current?.key === key) return { key, direction: current.direction === "asc" ? "desc" : "asc" };
  return { key, direction: TASK_SORT_COLUMNS.find((column) => column.key === key)?.firstDirection ?? "asc" };
}

/** The priority vocabulary the record already stores. */
export const PRIORITY_OPTIONS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

/** The ids the record assigns; the identity embed is the fallback for a payload
 *  that predates `assignee_person_ids`. */
export function taskAssigneeIds(task: AdminTaskRow): string[] {
  const ids = Array.isArray(task.assignee_person_ids)
    ? task.assignee_person_ids.filter((id: unknown): id is string => typeof id === "string" && id.length > 0)
    : [];
  if (ids.length) return ids;
  return Array.isArray(task.assignees)
    ? task.assignees.map((person) => (typeof person?.personId === "string" ? person.personId : "")).filter(Boolean)
    : [];
}

export function taskTitle(task: AdminTaskRow | null | undefined, fallback = "Task") {
  return trimmedText(task?.title ?? task?.name) || fallback;
}

/** The date editor's seed: only a real calendar-day prefix opens populated. */
export function taskDueDateSeed(value: unknown) {
  const day = trimmedText(value).slice(0, 10);
  return isCalendarDate(day) ? day : "";
}

/** The stored manual status, which is also the status option that is already
 *  active — changing to it would be a no-op write. */
export function currentWorkflowStatus(task: AdminTaskRow): "pending" | "in_progress" {
  return task.workflow_status === "in_progress" ? "in_progress" : "pending";
}

export interface AdminTaskEditForm {
  name: string;
  description: string;
  dueDate: string;
  priority: string;
  assignee: string;
  /** Comma-separated, as typed. Absent when the editor offers no label field. */
  labels?: string;
}

export function parseTaskLabels(value: string): string[] {
  return [...new Set(value.split(",").map((label) => label.trim()).filter(Boolean))];
}

/** The edit drawer's PATCH body. Assignment is written only when the selection
 *  actually changed, and only for a task with at most one assignee: a
 *  multi-assignee set is managed by the drawer's checkbox list, so a title-only
 *  save can never truncate it or re-stamp the assigner. The due date is the
 *  recorded value the editor seeded — never the derived display default. */
export function adminTaskEditPatch(task: AdminTaskRow, form: AdminTaskEditForm): Record<string, unknown> {
  const patch: Record<string, unknown> = {
    name: form.name.trim(),
    description: form.description.trim() || null,
    due_date: form.dueDate || null,
    priority: form.priority || null,
  };
  if (form.labels !== undefined) {
    const labels = parseTaskLabels(form.labels);
    if (labels.join("\n") !== (task.labels ?? []).join("\n")) patch.labels = labels;
  }
  const current = taskAssigneeIds(task);
  if (current.length <= 1 && form.assignee !== (current[0] ?? "")) {
    patch.assignee_person_ids = form.assignee ? [form.assignee] : [];
  }
  return patch;
}

/** The one status record this surface reads. The effective due date — recorded,
 *  else one day after creation (design.md §16.2) — is the date the row, the row
 *  menu, and the drawer all judge, and the capability lock follows it so those
 *  three can never disagree. The source row keeps its real `due_date`, so an
 *  editor never writes the derived default back as a recorded date. */
export function adminTaskStatusRecord(task: AdminTaskRow, today: string): AdminTaskRow {
  const effectiveDue = taskEffectiveDueDate(task);
  const overdue = task.completed !== true && !!effectiveDue && effectiveDue < today;
  return {
    ...task,
    due_date: effectiveDue ?? task.due_date ?? null,
    capabilities: task.capabilities
      ? { ...task.capabilities, overdue, statusLocked: overdue || task.capabilities.statusLocked === true }
      : undefined,
  };
}

/** Whether a loaded row belongs to a view. It backs the server's own
 * selection, so rows kept on screen while a new view loads never pose as that
 * view. A row whose record states no completion flag reads as open. */
export function taskInView(task: AdminTaskRow, view: TaskFilter, today: string) {
  if (view === "all") return true;
  if (view === "completed") return task.completed === true;
  if (view === "open") return task.completed !== true;
  return statusRank(task, today) === 0;
}

export function taskMatchesSearch(task: AdminTaskRow, search: string) {
  const needle = search.trim().toLowerCase();
  return !needle || [task.name, task.title, task.project?.name].some((value) => String(value ?? "").toLowerCase().includes(needle));
}
