import { NextResponse } from "next/server";
import { payrollError, requirePayrollAdmin } from "@/lib/work-os-payroll-api";
import { loadPayrollEvidenceCard } from "@/lib/work-os-payroll-citations";
import type { PayrollCitation } from "@/modules/work-os/payroll/contracts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TYPES = new Set<PayrollCitation["type"]>(["interval", "task", "output", "day", "finding", "brief", "approval"]);

export async function GET(req: Request, context: { params: Promise<{ reviewId: string }> }) {
  const auth = await requirePayrollAdmin(req);
  if ("response" in auth) return auth.response;
  try {
    const { reviewId } = await context.params;
    const url = new URL(req.url);
    const type = url.searchParams.get("type") as PayrollCitation["type"] | null;
    const id = url.searchParams.get("id") ?? "";
    const revision = Number(url.searchParams.get("revision") ?? 0);
    if (!type || !TYPES.has(type) || !id || !Number.isSafeInteger(revision) || revision < 0) {
      return NextResponse.json({ error: "A valid citation type, id and revision are required." }, { status: 400 });
    }
    return NextResponse.json(await loadPayrollEvidenceCard(auth.access, reviewId, { type, id, revision }), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) { return payrollError(error); }
}
