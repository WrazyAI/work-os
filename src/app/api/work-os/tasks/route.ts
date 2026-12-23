import { NextResponse } from "next/server";
import { countAdminTaskRecord } from "@/lib/work-os-admin-otto-reads";
import { listAdminTaskDocketIds, parseAdminTaskDocketParams } from "@/lib/work-os-admin-task-docket";
import { getTaskByLocalOrProviderId, listPersonTasks, listTasks } from "@/lib/work-os";
import { createLocalWorkOsTask, defaultWorkOsTaskProjectId } from "@/lib/work-os-local-tasks";
import { loadTaskCompletionEvidence } from "@/lib/work-os-task-evidence";
import { jsonError, requireWorkOsAdmin, workOsOrganizationOwnerId, WorkOsValidationError } from "@/lib/work-os-api";
import { employeeTaskToday } from "@/lib/work-os-employee-tasks";
import { isCalendarDate } from "@/lib/work-os-task-permissions";
import { withTaskCapabilities } from "@/lib/work-os-task-capabilities";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireWorkOsAdmin(req.headers.get("x-work-os-organization-id"), req.headers.get("authorization"));
  if ("response" in auth) return auth.response;
  try {
    const ownerId = workOsOrganizationOwnerId(auth.access);
    const sp = new URL(req.url).searchParams;
    const options = {
      completed: sp.get("completed"),
      projectId: sp.get("projectId"),
      todayOnly: sp.get("today") === "true",
      todayDate: sp.get("date"),
      fromDate: sp.get("from"),
      toDate: sp.get("to"),
      offset: Math.max(0, Number(sp.get("offset") ?? 0) || 0),
      limit: Math.min(200, Math.max(1, Number(sp.get("limit") ?? 50) || 50)),
      includeCompleted: sp.get("includeCompleted") === "true",
      includeLedgerHistory: sp.get("today") !== "true" && !sp.get("from") && !sp.get("to"),
      order: "created_desc" as const,
      organizationId: auth.access.organizationId,
    };
    const personId = sp.get("personId")?.trim() || null;
    // Exact workload counts share the row attribution and effective-due rule:
    // a task with no recorded due date is due one day after it was created, and
    // the same stated day drives the visible overdue status.
    const requestedDate = sp.get("date");
    const today = requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
      ? requestedDate
      : await employeeTaskToday(auth.access);
    const query = sp.get("q")?.trim() || null;
    const scope = { ownerId, personId, projectId: options.projectId || null, query };
    // Overdue, due-range and text requests are selected by the shared scope
    // before paging, so a later page can never hold a match the operator was
    // told does not exist. Every other request keeps its established read.
    const docket = parseAdminTaskDocketParams(sp, today);
    let tasks: Awaited<ReturnType<typeof listTasks>>;
    let nextOffset: number | null;
    if (docket) {
      const completed = options.completed === "true" || options.completed === "false" ? options.completed : null;
      const page = await listAdminTaskDocketIds(auth.access, scope, { ...docket, completed, offset: options.offset, limit: options.limit });
      const selected = { ...options, taskIds: page.ids, offset: 0, limit: page.ids.length };
      const loaded = page.ids.length
        ? (personId ? await listPersonTasks(ownerId, personId, selected) : await listTasks(ownerId, selected)) ?? []
        : [];
      const byId = new Map(loaded.map((task) => [String(task.id), task]));
      tasks = page.ids.flatMap((id) => byId.get(id) ?? []);
      nextOffset = page.hasMore ? options.offset + page.ids.length : null;
    } else {
      tasks = (personId
        ? await listPersonTasks(ownerId, personId, options)
        : await listTasks(ownerId, options)) ?? [];
      nextOffset = tasks.length === options.limit ? options.offset + tasks.length : null;
    }
    // The row's attachment indicator and the drawer's evidence list read the
    // same employee-attached records. One bounded query groups them by task so
    // a busy record never fans out one request per row.
    const completionEvidence = await loadTaskCompletionEvidence(auth.access.organizationId, tasks.map((task) => String(task.id)));
    const evidenceByTask = new Map<string, Array<(typeof completionEvidence)[number]["evidence"]>>();
    for (const { taskId, evidence } of completionEvidence) {
      const list = evidenceByTask.get(taskId) ?? [];
      list.push(evidence);
      evidenceByTask.set(taskId, list);
    }
    const tasksWithEvidence = tasks.map((task) => ({
      ...task,
      completion_evidence: evidenceByTask.get(String(task.id)) ?? [],
    }));
    const summary = await countAdminTaskRecord(auth.access, { ...scope, today });
    return NextResponse.json({
      tasks: withTaskCapabilities(tasksWithEvidence, { role: auth.access.role, personId: auth.access.personId }, today),
      nextOffset,
      summary,
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  const auth = await requireWorkOsAdmin(req.headers.get("x-work-os-organization-id"), req.headers.get("authorization"));
  if ("response" in auth) return auth.response;
  try {
    const ownerId = workOsOrganizationOwnerId(auth.access);
    const body = await req.json() as Record<string, any>;
    const parent = typeof body.parent_task_id === "string" && body.parent_task_id.trim()
      ? await getTaskByLocalOrProviderId(ownerId, body.parent_task_id.trim())
      : null;
    const requestedProjectId = typeof body.project_id === "string" && body.project_id.trim() ? body.project_id.trim() : null;
    // The overdue lock reads this date, so a malformed value is refused before
    // the row exists rather than stored and silently treated as "no due date".
    const dueDate = typeof body.due_date === "string" && body.due_date.trim() ? body.due_date.trim() : null;
    if (dueDate !== null && !isCalendarDate(dueDate)) {
      throw new WorkOsValidationError("due_date must be a real calendar date (YYYY-MM-DD)");
    }
    const task = await createLocalWorkOsTask(auth.access, {
      title: String(body.name ?? ""),
      description: typeof body.description === "string" ? body.description : null,
      dueDate,
      startDate: typeof body.start_date === "string" ? body.start_date : null,
      priority: typeof body.priority === "string" ? body.priority : null,
      labels: Array.isArray(body.labels) ? body.labels.filter((value: unknown): value is string => typeof value === "string") : [],
      storyPoints: typeof body.story_points === "number" ? body.story_points : null,
      expectedOutcome: typeof body.expected_outcome === "string" ? body.expected_outcome : null,
      definitionOfDone: typeof body.definition_of_done === "string" ? body.definition_of_done : null,
      projectId: requestedProjectId ?? (parent ? null : await defaultWorkOsTaskProjectId(auth.access.organizationId)),
      assigneePersonIds: Array.isArray(body.assignee_person_ids) ? body.assignee_person_ids.filter((value: unknown): value is string => typeof value === "string") : [],
      parent,
      raw: { source: "work_os_admin" },
    });
    return NextResponse.json({ task: withTaskCapabilities([task], { role: auth.access.role, personId: auth.access.personId }, await employeeTaskToday(auth.access))[0], providerStatus: "work_os_confirmed", mirrorStatus: "local" }, { status: 201 });
  } catch (err) {
    return jsonError(err, 502);
  }
}
