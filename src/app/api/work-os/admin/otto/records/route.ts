import { NextResponse } from "next/server";
import { requireAdminOttoAccess } from "@/lib/work-os-admin-otto-access";
import { adminOttoWindowsFromQuery, listAdminOttoRecords } from "@/lib/work-os-admin-otto-reads";
import { WorkOsValidationError, jsonError } from "@/lib/work-os-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function wired(response: NextResponse) {
  const body = await response.json().catch(() => ({}));
  return NextResponse.json({ schemaVersion: 1, ...body }, {
    status: response.status,
    headers: { "Cache-Control": "no-store" },
  });
}

type RecordSource = NonNullable<Parameters<typeof listAdminOttoRecords>[1]["sources"]>[number];

/** The kinds this route already answers with. `source` can only narrow them:
 * the evidence providers the reader also knows are a different read. */
const PROJECTED: readonly RecordSource[] = ["update", "submitted_eod", "task", "reviewed_recap", "workday"];

/** Read-only record projection for explicit local windows or person ids. An
 * optional repeated `source` narrows it before paging. */
export async function GET(req: Request) {
  try {
    const auth = await requireAdminOttoAccess(req);
    if (auth.response) return wired(auth.response);
    const sp = new URL(req.url).searchParams;
    const windows = await adminOttoWindowsFromQuery(auth.access, sp);
    const sources = sp.getAll("source") as RecordSource[];
    if (sources.some((source) => !PROJECTED.includes(source))) throw new WorkOsValidationError("source must be a projected record kind");
    const page = await listAdminOttoRecords(auth.access, {
      windows,
      ...(sources.length ? { sources } : {}),
      cursor: sp.get("cursor") ?? undefined,
    });
    return NextResponse.json({ schemaVersion: 1, ...page }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return wired(jsonError(error));
  }
}
