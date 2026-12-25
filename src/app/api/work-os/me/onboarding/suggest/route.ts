import { NextResponse } from "next/server";
import { jsonError, requireWorkOsAccess } from "@/lib/work-os-api";
import { readRoleSuggestionRequest, roleSuggestionWait, suggestForRole } from "@/lib/work-os-role-suggestions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRIVATE = { "Cache-Control": "private, no-store" };
const MAX_BODY = 4_000;

/** Suggestions for a role described by hand. Reads and writes no records. */
export async function POST(req: Request) {
  try {
    const auth = await requireWorkOsAccess({
      organizationId: req.headers.get("x-work-os-organization-id"),
      authorization: req.headers.get("authorization"),
      requirePerson: true,
      feature: "employee_companion",
    });
    if (auth.response) return auth.response;
    const text = await req.text();
    let ask = null;
    try { ask = text.length <= MAX_BODY ? readRoleSuggestionRequest(JSON.parse(text)) : null; } catch { /* answered below */ }
    if (!ask) return NextResponse.json({ error: "Describe the role to get suggestions." }, { status: 400, headers: PRIVATE });
    const wait = roleSuggestionWait(`${auth.access.organizationId}:${auth.access.personId}`);
    if (wait) return NextResponse.json({ error: "Too many suggestions at once. Try again shortly." }, { status: 429, headers: { ...PRIVATE, "Retry-After": String(wait) } });
    try {
      return NextResponse.json(await suggestForRole(ask, req.signal), { headers: PRIVATE });
    } catch (error) {
      if (!req.signal.aborted) console.warn("[role-suggestions]", error instanceof Error ? error.message : "failed");
      return NextResponse.json({ error: "Suggestions aren’t available right now." }, { status: 503, headers: PRIVATE });
    }
  } catch (error) {
    return jsonError(error);
  }
}
