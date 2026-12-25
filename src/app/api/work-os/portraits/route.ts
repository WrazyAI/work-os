import { NextResponse } from "next/server";
import { hasExpectedPublicOrigin } from "@/lib/request-origin";
import { jsonError, requireWorkOsAccess } from "@/lib/work-os-api";
import {
  loadPortraitDirectory,
  parsePortraitSave,
  PortraitConflictError,
  PortraitsUnavailableError,
  savePortrait,
} from "@/lib/work-os-portraits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRIVATE = { headers: { "Cache-Control": "no-store" } };

/** Every portrait the signed-in account may see, for its active workspace. */
export async function GET(req: Request) {
  try {
    const auth = await requireWorkOsAccess({
      authorization: req.headers.get("authorization"),
      organizationId: req.headers.get("x-work-os-organization-id"),
    });
    if (auth.response) return auth.response;
    return NextResponse.json(await loadPortraitDirectory(auth.access), PRIVATE);
  } catch (error) {
    return jsonError(error);
  }
}

/** Saves or clears one portrait: any employee's for an administrator, and only
 * their own for everyone else. `savePortrait` checks which. */
export async function PUT(req: Request) {
  try {
    const authorization = req.headers.get("authorization");
    if (!authorization && !hasExpectedPublicOrigin(req)) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
    const auth = await requireWorkOsAccess({
      authorization,
      organizationId: req.headers.get("x-work-os-organization-id"),
    });
    if (auth.response) return auth.response;
    const request = parsePortraitSave(await req.json().catch(() => null));
    return NextResponse.json(await savePortrait(auth.access, request), PRIVATE);
  } catch (error) {
    if (error instanceof PortraitConflictError) {
      return NextResponse.json({ error: error.message, reason: error.reason, current: error.current }, { status: 409, ...PRIVATE });
    }
    if (error instanceof PortraitsUnavailableError) {
      return NextResponse.json({ error: error.message, reason: "portraits_unavailable" }, { status: 503, ...PRIVATE });
    }
    return jsonError(error);
  }
}
