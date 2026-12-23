import { QueueStudies, requestedEdition } from "./QueueStudies";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Search, X } from "lucide-react";
import { EllipsisMenu } from "../taskSurfaces";
import { displayTaskState, hasTaskMenu, taskStatusLabel } from "../taskActions";
import { TaskListSkeleton } from "../LoadingUi";
import { formatWorkOsFullDate } from "../dateFormat";
import { OverflowPanText } from "../OverflowPan";
import { AdminButton, Empty } from "./ui";
import { adminKeys, normalizePeople, normalizeProjects, todayIso, type AdminTaskRow } from "./data";
import { previewTaskKey } from "./adminFixtures";
import { AdminTaskMenuItems, adminTaskStatusRecord, nextTaskSort, TASK_SORT_COLUMNS, TaskTableHead, taskCreatedDate, type TaskSortState } from "./TasksPage";
import { TaskAttachmentIndicator } from "./TaskAttachmentIndicator";
import { previewRows, queueRows, views, type TaskView } from "./taskPreviewModel";
import { TaskPanel, type Panel } from "./TaskPanel";
import RecapLedger from "./RecapLedger";
import { useTaskRecordView } from "./TaskRecordView";
import "./task-preview.css";

type Props = {
  state: string | null; initialId: string | null; initialView: string | null;
  initialPerson?: string; initialRecapId?: string | null; retry: () => void; openEvidence: (person: string) => void;
};

