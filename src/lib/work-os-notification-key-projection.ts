import { overdueDigestNotificationKey, overdueNotificationKey } from "@wrazy/work-os-shared/engagement";

export interface OverdueKeyTask {
  id: string;
  due_date?: string | null;
  completed?: boolean;
}

/** Project the bounded bell keys from the overdue-first task page. The count
 * is the server's exact total, not the number of keys the bounded list holds. */
export function projectOverdueNotificationKeys(input: {
  tasks: readonly OverdueKeyTask[];
  overdueCount: number;
  sortDate: string;
  limit: number;
}): { overdue: string[]; overdueCount: number; overdueDigestKey: string | null; truncated: boolean } {
  const limit = Math.max(1, Math.trunc(input.limit));
  const overdue: string[] = [];
  let dropped = false;
  for (const task of input.tasks) {
    if (task.completed === true) continue;
    const dueDate = String(task.due_date ?? "").slice(0, 10);
    if (!dueDate || dueDate >= input.sortDate) continue;
    if (overdue.length >= limit) {
      dropped = true;
      break;
    }
    overdue.push(overdueNotificationKey(String(task.id), dueDate));
  }
  const overdueCount = Math.max(0, Math.trunc(input.overdueCount));
  return {
    overdue,
    overdueCount,
    overdueDigestKey: overdueCount > 0 ? overdueDigestNotificationKey(input.sortDate) : null,
    truncated: dropped || overdueCount > limit,
  };
}
