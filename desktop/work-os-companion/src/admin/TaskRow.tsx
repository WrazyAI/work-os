import { memo } from "react";
import { ArrowDown, ArrowUp, Check, ChevronsUpDown } from "lucide-react";
import type { TaskCapabilities } from "@wrazy/work-os-shared/task-permissions";
import { OverflowPanText } from "../OverflowPan";
import { displayTaskState, hasTaskMenu } from "../taskActions";
import { EllipsisMenu, TaskActionMenuItems } from "../taskSurfaces";
import { adminTaskStatusRecord, currentWorkflowStatus, TASK_SORT_COLUMNS, taskCreatedDate, taskEffectiveDueDate, taskTitle, trimmedText, type TaskSortDirection, type TaskSortKey, type TaskSortState } from "./adminTaskModel";
import { statusLabel, type AdminTaskRow } from "./data";
import { dueLabel } from "./docketDates";
import { TaskAttachmentIndicator } from "./TaskAttachmentIndicator";
import { StatusPill } from "./TaskDrawer";
import { People, taskPeople, type TaskRoster } from "./TaskPeople";
import { formatWorkOsDay } from "../dateFormat";

/** The table head: every labeled column is a sort control with its state in
 * words for a screen reader. Created is ordered from the sort menu, because
 * the row states it in its detail rather than in a column of its own. */
export function TaskTableHead({ sort, onSort }: { sort: TaskSortState | null; onSort: (key: TaskSortKey) => void }) {
  return (
    <thead>
      <tr>
        {TASK_SORT_COLUMNS.filter((column) => column.key !== "created").map((column) => {
          const direction: TaskSortDirection | null = sort?.key === column.key ? sort.direction : null;
          const next: TaskSortDirection = direction === "asc" ? "desc" : direction === "desc" ? "asc" : column.firstDirection;
          const accessible = direction
            ? `${column.label}, sorted ${column.directions[direction]}. Activate to sort ${column.directions[next]}.`
            : `Sort by ${column.label}, ${column.directions[next]}.`;
          const Indicator = direction === "asc" ? ArrowUp : direction === "desc" ? ArrowDown : ChevronsUpDown;
          return (
            <th key={column.key} scope="col" className="admin-sort-head" aria-sort={direction === "asc" ? "ascending" : direction === "desc" ? "descending" : undefined}>
              <button type="button" className={direction ? "admin-sort-button is-active" : "admin-sort-button"} aria-label={accessible} title={accessible} onClick={() => onSort(column.key)}>
                <span>{column.label}</span>
                <span className="admin-sort-icon" aria-hidden="true"><Indicator size={13} className={direction ? undefined : "admin-sort-idle"} /></span>
              </button>
            </th>
          );
        })}
        <th scope="col"><span className="sr-only">Actions</span></th>
      </tr>
    </thead>
  );
}

/** The row menu body. It is the shared task menu, so an administrator and an
 * employee read the same words for the same action. */
