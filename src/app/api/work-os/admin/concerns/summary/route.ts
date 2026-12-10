import { NextResponse } from "next/server";
import { loadAdminConcernSummary } from "@/lib/work-os-admin-concerns";
import { jsonError, requireWorkOsAdmin } from "@/lib/work-os-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The aggregate notification and People indicator read. It carries counts,
 * the latest pending concern, and this administrator's acknowledgement. */
export async function GET(req: Request) {
  const auth = await requireWorkOsAdmin(req.headers.get("x-work-os-organization-id"), req.headers.get("authorization"));
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json(await loadAdminConcernSummary(auth.access), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return jsonError(error);
  }
}
