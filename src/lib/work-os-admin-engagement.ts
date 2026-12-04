import { getPool } from "@/lib/db/pool";
import { addDaysIso, todayIso } from "@/lib/work-os-dates";
import type { WorkOsAccess } from "@/lib/work-os-api";

export type PlanOriginCategory = "employee" | "ai_draft" | "ai_accepted" | "ai_inferred" | "mixed" | "none" | "legacy_unknown";

/** The first source is immutable in `goal_origin`; the current source is
 * `goal_provenance`. An AI-origin goal later edited by the employee is mixed,
 * not rewritten as self-authored. */
export function planOriginCategory(goalOrigin: unknown, goalProvenance: unknown): PlanOriginCategory {
  const origin = typeof goalOrigin === "string" && goalOrigin.trim() ? goalOrigin : null;
  const current = typeof goalProvenance === "string" && goalProvenance.trim() ? goalProvenance : null;
  if (!origin && !current) return "none";
  const category = (value: string | null): PlanOriginCategory => {
    if (value === "employee") return "employee";
    if (value === "accepted_suggestion") return "ai_accepted";
    if (value === "suggested") return "ai_inferred";
    if (value === "ai_draft") return "ai_draft";
    return "legacy_unknown";
  };
  if (origin && current && origin !== current) {
    // Mixed means a human and an AI touched the goal. An AI-to-AI provenance
    // move (the server suggested a goal, then the plan was AI-drafted) keeps
    // the latest AI category instead of overstating employee authorship.
    if ((origin === "employee") !== (current === "employee")) return "mixed";
    return category(current);
  }
  return category(origin ?? current);
}

export interface PromptEngagementEvent {
  eventType: string;
  occurredAt: string;
  surface: string | null;
  promptKey: string | null;
  subjectId: string | null;
  subjectKind: string | null;
  metadata: Record<string, unknown>;
}

export interface PromptEngagementSummary {
  claimed: number;
  shown: number;
  fired: number;
  failed: number;
  permissionDenied: number;
  clicked: number;
  dismissed: number;
  snoozed: number;
  completed: number;
  firstFiredAt: string | null;
  lastFiredAt: string | null;
  events: PromptEngagementEvent[];
}

export interface AdminEngagement {
  personId: string;
  from: string;
  to: string;
  prompts: {
    recap: PromptEngagementSummary;
    eod: PromptEngagementSummary;
    sod: PromptEngagementSummary;
  };
  bell: {
    opens: number;
    lastOpenedAt: string | null;
    tabViews: { employee: number; admin: number };
    itemClicks: number;
    reads: number;
    clickedReads: number;
    events: Array<{ eventType: string; occurredAt: string; metadata: Record<string, unknown> }>;
  };
  mascot: {
    openNow: boolean;
    opens: number;
    visibleSeconds: number;
    lastSeenAt: string | null;
    sessions: Array<{ deviceId: string; openedAt: string; lastSeenAt: string; closedAt: string | null; closeReason: string | null }>;
  };
  morningPlan: {
    confirmedDays: number;
    categories: Record<PlanOriginCategory, number>;
    days: Array<{ date: string; origin: string | null; provenance: string | null; category: PlanOriginCategory; confirmedAt: string }>;
  };
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 31;
const PRESENCE_STALE_MS = 2 * 60_000;

/** Visible time ends at the last heartbeat for a stale/crashed session, not at
 * the later close or relaunch moment. A normal close is trusted. */
export function presenceVisibleEnd(input: {
  openedAt: string;
  lastSeenAt: string;
  closedAt: string | null;
  closeReason: string | null;
}, now: number): number {
  const seen = Date.parse(input.lastSeenAt);
  const closed = input.closedAt ? Date.parse(input.closedAt) : null;
  if (closed !== null) {
    return input.closeReason === "stale" ? Math.min(closed, seen + PRESENCE_STALE_MS) : closed;
  }
  return Math.min(now, seen + PRESENCE_STALE_MS);
}
const EMPTY_CATEGORIES = (): Record<PlanOriginCategory, number> => ({
  employee: 0, ai_draft: 0, ai_accepted: 0, ai_inferred: 0, mixed: 0, none: 0, legacy_unknown: 0,
});

function validDate(value: unknown): string {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) throw new Error("from and to must be calendar dates");
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new Error("from and to must be calendar dates");
  }
  return value;
}

