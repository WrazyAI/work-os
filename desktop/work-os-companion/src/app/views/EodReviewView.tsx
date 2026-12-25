import { ArrowLeft, FileCheck2 } from "lucide-react";
import { formatWorkOsDate } from "../../dateFormat";
import { EodLetterArchive } from "../../EodLetterArchive";
import { EodSubmittedReport, submittedEodStatus } from "../../EodSubmittedReport";
import { Empty } from "../../SharedUi";
import { EodComposer, EodLoadingState } from "../../taskSurfaces";
import { EodStructuredComposer } from "../../EodStructuredComposer";
import { EodSubmitReceipt } from "../../EodSubmitReceipt";
import { EodScreenshotPanel } from "../../ScreenshotGallery";
import { ANALYSIS_NOTES, DRAFT_NOTES, analysisProgress, dayLoadNotes, reportDayFailure } from "../../eodLoadingProgress";
import { eodStructuredFromReport, type EodCompositionInput } from "../../eodStructured";
import type { DayData, EodHistoryStatus, EodReportsData, EodScreenshotGallery, OutstandingEodDay } from "../../types";
import type { EodScreenshotContext, View } from "../types";
import { Button } from "../../ui/Button";

export interface EodDraftState {
  markdown: string;
  source: "ai" | "deterministic" | "simulated";
  screenshots?: EodScreenshotContext | null;
  screenshotSyncUnavailable?: boolean;
  loom?: { title: string | null; durationSeconds: number | null; createdLocalDate: string | null; verdict: string; url: string } | null;
}

export interface EodPreparingState {
  date: string;
  analyzed: number;
  total: number;
  pending: number | null;
  failed: number;
}

export interface EodGateState {
  gate: string;
  detail: string;
}

export interface EodSubmission {
  date: string;
  queued: boolean;
  report: DayData["report"];
}

function localCalendarDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function todayStatus(report: DayData["report"] | null | undefined, submitted: "submitted" | "approved" | null): EodHistoryStatus | null {
  const status = String(report?.status ?? "");
  if (status === "approved") return "approved";
  if (status === "rejected") return "rejected";
  if (status === "draft") return "draft";
  if (status === "pending_review" || submitted) return "pending_review";
  return null;
}

