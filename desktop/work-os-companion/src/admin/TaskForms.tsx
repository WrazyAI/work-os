import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { UserRound } from "lucide-react";
import { PaperDatePicker } from "../PaperDatePicker";
import { PRIORITY_OPTIONS, taskTitle } from "./adminTaskModel";
import type { AdminTaskRow } from "./data";
import { PersonPrint } from "./DispatchArt";
import { Picker } from "./Picker";
import type { TaskRoster } from "./TaskPeople";
import { AdminButton, Drawer, Notice } from "./ui";

export interface TaskDraft {
  name: string;
  description: string;
  assignees: string[];
  dueDate: string;
  priority: string;
  labels: string;
}

export const EMPTY_TASK_DRAFT: TaskDraft = { name: "", description: "", assignees: [], dueDate: "", priority: "", labels: "" };

export const isTaskDraftEmpty = (draft: TaskDraft) =>
  !draft.name.trim() && !draft.description.trim() && !draft.assignees.length && !draft.dueDate && !draft.priority && !draft.labels.trim();

const sameDraft = (a: TaskDraft, b: TaskDraft) =>
  a.name === b.name && a.description === b.description && a.assignees.join() === b.assignees.join()
  && a.dueDate === b.dueDate && a.priority === b.priority && a.labels === b.labels;

const PRIORITIES = [{ value: "", label: "No priority" }, ...PRIORITY_OPTIONS];

function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return <div className="dk-field"><span>{label}</span>{children}{hint ? <small>{hint}</small> : null}</div>;
}

/** One form for a new task and for an existing one. A new task's draft is kept
 * by the page, so closing the panel never loses it; an edit asks before it
 * discards anything the operator changed. */
