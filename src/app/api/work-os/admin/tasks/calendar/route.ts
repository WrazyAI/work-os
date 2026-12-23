import { NextResponse } from "next/server";
import { readAdminTaskCalendar } from "@/lib/work-os-admin-task-docket";
import { jsonError, requireWorkOsAdmin, workOsOrganizationOwnerId } from "@/lib/work-os-api";
import { employeeTaskToday } from "@/lib/work-os-employee-tasks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Exact per-day task counts for the calendar view, in the same person, project
 * and search scope as the task record. */
export async function GET(req: Request) {
  const auth = await requireWorkOsAdmin(req.headers.get("x-work-os-organization-id"), req.headers.get("authorization"));
  if ("response" in auth) return auth.response;
  try {
    const params = new URL(req.url).searchParams;
    return NextResponse.json(await readAdminTaskCalendar(auth.access, {
      ownerId: workOsOrganizationOwnerId(auth.access),
      personId: params.get("personId"),
      projectId: params.get("projectId"),
      query: params.get("q"),
      from: params.get("from"),
      to: params.get("to"),
      today: params.get("date") || await employeeTaskToday(auth.access),
    }));
  } catch (error) {
    return jsonError(error);
  }
}
