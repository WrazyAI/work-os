import {
  listEvidence,
  listPersonTasks,
} from "@/lib/work-os";
import { localDateForTimezone, resolveShiftWindow, resolveShiftWindowForDate } from "@/modules/work-os/companion";
import { getWorkday } from "@/lib/work-os-workday";
import { loadPersistedWorktivityAttendance, observeWorktivityAttendance } from "@/lib/work-os-attendance";
import { worktivityAuthoritativeBreaks } from "@/lib/work-os-policy";
import { resolveDailyWorkspace } from "@/lib/work-os-daily-workspace";
import { withTaskCapabilities } from "@/lib/work-os-task-capabilities";
import { db, dateOnly, loadShiftData, organizationOwnerId, type Json } from "@/lib/work-os-internal";
import type { WorkOsAccess } from "@/lib/work-os-api";
import { restedSession } from "@/modules/work-os/holidays";
import { suppressPromptForSubmittedEod } from "@/modules/work-os/workday";
import { loadHolidaysAround } from "@/lib/work-os-holidays";
import { restOnHolidays } from "@wrazy/work-os-shared/holidays";

export async function getWorkOsDay(
  access: WorkOsAccess,
  personId: string,
  at = new Date(),
  options: { refreshAttendance?: boolean; compact?: boolean; localDate?: string | null } = {},
) {
  // External provider calls are started immediately but never block the
  // response: the dashboard renders current (timestamped, truthful) data and
  // the provider refresh lands in the background.
  const attendancePromise = options.refreshAttendance
    // An explicit attendance refresh is a request for fresh provider truth, so
    // it bypasses the short observer cache the background cadence relies on.
    ? observeWorktivityAttendance(access, at, { forceRefresh: true })
    : loadPersistedWorktivityAttendance(access, at).then((attendance) => ({ attendance, session: null }));
  const ownerIdPromise = access.organizationOwnerId
    ? Promise.resolve(access.organizationOwnerId)
    : organizationOwnerId(access.organizationId);
  const shiftDataPromise = loadShiftData(access, personId, at);
  const latestTaskPromise = db().from("work_tasks")
    .select("updated_at")
    .eq("organization_id", access.organizationId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const [attendance, authoritativeBreaks, { rules, exceptions: recordedExceptions, timezone }, ownerId, latestTaskResult, holidays] = await Promise.all([
    attendancePromise,
    worktivityAuthoritativeBreaks(access.organizationId),
    shiftDataPromise,
    ownerIdPromise,
    latestTaskPromise,
    loadHolidaysAround(access.organizationId, at),
  ]);
  if (latestTaskResult.error) throw new Error(`load task freshness: ${latestTaskResult.error.message}`);
  const exceptions = restOnHolidays(recordedExceptions, holidays);
  const expectedShift = resolveShiftWindow(rules, exceptions, at);
  // Upcoming-shift display must not advance task/history attribution into the
  // next day after the current shift ends.
  const shiftDate = options.localDate ?? localDateForTimezone(at, timezone);
  // The EOD wrap-up window is anchored to the shift's scheduled end, which
  // must survive clock-out and the roll to tomorrow's shift. Resolve it for the
  // day itself; an overnight shift that ends on this date is covered by the
  // previous local date.
  const previousShiftDate = new Date(`${shiftDate}T12:00:00Z`);
  previousShiftDate.setUTCDate(previousShiftDate.getUTCDate() - 1);
  const dayShift = resolveShiftWindowForDate(rules, exceptions, shiftDate)
    ?? resolveShiftWindowForDate(rules, exceptions, previousShiftDate.toISOString().slice(0, 10));
  // Tasks are local now: the record's own last write is the freshness that
  // matters. The task record is the authority; there is no provider to sync from.
  const localSavedAt = latestTaskResult.data?.updated_at as string | undefined;
  const niftySync: Json = {
    fresh: true,
    syncing: false,
    syncedAt: localSavedAt ?? null,
    authority: "work_os",
  };
  const [taskHistory, evidence, proposalsResult, reportResult, workspace] = await Promise.all([
    options.compact ? Promise.resolve([]) : listPersonTasks(ownerId, personId, { includeCompleted: true, includeLedgerHistory: true, limit: 50, includeAssignedBy: false }),
    options.compact ? Promise.resolve([]) : listEvidence(ownerId, { personId, date: shiftDate }),
    options.compact ? Promise.resolve({ data: [], error: null }) : db().from("work_task_proposals").select("*").eq("organization_id", access.organizationId).eq("person_id", personId).in("status", ["pending", "needs_review", "failed", "stale"]).order("created_at", { ascending: false }),
    db().from("work_reports").select(options.compact ? "submitted_at" : "*").eq("organization_id", access.organizationId).eq("person_id", personId).eq("report_date", shiftDate).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    resolveDailyWorkspace(access, shiftDate, { limit: options.compact ? 24 : 50, now: at, compact: options.compact }),
  ]);
  if (proposalsResult.error) throw new Error(`load task proposals: ${proposalsResult.error.message}`);
  if (reportResult.error) throw new Error(`load current EOD report: ${reportResult.error.message}`);
  // Keep the workday's own timezone/schedule/break resolution. The day view's
  // schedule inputs serve task attribution, but the already-loaded schedule
  // rows and organization break policy are the same reads the workday needs;
  // reuse them without replacing its live timezone/arrangement resolution.
  const workday = await getWorkday(access, at, personId === access.personId ? { rules, exceptions: recordedExceptions, authoritativeBreaks, holidays } : { holidays });
  const actor = { role: access.role, personId: access.personId };
  const taskRows = withTaskCapabilities(workspace.tasks, actor, shiftDate);
  const historyRows = withTaskCapabilities(taskHistory ?? [], actor, shiftDate);
  const evidenceRows = evidence ?? [];
  const signals = {
    employeeUpdates: 0,
    outputEvidence: evidenceRows.filter((item: any) => item.source !== "worktivity").length,
    activityContext: evidenceRows.filter((item: any) => item.source === "worktivity").length || (attendance.attendance.state === "active" || attendance.attendance.state === "paused" ? 1 : 0),
    completedTasks: historyRows.filter((item) => item.completed === true && dateOnly(item.completed_at) === shiftDate).length,
    openTasks: taskRows.filter((item) => item.completed !== true).length,
  };
  const workdayPrompt = suppressPromptForSubmittedEod(workday.prompt, reportResult.data?.submitted_at as string | null | undefined);
  return { at: at.toISOString(), shiftDate, shift: workday.holiday ? workday.shift : expectedShift, dayShift: workday.arrangement?.kind === "flexible" ? null : dayShift, arrangement: workday.arrangement, prompt: workdayPrompt, session: restedSession(workday.session, workday.holiday), holiday: workday.holiday, plan: workday.plan, attendance: attendance.attendance, breakPolicy: { worktivityAuthoritative: authoritativeBreaks }, niftySync, signals, tasks: taskRows, taskHistory: historyRows, workspaceSummary: { ...workspace, tasks: taskRows }, evidence: evidenceRows, proposals: proposalsResult.data ?? [], report: reportResult.data };
}
