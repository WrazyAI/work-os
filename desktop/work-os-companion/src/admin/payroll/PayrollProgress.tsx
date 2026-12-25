import type { PayrollReview } from "@wrazy/work-os-shared/payroll/contracts";
import { Skeleton } from "../../LoadingUi";

const PHASES: { phase: NonNullable<PayrollReview["run"]>["progress"]["phase"]; label: string }[] = [
  { phase: "recaps", label: "Recaps" },
  { phase: "activity", label: "Activity" },
  { phase: "evidence", label: "Evidence" },
  { phase: "classify", label: "Screenshots" },
  { phase: "days", label: "Days" },
  { phase: "briefs", label: "Briefs" },
];

/** A run in progress. The previous revision is never shown beside it. */
export function PayrollProgress({ record }: { record: PayrollReview }) {
  const progress = record.run?.progress;
  if (!progress || (progress.status !== "queued" && progress.status !== "running")) return null;
  const found = PHASES.findIndex((item) => item.phase === progress.phase);
  const current = found < 0 ? PHASES.length - 1 : found;
  const percent = progress.days > 0 ? Math.min(100, Math.round((progress.daysDone / progress.days) * 100)) : null;
  const rebuilding = record.token.analysisRevision > 0;
  return <section className="pr-progress" aria-labelledby="payroll-progress-title">
    <h3 id="payroll-progress-title">{rebuilding ? "New draft in progress" : "Audit in progress"}</h3>
    <p>{rebuilding ? "The previous revision stays hidden until this draft is ready." : "Reading evidence and building the payroll review."}</p>
    <div role="status" aria-live="polite">
      <p className="pr-progress-now">{progress.status === "queued" ? "Queued. It has not started yet." : progress.message}</p>
      <div className="pr-progress-track" data-busy={percent === null || undefined} aria-hidden="true">
        <i style={percent === null ? undefined : { transform: `scaleX(${percent / 100})` }} />
      </div>
      <ol>
        {PHASES.map((item, index) => {
          const state = index < current ? "done" : index === current ? "current" : "upcoming";
          return <li key={item.phase} data-state={state} aria-current={state === "current" ? "step" : undefined}>{item.label}</li>;
        })}
      </ol>
      <p className="pr-progress-counts">
        {progress.days > 0 ? <span><b>{progress.daysDone}/{progress.days}</b> days</span> : null}
        {progress.framesClassified > 0 ? <span><b>{progress.framesClassified}</b> screenshots analyzed</span> : null}
        {progress.framesReused > 0 ? <span><b>{progress.framesReused}</b> reused</span> : null}
        {progress.findings > 0 ? <span><b>{progress.findings}</b> flags</span> : null}
        {progress.remaining > 0 ? <span><b>{progress.remaining}</b> recaps pending</span> : null}
      </p>
    </div>
    <p className="pr-note">You can leave this page. The audit continues in the background and the review appears when it is ready.</p>
  </section>;
}

/** The report's own shape while there is nothing true to put in it. */
export function PayrollAuditSkeleton({ label = "Building payroll review" }: { label?: string }) {
  return <div className="pr-skeleton" role="group" aria-busy="true" aria-label={label}>
    <Skeleton className="is-short" /><Skeleton className="is-total" />
    <div>{Array.from({ length: 11 }, (_, index) => <Skeleton key={index} style={{ height: `${58 + (index * 37) % 40}%` }} />)}</div>
    <Skeleton /><Skeleton className="is-short" />
  </div>;
}
