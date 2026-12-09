import { NextResponse } from "next/server";
import { acknowledgeAdminConcerns } from "@/lib/work-os-admin-concerns";
import { jsonError, requireWorkOsAdmin } from "@/lib/work-os-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dismiss the aggregate concern notification for this administrator. The
 * concerns stay pending in People; a later concern makes the bell unread
 * again. */
export async function POST(req: Request) {
  const auth = await requireWorkOsAdmin(req.headers.get("x-work-os-organization-id"), req.headers.get("authorization"));
  if ("response" in auth) return auth.response;
  try {
    const body = await req.json().catch(() => ({}));
    return NextResponse.json(await acknowledgeAdminConcerns(auth.access, body?.through), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return jsonError(error);
  }
}
