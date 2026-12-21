import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { formatWorkOsDateTime } from "./dateFormat";
import { RecordLinks } from "./InsightRecords";
import {
  comparablePeriod,
  dailyPlanProgress,
  formatInsightDayHeading,
  formatInsightDuration,
  formatInsightMonthDay,
  formatInsightPeriod,
  insightAppTime,
  insightComparisonRows,
  planStatusLabel,
} from "./insights";
import type { InsightDay, InsightsData } from "./types";

type RecordReference = InsightDay["references"][number];
type RecordAction = (reference: RecordReference) => void;
type CorrectionAction = (quality: NonNullable<InsightDay["sessionQuality"]>, date: string) => void;

const tasksWord = (count: number) => `${count} ${count === 1 ? "task" : "tasks"}`;
const checkInsWord = (count: number) => `${count} ${count === 1 ? "check-in" : "check-ins"}`;

function formatRecordDate(date: string): string {
  const parsed = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(parsed);
}

function provenanceLabel(value: string | null | undefined): string | null {
  switch (value) {
    case "employee": return "Written by you";
    case "ai_draft": return "Drafted with Otto";
    case "suggested": return "Suggested by Otto";
    case "accepted_suggestion": return "Accepted suggestion";
    case "employee_edited": return "Edited by you";
    default: return value ? value.replaceAll("_", " ").replace(/^./, (char) => char.toUpperCase()) : null;
  }
}

function breakSourceLabel(value: InsightDay["breakFreshness"]): string {
  switch (value) {
    case "observed": return "Worktivity observed";
    case "stale": return "Stale Worktivity observation";
    case "manual": return "Manual break entry";
    case "unknown": return "Unknown break source";
    default: return "Not recorded";
  }
}

function sessionStatusLabel(value: string | null | undefined): string {
  switch (value) {
    case "needs_correction": return "Needs correction";
    case "corrected": return "Corrected";
    case "valid": return "Valid";
    case "none": return "Not recorded";
    default: return value ? value.replaceAll("_", " ").replace(/^./, (char) => char.toUpperCase()) : "Not recorded";
  }
}

function planProgressLabel(day: InsightDay): string {
  const plan = dailyPlanProgress(day);
  if (plan.state === "none") return "No plan recorded";
  if (plan.state === "empty") return "No planned tasks recorded";
  return `${plan.completed} of ${plan.planned} planned (${plan.percent}%)`;
}

function formatShare(value: number, total: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((value / total) * 100)));
}

function AppRows({ apps, total }: { apps: Array<{ name: string; minutes: number }>; total: number }) {
  return (
    <ul className="ip-app-list">
      {apps.map((app) => {
        const share = formatShare(app.minutes, total);
        return (
          <li key={app.name}>
            <span className="ip-app-name">{app.name}</span>
            <i className="ip-app-track" aria-hidden="true"><b style={{ width: `${Math.max(app.minutes > 0 ? 2 : 0, share)}%` }} /></i>
            <span className="ip-app-share">{share}%</span>
            <strong>{formatInsightDuration(app.minutes * 60)}</strong>
          </li>
        );
      })}
    </ul>
  );
}