export function TaskFormDrawer({ mode, task, draft, initial, onDraft, roster, multiAssigneeNames, today, saving, error, onSubmit, onClose }: {
  mode: "create" | "edit";
  task?: AdminTaskRow;
  draft: TaskDraft;
  /** What the form opened with; an edit equal to it closes without asking. */
  initial: TaskDraft;
  onDraft: (draft: TaskDraft) => void;
  roster: TaskRoster;
  /** Set when the record has several assignees. The editor then only names
   * them: the whole set is changed from the task itself. */
  multiAssigneeNames?: string[];
  today: string;
  saving: boolean;
  error: string | null;
  onSubmit: () => void;
  onClose: () => void;
}) {
  const nameId = useId();
  const nameRef = useRef<HTMLTextAreaElement>(null);
  const [touched, setTouched] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  // A new task that opens with content is a draft kept from an earlier visit.
  /** Where to put focus back when a save fails; the fields lock while it runs. */
  const submittedFrom = useRef<HTMLElement | null>(null);
  const [restored] = useState(() => mode === "create" && !isTaskDraftEmpty(draft));
  const set = (patch: Partial<TaskDraft>) => { setDiscarding(false); onDraft({ ...draft, ...patch }); };
  const missingName = !draft.name.trim();

  useEffect(() => {
    // The drawer focuses its close control on open; a form starts at its first field.
    const frame = window.requestAnimationFrame(() => nameRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (saving) return;
    submittedFrom.current?.focus({ preventScroll: true });
    submittedFrom.current = null;
  }, [saving]);

  const requestClose = () => {
    if (saving) return;
    if (mode === "edit" && !discarding && !sameDraft(draft, initial)) { setDiscarding(true); return; }
    onClose();
  };
  const submit = () => {
    if (saving) return;
    setTouched(true);
    if (missingName) { nameRef.current?.focus(); return; }
    submittedFrom.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    onSubmit();
  };

  const people = roster.assignable.map((person) => ({ value: person.id, label: person.name, lead: <PersonPrint personId={person.id} name={person.name} /> }));
  const current = draft.assignees[0] ?? "";
  // An inactive assignee stays selected and named until someone replaces them.
  const inactive = current && !roster.assignable.some((person) => person.id === current)
    ? [{ value: current, label: `${roster.byId.get(current)?.name ?? "Unavailable assignee"} (unavailable)`, disabled: true }]
    : [];

  return (
    <Drawer
      open
      onClose={requestClose}
      title={mode === "create" ? "Add a task" : "Edit task"}
      subtitle={mode === "create" ? "It joins the organization record as soon as you add it" : taskTitle(task)}
      width={520}
      backdropClassName="dk-panel"
      footer={discarding ? (
        <div className="dk-foot" role="alert">
          <p>Discard your changes?</p>
          <AdminButton onClick={() => setDiscarding(false)}>Keep editing</AdminButton>
          <AdminButton variant="danger" onClick={onClose}>Discard</AdminButton>
        </div>
      ) : (
        <div className="dk-foot">
          <AdminButton disabled={saving} onClick={requestClose}>Cancel</AdminButton>
          <AdminButton variant="primary" disabled={saving} onClick={submit}>
            {mode === "create" ? (saving ? "Adding…" : "Add task") : saving ? "Saving…" : "Save changes"}
          </AdminButton>
        </div>
      )}
    >
      <form className="dk-form" noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <fieldset disabled={saving}>
        {restored ? (
          <Notice tone="info" action={<AdminButton onClick={() => { onDraft(EMPTY_TASK_DRAFT); nameRef.current?.focus(); }}>Start over</AdminButton>}>Your unfinished task is still here.</Notice>
        ) : null}
        {error ? <div role="alert"><Notice tone="err">{error}</Notice></div> : null}
        <div className="dk-field">
          <label htmlFor={nameId}>Task</label>
          <textarea
            id={nameId}
            ref={nameRef}
            className="is-title"
            rows={2}
            value={draft.name}
            placeholder="What needs doing"
            aria-label="Task name"
            aria-invalid={touched && missingName}
            aria-describedby={touched && missingName ? `${nameId}-error` : undefined}
            onChange={(event) => set({ name: event.target.value.replace(/\n/g, " ") })}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); submit(); } }}
          />
          {touched && missingName ? <small id={`${nameId}-error`} className="is-error" role="alert">Give the task a name before saving it.</small> : null}
        </div>
        <Field label="Description">
          <textarea rows={4} value={draft.description} aria-label="Task description" placeholder="Context, links, or what done looks like" onChange={(event) => set({ description: event.target.value })} />
        </Field>
        {multiAssigneeNames ? (
          <Field label="Multiple assignees" hint="Change the set from the task itself; saving here never rewrites it.">
            <b>{multiAssigneeNames.join(", ")}</b>
          </Field>
        ) : mode === "create" ? (
          <Field label="Assignees" hint={roster.note}>
            <Picker multiple ariaLabel="Task assignees" placeholder="Unassigned" searchLabel="Find a person" icon={<UserRound size={16} aria-hidden />} value={draft.assignees} options={people} onChange={(assignees) => set({ assignees })} />
          </Field>
        ) : (
          <Field label="Assignee" hint={roster.note}>
            <Picker ariaLabel="Task assignee" searchLabel="Find a person" value={current} options={[{ value: "", label: "Unassigned" }, ...inactive, ...people]} onChange={(value) => set({ assignees: value ? [value] : [] })} />
          </Field>
        )}
        <div className="dk-pair">
          <Field
            label="Due date"
            hint={!draft.dueDate ? "Without one, the task is due the day after it was created."
              : draft.dueDate < today && task?.completed !== true ? "This day has passed, so the task will show as overdue." : null}
          >
            <PaperDatePicker showIcon value={draft.dueDate} label="Task due date" placeholder="No due date" today={today} clearable clearLabel="No due date" triggerClassName="dk-date" onChange={(dueDate) => set({ dueDate })} />
          </Field>
          <Field label="Priority">
            <Picker ariaLabel="Task priority" value={draft.priority} options={PRIORITIES} onChange={(priority) => set({ priority })} />
          </Field>
        </div>
        <Field label="Labels" hint="Separate labels with commas.">
          <input value={draft.labels} aria-label="Task labels" placeholder="design, client work" onChange={(event) => set({ labels: event.target.value })} />
        </Field>
        </fieldset>
      </form>
    </Drawer>
  );
}

/** Permanent deletion always asks first; archiving says it is reversible and
 * keeps the record in history. */
export function TaskRemovalDialog({ task, mode, pending, error, onConfirm, onClose }: {
  task: AdminTaskRow;
  mode: "archive" | "delete";
  pending: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const remove = mode === "delete";
  return (
    <Drawer
      open
      onClose={() => { if (!pending) onClose(); }}
      title={remove ? "Delete this task permanently?" : "Archive this task?"}
      width={440}
      backdropClassName="dk-panel dk-confirm"
      footer={
        <div className="dk-foot">
          <AdminButton disabled={pending} onClick={onClose}>Cancel</AdminButton>
          <AdminButton variant={remove ? "danger" : "primary"} disabled={pending} onClick={onConfirm}>
            {pending ? (remove ? "Deleting…" : "Archiving…") : remove ? "Delete permanently" : "Archive task"}
          </AdminButton>
        </div>
      }
    >
      <p>{remove
        ? `“${taskTitle(task)}” will be permanently removed and cannot be restored.`
        : `“${taskTitle(task)}” will be hidden from active work but kept in Work OS history. Archiving is reversible.`}</p>
      {error ? <div role="alert"><Notice tone="err">{error}</Notice></div> : null}
    </Drawer>
  );
}
