import { fixtureTaskResult } from "../adminOtto/fixtures";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Circle } from "lucide-react";
import type { TaskEvidenceRecord } from "@wrazy/work-os-shared/completion-evidence";
import { TaskEvidenceList } from "../CompletionEvidence";
import { formatWorkOsFullDate } from "../dateFormat";
import { PaperDatePicker } from "../PaperDatePicker";
import { displayTaskState, taskStatusLabel, taskStatusOptions } from "../taskActions";
import { adminKeys, normalizeAdminTaskDetails, statusLabel, type AdminTaskRow } from "./data";
import { AssigneeNames, Drawer } from "./ui";
import { adminTaskStatusRecord, taskCreatedDate, taskEffectiveDueDate } from "./TasksPage";
import type { Roster } from "./taskPreviewModel";
import { Button } from "../ui/Button";

type Mode = "Details" | "Add task" | "Edit task" | "Assign" | "Archive task" | "Delete permanently"
  | "Pending" | "In progress" | "Mark complete" | "Reopen task";
export type Panel = { id?: string; mode: Mode };

async function loadFile(file: TaskEvidenceRecord) {
  if (!file.url.startsWith("data:")) throw new Error("Preview file unavailable");
  return (await fetch(file.url)).blob();
}

function download(file: TaskEvidenceRecord) {
  if (!file.url.startsWith("data:")) return;
  const link = document.createElement("a");
  // The shared dashboard illustration is an SVG stand-in for a PNG upload.
  link.download = file.url.startsWith("data:image/svg+xml,") ? file.fileName.replace(/\.png$/, ".svg") : file.fileName;
  link.href = file.url;
  link.click();
}