export function DayRecordPanel({
  day,
  days,
  onSelectDate,
  onReference,
  onCorrect,
  onOpenDailyBreakdown,
  onOpenAppTime,
}: {
  day: InsightDay;
  days: InsightDay[];
  onSelectDate: (date: string) => void;
  onReference: RecordAction;
  onCorrect: CorrectionAction;
  onOpenDailyBreakdown: () => void;
  onOpenAppTime: () => void;
}) {
  const index = days.findIndex((item) => item.date === day.date);
  const previous = index > 0 ? days[index - 1] : null;
  const next = index >= 0 && index < days.length - 1 ? days[index + 1] : null;
  const plan = dailyPlanProgress(day);
  const refs = day.references ?? [];
  const checkInRefs = refs.filter((reference) => reference.type === "check_in");
  const otherRefs = refs.filter((reference) => reference.type !== "check_in");
  const quality = day.sessionQuality;
  const needsCorrection = quality?.status === "needs_correction";
  const provenance = provenanceLabel(day.goal?.provenance);
  const appShareTotal = Math.max(Number(day.trackedMinutes ?? 0), 0);

  return (
    <div className="ip-record-panel">
      <div className="ip-record-nav">
        <button type="button" className="ip-round-button" aria-label="Previous day" disabled={!previous} onClick={() => previous && onSelectDate(previous.date)}>
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <strong className="ip-record-date">{formatRecordDate(day.date)}</strong>
        <button type="button" className="ip-round-button" aria-label="Next day" disabled={!next} onClick={() => next && onSelectDate(next.date)}>
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      </div>

      <section className="ip-record-section">
        <h3>Daily focus</h3>
        {day.goal?.text ? <p className="ip-record-focus">{day.goal.text}</p> : <p>No focus recorded for this day.</p>}
        {provenance ? <p className="ip-record-meta">{provenance}</p> : null}
      </section>

      <section className="ip-record-section">
        <h3>Plan progress</h3>
        {day.planStatus !== "none" ? <p className="ip-record-plan-status">{planStatusLabel(day.planStatus)}</p> : null}
        {plan.state === "recorded" ? (
          <p><b>{plan.completed} of {plan.planned}</b> planned tasks completed ({plan.percent}%)</p>
        ) : plan.state === "empty" ? (
          <p>No planned tasks recorded for this plan.</p>
        ) : (
          <p>No plan recorded for this day.{day.tasksCompleted > 0 ? ` ${tasksWord(day.tasksCompleted)} completed.` : ""}</p>
        )}
        {plan.outsidePlan ? (
          <p className="ip-record-outside">{plan.outsidePlan} additional {plan.outsidePlan === 1 ? "task" : "tasks"} completed outside the plan.</p>
        ) : null}
        {Number(day.deferred ?? 0) > 0 ? <p>{day.deferred} plan {day.deferred === 1 ? "item" : "items"} deferred.</p> : null}
        {day.planAdherence ? (
          <dl className="ip-record-dl ip-record-dl-compact">
            <div><dt>Selected plan items</dt><dd>{day.planAdherence.selected}</dd></div>
            <div><dt>Selected completed</dt><dd>{day.planAdherence.selectedCompleted}</dd></div>
            <div><dt>Deferred</dt><dd>{day.planAdherence.deferred}</dd></div>
            <div><dt>Removal proposed</dt><dd>{day.planAdherence.removalProposed}</dd></div>
          </dl>
        ) : null}
      </section>

      <section className="ip-record-section">
        <h3>Tasks completed · {day.tasksCompleted}</h3>
        <dl className="ip-record-dl">
          <div><dt>On time</dt><dd>{day.outcomesOnTime == null ? "—" : day.outcomesOnTime}</dd></div>
          <div><dt>Late</dt><dd>{day.outcomesLate == null ? "—" : day.outcomesLate}</dd></div>
          <div><dt>Overdue at close</dt><dd>{day.overdue}</dd></div>
          <div><dt>Carried over</dt><dd>{day.carried ?? day.carryOver}</dd></div>
          <div><dt>Deferred</dt><dd>{day.deferred ?? 0}</dd></div>
          <div><dt>Created without a due date</dt><dd>{day.unplanned ?? 0}</dd></div>
        </dl>
        <p className="ip-note">Only completed tasks with a due date count as on time or late; undated work is not classified.</p>
      </section>

      <section className="ip-record-section">
        <h3>Check-ins · {day.updates}</h3>
        {day.updatesByKind ? (
          <dl className="ip-record-dl ip-record-dl-compact">
            <div><dt>Progress</dt><dd>{day.updatesByKind.progress}</dd></div>
            <div><dt>Starts</dt><dd>{day.updatesByKind.starting}</dd></div>
            <div><dt>Completion claims</dt><dd>{day.updatesByKind.completionClaim}</dd></div>
            <div><dt>Blockers</dt><dd>{day.updatesByKind.blocked}</dd></div>
            <div><dt>Priority changes</dt><dd>{day.updatesByKind.priorityChange}</dd></div>
            <div><dt>Unplanned work reports</dt><dd>{day.updatesByKind.unplannedWork}</dd></div>
          </dl>
        ) : null}
        {checkInRefs.length ? (
          <ul className="ip-inline-records">
            {checkInRefs.map((reference) => <li key={reference.id}>{reference.label}</li>)}
          </ul>
        ) : day.updates > 0 ? (
          <p>Check-in details are not included in this day's linked records.</p>
        ) : <p>No check-ins recorded.</p>}
        <p className="ip-note">Blocker reports are recorded check-ins, not confirmed unresolved blockers.</p>
      </section>

      <section className="ip-record-section">
        <h3>Session time · {formatInsightDuration(day.observedSeconds)}</h3>
        <dl className="ip-record-dl">
          <div><dt>Observed</dt><dd>{formatInsightDuration(day.observedSeconds)}</dd></div>
          <div><dt>Paused</dt><dd>{formatInsightDuration(day.pausedSeconds)}</dd></div>
          <div><dt>Break source</dt><dd>{breakSourceLabel(day.breakFreshness)}</dd></div>
          <div><dt>Session</dt><dd>{sessionStatusLabel(quality?.status)}</dd></div>
          <div><dt>Corrections</dt><dd>{day.sessionCorrections ?? 0}</dd></div>
          <div><dt>App &amp; site time</dt><dd>{day.trackedMinutes == null ? "Not recorded" : formatInsightDuration(day.trackedMinutes * 60)}</dd></div>
        </dl>
        <p className="ip-note">Recorded app time is separate from clocked sessions.</p>
        {needsCorrection && quality ? (
          <div className="ip-correction" role="status">
            <strong>Needs correction</strong>
            <p>{quality.message || "Check the recorded session times before duration can be reported."}</p>
            {quality.sessionId ? <button type="button" className="ip-primary-button" onClick={() => onCorrect(quality, day.date)}>Correct session</button> : null}
          </div>
        ) : null}
      </section>

      <section className="ip-record-section">
        <h3>App &amp; site time</h3>
        {day.trackedMinutes == null ? (
          <p>Not recorded for this day.</p>
        ) : appShareTotal <= 0 ? (
          <p>No tracked app or site time recorded for this day.</p>
        ) : (
          <>
            <p><b>{formatInsightDuration(appShareTotal * 60)}</b> recorded by Worktivity</p>
            {day.topApps?.length ? (
              <AppRows apps={day.topApps} total={appShareTotal} />
            ) : (
              <p>App names were not included in this day's Worktivity summary.</p>
            )}
          </>
        )}
        <p className="ip-note">App and site time is observed context, not a productivity measure, and does not confirm task completion.</p>
        <button type="button" className="ip-link-button" onClick={onOpenAppTime}>Open app time <ArrowUpRight size={15} aria-hidden="true" /></button>
      </section>

      <section className="ip-record-section">
        <h3>Linked records · {refs.length}</h3>
        {refs.length ? (
          <>
            <p className="ip-note">Task and plan links open their historical record. Evidence stays inline.</p>
            {otherRefs.length ? <RecordLinks refs={otherRefs} onReference={onReference} /> : <p>Check-ins appear above.</p>}
          </>
        ) : <p>No linked records for this day.</p>}
        <button type="button" className="ip-more" onClick={onOpenDailyBreakdown}>All days <ArrowRight size={16} aria-hidden="true" /></button>
      </section>
    </div>
  );
}