function iso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function summary(events: PromptEngagementEvent[], completed: number): PromptEngagementSummary {
  const count = (type: string) => events.filter((event) => event.eventType === type).length;
  const fired = events.filter((event) => event.eventType === "prompt.fired");
  return {
    claimed: count("prompt.claimed"),
    shown: count("prompt.shown"),
    fired: fired.length,
    failed: count("prompt.failed"),
    permissionDenied: count("prompt.permission_denied"),
    clicked: count("prompt.clicked"),
    dismissed: count("prompt.dismissed"),
    snoozed: count("prompt.snoozed"),
    completed,
    firstFiredAt: fired.length ? fired[fired.length - 1]?.occurredAt ?? null : null,
    lastFiredAt: fired[0]?.occurredAt ?? null,
    events,
  };
}

export async function loadAdminEngagement(
  access: WorkOsAccess,
  personId: string,
  options: { from?: string; to?: string } = {},
): Promise<AdminEngagement> {
  const to = validDate(options.to ?? todayIso());
  const from = validDate(options.from ?? addDaysIso(to, -13));
  if (from > to) throw new Error("from must be on or before to");
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
  if (days > MAX_RANGE_DAYS) throw new Error(`the engagement range may span at most ${MAX_RANGE_DAYS} days`);
  const fromAt = `${from}T00:00:00.000Z`;
  const toAt = `${to}T23:59:59.999Z`;
  const pool = getPool();
  const [eventsResult, bellResult, presenceResult, planResult, recapResult, eodResult, readsResult] = await Promise.all([
    pool.query<{
      event_type: string; subject_kind: string | null; subject_id: string | null;
      prompt_key: string | null; surface: string | null; occurred_at: Date | string; metadata: Record<string, unknown> | null;
    }>(`
      select event_type, subject_kind, subject_id, prompt_key, surface, occurred_at, metadata
        from work_engagement_events
       where organization_id=$1 and person_id=$2
         and occurred_at >= $3 and occurred_at <= $4
         and subject_kind in ('recap','eod','sod')
       order by occurred_at desc
       limit 1000
    `, [access.organizationId, personId, fromAt, toAt]),
    pool.query<{ event_type: string; occurred_at: Date | string; metadata: Record<string, unknown> | null }>(`
      select event_type, occurred_at, metadata
        from work_engagement_events
       where organization_id=$1 and person_id=$2
         and occurred_at >= $3 and occurred_at <= $4
         and event_type like 'bell.%'
       order by occurred_at desc
       limit 1000
    `, [access.organizationId, personId, fromAt, toAt]),
    pool.query<{
      device_id: string; opened_at: Date | string; last_seen_at: Date | string;
      closed_at: Date | string | null; close_reason: string | null;
    }>(`
      select device_id, opened_at, last_seen_at, closed_at, close_reason
        from work_companion_presence
       where organization_id=$1 and person_id=$2
         and opened_at <= $4
         and (closed_at is null or closed_at >= $3)
       order by opened_at desc
       limit 200
    `, [access.organizationId, personId, fromAt, toAt]),
    pool.query<{ shift_date: Date | string; goal_origin: string | null; goal_provenance: string | null; confirmed_at: Date | string | null }>(`
      select shift_date, goal_origin, goal_provenance, confirmed_at
        from work_daily_plans
       where organization_id=$1 and person_id=$2
         and confirmed_at >= $3 and confirmed_at <= $4
       order by confirmed_at desc
       limit 200
    `, [access.organizationId, personId, fromAt, toAt]),
    pool.query<{ count: number }>(`
      select count(*)::int as count from work_activity_intervals
       where organization_id=$1 and person_id=$2
         and reviewed_at >= $3 and reviewed_at <= $4
         and review_status in ('confirmed','amended')
    `, [access.organizationId, personId, fromAt, toAt]),
    pool.query<{ count: number }>(`
      select count(*)::int as count from work_reports
       where organization_id=$1 and person_id=$2
         and kind='eod' and submitted_at >= $3 and submitted_at <= $4
    `, [access.organizationId, personId, fromAt, toAt]),
    pool.query<{ reads: number; clicked: number }>(`
      select count(*)::int as reads, count(clicked_at)::int as clicked
        from work_notification_reads
       where organization_id=$1 and person_id=$2 and seen_at >= $3 and seen_at <= $4
    `, [access.organizationId, personId, fromAt, toAt]),
  ]);

  const promptEvents = eventsResult.rows.map((row) => ({
    eventType: String(row.event_type),
    occurredAt: iso(row.occurred_at) ?? fromAt,
    surface: row.surface ? String(row.surface) : null,
    promptKey: row.prompt_key ? String(row.prompt_key) : null,
    subjectId: row.subject_id ? String(row.subject_id) : null,
    subjectKind: row.subject_kind ? String(row.subject_kind) : null,
    metadata: row.metadata && typeof row.metadata === "object" ? row.metadata : {},
  }));
  const bySubject = (kind: string) => promptEvents.filter((event) => event.subjectKind === kind);

  const bellEvents = bellResult.rows.map((row) => ({
    eventType: String(row.event_type),
    occurredAt: iso(row.occurred_at) ?? fromAt,
    metadata: row.metadata && typeof row.metadata === "object" ? row.metadata : {},
  }));
  const tabViews = { employee: 0, admin: 0 };
  for (const event of bellEvents) {
    if (event.eventType !== "bell.tab_viewed") continue;
    const tab = event.metadata.tab === "admin" ? "admin" : event.metadata.tab === "employee" ? "employee" : null;
    if (tab) tabViews[tab] += 1;
  }
  const lastOpenedAt = bellEvents.find((event) => event.eventType === "bell.opened")?.occurredAt ?? null;

  const now = Date.now();
  const fromMs = Date.parse(fromAt);
  const toMs = Date.parse(toAt);
  let visibleMs = 0;
  let openNow = false;
  let lastSeenAt: string | null = null;
  for (const row of presenceResult.rows) {
    const openedAt = iso(row.opened_at) ?? fromAt;
    const seenAt = iso(row.last_seen_at) ?? openedAt;
    const closedAt = iso(row.closed_at);
    if (!lastSeenAt || Date.parse(seenAt) > Date.parse(lastSeenAt)) lastSeenAt = seenAt;
    if (!closedAt && Date.parse(seenAt) > now - 2 * 60_000) openNow = true;
    const start = Math.max(Date.parse(openedAt), fromMs);
    const end = Math.min(presenceVisibleEnd({
      openedAt,
      lastSeenAt: seenAt,
      closedAt,
      closeReason: row.close_reason ? String(row.close_reason) : null,
    }, now), toMs);
    if (end > start) visibleMs += end - start;
  }

  const categories = EMPTY_CATEGORIES();
  const planDays = planResult.rows.map((row) => {
    const category = planOriginCategory(row.goal_origin, row.goal_provenance);
    categories[category] += 1;
    return {
      date: (iso(row.shift_date) ?? fromAt).slice(0, 10),
      origin: row.goal_origin ? String(row.goal_origin) : null,
      provenance: row.goal_provenance ? String(row.goal_provenance) : null,
      category,
      confirmedAt: iso(row.confirmed_at) ?? fromAt,
    };
  });

  return {
    personId,
    from,
    to,
    prompts: {
      recap: summary(bySubject("recap"), recapResult.rows[0]?.count ?? 0),
      eod: summary(bySubject("eod"), eodResult.rows[0]?.count ?? 0),
      sod: summary(bySubject("sod"), planDays.length),
    },
    bell: {
      opens: bellEvents.filter((event) => event.eventType === "bell.opened").length,
      lastOpenedAt,
      tabViews,
      itemClicks: bellEvents.filter((event) => event.eventType === "bell.item_clicked").length,
      reads: readsResult.rows[0]?.reads ?? 0,
      clickedReads: readsResult.rows[0]?.clicked ?? 0,
      events: bellEvents,
    },
    mascot: {
      openNow,
      opens: presenceResult.rows.length,
      visibleSeconds: Math.max(0, Math.round(visibleMs / 1000)),
      lastSeenAt,
      sessions: presenceResult.rows.map((row) => ({
        deviceId: String(row.device_id),
        openedAt: iso(row.opened_at) ?? fromAt,
        lastSeenAt: iso(row.last_seen_at) ?? fromAt,
        closedAt: iso(row.closed_at),
        closeReason: row.close_reason ? String(row.close_reason) : null,
      })),
    },
    morningPlan: {
      confirmedDays: planDays.length,
      categories,
      days: planDays,
    },
  };
}