export function TaskPanel({ pointer, panel, task, today, roster, close, openEvidence }: {
  pointer: boolean; panel: Panel; task?: AdminTaskRow; today: string; roster: Roster; close: () => void; openEvidence: (id: string) => void;
}) {
  const client = useQueryClient();
  const { subtasks, assignee_ghl: activity } = normalizeAdminTaskDetails(client.getQueryData(adminKeys.taskDetails(panel.id ?? "")));
  const [mode, setMode] = useState(panel.mode);
  const [review, setReview] = useState(false);
  const [tab, setTab] = useState("Details");
  // Otto cards are a separate historical sample. They supply an effective
  // deadline but no recorded date, capabilities or linked task details.
  const result = !task && panel.mode === "Details" ? fixtureTaskResult() : null;
  const card = result?.kind === "tasks" ? result.page.items.find(item => item.id === panel.id) : null;
  const title = task?.title || task?.name || card?.title || "Task";
  const [name, setName] = useState(task ? title : "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [priority, setPriority] = useState(task?.priority ?? "");
  const [due, setDue] = useState(task?.due_date ?? "");
  const [ids, setIds] = useState<string[]>(task?.assignee_person_ids ?? []);
  const people = ids.map(id => roster.find(p => p.id === id)?.display_name ?? "Organization member").join(", ") || "Unassigned";
  const record = task && adminTaskStatusRecord(task, today);
  const caps = record?.capabilities;
  const files = task?.completion_evidence ?? [];
  const creating = mode === "Add task";
  const draft = creating || mode === "Edit task" || mode === "Assign";
  const details = mode === "Details";
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const drawer = body.current?.closest<HTMLElement>(".admin-drawer");
    if (!drawer) return;
    const cycle = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = Array.from(drawer.querySelectorAll<HTMLElement>("button:enabled,input:enabled,select:enabled,textarea:enabled,a[href],summary"))
        .filter(node => node.getClientRects().length > 0 && node.tabIndex >= 0 && !node.closest("details:not([open]) > :not(summary)"));
      const first = items[0], last = items.at(-1);
      if (document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    drawer.addEventListener("keydown", cycle);
    return () => drawer.removeEventListener("keydown", cycle);
  }, []);
  useEffect(() => {
    body.current?.closest(".admin-drawer-body")?.scrollTo(0, 0);
    body.current?.closest(".admin-drawer")?.querySelector<HTMLButtonElement>(".admin-drawer-head button")?.focus({ preventScroll: true });
  }, [mode, review]);
  const effective = task && taskEffectiveDueDate(task);
  const assignedBy = roster.find(p => p.id === task?.assigned_by_person_id);
  const back = () => {
    if (review) setReview(false);
    else if (panel.mode === "Details" && !details) {
      setIds(task?.assignee_person_ids ?? []);
      setName(title);
      setDescription(task?.description ?? "");
      setPriority(task?.priority ?? "");
      setDue(task?.due_date ?? "");
      setMode("Details");
    }
    else close();
  };
  return <Drawer open title={details ? title : review ? "Review draft" : mode}
    subtitle={card ? "Otto · Read-only snapshot" : details ? task?.project?.name ?? "No project" : creating ? "TASKS · Local draft" : title}
    backdropClassName={pointer ? "tq-panel tq-pointer" : "tq-panel"} width={568} onClose={close}
    footer={!details ? <div className="tq-foot">
      <Button onClick={back}>{review ? "Back to draft" : "Cancel"}</Button>
      {draft && !review ? <Button kind="primary" disabled={!name.trim()} onClick={() => setReview(true)}>Review draft</Button>
        : <Button onClick={close}>Close preview</Button>}
    </div> : undefined}>
    <div className="tq-body" ref={body}>
      {card ? <>
        {card.parentTitle && <p>Part of {card.parentTitle}</p>}
        <dl>
          <dt>Status at capture</dt><dd>{statusLabel(card.status)}</dd>
          <dt>Assignees</dt><dd><AssigneeNames people={card.assignees} /></dd>
          <dt>Created</dt><dd>{formatWorkOsFullDate(card.createdDate)}</dd>
          <dt>Effective due</dt><dd>{formatWorkOsFullDate(card.effectiveDueDate)}</dd>
        </dl>
      </> : details && task && record ? <>
        <div className="tq-tabs" role="group" aria-label="Task sections">
          {["Details", "Subtasks", "Evidence"].map(label => <button key={label} aria-pressed={tab === label} onClick={() => setTab(label)}>{label}
            {label !== "Details" && <span>{label === "Subtasks" ? subtasks.length : files.length}</span>}</button>)}
        </div>
        {tab === "Details" ? <>
          {task.description && <p>{task.description}</p>}
          <dl>
            <dt>Status</dt><dd>{typeof task.completed === "boolean" ? taskStatusLabel(displayTaskState(record, today)) : "Unknown"}</dd>
            <dt>Assignees</dt><dd><AssigneeNames people={task.assignees} /></dd>
            {assignedBy && <><dt>Assigned by</dt><dd>{assignedBy.display_name}</dd></>}
            <dt>Priority</dt><dd>{task.priority ? statusLabel(task.priority) : "—"}</dd>
            <dt>Created</dt><dd>{formatWorkOsFullDate(taskCreatedDate(task))}</dd>
            <dt>Due</dt><dd>{task.due_date ? formatWorkOsFullDate(task.due_date) : "No due date"}
              {!task.due_date && effective && <small>Overdue checks use {formatWorkOsFullDate(effective)}, one day after creation.</small>}</dd>
            <dt>Updated</dt><dd>{formatWorkOsFullDate(task.updated_at?.slice(0,10))}</dd>
          </dl>
          {caps && <>
            <h3>Task actions</h3>
            <small>Preview only. Changes won’t be saved.</small>
            {caps.statusLocked && !task.completed && <small>Update the due date before changing status.</small>}
            <div className="tq-buttons">
              {caps.canEdit && <Button onClick={() => setMode("Edit task")}>Edit task</Button>}
              {caps.canAssign && <Button onClick={() => setMode("Assign")}>Assign</Button>}
              {taskStatusOptions(record, today).filter(o => !o.disabled).map(o => <Button key={o.value} onClick={() => setMode(o.value === "pending" ? "Pending" : "In progress")}>Set {o.label.toLowerCase()}</Button>)}
              {caps.canComplete && <Button onClick={() => setMode("Mark complete")}>Mark complete</Button>}
              {caps.canReopen && <Button onClick={() => setMode("Reopen task")}>Reopen task</Button>}
            </div>
            {(caps.canArchive || caps.canDelete) && <details><summary>More actions</summary><div className="tq-buttons">
              {caps.canArchive && <Button onClick={() => setMode("Archive task")}>Archive task</Button>}
              {caps.canDelete && <Button kind="danger" onClick={() => setMode("Delete permanently")}>Delete permanently</Button>}
            </div></details>}
          </>}
        </> : tab === "Subtasks" ? <>
          <p>{subtasks.length ? subtasks.filter(item => item.completed).length + " of " + subtasks.length + " complete" : "No subtasks for this task."}</p>
          {subtasks.map(item => <div className="tq-sub" key={item.id}>{item.completed ? <Check size={16} aria-label="Complete"/> : <Circle size={16} aria-label="Open"/>}{item.title}</div>)}
        </> : <>
          <TaskEvidenceList evidence={files} readOnly completed={!!task.completed} loadEvidence={loadFile} onDownload={download}/>
          {activity.length > 0 && <h3>GoHighLevel activity · 7 days</h3>}
          {activity.map(entry => <div key={entry.personId} className="tq-sub">{entry.displayName} · {entry.performed} actions
            <Button onClick={() => openEvidence(entry.personId)}>Open evidence</Button></div>)}
        </>}
      </> : details ? <p>Task unavailable in this preview.</p> : <>
        <small>Preview only. Nothing will be saved or sent.</small>
        {draft && !review ? <div className="tq-form">
          {mode !== "Assign" && <>
            <label>Task name<input value={name} placeholder="What needs doing?" onChange={e => setName(e.target.value)} /></label>
            <label>Description<textarea rows={4} value={description} onChange={e => setDescription(e.target.value)}/></label>
            <div className="tq-pair">
              <label>Due date<PaperDatePicker showIcon value={due} label="Due date" placeholder="No due date" clearable clearLabel="No due date" triggerClassName="dk-date" onChange={setDue}/></label>
              <label>Priority<select value={priority} onChange={e => setPriority(e.target.value)}><option value="">No priority</option>
                {["low","medium","high"].map(p => <option value={p} key={p}>{statusLabel(p)}</option>)}</select></label>
            </div>
          </>}
          {mode === "Assign" ? <fieldset><legend>Assignees</legend>{roster.map(p => <label key={p.id}>
            <input type="checkbox" checked={ids.includes(p.id)} disabled={p.active === false} onChange={e => setIds(e.target.checked ? [...ids, p.id] : ids.filter(id => id !== p.id))}/>
            {p.display_name}{p.active === false && " · Inactive"}</label>)}</fieldset>
            : ids.length > 1 ? <p>{people} · Use Assign to change multiple assignees.</p> :
            <label>Assignee<select value={ids[0] ?? ""} onChange={e => setIds(e.target.value ? [e.target.value] : [])}>
              <option value="">Unassigned</option>{roster.filter(p => p.active !== false || ids.includes(p.id)).map(p => <option key={p.id} disabled={p.active === false} value={p.id}>{p.display_name}</option>)}
            </select></label>}
        </div> : draft ? <><h3>{name}</h3>{mode !== "Assign" && <p>{description}</p>}
          <dl><dt>Assignees</dt><dd>{people}</dd>{mode !== "Assign" && <>
            <dt>Priority</dt><dd>{priority ? statusLabel(priority) : "—"}</dd><dt>Due</dt><dd>{due ? formatWorkOsFullDate(due) : "No due date"}</dd></>}</dl></>
          : <p>{mode === "Archive task" ? "Archiving removes this task from the active list. It can be restored." :
            mode === "Delete permanently" ? "Permanent deletion cannot be undone. This preview stops before confirmation." :
            "Proposed change · " + mode}</p>}
      </>}
    </div>
  </Drawer>;
}
