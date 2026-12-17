import { taskCapabilities } from "@wrazy/work-os-shared/task-permissions";
import { attachAdminAssigneeNames, type AdminTaskRow, type normalizePeople } from "./data";
import { adminTaskStatusRecord, sortTaskRows, taskEffectiveDueDate, type TaskSortState } from "./TasksPage";

export const views = ["Open", "Overdue", "Completed", "All"] as const;
export type TaskView = typeof views[number];
export type Roster = ReturnType<typeof normalizePeople>["people"];

export function previewRows(source: AdminTaskRow[], roster: Roster, today: string, state: string | null) {
  if (!source.length || state === "sparse") return attachAdminAssigneeNames(source, roster);
  const day = (offset: number) => {
    const date = new Date(today);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  };
  const finished = ["Publish the onboarding checklist", "Verify webhook signatures", "Review access to the staging project"];
  const deadlines = [1, -1, -2, null, -2, 0, -3, 3, null, 4];
  const rows = [...source, ...finished.map((title, index) => ({
    ...source[index + 1], title, id: "done-" + index, completed: true, completion_evidence: [],
  }))];
  if (state === "large") {
    for (let i = 1; i <= 100; i++) {
      rows.push({ ...source[1], id: "audit-" + i, title: "Check migration batch " + i });
    }
  }
  return attachAdminAssigneeNames(rows.map((row, index) => {
    const due = deadlines[index] === undefined ? 5 : deadlines[index];
    const created = day(-([0, 2, 4, 4, 5, 2, 6, 7, 1, 2][index] ?? index));
    const task = {
      ...row, assignees: [], due_date: due === null ? null : day(due),
      provider_created_at: null, created_at: created + "T07:00:00Z",
      updated_at: (row.completed ? day(-1) : created) + "T08:00:00Z",
    };
    return { ...task, capabilities: taskCapabilities(adminTaskStatusRecord(task, today), { role: "admin", personId: "p-1" }, today) };
  }), roster);
}

export function queueRows(tasks: AdminTaskRow[], today: string, options: {
  view: TaskView; person: string; project: string; search: string; limit: number; sort: TaskSortState | null;
}) {
  const scope = tasks.filter(task => (!options.person || task.assignee_person_ids?.includes(options.person))
    && (!options.project || task.project?.id === options.project));
  const open = scope.filter(task => task.completed === false);
  const overdue = open.filter(task => {
    const due = taskEffectiveDueDate(task);
    return due && due < today;
  });
  const groups = { Open: open, Overdue: overdue, Completed: scope.filter(task => task.completed), All: scope };
  const group = sortTaskRows(groups[options.view], null, today);
  const needle = options.search.trim().toLowerCase();
  const loaded = group.slice(0, options.limit).filter(task => !needle || [
    task.title, task.name, task.description, task.project?.name, ...task.labels ?? [],
    ...task.assignees?.map(person => person.displayName) ?? [],
  ].some(text => text?.toLowerCase().includes(needle)));
  return {
    groups, recorded: overdue.filter(task => task.due_date).length,
    rows: sortTaskRows(loaded, options.sort, today), more: group.length > options.limit,
  };
}
