import { NextResponse } from "next/server";
import { setAdminConcernExclusion } from "@/lib/work-os-admin-concerns";
import { jsonError, requireWorkOsAdmin } from "@/lib/work-os-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Include or exclude one person from employee concern detection. The write
 * is admin-only and transactional: excluding also resolves the person's
 * pending concerns with the explicit `excluded` resolution. */
export async function PATCH(req: Request, { params }: { params: Promise<{ personId: string }> }) {
  const auth = await requireWorkOsAdmin(req.headers.get("x-work-os-organization-id"), req.headers.get("authorization"));
  if ("response" in auth) return auth.response;
  try {
    const { personId } = await params;
    let body: { excluded?: unknown } | null = null;
    try {
      body = await req.json();
    } catch {
      // An empty or malformed body is a client validation error, not a 500.
    }
    if (typeof body?.excluded !== "boolean") {
      return NextResponse.json({ error: "excluded must be a boolean" }, { status: 400 });
    }
    return NextResponse.json(await setAdminConcernExclusion(auth.access, personId, body.excluded), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return jsonError(error);
  }
}