export function EodReviewView({
  eodDate,
  submission,
  eodLanding,
  reviewSubmittedStatus,
  reviewDay,
  visibleDay,
  reportDayLoading,
  reportDayError,
  reportDayRetrying = false,
  reportDayFailureStatus = null,
  eodGate,
  eodPreparing,
  eodDraft,
  eodRedrafting,
  eodClockedOut,
  screenshotGallery,
  eodScreenshotNotice,
  reviewShiftOpen,
  outstandingDays,
  outstandingLoading = false,
  outstandingError = false,
  eodReports = null,
  eodReportsLoading = false,
  eodReportsError = false,
  eodReportsRetrying = false,
  eodReportsHasMore = false,
  eodReportsMoreLoading = false,
  authorName = null,
  busy,
  onClearEodDate,
  onRetryReportDay,
  onShowAllEods,
  onOpenView,
  onOpenNotifications,
  onSelectOutstandingDay,
  onRetryOutstanding = () => undefined,
  onRetryEodReports = () => undefined,
  onLoadMoreEodReports = () => undefined,
  onRetryEodGate,
  onDraftAnyway,
  onLoomPreview,
  onLoomDraft,
  onRedraft,
  onDeleteDraft,
  onRefine,
  onSubmit,
  onStructuredSave,
  onStructuredSummary,
  onStructuredSubmit,
  onReloadStructured,
  detailsReady,
  onResetSubmitted,
  onHideLanding,
  onCreateDraft,
}: {
  eodDate: string | null;
  submission: EodSubmission | null;
  eodLanding: boolean;
  reviewSubmittedStatus: "submitted" | "approved" | null;
  reviewDay: DayData | null;
  visibleDay: DayData | null;
  reportDayLoading: boolean;
  reportDayError: boolean;
  /** The first read of that day failed and the automatic second one is running. */
  reportDayRetrying?: boolean;
  /** HTTP status of the failed read; null when no response arrived. */
  reportDayFailureStatus?: number | null;
  eodGate: EodGateState | null;
  eodPreparing: EodPreparingState | null;
  eodDraft: EodDraftState | null;
  eodRedrafting: boolean;
  eodClockedOut: boolean;
  screenshotGallery: EodScreenshotGallery | null;
  eodScreenshotNotice: string | null;
  reviewShiftOpen: boolean;
  outstandingDays: OutstandingEodDay[];
  outstandingLoading?: boolean;
  outstandingError?: boolean;
  eodReports?: EodReportsData | null;
  eodReportsLoading?: boolean;
  eodReportsError?: boolean;
  eodReportsRetrying?: boolean;
  eodReportsHasMore?: boolean;
  eodReportsMoreLoading?: boolean;
  authorName?: string | null;
  busy: boolean;
  onClearEodDate: () => void;
  onRetryReportDay: () => void;
  onShowAllEods: () => void;
  onOpenView: (view: View) => void;
  onOpenNotifications: () => void;
  onSelectOutstandingDay: (date: string) => void;
  onRetryOutstanding?: () => void;
  onRetryEodReports?: () => void;
  onLoadMoreEodReports?: () => void;
  onRetryEodGate: () => void;
  onDraftAnyway: () => void;
  onLoomPreview: (url: string, targetDate?: string) => Promise<{
    title: string | null;
    durationSeconds: number | null;
    createdLocalDate: string | null;
    verdict: string;
    usableForDay: boolean;
    metadataAvailable: boolean;
  } | null>;
  onLoomDraft: (loom: { url: string; transcript?: string }) => Promise<{ ok: boolean; message?: string }>;
  onRedraft: () => void;
  onDeleteDraft: () => void;
  onRefine: (markdown: string, feedback: string, annotations?: Array<{ quote: string; comment: string }>) => Promise<boolean>;
  onSubmit: (markdown: string, idempotencyKey: string) => void;
  onStructuredSave: (input: EodCompositionInput) => Promise<"saved" | "queued">;
  onStructuredSummary: (input: EodCompositionInput, onChunk: (text: string) => void, signal: AbortSignal) => Promise<{ source: "otto" | "assembled" }>;
  onStructuredSubmit: (input: EodCompositionInput, idempotencyKey: string) => Promise<"saved" | "queued">;
  onReloadStructured: () => void | Promise<unknown>;
  detailsReady: boolean;
  onResetSubmitted: () => void;
  onHideLanding: () => void;
  onCreateDraft: () => void;
}) {
  const structuredReview = eodStructuredFromReport(reviewDay?.report);
  const filedReport = submission ? submission.report : reviewDay?.report;
  const filedStatus = submission
    ? submission.queued ? null : submittedEodStatus(filedReport)
    : detailsReady && !eodLanding ? reviewSubmittedStatus : null;
  const todayDate = visibleDay?.shiftDate || localCalendarDate();
  const todayReportStatus = todayStatus(visibleDay?.report, submittedEodStatus(visibleDay?.report));
  const selectedHistorical = Boolean(eodDate && eodDate !== todayDate);
  const reportStatus = String(reviewDay?.report?.status ?? "");
  // Rebuilding a returned report files it as a draft again but keeps the review
  // on record until it is resubmitted, so the manager's request stays visible.
  const returnedReport = reportStatus === "rejected" || (reportStatus === "draft" && Boolean(reviewDay?.report?.reviewed_at));
  const returnedFeedback = returnedReport
    ? {
      managerNotes: typeof reviewDay?.report?.manager_notes === "string" ? reviewDay.report.manager_notes : null,
      reviewedAt: typeof reviewDay?.report?.reviewed_at === "string" ? reviewDay.report.reviewed_at : null,
    }
    : null;

  const analysis = eodPreparing ? analysisProgress(eodPreparing, screenshotGallery) : null;

  const openDate = (date: string) => {
    if (!date) return;
    if (date === todayDate) {
      onClearEodDate();
      onHideLanding();
      return;
    }
    onSelectOutstandingDay(date);
  };

  return <main className="page">
    {eodDate && !submission && !reviewSubmittedStatus && !eodLanding && <div className="eod-day-context">
      <Button icon={ArrowLeft} onClick={onClearEodDate}>Back to today</Button>
      <span>EOD for {formatWorkOsDate(eodDate)}.</span>
    </div>}
    {filedStatus ? <EodSubmittedReport
      status={filedStatus}
      markdown={filedReport?.submitted_markdown ?? filedReport?.markdown}
      report={filedReport}
      date={submission?.date ?? reviewDay?.shiftDate ?? ""}
      authorName={authorName}
      focusReceipt={Boolean(submission)}
      onAllEods={submission ? onResetSubmitted : onShowAllEods}
      onToday={() => { if (submission) onResetSubmitted(); onClearEodDate(); onOpenView("day"); }}
    />
      : submission ? <EodSubmitReceipt queued={submission.queued} date={submission.date} onAllEods={onResetSubmitted} />
        : eodDate && reportDayLoading ? <EodLoadingState key={eodDate} title="Loading that day…" detail={`Fetching the recorded work for ${formatWorkOsDate(eodDate)}.`} notes={dayLoadNotes(reportDayRetrying)} stage={reportDayRetrying ? "retry" : "first"} />
          : eodDate && reportDayError ? <section className="panel"><Empty title="That day could not be loaded" body={reportDayFailure({ status: reportDayFailureStatus })} /><div className="today-actions"><Button onClick={onRetryReportDay}>Try again</Button></div></section>
            : reviewDay?.report && !detailsReady ? <EodLoadingState title="Loading your report…" detail={`Fetching the ${eodDate ? "recorded" : "structured"} draft${eodDate ? "" : " and today’s recorded work"}.`} notes={dayLoadNotes(false)} />
              : eodGate ? <section className="panel eod-letter-state"><div className="eod-letter-state-mark"><FileCheck2 size={20} aria-hidden /></div><Empty
                title={eodGate.gate === "no_tasks" ? "No tasks submitted for this day" : "No work activity recorded"}
                body={eodGate.detail}
              /><div className="today-actions"><Button onClick={() => onOpenView("tasks")}>Open Tasks</Button><Button onClick={onRetryEodGate}>{eodRedrafting ? "Checking…" : "Try again"}</Button></div></section>
                : eodPreparing && !eodDraft ? <EodLoadingState
                  title="Preparing Worktivity analysis…"
                  detail={`Step 1 of 2. Checking ${eodDate ? "that day’s" : "today’s"} screenshots.`}
                  progress={analysis?.text}
                  meter={analysis?.meter}
                  notes={ANALYSIS_NOTES}
                  stage={String(analysis?.meter?.value ?? "finding")}
                  onDraftAnyway={onDraftAnyway}
                />
                  : reviewDay?.report && eodRedrafting && !eodDraft ? <EodLoadingState title="Drafting your EOD…" detail={`Step 2 of 2. Checking ${eodDate ? "that day’s" : "today’s"} recorded work and writing a draft for you to review.`} notes={DRAFT_NOTES} />
                    : reviewDay?.report && !eodLanding && (!eodRedrafting || eodDraft) ? (structuredReview ? <EodStructuredComposer
                      key={String(reviewDay.report.id)}
                      reportId={String(reviewDay.report.id)}
                      reportDate={reviewDay.shiftDate ?? eodDate ?? null}
                      structured={structuredReview}
                      dayLabel={eodDate ? formatWorkOsDate(eodDate) : "today"}
                      authorName={authorName}
                      returnedFeedback={returnedFeedback}
                      clockedOut={eodClockedOut}
                      shiftOpen={reviewShiftOpen}
                      loomEnabled={visibleDay?.access?.featureFlags?.loom_updates === true}
                      onOpenDashboard={() => onOpenView("day")}
                      onSave={onStructuredSave}
                      onWriteSummary={onStructuredSummary}
                      onSubmit={onStructuredSubmit}
                      onReload={onReloadStructured}
                      onRedraft={onRedraft}
                      onDelete={["draft", "rejected"].includes(String(reviewDay.report.status)) && !reviewDay.report.submitted_at ? onDeleteDraft : undefined}
                      onShowAllEods={onShowAllEods}
                      screenshots={screenshotGallery && ((screenshotGallery.processed ?? 0) > 0 || (screenshotGallery.pending ?? 0) > 0 || (screenshotGallery.viewable?.length ?? 0) > 0) ? (portalTarget) => <>
                        {eodScreenshotNotice ? <p className="eod-screenshot-unavailable" role="status">Screenshot context: {eodScreenshotNotice}</p> : null}
                        {eodDraft?.screenshotSyncUnavailable ? <p className="eod-screenshot-unavailable" role="status">Screenshot context was unavailable for this draft. It uses the recorded work only.</p> : null}
                        <details className="eod-screenshot-context" open={false}>
                          <summary>{(screenshotGallery.processed ?? 0)} screenshot sample{(screenshotGallery.processed ?? 0) === 1 ? "" : "s"} analyzed for this day{(screenshotGallery.pending ?? 0) > 0 ? ` · ${screenshotGallery.pending} still analyzing` : ""}</summary>
                          <div className="eod-screenshot-body"><p>Sampled activity context only. It does not prove task completion, effort, or output quality.</p><EodScreenshotPanel context={eodDraft?.screenshots ?? null} gallery={screenshotGallery} portalTarget={portalTarget} /></div>
                        </details>
                      </> : null}
                    /> : <EodComposer
                      initialMarkdown={eodDraft?.markdown ?? String(reviewDay.report.markdown ?? "")}
                      source={eodDraft?.source ?? "deterministic"}
                      dayLabel={eodDate ? formatWorkOsDate(eodDate) : "today"}
                      returnedFeedback={returnedFeedback}
                      redrafting={eodRedrafting}
                      clockedOut={eodClockedOut}
                      screenshotContext={eodDraft?.screenshots ?? null}
                      screenshotGallery={screenshotGallery}
                      screenshotSyncUnavailable={eodDraft?.screenshotSyncUnavailable === true}
                      screenshotNotice={eodScreenshotNotice}
                      preparing={eodPreparing}
                      onDraftAnyway={onDraftAnyway}
                      loomEnabled={visibleDay?.access?.featureFlags?.loom_updates === true}
                      loomAttached={eodDraft?.loom ?? null}
                      onLoomPreview={(url) => onLoomPreview(url, reviewDay?.shiftDate)}
                      onLoomDraft={onLoomDraft}
                      busy={busy}
                      onRedraft={onRedraft}
                      onDelete={["draft", "rejected"].includes(String(reviewDay.report.status)) && !reviewDay.report.submitted_at ? onDeleteDraft : undefined}
                      shiftOpen={reviewShiftOpen}
                      onOpenDashboard={() => onOpenView("day")}
                      onRefine={onRefine}
                      onSubmit={onSubmit}
                    />)
                      : <EodLetterArchive
                        todayDate={todayDate}
                        selectedDate={eodDate}
                        todayReportStatus={todayReportStatus}
                        history={eodReports}
                        historyLoading={eodReportsLoading}
                        historyError={eodReportsError}
                        historyRetrying={eodReportsRetrying}
                        historyHasMore={eodReportsHasMore}
                        historyMoreLoading={eodReportsMoreLoading}
                        onLoadMoreHistory={onLoadMoreEodReports}
                        outstandingDays={outstandingDays}
                        outstandingLoading={outstandingLoading}
                        outstandingError={outstandingError}
                        shiftOpen={reviewShiftOpen}
                        busy={busy}
                        redrafting={eodRedrafting}
                        authorName={authorName}
                        onRetryHistory={onRetryEodReports}
                        onRetryOutstanding={onRetryOutstanding}
                        onSelectReport={(row) => openDate(row.date)}
                        onSelectOutstandingDay={onSelectOutstandingDay}
                        onSelectDate={openDate}
                        onCreateDraft={onCreateDraft}
                        onOpenToday={() => openDate(todayDate)}
                        onOpenView={onOpenView}
                        onOpenNotifications={onOpenNotifications}
                      />}
  </main>;
}
