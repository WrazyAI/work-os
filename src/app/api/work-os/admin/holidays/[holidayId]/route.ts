import { NextResponse } from "next/server";
import { deleteHoliday, HolidaysUnavailableError, updateHoliday } from "@/lib/work-os-holiday-admin";
import { hasExpectedPublicOrigin } from "@/lib/request-origin";
import { jsonError, requireWorkOsAdmin, type WorkOsAccess } from "@/lib/work-os-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRIVATE = { headers: { "Cache-Control": "no-store" } };
type Context = { params: Promise<{ holidayId: string }> };

async function change(req: Request, { params }: Context, run: (access: WorkOsAccess, id: string) => Promise<unknown>) {
  const authorization = req.headers.get("authorization");
  if (!authorization && !hasExpectedPublicOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const auth = await requireWorkOsAdmin(req.headers.get("x-work-os-organization-id"), authorization);
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json(await run(auth.access, (await params).holidayId), PRIVATE);
  } catch (error) {
    return error instanceof HolidaysUnavailableError
      ? NextResponse.json({ error: error.message, reason: "holidays_unavailable" }, { status: 503, ...PRIVATE })
      : jsonError(error);
  }
}

export async function PUT(req: Request, context: Context) {
  return change(req, context, async (access, id) => updateHoliday(access, id, await req.json().catch(() => null)));
}

export async function DELETE(req: Request, context: Context) {
  return change(req, context, deleteHoliday);
}
