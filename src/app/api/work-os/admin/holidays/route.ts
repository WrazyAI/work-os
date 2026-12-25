import { NextResponse } from "next/server";
import { createHoliday, HolidaysUnavailableError, listHolidays } from "@/lib/work-os-holiday-admin";
import { hasExpectedPublicOrigin } from "@/lib/request-origin";
import { jsonError, requireWorkOsAdmin } from "@/lib/work-os-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRIVATE = { headers: { "Cache-Control": "no-store" } };

const failed = (error: unknown) => error instanceof HolidaysUnavailableError
  ? NextResponse.json({ error: error.message, reason: "holidays_unavailable" }, { status: 503, ...PRIVATE })
  : jsonError(error);

/** Every holiday in the administrator's own workspace, oldest first. */
export async function GET(req: Request) {
  const auth = await requireWorkOsAdmin(req.headers.get("x-work-os-organization-id"), req.headers.get("authorization"));
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json({ holidays: await listHolidays(auth.access) }, PRIVATE);
  } catch (error) {
    return failed(error);
  }
}

export async function POST(req: Request) {
  const authorization = req.headers.get("authorization");
  if (!authorization && !hasExpectedPublicOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const auth = await requireWorkOsAdmin(req.headers.get("x-work-os-organization-id"), authorization);
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json(await createHoliday(auth.access, await req.json().catch(() => null)), { status: 201, ...PRIVATE });
  } catch (error) {
    return failed(error);
  }
}
