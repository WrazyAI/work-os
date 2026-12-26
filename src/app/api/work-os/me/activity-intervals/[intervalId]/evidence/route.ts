import { NextResponse } from "next/server";
import { jsonError, requireWorkOsAccess } from "@/lib/work-os-api";
import { recapEvidence } from "@/lib/work-os-recap-evidence";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Everything recorded in the window of one of the signed-in person's recaps,
 * with the events the recap cites marked. */
export async function GET(req: Request, { params }: { params: Promise<{ intervalId: string }> }) {
  try {
    const auth = await requireWorkOsAccess({
      organizationId: req.headers.get("x-work-os-organization-id"),
      authorization: req.headers.get("authorization"),
      requirePerson: true,
      feature: "employee_companion",
    });
    if (auth.response) return auth.response;
    const { intervalId } = await params;
    const evidence = await recapEvidence(auth.access, intervalId);
    if (!evidence) return NextResponse.json({ error: "Recap not found." }, { status: 404 });
    return NextResponse.json(evidence, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
