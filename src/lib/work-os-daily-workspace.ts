import { type WorkOsAccess } from "@/lib/work-os-api";
import { addDaysIso as addDays } from "@/lib/work-os-dates";
import { createAdminClient } from "@/lib/supabase/admin";
import { dateOnly } from "@/lib/work-os-internal";
import { isTaskAssignedToPerson, type TaskListOrder } from "@/lib/work-os";
import { employeeWorkspaceTasksForDay, loadEmployeeWorkspaceEvents, loadEmployeeWorkspaceTasks } from "@/lib/work-os-employee-task-selection";
import { compareWorkspaceTaskCursor, compareWorkspaceTasks, createWorkspaceTaskCursor, parseWorkspaceTaskCursor, taskPageScope, type WorkspaceTaskOrder } from "@/lib/work-os-task-pagination";
import { localDateForTimezone } from "@/modules/work-os/companion";
import { recordWorkMemory } from "@/lib/work-memory";

type Json = Record<string, any>;

/** The goal a surface should display: the AI-drafted summary when one exists,
 * falling back to the employee's typed intent. The raw intent stays exposed so
 * planners keep editing the original note and the AI-build fingerprint holds. */
export function dailyGoalDisplay(plan: { focus_summary?: unknown; freeform_intent?: unknown; goal_provenance?: unknown } | null | undefined) {
  const intent = typeof plan?.freeform_intent === "string" && plan.freeform_intent.trim() ? plan.freeform_intent : null;
  const draft = typeof plan?.focus_summary === "string" && plan.focus_summary.trim() ? plan.focus_summary : null;
  return {
    text: draft ?? intent,
    intent,
    provenance: typeof plan?.goal_provenance === "string" ? plan.goal_provenance : intent ? "employee" : null,
  };
}

export type TaskDayAttributionReason =
  | "due_date"
  | "surfaced"
  | "completed"
  | "creation_observed"
  | "carried"
  | "subtask_activity";

export interface DailyWorkspaceTaskRow extends Json {
  id: string;
  provider_task_id: string;
  title: string;
  completed: boolean;
  dayDisposition: "active" | "deferred";
  dayAttribution: {
    date: string;
    reason: TaskDayAttributionReason;
    eventId: string | null;
    exactAt: string | null;
    childTaskIds?: string[];
  };
  subtaskProgress: { completed: number; total: number; percentage: number };
  subtasks: Json[];
}

export interface DailyWorkspaceRecord {
  date: string;
  currentDate: string;
  readOnly: boolean;
  goal: { text: string | null; intent: string | null; provenance: string | null; suggestionTaskIds: string[]; revision: number | null };
  tasks: DailyWorkspaceTaskRow[];
  completed: number;
  total: number;
  overdueCount: number;
  commitmentCompleted: number;
  commitmentTotal: number;
  carryOverGroups: Array<{ key: string; label: string; tasks: Json[]; count?: number; hasMore?: boolean }>;
  sessionQuality: { status: "none" | "valid" | "needs_correction" | "corrected"; message: string | null; sessionId: string | null; clockedInAt: string | null };
  cursor: { next: string | null };
  totalCount: number;
  counts: { total: number; open: number; completed: number };
  taskIds?: string[];
}

/** Resolve the local-day timezone for one task day event. A person's own
 * onboarding timezone wins; unattributed tasks use UTC. */
async function taskEventTimezone(organizationId: string, personId: string | null): Promise<string> {
  if (!personId) return "UTC";
  const onboarding = await db().from("work_employee_onboarding").select("timezone")
    .eq("organization_id", organizationId).eq("person_id", personId).maybeSingle();
  if (onboarding.error) throw new Error(`load task event timezone: ${onboarding.error.message}`);
  return typeof onboarding.data?.timezone === "string" && onboarding.data.timezone ? onboarding.data.timezone : "UTC";
}

