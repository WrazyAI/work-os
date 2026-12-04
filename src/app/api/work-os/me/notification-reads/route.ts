import { NextResponse } from "next/server";
import { jsonError, requireWorkOsAccess } from "@/lib/work-os-api";
import { loadNotificationReads, markNotificationReads, notificationReadWindowDays } from "@/lib/work-os-engagement";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function access(req: Request) {
  return requireWorkOsAccess({
    organizationId: req.headers.get("x-work-os-organization-id"),
    authorization: req.headers.get("authorization"),
    cadenceMinutes: req.headers.get("x-work-os-cadence-minutes"),
    firstFollowUpMinutes: req.headers.get("x-work-os-first-follow-up-minutes"),
    requirePerson: true,
    feature: "employee_companion",
  });
}

export async function GET(req: Request) {
  try {
    const auth = await access(req);
    if (auth.response) return auth.response;
    const since = notificationReadWindowDays(new URL(req.url).searchParams.get("sinceDays"));
    const reads = await loadNotificationReads(auth.access, since === null ? {} : { sinceDays: since });
    return NextResponse.json({ reads }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await access(req);
    if (auth.response) return auth.response;
    const body = await req.json().catch(() => ({}));
    const result = await markNotificationReads(auth.access, {
      keys: body?.keys,
      seenAt: body?.seenAt,
      clicked: body?.clicked,
      surface: body?.surface,
      deviceId: body?.deviceId,
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