export function TaskPreview({ state, initialId, initialView, initialPerson, initialRecapId = null, retry, openEvidence }: Props) {
  const client = useQueryClient();
  const recordView = useTaskRecordView("tasks");
  const today = todayIso();
  const roster = normalizePeople(client.getQueryData(adminKeys.people())).people;
  const projects = normalizeProjects(client.getQueryData(adminKeys.projects())).projects;
  const page = client.getQueryData<{pages: { tasks: AdminTaskRow[] }[]}>(previewTaskKey(today));
  const tasks = previewRows(page?.pages[0]?.tasks ?? [], roster, today, state);
  const [view, setView] = useState<TaskView>(views.find(v => v.toLowerCase() === initialView) ?? (state === "sparse" ? "All" : "Open"));
  const [person, setPerson] = useState(initialPerson ?? "");
  const [project, setProject] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<TaskSortState | null>(null);
  const [limit, setLimit] = useState(100);
  const [menu, setMenu] = useState<string>();
  const pointer = useRef(false);
  const [panel, setPanel] = useState<(Panel & { pointer?: boolean }) | null>(initialId ? { mode: initialId === "new" ? "Add task" : "Details", id: initialId } : null);
  useEffect(() => {
    if (recordView.view === "recaps") setPanel(null);
  }, [recordView.view]);
  const { groups, rows, more, recorded } = queueRows(tasks, today, { view, person, project, search, limit, sort });
  const defaults = groups.Overdue.length - recorded;
  const filtering = !!(search || person || project);
  function clear() {
    setSearch(""); setPerson(""); setProject(""); setLimit(100);
  }
  const edition = requestedEdition();
  if (edition) return <QueueStudies edition={edition} state={state} retry={retry} tasks={tasks} today={today} roster={roster}
    recaps={recordView.view === "recaps"} initialPerson={initialPerson} initialView={view} initialRecapId={initialRecapId}
    show={(id, pointer) => setPanel({id, mode:id?"Details":"Add task",pointer})}>
    {panel && <TaskPanel pointer={!!panel.pointer} panel={panel} task={tasks.find(t => t.id === panel.id)} today={today} roster={roster}
      close={() => setPanel(null)} openEvidence={openEvidence}/>}
  </QueueStudies>;
  if (recordView.view === "recaps") return <div className="tq tq-recaps"><RecapLedger initialRecapId={initialRecapId} initialPersonId={initialPerson} /></div>;
  if (state === "loading") return <TaskListSkeleton />;
  if (state === "error") return <div className="tq-notice" role="alert">Tasks couldn’t load. <AdminButton onClick={retry}>Retry</AdminButton></div>;
  return <div className="tq" onPointerDownCapture={() => { pointer.current = true; }} onKeyDownCapture={() => { pointer.current = false; }}>
    <div className="tq-header">
      <div>
        <strong>{recorded} overdue</strong> with a recorded due date
        {defaults > 0 && <small>{defaults} more by default · one day after creation</small>}
      </div>
      <AdminButton icon={Plus} variant="primary" onClick={() => setPanel({ mode: "Add task", pointer: pointer.current })}>Add task</AdminButton>
    </div>
    <div className="tq-sheet">
      <div className="tq-toolbar">
        <div role="group" aria-label="Task views" className="tq-tabs">
          {views.map(name => <button key={name} aria-pressed={view === name} onClick={() => { setView(name); setLimit(100); }}>
            {name} <span>{groups[name].length}</span>
          </button>)}
        </div>
        <label className="tq-search"><Search aria-hidden size={15} />
          <input type="search" aria-label="Search loaded tasks" value={search} placeholder="Search tasks" onChange={e => setSearch(e.target.value)} />
        </label>
        <select aria-label="Filter by person" value={person} onChange={e => { setPerson(e.target.value); setLimit(100); }}>
          <option value="">All people</option>
          {roster.map(p => <option key={p.id} value={p.id}>{p.display_name}</option>)}
        </select>
        <select aria-label="Filter by project" value={project} onChange={e => { setProject(e.target.value); setLimit(100); }}>
          <option value="">All projects</option>
          {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select className="tq-sort" aria-label="Sort tasks" value={sort ? sort.key + sort.direction : ""}
          onChange={e => {
            const column = TASK_SORT_COLUMNS.find(c => e.target.value === c.key + "asc" || e.target.value === c.key + "desc");
            setSort(column ? { key: column.key, direction: e.target.value.endsWith("asc") ? "asc" : "desc" } : null);
          }}>
          <option value="">Newest first</option>
          {TASK_SORT_COLUMNS.map(c => <optgroup key={c.key} label={c.label}>
            {(["asc","desc"] as const).map(d => <option key={d} value={c.key + d}>{c.label} · {c.directions[d]}</option>)}
          </optgroup>)}
        </select>
      </div>
      {(filtering || more) && <div className="tq-results"><span role="status">{rows.length} shown of {groups[view].length}{more && " · Search and sort apply to loaded tasks"}</span>
        {filtering && <button onClick={clear}><X size={14}/> Clear filters</button>}</div>}
      {rows.length ? <table aria-label="Organization tasks">
        <TaskTableHead sort={sort} onSort={key => setSort(nextTaskSort(sort, key))}/>
        <tbody>{rows.map(task => {
          const id = String(task.id);
          const title = task.title ?? task.name ?? "Untitled task";
          const record = adminTaskStatusRecord(task, today);
          const status = typeof task.completed === "boolean" ? displayTaskState(record, today) : null;
          const show = (mode: Panel["mode"]) => setPanel({ mode, id, pointer: pointer.current });
          const created = taskCreatedDate(task);
          return <tr key={id} onClick={event => {
            event.currentTarget.querySelector<HTMLButtonElement>(".tq-title")?.focus({ preventScroll: true });
            show("Details");
          }}>
            <td className="tq-name">
              <button className="tq-title" aria-label={"Open task " + title}><OverflowPanText pan={false}>{title}</OverflowPanText></button>
              {task.description && <small><OverflowPanText pan={false}>{task.description}</OverflowPanText></small>}
              <small>{[task.project?.name ?? "No project", task.priority && task.priority + " priority", ...task.labels ?? []].filter(Boolean).join(" · ")}</small>
            </td>
            <td className="tq-who">{task.assignees?.map(a => a.displayName).join(", ") || "Unassigned"}</td>
            <td className="tq-created"><span>Created </span>{formatWorkOsFullDate(created)}</td>
            <td className="tq-due">{task.due_date ? <><span>Due </span>{formatWorkOsFullDate(task.due_date)}</> : created ? "No due date" : "—"}</td>
            <td className="tq-state"><div><span data-state={status}>{status ? taskStatusLabel(status) : "Unknown"}</span>
              <TaskAttachmentIndicator attachments={task.completion_evidence ?? []}/></div></td>
            <td className="tq-actions" onClick={event => event.stopPropagation()}>
              {hasTaskMenu(record, today) && <EllipsisMenu open={menu === id} label={"Actions for " + title}
                onToggle={() => setMenu(menu === id ? undefined : id)} onClose={() => setMenu(undefined)}>
                <AdminTaskMenuItems task={record} today={today} busy={false} onClose={() => setMenu(undefined)}
                  onStatus={s => show(s === "pending" ? "Pending" : "In progress")} onComplete={done => show(done ? "Mark complete" : "Reopen task")}
                  onEdit={() => show("Edit task")} onAssign={() => show("Assign")} onArchive={() => show("Archive task")} onDelete={() => show("Delete permanently")}/>
              </EllipsisMenu>}
            </td>
          </tr>;
        })}</tbody>
      </table> : <Empty title={filtering ? "No matching tasks" : "No tasks here"} body={filtering ? "Try another search or clear the filters." : "Choose another view or draft a task."}/>}
      {more && <div className="tq-more"><AdminButton onClick={() => setLimit(limit + 100)}>Show more</AdminButton></div>}
    </div>
    {panel && <TaskPanel pointer={!!panel.pointer} panel={panel} task={tasks.find(t => t.id === panel.id)} today={today} roster={roster}
      close={() => setPanel(null)} openEvidence={openEvidence}/>}
  </div>;
}
