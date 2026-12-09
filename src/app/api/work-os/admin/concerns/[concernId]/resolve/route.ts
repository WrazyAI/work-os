import { NextResponse } from "next/server";
import { resolveAdminConcern } from "@/lib/work-os-admin-concerns";
import { jsonError, requireWorkOsAdmin } from "@/lib/work-os-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Resolve one concern. The row stays the durable record: who resolved it,
 * when, and the optional note. A repeat is idempotent and returns the existing
 * decision rather than creating a second receipt. */
export async function POST(req: Request, { params }: { params: Promise<{ concernId: string }> }) {
  const auth = await requireWorkOsAdmin(req.headers.get("x-work-os-organization-id"), req.headers.get("authorization"));
  if ("response" in auth) return auth.response;
  try {
    const { concernId } = await params;
    const body = await req.json().catch(() => ({}));
    return NextResponse.json({ concern: await resolveAdminConcern(auth.access, concernId, body?.note) }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return jsonError(error);
  }
}
