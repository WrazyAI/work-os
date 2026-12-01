import { NextResponse } from "next/server";
import { payrollError, requirePayrollAdmin } from "@/lib/work-os-payroll-api";
import { attestPayrollReviewUse } from "@/lib/work-os-payroll-usage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, context: { params: Promise<{ reviewId: string }> }) {
  const auth = await requirePayrollAdmin(req);
  if ("response" in auth) return auth.response;
  try {
    const { reviewId } = await context.params;
    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    if (body.status !== "used" && body.status !== "not_used") {
      return NextResponse.json({ error: "status must be used or not_used" }, { status: 400 });
    }
    return NextResponse.json(await attestPayrollReviewUse(auth.access, reviewId, {
      rowVersion: String(body.rowVersion ?? ""), analysisRevision: Number(body.analysisRevision),
      sourceHash: String(body.sourceHash ?? ""), requestKey: String(body.requestKey ?? ""),
      status: body.status, note: typeof body.note === "string" ? body.note : undefined,
    }));
  } catch (error) { return payrollError(error); }
}
