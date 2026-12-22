import { ChevronRight } from "lucide-react";
import { formatWorkOsDateTime } from "./dateFormat";
import { minutesLabel } from "./insights";
import type { InsightDay, InsightsData } from "./types";

type RecordAction = (reference: InsightDay["references"][number]) => void;
const records = (n: number) => `${n} ${n === 1 ? "record" : "records"}`;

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
        <small>{freshness.worktivityObservedAt ? `Attendance last observed ${formatWorkOsDateTime(freshness.worktivityObservedAt)}` : "No attendance timestamp"}</small>
      </dd></div>
    </dl>
    <p className="ip-note">Evidence records come from connected sources and uploads; they exclude app and site time. App and site time is observed context, never task completion.</p>
  </div>;
}
