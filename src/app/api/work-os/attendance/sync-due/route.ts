import { NextResponse, after } from "next/server";
import { runScheduledConcernDetection } from "@/lib/work-os-admin-concerns";
import { syncDueWorktivityAttendance } from "@/lib/work-os-attendance";
import { flushTimebotOutbox } from "@/lib/work-os-cosmos-timebot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const body = await req.json().catch(() => ({}));
    const limit = Math.min(12, Math.max(1, Number(body.limit) || 8));
    const result = await syncDueWorktivityAttendance(limit);
    // The sync is what turns a Worktivity interval into work_session_events, so
    // this is the earliest moment the #timebot message can go out. Run it after
    // the response: a slow Cosmos must not hold the sweep open.
    after(async () => {
      // Both read the observations this tick just persisted and are bounded.
      // Start them together so neither a slow webhook backlog nor a slow sweep
      // can consume the callback budget before the other starts. A missed tick
      // is retried by the next one.
      const [sweep, timebot] = await Promise.allSettled([
        runScheduledConcernDetection(),
        flushTimebotOutbox(20),
      ]);
      if (sweep.status === "rejected") {
        console.error("[work-os] scheduled concern detection failed", {
          message: sweep.reason instanceof Error ? sweep.reason.message : "unknown",
        });
      }
      if (timebot.status === "rejected") {
        console.error("[work-os] timebot flush failed", {
          message: timebot.reason instanceof Error ? timebot.reason.message : "unknown",
        });
      }
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Worktivity attendance sync failed" }, { status: 500 });
  }
}

