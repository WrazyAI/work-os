import { requireWorkOsAccess, jsonError } from "@/lib/work-os-api";
import { readWorkspaceProjection } from "@/lib/work-os-daily-workspace";
import { requestPlanningJson } from "@/lib/work-os-goal-suggestion";
import { recommend, type DayInput } from "@/lib/work-os-up-next";
import { employeeToday } from "@/lib/work-os-task-capabilities";

export async function POST(req: Request) {
  try {
    const auth = await requireWorkOsAccess({
      organizationId: req.headers.get("x-work-os-organization-id"),
      authorization: req.headers.get("authorization"),
      requirePerson: true, feature: "employee_companion",
    });
    if (auth.response) return auth.response;
    const body = await req.json().catch(() => null);
    const excludedIds = body?.excludedIds;
    if (!Array.isArray(excludedIds) || excludedIds.length > 100 || excludedIds.some(id => typeof id !== "string" || id.length > 128)) {
      return Response.json({error: "Invalid exclusions"}, {status: 400});
    }
    const load = async (): Promise<DayInput> => {
      const today = await employeeToday(auth.access);
      const {date, projected, plan, allTasks} = await readWorkspaceProjection(auth.access, today, { includeBlockers: true });
      const active = new Set(projected.tasks.filter(t => !t.completed && t.dayDisposition !== "deferred").map(t => t.id));
      return {
        date, personId: auth.access.personId!, excludedIds,
        focus: projected.goal.text ?? "", items: plan?.items ?? [],
        tasks: allTasks.filter(task => active.has(task.id)),
      };
    };
    const input = await load();
    const choice = await recommend(input, prompt => requestPlanningJson(prompt, "up_next"), load);
    return Response.json({date: input.date, choice}, {headers: {"Cache-Control": "private, no-store"}});
  } catch (error) {
    return jsonError(error);
  }
}
