import { NextResponse } from "next/server";
import { listAdminConcerns, normalizeAdminConcernFilters } from "@/lib/work-os-admin-concerns";
import { jsonError, requireWorkOsAdmin } from "@/lib/work-os-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The administration concern ledger. Pending concerns are the actionable
 * queue; resolved concerns keep the exact decision and resolver. */
export async function GET(req: Request) {
  const auth = await requireWorkOsAdmin(req.headers.get("x-work-os-organization-id"), req.headers.get("authorization"));
  if ("response" in auth) return auth.response;
  try {
    const params = new URL(req.url).searchParams;
    const filters = normalizeAdminConcernFilters({
      status: params.get("status"),
      kind: params.get("kind"),
      personId: params.get("personId"),
      from: params.get("from"),
      to: params.get("to"),
      q: params.get("q"),
      limit: params.get("limit"),
    });
    return NextResponse.json(await listAdminConcerns(auth.access, filters), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return jsonError(error);
  }
}
