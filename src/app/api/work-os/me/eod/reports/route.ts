import { NextResponse } from "next/server";
import { listEmployeeEodReports } from "@/lib/work-os-eod";
import { jsonError, requireWorkOsAccess } from "@/lib/work-os-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The signed-in employee's own EOD archive. Self-scoped by person id; no
 * manager or workspace-wide report fields are returned. */
export async function GET(req: Request) {
  try {
    const auth = await requireWorkOsAccess({
      organizationId: req.headers.get("x-work-os-organization-id"),
      authorization: req.headers.get("authorization"),
      requirePerson: true,
      feature: "employee_companion",
    });
    if (auth.response) return auth.response;
    const params = new URL(req.url).searchParams;
    const requestedLimit = Number(params.get("limit") ?? 60);
    const requestedOffset = Number(params.get("offset") ?? 0);
    const result = await listEmployeeEodReports(
      auth.access,
      Number.isFinite(requestedLimit) ? requestedLimit : 60,
      Number.isFinite(requestedOffset) ? requestedOffset : 0,
    );
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
