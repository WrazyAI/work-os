import { NextResponse } from "next/server";
import { jsonError, requireWorkOsAccess, requireWorkOsPersonAccess } from "@/lib/work-os-api";
import { loadAdminEngagement } from "@/lib/work-os-admin-engagement";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Prompt, bell, mascot, and morning-plan engagement for one person. Managers
 * and administrators only; the range is bounded server-side. */
export async function GET(req: Request, { params }: { params: Promise<{ personId: string }> }) {
  try {
    const auth = await requireWorkOsAccess({
      authorization: req.headers.get("authorization"),
      organizationId: req.headers.get("x-work-os-organization-id"),
      roles: ["manager", "admin"],
    });
    if (auth.response) return auth.response;
    const { personId } = await params;
    const denied = await requireWorkOsPersonAccess(auth.access, personId);
    if (denied) return denied;
    const url = new URL(req.url);
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const result = await loadAdminEngagement(auth.access, personId, {
      from: from ?? undefined,
      to: to ?? undefined,
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
