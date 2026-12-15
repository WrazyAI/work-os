import { getPool } from "@/lib/db/pool";
import { projectOverdueNotificationKeys, type OverdueKeyTask } from "@/lib/work-os-notification-key-projection";
import { validateWorkOsDate } from "@/lib/work-os-schedule-validation";
import { listPersonTaskPage } from "@/lib/work-os-tasks";
import { workOsOrganizationOwnerId, type WorkOsAccess } from "@/lib/work-os-api";
import { memoryNotificationKey } from "@/modules/work-os/engagement";

/** The bell's aggregate rows need the complete current key set, not the page
 * the panel happens to have loaded. Bound the projection so one query cannot
 * walk an unbounded backlog. */
export const NOTIFICATION_KEY_LIMIT = 500;

export interface CurrentNotificationKeys {
  memory: string[];
  overdue: string[];
  overdueCount: number;
  overdueDate: string;
  overdueDigestKey: string | null;
  truncated: boolean;
}

export async function listCurrentNotificationKeys(
  access: WorkOsAccess,
  options: { sortDate: string },
): Promise<CurrentNotificationKeys> {
  if (!access.personId) throw new Error("Work OS person mapping required");
  const personId = access.personId;
  const pool = getPool();
  const memoryRows = await pool.query<{ id: string }>(`
    select id
      from work_memory_items
     where organization_id=$1 and person_id=$2
       and kind='profile_fact' and review_status='candidate'
     order by occurred_at desc
     limit $3
  `, [access.organizationId, personId, NOTIFICATION_KEY_LIMIT]);
  const memory = memoryRows.rows.map((row) => memoryNotificationKey(String(row.id)));

  const sortDate = validateWorkOsDate(options.sortDate, "sortDate");
  const overdueTasks: OverdueKeyTask[] = [];
  let overdueCount = 0;
  let cursor: string | null = null;
  let done = false;
  while (!done) {
    const page = await listPersonTaskPage(workOsOrganizationOwnerId(access), access.organizationId, personId, {
      completed: "false",
      order: "due_desc",
      sortDate,
      cursor,
      limit: 50,
      overdueFirst: true,
    });
    overdueCount = Math.max(0, Number(page.counts.overdue) || 0);
    for (const task of page.tasks) {
      if (task.completed === true) continue;
      const dueDate = String(task.due_date ?? "").slice(0, 10);
      if (!dueDate || dueDate >= sortDate) {
        // Overdue work is ranked first; the first non-overdue row ends the set.
        done = true;
        break;
      }
      overdueTasks.push({ id: String(task.id), due_date: task.due_date, completed: false });
      if (overdueTasks.length >= NOTIFICATION_KEY_LIMIT) {
        done = true;
        break;
      }
    }
    cursor = done ? null : page.nextCursor;
    if (!cursor) done = true;
  }

  return {
    memory,
    overdueDate: sortDate,
    ...projectOverdueNotificationKeys({
      tasks: overdueTasks,
      overdueCount,
      sortDate,
      limit: NOTIFICATION_KEY_LIMIT,
    }),
  };
}