export function DailyBreakdownPanel({
  data,
  selectedDate,
  onSelectDay,
}: {
  data: InsightsData;
  selectedDate: string;
  onSelectDay: (date: string) => void;
}) {
  const planned = Number(data.totals.planned ?? 0);
  const plannedCompleted = Number(data.totals.plannedCompleted ?? 0);
  const percent = planned > 0 ? Math.round((plannedCompleted / planned) * 100) : null;
  const rows = [...data.days].reverse();
  return (
    <div className="ip-daily-panel">
      <p className="ip-dialog-intro"><b>{formatInsightPeriod(data.from, data.through)}</b> · {percent === null ? "No planned tasks recorded in this period" : `${plannedCompleted} of ${planned} planned tasks completed (${percent}%)`}</p>
      <p className="ip-dialog-sub">Newest first · select a day to open its record.</p>
      {rows.length ? (
        <div className="ip-day-table" role="group" aria-label="Daily breakdown, newest first">
          <div className="ip-day-row ip-day-row-head" aria-hidden="true">
            <span>Date</span><span>Tasks</span><span>Plan</span><span>Session</span><span className="ip-col-checkins">Check-ins</span><span />
          </div>
          {rows.map((day) => {
            const plan = dailyPlanProgress(day);
            return (
              <button
                key={day.date}
                type="button"
                className={`ip-day-row${day.date === selectedDate ? " is-selected" : ""}`}
                data-date={day.date}
                aria-label={`${formatInsightDayHeading(day.date)}, ${day.date.slice(0, 4)}: ${tasksWord(day.tasksCompleted)} completed, ${planProgressLabel(day)}, ${formatInsightDuration(day.observedSeconds)} in sessions, ${checkInsWord(day.updates)}`}
                onClick={() => onSelectDay(day.date)}
              >
                <span className="ip-day-date">{formatInsightMonthDay(day.date)}</span>
                <span>{day.tasksCompleted}</span>
                <span>{plan.state === "recorded" ? `${plan.completed} / ${plan.planned}` : "—"}</span>
                <span>{formatInsightDuration(day.observedSeconds)}</span>
                <span className="ip-col-checkins">{day.updates}</span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      ) : <p>No days were returned for this period.</p>}
    </div>
  );
}

function comparisonBarWidth(row: ReturnType<typeof insightComparisonRows>[number], side: "current" | "previous"): number {
  const value = side === "current" ? row.barCurrent : row.barPrevious;
  if (value === null || !Number.isFinite(value) || value <= 0) return 0;
  if (row.kind === "ratio" || row.kind === "percent") return Math.min(100, Math.max(0, value));
  const max = Math.max(row.barCurrent ?? 0, row.barPrevious ?? 0, 1);
  return Math.min(100, Math.max(0, (value / max) * 100));
}

export function ComparePeriodsPanel({ data }: { data: InsightsData }) {
  const comparison = comparablePeriod(data);
  const rows = insightComparisonRows(data);
  return (
    <div className="ip-compare-panel">
      <p className="ip-dialog-intro">
        <b>{formatInsightPeriod(data.from, data.through)}</b>
        {comparison ? <> compared with <b>{formatInsightPeriod(comparison.from, comparison.through)}</b></> : null}
      </p>
      {!comparison ? <p className="ip-dialog-sub">No earlier period available to compare. Current period values are shown without a change.</p> : null}
      <p className="ip-dialog-sub">Raw totals and percentages stay on their own scales. More hours, check-ins or app time is context, not a better score.</p>
      <div className="ip-compare-list">
        {rows.map((row) => {
          const currentWidth = comparisonBarWidth(row, "current");
          const previousWidth = comparisonBarWidth(row, "previous");
          return (
            <section className="ip-compare-item" key={row.key} aria-labelledby={`ip-compare-${row.key}`}>
              <div className="ip-compare-head">
                <h3 id={`ip-compare-${row.key}`}>{row.label}</h3>
                {row.deltaDisplay ? <span className="ip-compare-delta">{row.deltaDisplay}</span> : null}
              </div>
              <div
                className="ip-compare-lines"
                role="img"
                aria-label={`${row.label}: current ${row.currentDisplay}${row.comparable ? `, previous ${row.previousDisplay}` : ", no earlier period"}`}
              >
                <div className="ip-compare-line is-current">
                  <span>Current</span>
                  <i className="ip-compare-track" aria-hidden="true">{currentWidth > 0 ? <b style={{ width: `${currentWidth}%` }} /> : null}</i>
                  <strong>{row.currentDisplay}</strong>
                </div>
                <div className="ip-compare-line is-previous">
                  <span>Previous</span>
                  <i className="ip-compare-track" aria-hidden="true">{previousWidth > 0 ? <b style={{ width: `${previousWidth}%` }} /> : null}</i>
                  <strong>{row.previousDisplay}</strong>
                </div>
              </div>
              {row.currentDetail || row.previousDetail ? (
                <p className="ip-compare-detail">{row.currentDetail ?? row.currentDisplay}{row.previousDetail ? ` · Previous: ${row.previousDetail}` : ""}</p>
              ) : null}
              {row.note ? <p className="ip-compare-note">{row.note}</p> : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function AppTimePanel({ data }: { data: InsightsData }) {
  const summary = insightAppTime(data.days);
  const listedMinutes = summary.apps.reduce((sum, app) => sum + app.minutes, 0);
  const residual = Math.max(0, summary.trackedMinutes - listedMinutes);
  const apps = residual > 0 ? [...summary.apps, { name: "Other apps/sites", minutes: residual }] : summary.apps;
  const days = [...data.days].reverse();
  const observedLabel = formatInsightDuration(Number(data.totals.observedSeconds ?? 0));
  return (
    <div className="ip-app-panel">
      <p className="ip-dialog-intro"><b>{formatInsightPeriod(data.from, data.through)}</b> · Worktivity app and site time</p>
      <p className="ip-dialog-sub">
        {data.freshness.worktivityObservedAt
          ? `Last observed ${formatWorkOsDateTime(data.freshness.worktivityObservedAt)}.`
          : "No Worktivity observation timestamp recorded."}
        {" "}Recorded app time is separate from clocked sessions (session time: {observedLabel}) and does not establish task completion.
      </p>
      {summary.trackedMinutes <= 0 ? (
        <div className="ip-app-empty">
          <p><b>No Worktivity app or site time recorded</b> for this period.</p>
          <p>Missing app time is not treated as zero activity, and an unavailable provider status does not mean the account is disconnected.</p>
        </div>
      ) : (
        <>
          <p className="ip-app-total"><strong>{formatInsightDuration(summary.trackedMinutes * 60)}</strong> recorded by Worktivity across {summary.daysTracked} of {data.days.length} {data.days.length === 1 ? "day" : "days"}</p>
          <section className="ip-record-section">
            <h3>Apps and sites</h3>
            {apps.length ? <AppRows apps={apps} total={summary.trackedMinutes} /> : <p>App names were not included in the Worktivity summaries for this period.</p>}
            <p className="ip-note">Daily Worktivity summaries include each day's top apps; this period view sums the stored app rows. App and site time is observed context, not a productivity measure.</p>
          </section>
          <section className="ip-record-section">
            <h3>By day</h3>
            <div className="ip-app-days">
              {days.map((day) => {
                const minutes = day.trackedMinutes;
                if (minutes == null) {
                  return <div key={day.date} className="ip-app-day is-missing"><span>{formatInsightMonthDay(day.date)}</span><span>Not recorded</span></div>;
                }
                if (minutes <= 0) {
                  return <div key={day.date} className="ip-app-day is-zero"><span>{formatInsightMonthDay(day.date)}</span><span>0h 00m</span><small>No tracked app or site time</small></div>;
                }
                return (
                  <details key={day.date} className="ip-app-day">
                    <summary>
                      <span>{formatInsightMonthDay(day.date)}</span>
                      <strong>{formatInsightDuration(minutes * 60)}</strong>
                      <small>{day.topApps?.length ? day.topApps.slice(0, 2).map((app) => app.name).join(" · ") : "App names not recorded"}</small>
                    </summary>
                    <div className="ip-app-day-body">
                      {day.topApps?.length ? <AppRows apps={day.topApps} total={minutes} /> : <p>App names were not included in this day's Worktivity summary.</p>}
                      <p className="ip-note">Session time this day: {formatInsightDuration(day.observedSeconds)}. App time is separate.</p>
                    </div>
                  </details>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
