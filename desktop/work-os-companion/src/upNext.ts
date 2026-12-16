import type { TaskRow } from "./taskWorkspace";

export const evidenceLabels = {
  due: "Due today.", overdue: "Past its due date.", progress: "Already in progress.",
  priority: "Marked high priority.", urgent: "Marked urgent priority.",
  plan: "In today’s plan.",
};
export type Choice = { taskId: string; evidence: keyof typeof evidenceLabels };
export function stillRelevant(task: TaskRow, choice: Choice, date: string, planned: readonly string[]) {
  if (task.blocked || task.blocked_reason || task.dayDisposition === "deferred" || task.workflow_status === "waiting") return false;
  const due = String(task.due_date ?? "").slice(0, 10);
  switch (choice.evidence) {
    case "due": return due === date;
    case "overdue": return !!due && due < date;
    case "progress": return task.workflow_status === "in_progress";
    case "priority": return task.priority === "high";
    case "urgent": return task.priority === "urgent";
    case "plan": return planned.includes(task.id) || planned.includes(task.provider_task_id);
    default: return false;
  }
}
export type Selection = {
  date: string;
  pin?: string;
  excluded: string[];
  revision?: string;
  choice?: Choice | null;
};

export function readSelection(raw: string | null, date: string): Selection {
  const result: Selection = { date, excluded: [] };
  try {
    const value = JSON.parse(raw || "{}");
    if (typeof value.pin === "string") result.pin = value.pin;
    if (value.date === date && Array.isArray(value.excluded)) {
      result.excluded = value.excluded.filter((id: unknown) => typeof id === "string").slice(-100);
      if (typeof value.revision === "string") result.revision = value.revision;
      if (value.choice === null || (typeof value.choice?.taskId === "string" && Object.hasOwn(evidenceLabels, value.choice.evidence))) {
        result.choice = value.choice;
      }
    }
  } catch { /* Ignore damaged local preferences. */ }
  return result;
}

export function canPinTask(task: TaskRow, personId: string) {
  return Boolean(personId && typeof task.id === "string" && task.id && !task.completed && !task.pending_status
    && !task.parent_task_id && !task.parent_provider_task_id && !["archived", "deleted", "completed"].includes(task.status)
    && Array.isArray(task.assignee_person_ids) && task.assignee_person_ids.includes(personId));
}
