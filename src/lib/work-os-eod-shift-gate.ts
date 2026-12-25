import type { WorkOsAccess } from "@/lib/work-os-api";
import { db, loadShiftData } from "@/lib/work-os-internal";
import { holidayOnDate } from "@/lib/work-os-holidays";
import { EOD_SHIFT_OPEN_SERVER_MESSAGE, eodDraftBlocked, eodDraftDateBlocked, flexibleEodDraftBlocked } from "@/lib/work-os-shift-gate";
import { localDateForTimezone, resolveShiftWindowForDate } from "@/modules/work-os/companion";

/** A Worktivity observation older than this is not evidence of an open shift. */
const STALE_OBSERVATION_MS = 6 * 60_000;

export type EodShiftGate =
  | { blocked: false }
  | { blocked: true; message: string };

/** Whether an EOD for `date` would describe a day that has not ended.
 *
 * Today's report opens in the final ten minutes before its scheduled
 * clock-out, even while the shift is still running, so the employee can finish
 * and submit the report without clocking out first. Before that window the
 * running shift still blocks the draft. An earlier day is never blocked here —
 * its shift has ended, and a backlog of past days must never be stranded by an
 * anomaly in one old session.
 *
 * The provider is the attendance authority, so a fresh Worktivity observation
 * of an active or paused employee blocks the draft even when the mirrored
 * session has not caught up yet. */
export async function eodDraftShiftGate(
  access: WorkOsAccess,
  personId: string,
  date: string,
  at = new Date(),
): Promise<EodShiftGate> {
  const { data: onboarding, error: onboardingError } = await db().from("work_employee_onboarding").select("timezone")
    .eq("organization_id", access.organizationId).eq("person_id", personId).maybeSingle();
  if (onboardingError) throw new Error(`load EOD shift timezone: ${onboardingError.message}`);
  const timezone = typeof onboarding?.timezone === "string" && onboarding.timezone.trim() ? onboarding.timezone : "UTC";
  if (date !== localDateForTimezone(at, timezone)) return { blocked: false };

  const [sessionResult, attendanceResult] = await Promise.all([
    db().from("work_sessions").select("state,clocked_in_at,clocked_out_at,scheduled_ends_at")
      .eq("organization_id", access.organizationId).eq("person_id", personId).eq("shift_date", date)
      .order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db().from("work_attendance_observations").select("state,observed_at")
      .eq("organization_id", access.organizationId).eq("person_id", personId).eq("provider", "worktivity")
      .eq("local_date", date).order("observed_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (sessionResult.error) throw new Error(`load EOD shift session: ${sessionResult.error.message}`);
  if (attendanceResult.error) throw new Error(`load EOD shift attendance: ${attendanceResult.error.message}`);
  const observedAt = attendanceResult.data?.observed_at ? Date.parse(String(attendanceResult.data.observed_at)) : Number.NaN;
  const attendance = attendanceResult.data
    ? {
      source: "worktivity",
      state: attendanceResult.data.state,
      stale: !Number.isFinite(observedAt) || at.getTime() - observedAt > STALE_OBSERVATION_MS,
      observedAt: attendanceResult.data.observed_at,
    }
    : null;
  const flexibleResult = await db().from("work_schedules").select("id")
    .eq("organization_id", access.organizationId).eq("person_id", personId).eq("active", true)
    .eq("arrangement", "flexible").lte("effective_from", date)
    .or(`effective_to.is.null,effective_to.gte.${date}`).limit(1).maybeSingle();
  if (flexibleResult.error) throw new Error(`load EOD flexible arrangement: ${flexibleResult.error.message}`);
  // A holiday has no expected end to wait for, so the day opens like a
  // flexible one: once the person has actually worked.
  if (flexibleResult.data || await holidayOnDate(access.organizationId, date)) {
    const closed = Boolean(sessionResult.data?.clocked_out_at) || ["clocked_out", "closed"].includes(String(sessionResult.data?.state ?? ""));
    const started = Boolean(sessionResult.data?.clocked_in_at)
      || Boolean(attendance && !attendance.stale && ["active", "paused"].includes(String(attendance.state ?? "")));
    return flexibleEodDraftBlocked({ started, closed })
      ? { blocked: true, message: "Your end-of-day report opens once your workday has started." }
      : { blocked: false };
  }
  // The mirrored session carries the scheduled end recorded at clock-in. If it
  // is missing (a provider-only session), resolve the day's schedule so the
  // final ten minutes still open on a real clock-out time.
  let scheduledEndsAt = sessionResult.data?.scheduled_ends_at ?? null;
  if (!scheduledEndsAt) {
    const { rules, exceptions } = await loadShiftData(access, personId, at);
    scheduledEndsAt = resolveShiftWindowForDate(rules, exceptions, date)?.endsAt ?? null;
  }
  const blocked = eodDraftBlocked({
    session: sessionResult.data ?? null,
    attendance,
    scheduledEndsAt,
    now: at.getTime(),
  });
  if (blocked) return { blocked: true, message: EOD_SHIFT_OPEN_SERVER_MESSAGE };
  /* A day that has not reached its EOD window is not describable yet, even
     before the employee clocks in. Otherwise a morning click can create and
     submit a report that claims the whole day while none of it has happened.
     A closed shift is finished and stays draftable whenever it closed. */
  const closed = Boolean(sessionResult.data?.clocked_out_at)
    || ["clocked_out", "closed"].includes(String(sessionResult.data?.state ?? ""));
  if (eodDraftDateBlocked({ closed, scheduledEndsAt, now: at.getTime() })) {
    return { blocked: true, message: EOD_SHIFT_OPEN_SERVER_MESSAGE };
  }
  return { blocked: false };
}

/** Whether an editable (unsubmitted) EOD draft exists for the day. A
 * refinement only ever edits a stored draft, so this is what makes the
 * refinement exemption from the open-shift gate safe. */
export async function eodDraftExists(access: WorkOsAccess, personId: string, date: string): Promise<boolean> {
  const { data, error } = await db().from("work_reports")
    .select("id,status,submitted_at")
    .eq("organization_id", access.organizationId).eq("person_id", personId).eq("kind", "eod")
    .eq("report_date", date).in("status", ["draft", "rejected"]).is("submitted_at", null)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(`load EOD draft for refinement: ${error.message}`);
  return !!data;
}
