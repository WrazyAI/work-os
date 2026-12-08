import { Gauge, TriangleAlert, Wallet } from "lucide-react";
import type { PayrollReview } from "@wrazy/work-os-shared/payroll/contracts";
import { AdminCard } from "../ui";

const PHASES: { phase: NonNullable<PayrollReview["run"]>["progress"]["phase"]; label: string }[] = [
  { phase: "recaps", label: "Recaps" },
  { phase: "activity", label: "Activity" },
  { phase: "evidence", label: "Evidence" },
  { phase: "classify", label: "Frames" },
  { phase: "days", label: "Days" },
  { phase: "briefs", label: "Briefs" },
];

export function PayrollProgress({ record }: { record: PayrollReview }) {
  const progress = record.run?.progress;
  if (!progress || progress.status === "done") return null;
  const failed = progress.status === "failed";
  const canceled = progress.status === "canceled";
  const message = failed
    ? (record.status === "ready" ? `Latest re-analysis did not finish: ${progress.message} The published analysis is unchanged.`
      : `Audit did not finish: ${progress.message} Re-analyze this period to try again.`)
    : canceled ? "Audit was canceled."
      : progress.status === "queued" ? "Queued — waiting for the payroll worker." : progress.message;
  const activeIndex = PHASES.findIndex((item) => item.phase === progress.phase);
  const currentIndex = activeIndex < 0 ? PHASES.length - 1 : activeIndex;
  const percent = progress.days > 0 ? Math.min(100, Math.round((progress.daysDone / progress.days) * 100)) : null;
  const rebuilding = record.token.analysisRevision > 0;
  return <AdminCard icon={Gauge} title={failed ? "Analysis interrupted" : canceled ? "Analysis canceled" : rebuilding ? "New draft in progress" : "Audit in progress"}
    detail={failed || canceled ? undefined : rebuilding ? "The previous revision stays hidden until this draft is ready." : "Reading evidence and building the payroll review."}>
    <div className="payroll-native-progress" role="status" aria-live="polite">
      <p>{message}</p>
      <div className={`payroll-native-progress-track${percent === null ? " is-indeterminate" : ""}`} aria-hidden="true">
        <i style={percent === null ? undefined : { width: `${percent}%` }} />
      </div>
      <ol className="payroll-native-progress-phases">
        {PHASES.map((item, index) => {
          const state = failed || canceled ? (index <= currentIndex ? "interrupted" : "upcoming")
            : index < currentIndex ? "done" : index === currentIndex ? "current" : "upcoming";
          return <li key={item.phase} data-state={state} aria-current={state === "current" ? "step" : undefined}>
            <span aria-hidden="true" />{item.label}
          </li>;
        })}
      </ol>
      <div className="payroll-native-progress-counts">
        {progress.days > 0 ? <span><b>{progress.daysDone}/{progress.days}</b> days</span> : null}
        {progress.framesClassified > 0 ? <span><b>{progress.framesClassified}</b> frames classified</span> : null}
        {progress.framesReused > 0 ? <span><b>{progress.framesReused}</b> reused</span> : null}
        {progress.findings > 0 ? <span><b>{progress.findings}</b> flags</span> : null}
        {progress.remaining > 0 ? <span><b>{progress.remaining}</b> recaps pending</span> : null}
      </div>
      <p className="admin-quiet">You can leave this page. The audit continues in the background and the review appears when it is ready.</p>
    </div>
  </AdminCard>;
}

export function PayrollAuditSkeleton() {
  return <div className="payroll-native-skeleton" aria-busy="true" aria-label="Building payroll review">
    <AdminCard icon={Wallet} title="Hours" detail="Recorded time reconciled against the schedule and evidence.">
      <div className="payroll-native-skeleton-hours">
        <div><i className="payroll-native-skeleton-line short" /><i className="payroll-native-skeleton-line title" /><i className="payroll-native-skeleton-line" /></div>
        <div><i className="payroll-native-skeleton-line" /><div className="payroll-native-skeleton-stats">{[0, 1, 2].map((item) => <i key={item} />)}</div></div>
      </div>
    </AdminCard>
    <AdminCard icon={TriangleAlert} title="Needs attention" detail="Loading findings">
      {[0, 1, 2, 3].map((row) => <div className="payroll-native-skeleton-row" key={row}>
        <div><i className="payroll-native-skeleton-line short" /><i className="payroll-native-skeleton-line" /><i className="payroll-native-skeleton-line" /></div>
        <i className="payroll-native-skeleton-button" />
      </div>)}
    </AdminCard>
  </div>;
}