export function AdminTaskMenuItems({ task, today, busy, onStatus, onComplete, onEdit, onAssign, onArchive, onDelete, onClose }: {
  task: AdminTaskRow;
  today: string;
  busy: boolean;
  onStatus: (status: "pending" | "in_progress") => void;
  onComplete: (completed: boolean) => void;
  onEdit: () => void;
  onAssign: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  return <TaskActionMenuItems
    task={task}
    currentDate={today}
    busy={busy}
    onStatus={onStatus}
    onComplete={onComplete}
    onEdit={onEdit}
    onAssign={onAssign}
    onArchive={onArchive}
    onDelete={onDelete}
    onClose={onClose}
  />;
}

/** What a row can ask for. One stable object, so three hundred rows do not
 * re-render when a menu opens or a filter field changes. */
export interface TaskRowActions {
  open: (taskId: string) => void;
  assign: (taskId: string) => void;
  menu: (taskId: string | null) => void;
  status: (taskId: string, status: "pending" | "in_progress") => void;
  complete: (taskId: string, completed: boolean) => void;
  edit: (task: AdminTaskRow) => void;
  remove: (task: AdminTaskRow, mode: "archive" | "delete") => void;
}

export const TaskRow = memo(function TaskRow({ task, today, roster, busy, menuOpen, selected, actions }: {
  task: AdminTaskRow;
  today: string;
  roster: TaskRoster;
  busy: boolean;
  menuOpen: boolean;
  selected: boolean;
  actions: TaskRowActions;
}) {
  const id = String(task.id);
  const title = taskTitle(task);
  const due = taskEffectiveDueDate(task);
  const recorded = Boolean(trimmedText(task.due_date));
  const created = taskCreatedDate(task);
  // One status record drives the pill, the row menu and the drawer.
  const statusTask = adminTaskStatusRecord(task, today);
  const state = typeof task.completed === "boolean" ? displayTaskState(statusTask, today) : undefined;
  const caps = (task.capabilities ?? {}) as Partial<TaskCapabilities>;
  const done = task.completed === true;
  const canToggle = done ? caps.canReopen !== false : caps.canComplete !== false;
  const priority = trimmedText(task.priority);
  const detail = [
    task.project?.name ? String(task.project.name) : "No project",
    priority ? `${statusLabel(priority)} priority` : null,
    task.labels?.length ? task.labels.join(", ") : null,
  ].filter(Boolean).join(" · ");

  return (
    <tr
      data-pan-row="true"
      data-state={state}
      data-task-row={id}
      aria-busy={busy || undefined}
      className={selected ? "is-selected" : undefined}
      onClick={(event) => { if (!(event.target as HTMLElement).closest("button, a")) actions.open(id); }}
    >
      <td data-label="Task">
        <div className="dk-task">
          <button
            type="button"
            className="dk-mark"
            disabled={busy || !canToggle}
            aria-label={done ? `Reopen ${title}` : `Mark ${title} complete`}
            title={done ? "Reopen task" : "Mark complete"}
            onClick={() => actions.complete(id, !done)}
          ><i>{done ? <Check size={13} strokeWidth={3} aria-hidden /> : null}</i></button>
          <span className="admin-record">
            <button type="button" className="dk-open" aria-label={`Open task ${title}`} onClick={() => actions.open(id)}><OverflowPanText>{title}</OverflowPanText></button>
            <small><span title={detail}>{detail}</span><TaskAttachmentIndicator attachments={task.completion_evidence ?? []} /></small>
          </span>
        </div>
      </td>
      <td data-label="Assignees"><People people={taskPeople(task, roster)} /></td>
      <td data-label="Due" className="dk-due">
        <time dateTime={due ?? undefined} title={due ? `${formatWorkOsDay(due)}.${created ? ` Created ${formatWorkOsDay(created)}.` : ""}` : undefined}>{dueLabel(due, today)}</time>
        {due && !recorded ? <small title="No due date was recorded, so this is one day after the task was created.">Default</small> : null}
      </td>
      <td data-label="Status"><StatusPill task={task} today={today} /></td>
      <td data-label="Actions" className="admin-row-actions">
        {hasTaskMenu(statusTask, today) ? (
          <EllipsisMenu open={menuOpen} label={`Actions for ${title}`} disabled={busy} onToggle={() => actions.menu(menuOpen ? null : id)} onClose={() => actions.menu(null)}>
            <AdminTaskMenuItems
              task={statusTask}
              today={today}
              busy={busy}
              // The option that is already active is a no-op write.
              onStatus={(status) => { if (status !== currentWorkflowStatus(statusTask)) actions.status(id, status); }}
              onComplete={(completed) => actions.complete(id, completed)}
              onEdit={() => actions.edit(task)}
              onAssign={() => actions.assign(id)}
              onArchive={() => actions.remove(task, "archive")}
              onDelete={() => actions.remove(task, "delete")}
              onClose={() => actions.menu(null)}
            />
          </EllipsisMenu>
        ) : null}
      </td>
    </tr>
  );
});
