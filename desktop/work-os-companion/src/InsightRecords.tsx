import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { formatWorkOsDate, formatWorkOsDateTime } from "./dateFormat";
import { durationLabel, minutesLabel } from "./insights";
import { ScrollFadeRegion } from "./ScrollFadeRegion";
import type { InsightDay, InsightsData } from "./types";

type RecordAction = (reference: InsightDay["references"][number]) => void;
const records = (n: number) => `${n} ${n === 1 ? "record" : "records"}`;
const statusLabel = (value: string) => value.replaceAll("_", " ").replace(/^./, char => char.toUpperCase());

export function RecordLinks({ refs, onReference }: { refs: InsightDay["references"]; onReference: RecordAction }) {
  return <div className="record-links">{refs.map(ref => {
    const key = `${ref.type}:${ref.id}`;
    if (ref.type === "check_in" || ref.type === "evidence") {
      return <div key={key} className="outcome-note"><span>{ref.type === "check_in" ? "Check-in" : "Evidence"}</span>{ref.label}</div>;
    }
    return <button type="button" key={key} onClick={() => onReference(ref)}>
      <span>{ref.type === "task" ? "Task" : "Plan"}</span>{ref.label}<ChevronRight size={15}/>
    </button>;
  })}</div>;
}

export function DailyRecords({ days, onReference, onCorrect }: {
  days: InsightDay[];
  onReference: RecordAction;
  onCorrect: (quality: NonNullable<InsightDay["sessionQuality"]>, date: string) => void;
}) {
  const [date, select] = useState<string>();
  const day = days.find(item => item.date === date) ?? days.at(-1);
  if (!day) return null;
  const quality = day.sessionQuality;
  const needsCorrection = quality?.status === "needs_correction";
  const refs = day.references ?? [];
  return <div className="insight-detail-body daily-records">
    <div className="record-index">
      <div className="record-columns"><span>Date</span><span>Done</span><span>Plan</span><span>Check-ins</span></div>
      <ScrollFadeRegion label="Select a day for exact values" maxHeight={360}>
        {[...days].reverse().map(item => <button type="button" className="record-columns" key={item.date}
          aria-pressed={day.date === item.date} onClick={() => select(item.date)}
          aria-label={`${formatWorkOsDate(item.date)}: ${item.tasksCompleted} completed, ${item.planned ? `${item.plannedCompleted} of ${item.planned} planned` : "no plan"}, ${item.updates} updates${item.sessionQuality?.status === "needs_correction" ? ", needs correction" : ""}`}>
          <span>{formatWorkOsDate(item.date)}{item.sessionQuality?.status === "needs_correction" && <small>Needs correction</small>}</span>
          <strong>{item.tasksCompleted}</strong>
          <span>{item.planned ? `${item.plannedCompleted}/${item.planned}` : "—"}</span>
          <span>{item.updates}</span>
        </button>)}
      </ScrollFadeRegion>
    </div>
    <section className="record-sheet" aria-label="Selected day">
      <h3 aria-live="polite">{formatWorkOsDate(day.date)}</h3>
      {day.goal?.text && <p>{day.goal.text}</p>}
      <dl>
        <div><dt>Tasks finished</dt><dd>{day.tasksCompleted}</dd></div>
        <div><dt>Plan finished</dt><dd>{day.planned ? `${day.plannedCompleted} of ${day.planned}` : "No plan"}</dd></div>
        <div><dt>On time / late</dt><dd>{day.outcomesOnTime ?? "—"} / {day.outcomesLate ?? "—"}</dd></div>
        <div><dt>Carried over</dt><dd>{day.carried ?? day.carryOver}</dd></div>
        <div><dt>Overdue</dt><dd>{day.overdue}</dd></div>
        <div><dt>Check-ins</dt><dd>{day.updates}</dd></div>
        <div><dt>Blocker reports</dt><dd>{day.updatesByKind?.blocked ?? "—"}</dd></div>
        <div><dt>Evidence records</dt><dd>{day.outputEvidence}</dd></div>
      </dl>
      <h4>Session &amp; activity</h4>
      <dl>
        <div><dt>Observed</dt><dd>{durationLabel(day.observedSeconds)}</dd></div>
        <div><dt>Paused</dt><dd>{durationLabel(day.pausedSeconds)}</dd></div>
        <div><dt>App &amp; site time</dt><dd>{day.trackedMinutes == null ? "—" : minutesLabel(day.trackedMinutes)}</dd></div>
        <div><dt>Session</dt><dd>{quality ? statusLabel(quality.status) : "Not recorded"}</dd></div>
      </dl>
      {needsCorrection && <div className="record-correction">
        {quality.message || "Check the recorded session times."}
        {quality.sessionId && <button type="button" onClick={() => onCorrect(quality, day.date)}>Correct session</button>}
      </div>}
      <h4>Linked records · {refs.length}</h4>
      {refs.length ? <ScrollFadeRegion key={day.date} label="Linked records for selected day" maxHeight={320}>
        <RecordLinks refs={refs} onReference={onReference} />
      </ScrollFadeRegion> : <p>No linked records for this day.</p>}
    </section>
  </div>;
}

export function EvidenceSources({ data }: { data: InsightsData }) {
  const { days, totals, freshness, evidenceSources } = data;
  const outputDays = days.filter(day => day.outputEvidence > 0);
  const tracked = days.filter(day => (day.trackedMinutes ?? 0) > 0);
  const trackedMinutes = tracked.reduce((sum, day) => sum + (day.trackedMinutes ?? 0), 0);
  return <div className="source-report">
    <p><strong>{totals.outputEvidence}</strong> evidence {totals.outputEvidence === 1 ? "record" : "records"}{days.length > 1 && ` across ${outputDays.length} of ${days.length} days`}</p>
    <dl>
      <div><dt>Tasks completed</dt><dd>{totals.tasksCompleted}
        <small>{freshness.stale ? "Sync delayed" : "Task history"}{freshness.niftySyncedAt && ` · Updated ${formatWorkOsDateTime(freshness.niftySyncedAt)}`}</small>
      </dd></div>
      {evidenceSources?.length ? evidenceSources.map(source => {
        const status = !source.connected ? "Not connected" : !source.enabled ? "Evidence disabled"
          : !source.verifiedForPerson ? "Account not verified" : "Verified account";
        const showCount = source.evidenceCount > 0 || (source.connected && source.enabled && source.verifiedForPerson);
        return <div key={source.provider}>
          <dt>{source.provider === "ghl" ? "GoHighLevel" : source.provider === "github" ? "GitHub" : source.provider}</dt>
          <dd>{showCount ? <>{records(source.evidenceCount)}<small>{status}</small></> : status}</dd>
        </div>;
      }) : <div><dt>Integrations</dt><dd>Source status unavailable</dd></div>}
      <div><dt>Worktivity app &amp; site time</dt><dd>{tracked.length ? `${minutesLabel(trackedMinutes)} tracked · ${tracked.length} ${tracked.length === 1 ? "day" : "days"}` : "No tracked app time"}
        <small>{freshness.worktivityObservedAt ? `Last observed ${formatWorkOsDateTime(freshness.worktivityObservedAt)}` : "No observation timestamp"}</small>
      </dd></div>
    </dl>
    <p className="ip-note">Evidence records come from connected sources and uploads; they exclude app and site time. App and site time is observed context, never task completion.</p>
  </div>;
}