export async function recordTaskDayEvent(
  access: WorkOsAccess,
  taskValue: Json,
  eventType: "surfaced" | "deferred" | "carried" | "completed" | "reopened" | "creation_observed",
  options: {
    idempotencyKey: string;
    exactAt?: string | null;
    localDate?: string;
    provenance?: "nifty_exact" | "provider_observed" | "employee_explicit" | "admin_explicit" | "agent";
    metadata?: Json;
    /** The person whose local day owns the event. Defaults to the caller; an
     * administrator completing a task attributes its day to an assignee. */
    personId?: string | null;
  },
) {
  const eventPersonId = options.personId !== undefined ? options.personId : access.personId;
  const providerTaskId = String(taskValue.provider_task_id ?? taskValue.id ?? "");
  let task = taskValue;
  if (!taskValue.organization_id || !taskValue.provider_task_id) {
    const result = await db().from("work_tasks").select("*").eq("organization_id", access.organizationId)
      .or(`id.eq.${providerTaskId},provider_task_id.eq.${providerTaskId}`).maybeSingle();
    if (result.error) throw new Error(`load task event target: ${result.error.message}`);
    if (!result.data) throw new Error("Task event target was not found");
    task = result.data;
  }
  const exactAt = options.exactAt ?? null;
  const localDate = options.localDate
    ?? localDateForTimezone(exactAt ? new Date(exactAt) : new Date(), await taskEventTimezone(access.organizationId, eventPersonId));
  const observedAt = exactAt ?? new Date().toISOString();
  const { error } = await db().from("work_task_day_events").upsert({
    organization_id: access.organizationId,
    person_id: eventPersonId,
    task_id: task.id,
    provider: task.provider ?? "local",
    provider_task_id: task.provider_task_id,
    local_date: localDate,
    event_type: eventType,
    provenance: options.provenance ?? "employee_explicit",
    exact_at: exactAt,
    observed_at: observedAt,
    task_snapshot: { title: task.title, completed: task.completed, status: task.status, dueDate: task.due_date },
    metadata: options.metadata ?? {},
    idempotency_key: options.idempotencyKey,
  }, { onConflict: "organization_id,idempotency_key", ignoreDuplicates: true });
  if (error) throw new Error(`record task day event: ${error.message}`);
  if (options.provenance === "employee_explicit" && eventPersonId) {
    await recordWorkMemory(
      { organizationId: access.organizationId, personId: eventPersonId },
      {
        kind: "task_event",
        sourceTable: "work_task_day_events",
        sourceId: options.idempotencyKey,
        content: `${eventType}: ${String(task.title ?? "task")}`,
        summary: `${eventType} — ${String(task.title ?? "task")}`.slice(0, 160),
        metadata: { eventType, taskId: String(task.id), providerTaskId: String(task.provider_task_id ?? "") },
        localDate,
        occurredAt: observedAt,
      },
    );
  }
}

const db = () => createAdminClient();
const dateOf = (value: unknown) => dateOnly(value);

export function daySortRow(task: Json, order: WorkspaceTaskOrder): Json {
  if (order !== "due_asc" && order !== "due_desc" && order !== "status_asc" && order !== "status_desc") return task;
  return { ...task, provider_updated_at: task.provider_created_at ?? task.created_at ?? task.provider_updated_at };
}

function cursorValue(row: DailyWorkspaceTaskRow) {
  const createdAt = Date.parse(String(row.provider_created_at ?? row.created_at ?? ""));
  return `${String(Number.isFinite(createdAt) ? createdAt : 0).padStart(16, "0")}|${row.id}`;
}

export function encodeWorkspaceCursor(value: string) {
  return Buffer.from(value, "utf8").toString("base64url");
}

export function decodeWorkspaceCursor(value: string | null | undefined) {
  if (!value) return null;
  try { return Buffer.from(value, "base64url").toString("utf8"); }
  catch { return null; }
}

export function resolveTaskDayAttribution(task: Json, events: Json[], date: string) {
  const byType = (eventType: string) => events.find((event) => event.event_type === eventType);
  if (dateOf(task.due_date) === date) return { reason: "due_date" as const, event: null };
  const surfaced = byType("surfaced");
  if (surfaced) return { reason: "surfaced" as const, event: surfaced };
  const completed = byType("completed");
  if (completed) return { reason: "completed" as const, event: completed };
  const creation = byType("creation_observed");
  if (creation || dateOf(task.provider_created_at) === date) return { reason: "creation_observed" as const, event: creation ?? null };
  const carried = byType("carried");
  if (carried) return { reason: "carried" as const, event: carried };
  return null;
}

/** The per-task date a range filter uses, mirroring the SQL attributed-date
 * rule: a completed task belongs to its completion day when that is at or
 * before the current day, otherwise to its due date; then due, provider
 * creation, and local creation. Null means the row has no comparable date. */
