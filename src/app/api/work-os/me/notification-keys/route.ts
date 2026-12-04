import { NextResponse } from "next/server";
import { jsonError, requireWorkOsAccess } from "@/lib/work-os-api";
import { listCurrentNotificationKeys } from "@/lib/work-os-notification-keys";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Complete current keys for the bell's aggregate rows. The rows count records
 * the panel may not have paged in; this projection keeps the unread badge and
 * the row count on the same set. */
export async function GET(req: Request) {
  try {
    const auth = await requireWorkOsAccess({
      organizationId: req.headers.get("x-work-os-organization-id"),
      authorization: req.headers.get("authorization"),
      cadenceMinutes: req.headers.get("x-work-os-cadence-minutes"),
      firstFollowUpMinutes: req.headers.get("x-work-os-first-follow-up-minutes"),
      requirePerson: true,
      feature: "employee_companion",
    });
    if (auth.response) return auth.response;
    const keys = await listCurrentNotificationKeys(auth.access);
    return NextResponse.json(keys, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
