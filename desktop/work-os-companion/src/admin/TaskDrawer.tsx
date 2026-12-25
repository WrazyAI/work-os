import { useId, useRef, useState, type ReactNode } from "react";
import { Activity, Archive, ArrowLeft, Check, ChevronRight, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { taskRequiresCompletionEvidence, type TaskEvidenceRecord } from "@wrazy/work-os-shared/completion-evidence";
import type { TaskCapabilities } from "@wrazy/work-os-shared/task-permissions";
import { TaskEvidenceList } from "../CompletionEvidence";
import { formatWorkOsFullDate } from "../dateFormat";
import { TaskDetailSkeleton } from "../LoadingUi";
import { displayTaskState, taskStatusLabel, taskStatusOptions } from "../taskActions";
import { adminTaskStatusRecord, currentWorkflowStatus, taskAssigneeIds, taskCreatedDate, taskEffectiveDueDate, taskTitle, trimmedText } from "./adminTaskModel";
import { relativeTime, statusLabel, type AdminTaskAssigneeGhl, type AdminTaskRow } from "./data";
import { AssigneeChecklist, People, taskPeople, type TaskRoster } from "./TaskPeople";
import { Drawer, Notice } from "./ui";
import { Button, IconButton } from "../ui/Button";
import { Tabs } from "../ui/Choice";

type Tab = "details" | "subtasks" | "evidence";

export function StatusPill({ task, today }: { task: AdminTaskRow; today: string }) {
  if (typeof task.completed !== "boolean") return <span className="dk-status">Unknown</span>;
  const state = displayTaskState(adminTaskStatusRecord(task, today), today);
  return <span className="dk-status" data-state={state}>{taskStatusLabel(state)}</span>;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt>{label}</dt><dd>{children}</dd></div>;
}

/** One task's record: everything it states, and every change this person may
 * make to it. Capabilities come from the server; nothing here grants one. */
export function TaskDrawer({ detail, loading, refreshing, error, roster, today, busy, actionError, assigning, assigneeDraft, onAssigning, onToggleAssignee, onAssign, onRetry, onBack, onClose, onOpenTask, onStatus, onComplete, onEdit, onRemove, onOpenEvidence, loadEvidence, onDownload }: {
  detail: { task: AdminTaskRow; subtasks: AdminTaskRow[]; assignee_ghl: AdminTaskAssigneeGhl[] } | undefined;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  roster: TaskRoster;
  today: string;
  busy: boolean;
  actionError: string | null;
  assigning: boolean;
  /** The unsaved assignee set, or null while it matches the record. */
  assigneeDraft: string[] | null;
  onAssigning: (open: boolean) => void;
  onToggleAssignee: (personId: string) => void;
  onAssign: (personIds: string[]) => void;
  onRetry: () => void;
  /** Present after a subtask was opened from its parent. */
  onBack?: () => void;
  onClose: () => void;
  onOpenTask: (taskId: string) => void;
  onStatus: (status: "pending" | "in_progress") => void;
  onComplete: (completed: boolean) => void;
  onEdit: () => void;
  onRemove: (mode: "archive" | "delete") => void;
  onOpenEvidence?: (personId: string) => void;
  loadEvidence: (evidence: TaskEvidenceRecord) => Promise<Blob>;
  onDownload: (evidence: TaskEvidenceRecord) => void;
}) {
  const id = useId();
  const [tab, setTab] = useState<Tab>("details");
  const tabsRef = useRef<HTMLDivElement>(null);
  const task = detail?.task;

  const frame = (body: ReactNode, footer?: ReactNode) => (
    <Drawer
      open
      onClose={onClose}
      title={taskTitle(task)}
      subtitle={task ? (task.project?.name ? String(task.project.name) : "No project") : undefined}
      width={560}
      backdropClassName="dk-panel"
      actions={onBack ? <IconButton icon={ArrowLeft} label="Back to parent task" onClick={onBack} /> : undefined}
      footer={footer}
    >{body}</Drawer>
  );
  if (loading) return frame(<TaskDetailSkeleton />);
  if (error || !detail || !task) return frame(<div role="alert"><Notice tone="err" action={<Button onClick={onRetry}>Retry</Button>}>{error ?? "The task could not be loaded."}</Notice></div>);

  const caps = (task.capabilities ?? {}) as Partial<TaskCapabilities>;
  const evidence = task.completion_evidence ?? [];
  const subtasks = detail.subtasks;
  const done = subtasks.filter((subtask) => subtask.completed === true).length;
  // The drawer and the row read the same derived status record, so an Overdue
  // pill can never open into a drawer that calls the task Pending.
  const statusOptions = taskStatusOptions(adminTaskStatusRecord(task, today), today);
  const statusNote = statusOptions.find((option) => option.note)?.note;
  const showStatus = statusOptions.some((option) => !option.disabled || option.note);
  const workflow = currentWorkflowStatus(task);
  const due = taskEffectiveDueDate(task);
  const recorded = trimmedText(task.due_date).slice(0, 10);
  const people = taskPeople(task, roster);
  const savedIds = taskAssigneeIds(task);
  const ids = assigneeDraft ?? savedIds;
  const changed = ids.length !== savedIds.length || ids.some((personId) => !savedIds.includes(personId));
  const unavailable = ids.some((personId) => !roster.assignable.some((person) => person.id === personId));
  const assignedBy = task.assigned_by_person_id ? roster.byId.get(String(task.assigned_by_person_id))?.name ?? "Organization member" : null;
  const needsEvidence = task.completed !== true && !evidence.length && taskRequiresCompletionEvidence(task);
  const texts = [["Expected outcome", task.expected_outcome], ["Definition of done", task.definition_of_done], ["Blocked by", task.blocked_reason]] as const;

  const tabs: Array<{ id: Tab; label: string; count?: string }> = [
    { id: "details", label: "Details" },
    { id: "subtasks", label: "Subtasks", count: subtasks.length ? `${done}/${subtasks.length}` : "0" },
    { id: "evidence", label: "Evidence", count: String(evidence.length) },
  ];
  const panel = (value: Tab) => ({ role: "tabpanel", id: `${id}-${value}`, "aria-labelledby": `${id}-${value}-tab`, hidden: tab !== value, className: "dk-tabpanel" });

  return frame(<>
    <div className="dk-tabs"><Tabs label="Task sections" panelPrefix={id} items={tabs} value={tab} onChange={setTab} /></div>
    {actionError ? <div role="alert"><Notice tone="err">{actionError}</Notice></div> : null}

    <div {...panel("details")}>
      {trimmedText(task.description) ? <p className="dk-description">{String(task.description)}</p> : null}
      <dl className="dk-facts">
        <Fact label="Status"><StatusPill task={task} today={today} /></Fact>
        <Fact label="Due">
          {due ? formatWorkOsFullDate(due) : "—"}
          {due && !recorded ? <small>No due date was recorded, so this is one day after the task was created.</small> : null}
        </Fact>
        <Fact label="Priority">{trimmedText(task.priority) ? statusLabel(String(task.priority)) : "None"}</Fact>
        <Fact label="Labels">{task.labels?.length ? <span className="dk-labels">{task.labels.map((label) => <i key={label}>{label}</i>)}</span> : "None"}</Fact>
        {assignedBy ? <Fact label="Assigned by">{assignedBy}</Fact> : null}
        <Fact label="Created">{formatWorkOsFullDate(taskCreatedDate(task))}</Fact>
        {task.completed === true && task.completed_at ? <Fact label="Completed">{formatWorkOsFullDate(String(task.completed_at).slice(0, 10))}</Fact> : null}
        <Fact label="Updated">{task.updated_at ? relativeTime(String(task.updated_at)) : "—"}</Fact>
      </dl>
      {texts.map(([label, value]) => trimmedText(value) ? <section key={label} className="dk-section"><h3>{label}</h3><p className="dk-description">{String(value)}</p></section> : null)}

      {/* An overdue task keeps its status control, locked with the reason; a
          completed task has no status path at all. */}
      {showStatus ? (
        <section className="dk-section">
          <h3>Task status</h3>
          <div className="ui-switch" role="group" aria-label="Task status">
            {statusOptions.map((option) => (
              <button key={option.value} type="button" aria-pressed={option.value === workflow} disabled={option.disabled || busy} onClick={() => { if (option.value !== workflow) onStatus(option.value); }}>{option.label}</button>
            ))}
          </div>
          {statusNote ? <p className="admin-quiet">{statusNote}. This task is overdue.</p> : null}
        </section>
      ) : null}

      <section className="dk-section">
        <header>
          <h3>{people.length > 1 ? "Assignees" : "Assignee"}</h3>
          {caps.canAssign === true && !assigning ? <Button kind="quiet" onClick={() => onAssigning(true)}>{people.length ? "Change" : "Assign"}</Button> : null}
        </header>
        {caps.canAssign === true && assigning ? (
          // Shown even with no one to add: unavailable people can still be removed.
          <>
            <AssigneeChecklist roster={roster} ids={ids} disabled={busy} onToggle={onToggleAssignee} />
            <div className="dk-foot">
              <Button disabled={busy} onClick={() => onAssigning(false)}>Cancel</Button>
              <Button kind="primary" disabled={!changed || busy || unavailable} onClick={() => onAssign(ids)}>{busy ? "Saving…" : "Save assignees"}</Button>
            </div>
          </>
        ) : people.length
          ? <ul className="dk-people-list">{people.map((person, index) => <li key={person.id || index}><People people={[person]} /></li>)}</ul>
          : <p className="admin-quiet">No one is assigned.</p>}
      </section>

      {caps.canArchive === true || caps.canDelete === true ? (
        <section className="dk-section dk-removal">
          {caps.canArchive === true ? <Button icon={Archive} disabled={busy} onClick={() => onRemove("archive")}>Archive task</Button> : null}
          {caps.canDelete === true ? <Button kind="danger" icon={Trash2} disabled={busy} onClick={() => onRemove("delete")}>Delete task</Button> : null}
        </section>
      ) : null}
    </div>

    <div {...panel("subtasks")}>
      {subtasks.length ? <>
        <p className="admin-quiet">{done} of {subtasks.length} complete{task.completed !== true && done < subtasks.length ? ". Completing this task completes the open ones too." : ""}</p>
        <ul className="dk-subtasks">
          {subtasks.map((subtask) => (
            <li key={String(subtask.id)}>
              <button type="button" onClick={() => onOpenTask(String(subtask.id))}>
                <span><b className={subtask.completed ? "is-done" : undefined}>{taskTitle(subtask, "Subtask")}</b><small>{taskEffectiveDueDate(subtask) ? `Due ${formatWorkOsFullDate(taskEffectiveDueDate(subtask))}` : "No due date"}</small></span>
                <StatusPill task={subtask} today={today} />
                <ChevronRight size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </> : <p className="dk-none">This task has no subtasks.</p>}
    </div>

    <div {...panel("evidence")}>
      {needsEvidence ? <Notice tone="warn">This task records an expected outcome, so it needs attached evidence before it can be completed.</Notice> : null}
      <TaskEvidenceList evidence={evidence} loadEvidence={loadEvidence} readOnly busy={refreshing} completed={task.completed === true} onDownload={onDownload} />
      {detail.assignee_ghl.length ? (
        <section className="dk-section">
          <h3><Activity size={15} aria-hidden /> GoHighLevel activity (7 days)</h3>
          <ul className="dk-activity">
            {detail.assignee_ghl.map((entry) => (
              <li key={entry.personId}>
                <span>{entry.displayName}</span>
                <b>{entry.performed} <small>{entry.performed === 1 ? "action" : "actions"}</small></b>
                {onOpenEvidence ? <Button kind="quiet" onClick={() => onOpenEvidence(entry.personId)}>Open evidence</Button> : null}
              </li>
            ))}
          </ul>
          <p className="admin-quiet">What connected services recorded for this task&apos;s assignees. It is context, not proof the task is done.</p>
        </section>
      ) : null}
    </div>
  </>, (
    <div className="dk-foot">
      {caps.canEdit === true ? <Button icon={Pencil} disabled={busy} onClick={onEdit}>Edit task</Button> : null}
      {task.completed === true
        ? <Button icon={RotateCcw} disabled={busy || caps.canReopen === false} onClick={() => onComplete(false)}>Reopen task</Button>
        : <Button kind="confirm" icon={Check} disabled={busy || caps.canComplete === false} onClick={() => onComplete(true)}>Mark complete</Button>}
    </div>
  ));
}
