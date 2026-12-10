import { NextResponse } from "next/server";
import { CONCERN_SWEEP_MAX, runScheduledConcernDetection } from "@/lib/work-os-admin-concerns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Service-only concern sweep. The five-minute attendance timer also calls the
 * same bounded run after it syncs provider state; this route is the explicit
 * operations and future-timer entry point. Responses are aggregate only. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const body: unknown = await req.json().catch(() => ({}));
    if (body !== null && (typeof body !== "object" || Array.isArray(body))) {
      return NextResponse.json({ error: "invalid request body" }, { status: 400 });
    }
    const requested = body && typeof body === "object" ? (body as { limit?: unknown }).limit : undefined;
    const limit = Math.min(CONCERN_SWEEP_MAX, Math.max(1, Number(requested) || CONCERN_SWEEP_MAX));
    return NextResponse.json(await runScheduledConcernDetection(limit));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "scheduled concern detection failed" }, { status: 500 });
  }
}