export function taskRangeAttributionDate(task: Json, currentDate: string) {
  const completedAt = dateOf(task.completed_at);
  const due = dateOf(task.due_date);
  if (task.completed === true && completedAt && completedAt <= currentDate) {
    return due && completedAt > due ? completedAt : due ?? completedAt;
  }
  if (due && due <= currentDate) return due;
  if (task.dayAttribution?.reason === "creation_observed" && dateOf(task.dayAttribution.date)) return dateOf(task.dayAttribution.date);
  const providerCreated = dateOf(task.provider_created_at);
  if (providerCreated && providerCreated <= currentDate) return providerCreated;
  const created = dateOf(task.created_at);
  if (created && created <= currentDate) return created;
  return null;
}

export async function employeeContext(access: WorkOsAccess, at = new Date()) {
  if (!access.personId) throw new Error("Work OS employee profile is required for the daily workspace");
  const [employee, onboarding] = await Promise.all([
    db().from("work_people").select("nifty_member_id")
      .eq("organization_id", access.organizationId).eq("id", access.personId).single(),
    db().from("work_employee_onboarding").select("timezone")
      .eq("organization_id", access.organizationId).eq("person_id", access.personId as string).maybeSingle(),
  ]);
  if (employee.error) throw new Error(`load daily workspace employee: ${employee.error.message}`);
  if (onboarding.error) throw new Error(`load daily workspace timezone: ${onboarding.error.message}`);
  const timezone = typeof onboarding.data?.timezone === "string" && onboarding.data.timezone ? onboarding.data.timezone : "UTC";
  return { niftyMemberId: employee.data.nifty_member_id as string | null, timezone, currentDate: localDateForTimezone(at, timezone) };
}

const OPEN_WORK_SESSION_STATES = new Set(["clocked_in", "active", "paused", "eod_due"]);

/** The session that represents one workspace day when several work intervals
 * share the date. An unresolved correction outranks a later interval, then the
 * live interval, then the most recently started interval. */
export function selectWorkspaceSession(sessions: Json[]): Json | null {
  if (!sessions.length) return null;
  const correction = sessions.find((session) => session.correction_status === "needs_correction");
  if (correction) return correction;
  const open = sessions.find((session) => OPEN_WORK_SESSION_STATES.has(String(session.state)));
  if (open) return open;
  const startedAt = (session: Json) => {
    const parsed = Date.parse(String(session.clocked_in_at ?? session.created_at ?? ""));
    return Number.isFinite(parsed) ? parsed : null;
  };
  return [...sessions].sort((left, right) => {
    const leftAt = startedAt(left);
    const rightAt = startedAt(right);
    if (leftAt !== null && rightAt !== null) return rightAt - leftAt;
    if (leftAt !== null) return -1;
    if (rightAt !== null) return 1;
    return 0;
  })[0] ?? null;
}

/**
 * Pure per-day projection shared by `resolveDailyWorkspace` (single day) and
 * personal insights (many days). Both callers preload the same queries; this
 * function owns the attribution semantics so the two paths cannot drift.
 */
