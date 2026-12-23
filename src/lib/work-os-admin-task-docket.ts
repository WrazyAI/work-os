import { getPool } from "@/lib/db/pool";
import { WorkOsConflictError, WorkOsValidationError, type WorkOsAccess } from "@/lib/work-os-api";
import { adminTaskScopeSql } from "@/lib/work-os-admin-task-pagination";
import { isCalendarDate } from "@/lib/work-os-task-permissions";

/** The administration record's scoped reads: which tasks a view, a due-date
 * range or a text search selects, and how many fall on each calendar day. All
 * of them, and the summary counts, read one membership rule
 * (`adminTaskScopeSql`), so a count can never describe different tasks from
 * the rows beneath it. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_QUERY_LENGTH = 200;
/** A calendar asks for a week at a time. Six weeks covers a month grid and
 * keeps a malformed range from grouping the organization's whole history. */
export const ADMIN_TASK_CALENDAR_MAX_DAYS = 42;

export type AdminTaskScope = {
  ownerId: string;
  personId: string | null;
  projectId?: string | null;
  query?: string | null;
};

function optionalUuid(value: string | null | undefined, field: string): string | null {
  const text = value?.trim();
  if (!text) return null;
  if (!UUID.test(text)) throw new WorkOsValidationError(`${field} must be a valid id`);
  return text.toLowerCase();
}

function requiredDate(value: string | null | undefined, field: string): string {
  if (!value || !isCalendarDate(value)) {
    throw new WorkOsValidationError(`${field} must be a real calendar date (YYYY-MM-DD)`);
  }
  return value;
}

/** The five bound values `adminTaskScopeSql` expects as $1–$5. The search text
 * is a literal substring: LIKE wildcards in it are escaped, never interpreted. */
export function adminTaskScopeValues(access: WorkOsAccess, scope: AdminTaskScope): Array<string | null> {
  if (access.role !== "admin") throw new WorkOsConflictError("Administration access is required.");
  const query = scope.query?.trim() ?? "";
  if (query.length > MAX_QUERY_LENGTH) {
    throw new WorkOsValidationError(`q must be at most ${MAX_QUERY_LENGTH} characters`);
  }
  return [
    access.organizationId,
    scope.ownerId,
    optionalUuid(scope.personId, "personId"),
    optionalUuid(scope.projectId, "projectId"),
    query ? `%${query.replace(/[\\%_]/g, "\\$&")}%` : null,
  ];
}

export type AdminTaskDocketPage = {
  completed: "true" | "false" | null;
  /** Effective-due predicate for the stated day; completed work never matches. */
  overdueOn: string | null;
  dueFrom: string | null;
  dueTo: string | null;
  offset: number;
  limit: number;
};

/** Reads the docket's own request parameters. Null means the request uses none
 * of them, and the caller keeps its established read. */
export function parseAdminTaskDocketParams(params: URLSearchParams, today: string): Pick<AdminTaskDocketPage, "overdueOn" | "dueFrom" | "dueTo"> | null {
  const overdue = params.get("overdue") === "true";
  const dueFrom = params.get("dueFrom") || null;
  const dueTo = params.get("dueTo") || null;
  if (!overdue && !dueFrom && !dueTo && !params.get("q")?.trim()) return null;
  if (dueFrom) requiredDate(dueFrom, "dueFrom");
  if (dueTo) requiredDate(dueTo, "dueTo");
  if (dueFrom && dueTo && dueFrom > dueTo) throw new WorkOsValidationError("dueFrom must not be after dueTo");
  return { overdueOn: overdue ? today : null, dueFrom, dueTo };
}

/** One page of task ids in display order. A due range reads as a calendar, so
 * it orders by effective due date; everything else keeps the record's
 * newest-created order. The extra row decides whether another page exists. */
export async function listAdminTaskDocketIds(access: WorkOsAccess, scope: AdminTaskScope, page: AdminTaskDocketPage): Promise<{ ids: string[]; hasMore: boolean }> {
  const values = adminTaskScopeValues(access, scope);
  const byDue = page.dueFrom !== null || page.dueTo !== null;
  const { rows } = await getPool().query<{ id: string }>(`${adminTaskScopeSql}
    SELECT id FROM scoped
    WHERE ($6::boolean IS NULL OR completed = $6)
      AND ($7::date IS NULL OR (NOT completed AND effective_due < $7::date))
      AND ($8::date IS NULL OR effective_due >= $8::date)
      AND ($9::date IS NULL OR effective_due <= $9::date)
    ORDER BY ${byDue ? "effective_due ASC, " : ""}created_at DESC, id ASC
    OFFSET $10 LIMIT $11`, [
    ...values,
    page.completed === null ? null : page.completed === "true",
    page.overdueOn, page.dueFrom, page.dueTo, page.offset, page.limit + 1,
  ]);
  return { ids: rows.slice(0, page.limit).map((row) => String(row.id)), hasMore: rows.length > page.limit };
}

export type AdminTaskCalendarDay = { date: string; open: number; overdue: number; completed: number };

/** Exact task counts for each effective due day in a bounded range. Days with
 * no tasks are omitted. `overdue` is a subset of `open`. */
export async function readAdminTaskCalendar(access: WorkOsAccess, scope: AdminTaskScope & {
  from: string | null; to: string | null; today: string;
}): Promise<{ from: string; to: string; days: AdminTaskCalendarDay[] }> {
  const values = adminTaskScopeValues(access, scope);
  const from = requiredDate(scope.from, "from");
  const to = requiredDate(scope.to, "to");
  const span = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
  if (span < 1) throw new WorkOsValidationError("from must not be after to");
  if (span > ADMIN_TASK_CALENDAR_MAX_DAYS) {
    throw new WorkOsValidationError(`The calendar range must be at most ${ADMIN_TASK_CALENDAR_MAX_DAYS} days`);
  }
  const { rows } = await getPool().query<{ date: string; open: number | string; overdue: number | string; completed: number | string }>(`${adminTaskScopeSql}
    SELECT to_char(effective_due, 'YYYY-MM-DD') AS date,
      count(*) FILTER (WHERE NOT completed)::int AS open,
      count(*) FILTER (WHERE NOT completed AND effective_due < $8::date)::int AS overdue,
      count(*) FILTER (WHERE completed)::int AS completed
    FROM scoped
    WHERE effective_due BETWEEN $6::date AND $7::date
    GROUP BY effective_due
    ORDER BY effective_due`, [...values, from, to, requiredDate(scope.today, "date")]);
  return {
    from,
    to,
    days: rows.map((row) => ({
      date: row.date,
      open: Number(row.open),
      overdue: Number(row.overdue),
      completed: Number(row.completed),
    })),
  };
}
