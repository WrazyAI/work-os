import { NextResponse } from "next/server";
import { payrollError, requirePayrollAdmin } from "@/lib/work-os-payroll-api";
import { deletePayrollAudit } from "@/lib/work-os-payroll-deletion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, context: { params: Promise<{ reviewId: string }> }) {
  const auth = await requirePayrollAdmin(req);
  if ("response" in auth) return auth.response;
  try {
    const { reviewId } = await context.params;
    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    if (typeof body.requestKey !== "string" || !body.requestKey.trim()) {
      return NextResponse.json({ error: "requestKey is required" }, { status: 400 });
    }
    return NextResponse.json(await deletePayrollAudit(auth.access, reviewId, body.requestKey));
  } catch (error) { return payrollError(error); }
}