export function projectWorkspaceDay(input: {
  date: string;
  currentDate: string;
  allTasks: Json[];
  attributable: Json[];
  events: Json[];
  plan: Json | null;
  session: Json | null;
}): {
  goal: DailyWorkspaceRecord["goal"];
  tasks: DailyWorkspaceTaskRow[];
  completed: number;
  total: number;
  overdueCount: number;
  commitmentCompleted: number;
  commitmentTotal: number;
  carryOverGroups: DailyWorkspaceRecord["carryOverGroups"];
  sessionQuality: DailyWorkspaceRecord["sessionQuality"];
} {
  const { date, currentDate, allTasks, attributable, events, plan, session } = input;
  const eventsByTask = new Map<string, Json[]>();
  for (const event of events) {
    const list = eventsByTask.get(String(event.task_id)) ?? [];
    list.push(event);
    eventsByTask.set(String(event.task_id), list);
  }

  const childrenByParent = new Map<string, Json[]>();
  const planItemsByTaskId = new Map<string, Json>();
  for (const item of Array.isArray(plan?.items) ? plan.items as Json[] : []) {
    if (item.task_id && item.disposition !== "removed") planItemsByTaskId.set(String(item.task_id), item);
  }
  const taskIdByProviderId = new Map<string, string>();
  for (const task of allTasks) {
    const providerId = task.provider_task_id;
    if (providerId !== null && providerId !== undefined && !taskIdByProviderId.has(String(providerId))) {
      taskIdByProviderId.set(String(providerId), String(task.id));
    }
  }
  const parents = attributable.filter((task) => !task.parent_task_id && !task.parent_provider_task_id);
  for (const child of attributable.filter((task) => task.parent_task_id || task.parent_provider_task_id)) {
    const key = String(child.parent_task_id ?? taskIdByProviderId.get(String(child.parent_provider_task_id ?? "")) ?? "");
    if (!key) continue;
    const list = childrenByParent.get(key) ?? [];
    list.push(child);
    childrenByParent.set(key, list);
  }

  const resolved: DailyWorkspaceTaskRow[] = [];
  for (const parent of parents) {
    const children = childrenByParent.get(String(parent.id)) ?? [];
    const planItem = planItemsByTaskId.get(String(parent.id)) ?? planItemsByTaskId.get(String(parent.provider_task_id));
    let attribution: { reason: TaskDayAttributionReason; event: Json | null } | null = resolveTaskDayAttribution(parent, eventsByTask.get(String(parent.id)) ?? [], date);
    let childTaskIds: string[] = [];
    if (!attribution) {
      const matchedChildren = children.filter((child) => resolveTaskDayAttribution(child, eventsByTask.get(String(child.id)) ?? [], date));
      if (matchedChildren.length) {
        attribution = { reason: "subtask_activity", event: null };
        childTaskIds = matchedChildren.map((child) => String(child.id));
      }
    }
    // A saved daily plan is an explicit record that the task belonged to this
    // workday, including days before task-event capture was introduced.
    if (!attribution && planItem) attribution = { reason: "surfaced", event: null };
    if (!attribution) continue;
    const completedChildren = children.filter((child) => child.completed === true).length;
    const event = attribution.event;
    const dispositionEvent = (eventsByTask.get(String(parent.id)) ?? [])
      .filter((item) => item.event_type === "surfaced" || item.event_type === "deferred").at(-1);
    const historicalCompleted = planItem?.completion_state === "completed"
      ? true
      : planItem?.completion_state === "open"
        ? false
        : date === currentDate && event?.event_type === "creation_observed" ? parent.completed === true
        : typeof event?.task_snapshot?.completed === "boolean" ? event.task_snapshot.completed : parent.completed === true;
    resolved.push({
      ...parent,
      completed: historicalCompleted,
      dayDisposition: dispositionEvent?.event_type === "deferred" ? "deferred" : "active",
      dayAttribution: {
        date,
        reason: attribution.reason,
        eventId: event ? String(event.id) : null,
        exactAt: event?.exact_at ?? null,
        ...(childTaskIds.length ? { childTaskIds } : {}),
      },
      subtaskProgress: {
        completed: completedChildren,
        total: children.length,
        percentage: children.length ? Math.round((completedChildren / children.length) * 100) : parent.completed ? 100 : 0,
      },
      subtasks: children.sort((left, right) => Number(left.completed) - Number(right.completed)
        || String(left.provider_created_at ?? left.created_at).localeCompare(String(right.provider_created_at ?? right.created_at))),
    } as DailyWorkspaceTaskRow);
  }
  resolved.sort((left, right) => cursorValue(right).localeCompare(cursorValue(left)));

  const overdue = parents.filter((task) => task.completed !== true && dateOf(task.due_date) !== null && dateOf(task.due_date)! < date);
  const yesterday = addDays(date, -1);
  const carryMap = new Map<string, { label: string; tasks: Json[] }>();
  for (const task of overdue) {
    const due = dateOf(task.due_date)!;
    const key = due === yesterday ? "yesterday" : due >= addDays(date, -7) ? due : "older";
    const label = key === "yesterday" ? "Yesterday" : key === "older" ? "Older" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${key}T12:00:00Z`));
    const group = carryMap.get(key) ?? { label, tasks: [] };
    group.tasks.push({ ...task, carryReason: `Overdue since ${due}` });
    carryMap.set(key, group);
  }
  const carryOverGroups = [...carryMap.entries()]
    .sort(([left], [right]) => left === "yesterday" ? -1 : right === "yesterday" ? 1 : left === "older" ? 1 : right === "older" ? -1 : right.localeCompare(left))
    .map(([key, group]) => ({ key, ...group }));

  const committed = resolved.filter((task) => task.dayDisposition !== "deferred");
  const sessionStatus = !session ? "none" : session.correction_status === "needs_correction"
    ? "needs_correction" : session.correction_status === "corrected" ? "corrected" : "valid";
  return {
    goal: {
      ...dailyGoalDisplay(plan),
      suggestionTaskIds: Array.isArray(plan?.suggestion_task_ids) ? plan.suggestion_task_ids : [],
      revision: typeof plan?.revision === "number" ? plan.revision : null,
    },
    tasks: resolved,
    completed: resolved.filter((task) => task.completed === true).length,
    total: resolved.length,
    overdueCount: overdue.length,
    commitmentCompleted: committed.filter((task) => task.completed === true).length,
    commitmentTotal: committed.length,
    carryOverGroups,
    sessionQuality: {
      status: sessionStatus,
      message: sessionStatus === "needs_correction" ? String(session?.correction_reason ?? "Session needs correction.") : null,
      sessionId: session?.id ? String(session.id) : null,
      clockedInAt: session?.clocked_in_at ?? null,
    },
  };
}

/** The day preview is not a task-detail response. Full descriptions, raw
 * provider records and complete subtask lists remain on Tasks/detail paths. */
export function compactWorkspaceTask(task: Json): Json {
  const keys = ["id", "provider", "provider_task_id", "title", "completed", "completed_at", "status", "workflow_status", "due_date", "priority", "parent_task_id", "parent_provider_task_id", "project_id", "provider_project_id", "assigned_by_person_id", "dayDisposition", "dayAttribution", "subtaskProgress", "carryReason", "provider_created_at", "created_at"];
  const row = Object.fromEntries(keys.filter((key) => task[key] !== undefined).map((key) => [key, task[key]]));
  if (task.project) row.project = { id: task.project.id, name: task.project.name, provider_project_id: task.project.provider_project_id };
  // Keep ownership IDs intact: capability evaluation must not depend on the
  // visible assignee preview. Identity objects, unlike IDs, can be large.
  row.assignee_person_ids = task.assignee_person_ids ?? [];
  if (task.blocked || task.blocked_reason) row.blocked = true;
  if (Array.isArray(task.assignees)) row.assignees = task.assignees.slice(0, 8);
  if (Array.isArray(task.subtasks)) {
    row.subtasks = task.subtasks.slice(0, 8).map(compactWorkspaceTask);
    row.subtaskCount = task.subtasks.length;
    row.subtasksHasMore = task.subtasks.length > 8;
  }
  if (row.dayAttribution?.childTaskIds) row.dayAttribution = { ...row.dayAttribution, childTaskIds: row.dayAttribution.childTaskIds.slice(0, 8) };
  return row;
}

function compactCarryOverGroups(groups: DailyWorkspaceRecord["carryOverGroups"], limit: number) {
  let remaining = limit;
  return groups.map((group) => {
    const tasks = group.tasks.slice(0, remaining).map(compactWorkspaceTask);
    remaining -= tasks.length;
    return { key: group.key, label: group.label, count: group.tasks.length, hasMore: tasks.length < group.tasks.length, tasks };
  });
}

export async function readWorkspaceProjection(
  access: WorkOsAccess,
  requestedDate?: string | null,
  { now = new Date(), includeBlockers = false, compactProjection = false }: { now?: Date; includeBlockers?: boolean; compactProjection?: boolean } = {},
) {
  const context = await employeeContext(access, now);
  const date = requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : context.currentDate;
  const [allTasks, planResult, sessionResult] = await Promise.all([
    loadEmployeeWorkspaceTasks(access, context.niftyMemberId, date, date, { compactProjection }),
    db().from("work_daily_plans").select(includeBlockers
      ? "id,freeform_intent,focus_summary,goal_provenance,suggestion_task_ids,revision,status,items:work_daily_plan_items(task_id,completion_state,disposition,blocker)"
      : "id,freeform_intent,focus_summary,goal_provenance,suggestion_task_ids,revision,status,items:work_daily_plan_items(task_id,completion_state,disposition)")
      .eq("organization_id", access.organizationId).eq("person_id", access.personId as string)
      .eq("shift_date", date).maybeSingle(),
    db().from("work_sessions").select("id,state,clocked_in_at,clocked_out_at,created_at,correction_status,correction_reason")
      .eq("organization_id", access.organizationId).eq("person_id", access.personId as string)
      .eq("shift_date", date),
  ]);
  for (const [label, result] of [["goal", planResult], ["session", sessionResult]] as const) {
    if (result.error) throw new Error(`load daily workspace ${label}: ${result.error.message}`);
  }

  const dayEvents = await loadEmployeeWorkspaceEvents(access, allTasks, date, date);
  const attributable = allTasks.filter((task) =>
    // Narrow ownership: an assigner sees the row through the list predicates but
    // is never credited with the assignee's day events.
    isTaskAssignedToPerson(task, access.personId, context.niftyMemberId)
  );
  const dayAttributable = employeeWorkspaceTasksForDay(allTasks, access.personId, context.niftyMemberId, dayEvents, planResult.data);
  const attributableIds = new Set(attributable.map((task) => String(task.id)));
  const events = dayEvents.filter((event: any) =>
    event.person_id === access.personId || attributableIds.has(String(event.task_id))
  ) as Json[];
  const projected = projectWorkspaceDay({
    date,
    currentDate: context.currentDate,
    allTasks,
    attributable: dayAttributable,
    events,
    plan: (planResult.data as Json | null) ?? null,
    session: selectWorkspaceSession((sessionResult.data ?? []) as Json[]),
  });

  return { date, context, projected, allTasks, plan: planResult.data };
}

export async function resolveDailyWorkspace(
  access: WorkOsAccess,
  requestedDate?: string | null,
  options: {
    cursor?: string | null;
    limit?: number;
    now?: Date;
    search?: string | null;
    fromDate?: string | null;
    toDate?: string | null;
    order?: TaskListOrder;
    includeAllTaskIds?: boolean;
    compact?: boolean;
  } = {},
): Promise<DailyWorkspaceRecord> {
  const search = options.search?.trim().toLowerCase() ?? "";
  const { date, context, projected } = await readWorkspaceProjection(access, requestedDate, {
    now: options.now,
    compactProjection: options.compact === true && !search,
  });
  const order = (options.order ?? "due_desc") as WorkspaceTaskOrder;
  const scope = taskPageScope({
    view: "day",
    organizationId: access.organizationId,
    personId: access.personId,
    date,
    order,
    sortDate: context.currentDate,
    search,
    fromDate: options.fromDate ?? null,
    toDate: options.toDate ?? null,
  });
  const filtered = projected.tasks.filter((task) => {
    const searchable = [task.title, task.description, task.project?.name, task.milestone?.name]
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join(" ").toLowerCase();
    if (search && !searchable.includes(search)) return false;
    // Mirror the SQL attributed-date rule so a date range means the same thing
    // in My day and in the paginated history views.
    const attributedDate = taskRangeAttributionDate(task, context.currentDate);
    if (options.fromDate && (!attributedDate || attributedDate < options.fromDate)) return false;
    if (options.toDate && (!attributedDate || attributedDate > options.toDate)) return false;
    return true;
  }).sort((left, right) => compareWorkspaceTasks(daySortRow(left, order), daySortRow(right, order), order, context.currentDate));
  const after = parseWorkspaceTaskCursor(options.cursor, scope);
  const afterFiltered = after ? filtered.filter((row) => compareWorkspaceTaskCursor(daySortRow(row, order), after) > 0) : filtered;
  const limit = Math.min(50, Math.max(1, options.limit ?? 50));
  const page = afterFiltered.slice(0, limit);
  // `afterFiltered` is the exact remaining set for this keyset; a row leaving
  // the filter before the cursor must not hide the rest of the pages.
  const next = afterFiltered.length > limit
    ? createWorkspaceTaskCursor(daySortRow(page[page.length - 1]!, order), {
      scope,
      order,
      sortDate: context.currentDate,
      position: (after?.position ?? 0) + page.length,
    })
    : null;

  return {
    date,
    currentDate: context.currentDate,
    readOnly: date !== context.currentDate,
    ...projected,
    tasks: options.compact ? page.map(compactWorkspaceTask) as DailyWorkspaceTaskRow[] : page,
    ...(options.compact ? {
      goal: { ...projected.goal, suggestionTaskIds: projected.goal.suggestionTaskIds.slice(0, 24) },
      carryOverGroups: compactCarryOverGroups(projected.carryOverGroups, 24),
    } : {}),
    cursor: { next },
    totalCount: filtered.length,
    counts: {
      total: filtered.length,
      open: filtered.filter((task) => task.completed !== true).length,
      completed: filtered.filter((task) => task.completed === true).length,
    },
    ...(options.includeAllTaskIds ? { taskIds: projected.tasks.map((task) => String(task.id)) } : {}),
  };
}
