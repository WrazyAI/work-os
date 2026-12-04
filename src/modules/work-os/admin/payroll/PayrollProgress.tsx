import type { PayrollReview } from "@/modules/work-os/payroll/contracts";
import { Skeleton } from "../ui";

const PHASES: { phase: NonNullable<PayrollReview["run"]>["progress"]["phase"]; label: string }[] = [
  { phase: "recaps", label: "Recaps" },
  { phase: "activity", label: "Activity" },
  { phase: "evidence", label: "Evidence" },
  { phase: "classify", label: "Frames" },
  { phase: "days", label: "Days" },
  { phase: "briefs", label: "Briefs" },
];

export function PayrollProgress({ review }: { review: PayrollReview }) {
  const progress = review.run?.progress;
  if (!progress || progress.status === "done") return null;
  const failed = progress.status === "failed";
  const canceled = progress.status === "canceled";
  const message = failed
    ? (review.status === "ready"
      ? `Latest re-analysis did not finish: ${progress.message} The published analysis is unchanged.`
      : `Audit did not finish: ${progress.message} Re-analyze this period to try again.`)
    : canceled ? "Audit was canceled."
      : progress.status === "queued" ? "Queued — waiting for the payroll worker." : progress.message;
  const activeIndex = PHASES.findIndex((item) => item.phase === progress.phase);
  const currentIndex = activeIndex < 0 ? PHASES.length - 1 : activeIndex;
  const percent = progress.days > 0 ? Math.min(100, Math.round((progress.daysDone / progress.days) * 100)) : null;
  const rebuilding = review.token.analysisRevision > 0;
  return <section className="payroll-progress-card" role="status" aria-live="polite">
    <div className="payroll-progress-head">
      <div>
        <span className="payroll-label">{failed ? "Analysis interrupted" : canceled ? "Analysis canceled" : rebuilding ? "New draft in progress" : "Audit in progress"}</span>
        <p>{message}</p>
        {!failed && !canceled && rebuilding ? <p>The previous revision stays hidden until this draft is ready.</p> : null}
      </div>
      {percent !== null ? <strong className="payroll-progress-percent">{percent}%</strong> : null}
    </div>
    <div className={`payroll-progress-track${percent === null ? " is-indeterminate" : ""}`} aria-hidden="true">
      <i style={percent === null ? undefined : { width: `${percent}%` }} />
    </div>
    <ol className="payroll-progress-phases" aria-label="Audit phases">
      {PHASES.map((item, index) => {
        const state = failed || canceled ? (index <= currentIndex ? "interrupted" : "upcoming")
          : index < currentIndex ? "done" : index === currentIndex ? "current" : "upcoming";
        return <li key={item.phase} data-state={state} aria-current={state === "current" ? "step" : undefined}>
          <span aria-hidden="true" />{item.label}
        </li>;
      })}
    </ol>
    <div className="payroll-progress-counts">
      {progress.days > 0 ? <span><b>{progress.daysDone}/{progress.days}</b> days</span> : null}
      {progress.framesClassified > 0 ? <span><b>{progress.framesClassified}</b> frames classified</span> : null}
      {progress.framesReused > 0 ? <span><b>{progress.framesReused}</b> reused</span> : null}
      {progress.findings > 0 ? <span><b>{progress.findings}</b> flags</span> : null}
      {progress.remaining > 0 ? <span><b>{progress.remaining}</b> recaps pending</span> : null}
    </div>
    <p className="payroll-progress-note">You can leave this page. The audit continues in the background and the review appears when it is ready.</p>
  </section>;
}

export function PayrollReviewSkeleton() {
  return <div className="payroll-review-skeleton" aria-busy="true" aria-label="Building payroll review">
    <section className="payroll-panel payroll-loading-card">
      <div className="payroll-loading-head">
        <div><Skeleton className="h-3 w-24" /><Skeleton className="mt-2 h-7 w-52" /></div>
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="payroll-loading-hours">
        <div><Skeleton className="h-3 w-28" /><Skeleton className="mt-3 h-10 w-44" /><Skeleton className="mt-3 h-3 w-full" /></div>
        <div><Skeleton className="h-3 w-full" /><div className="payroll-loading-stats">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-14 w-full" />)}</div></div>
      </div>
    </section>
    <section className="payroll-panel payroll-loading-card">
      <div className="payroll-loading-head"><div><Skeleton className="h-4 w-36" /><Skeleton className="mt-2 h-3 w-64" /></div></div>
      {[0, 1, 2, 3].map((row) => <div className="payroll-loading-row" key={row}>
        <div><Skeleton className="h-3 w-40" /><Skeleton className="mt-2 h-3 w-full" /><Skeleton className="mt-2 h-3 w-3/4" /></div>
        <Skeleton className="h-8 w-24" />
      </div>)}
    </section>
  </div>;
}
