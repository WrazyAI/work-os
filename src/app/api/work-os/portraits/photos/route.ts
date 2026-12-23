import { NextResponse } from "next/server";
import { jsonError, requireWorkOsAccess } from "@/lib/work-os-api";
import { loadPersonPhotos } from "@/lib/work-os-portraits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Small copies of the photos coworkers picked over their portraits, for the
 * same people the signed-in account's portrait directory lists. */
export async function GET(req: Request) {
  try {
    const auth = await requireWorkOsAccess({
      authorization: req.headers.get("authorization"),
      organizationId: req.headers.get("x-work-os-organization-id"),
    });
    if (auth.response) return auth.response;
    return NextResponse.json({ photos: await loadPersonPhotos(auth.access) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
