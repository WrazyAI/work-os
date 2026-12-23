import { useEffect, useRef } from "react";
import { AlertCircle, Archive, ArrowLeft, ChevronDown, ChevronRight, FileText, MessageSquareText } from "lucide-react";
import { formatWorkOsDateTime, formatWorkOsLetterDate } from "./dateFormat";
import { CheckedMoment } from "./CheckedMoment";
import { EodLetterReadingView } from "./EodLetterReadingView";
import { EodLetterStamp } from "./EodLetterArt";
import EodReportDocument from "./EodReportDocument";
import { eodStructuredFromReport } from "./eodStructured";
import { parseEodMarkdown } from "@wrazy/work-os-shared/eod-document";
import "./styles/eod-letter.css";

/** Compact day reads carry only submitted_at; a rejected report remains editable. */
export function submittedEodStatus(report: Record<string, unknown> | null | undefined): "submitted" | "approved" | null {
  if (report?.status === "approved") return "approved";
  if (report?.status === "submitted") return "submitted";
  if (report?.status !== "draft" && report?.status !== "rejected" && report?.submitted_at) return "submitted";
  return null;
}

export function EodSubmittedReport({
  status,
  markdown,
  report,
  date,
  authorName = null,
  focusReceipt = false,
  onAllEods,
  onToday,
}: {
  status: "submitted" | "approved";
  markdown?: unknown;
  report?: Record<string, unknown> | null;
  date: string;
  authorName?: string | null;
  focusReceipt?: boolean;
  onAllEods: () => void;
  onToday: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusReceipt) heading.current?.focus();
  }, [focusReceipt]);
  const content = typeof markdown === "string" ? markdown.trim() : "";
  const structuredReport = eodStructuredFromReport(report);
  const document = parseEodMarkdown(content);
  const hasParsedDocument = Boolean(document.summary?.lines.some((line) => line.text)
    || document.sections.some((section) => section.lines.some((line) => line.kind === "bullet")));
  const managerNotes = typeof report?.manager_notes === "string" ? report.manager_notes.trim() : "";
  const reviewedAt = typeof report?.reviewed_at === "string" && Number.isFinite(Date.parse(report.reviewed_at)) ? report.reviewed_at : null;
  // Resubmitting clears the review but keeps its note, so an undated note on a
  // waiting report belongs to the version the manager returned.
  const earlierFeedback = status === "submitted" && !reviewedAt;
  const feedbackTitle = status === "approved" ? "Manager notes" : earlierFeedback ? "Earlier feedback" : "Manager feedback";
  const reviewedLabel = reviewedAt ? formatWorkOsDateTime(reviewedAt) : null;

  return <section className="eod-letter eod-letter-reading-page" aria-label="Submitted EOD">
    <nav className="eod-letter-reading-nav" aria-label="EOD navigation">
      <button type="button" className="quiet-action" onClick={onAllEods}><ArrowLeft size={14} aria-hidden="true" /> All EODs</button>
      <button type="button" className="quiet-action" onClick={onToday}>Return to today <ChevronRight size={14} aria-hidden="true" /></button>
    </nav>
    <article className="eod-letter-sheet eod-letter-reading-sheet">
      <header className="eod-letter-head">
        <div className="eod-letter-titleblock">
          <h2 className="eod-letter-date"><time dateTime={date}>{formatWorkOsLetterDate(date)}</time></h2>
          <p className="eod-letter-byline">
            {authorName ? <><span>{authorName}</span><span aria-hidden>→</span></> : null}
            <span>Manager</span>
          </p>
        </div>
        <EodLetterStamp />
      </header>

      <section className="eod-letter-reading-outcome" aria-labelledby="eod-submitted-heading">
        <CheckedMoment />
        <div>
          <h2 id="eod-submitted-heading" ref={heading} tabIndex={-1}>{status === "approved" ? "EOD approved" : "EOD submitted"}</h2>
          <p>{status === "approved" ? "Your report is approved by your manager." : "Your report is with your manager."}</p>
        </div>
      </section>

      {managerNotes ? <aside className={`eod-letter-feedback${status === "approved" ? " is-approved" : ""}`} aria-label={feedbackTitle}>
        {status === "approved" ? <MessageSquareText aria-hidden /> : <AlertCircle aria-hidden />}
        <div>
          <strong>{feedbackTitle}</strong>
          <p>{managerNotes}</p>
          {reviewedLabel ? <small>Reviewed {reviewedLabel}</small> : earlierFeedback ? <small>From before you resubmitted</small> : null}
        </div>
      </aside> : reviewedLabel ? <p className="eod-letter-reading-reviewed">Reviewed {reviewedLabel}</p> : null}

      <div className="eod-letter-reading-document">
        {structuredReport ? <EodLetterReadingView
          key={date}
          report={structuredReport}
          variant="employee"
          fullRecord={content ? <details className="eod-letter-reading-fullrecord">
            <summary>
              <span className="eod-report-index-mark" aria-hidden><Archive size={15} /></span>
              <span className="eod-report-index-title">Full recorded day</span>
              <ChevronDown size={15} className="eod-report-chevron" aria-hidden />
            </summary>
            <div><EodReportDocument markdown={content} alreadyShown={[
              structuredReport.summary, ...structuredReport.completed, ...structuredReport.inProgress, ...structuredReport.next,
            ]} /></div>
          </details> : null}
        /> : content ? hasParsedDocument ? <>
          <EodReportDocument markdown={content} collapseEvidence />
          <details className="eod-letter-reading-fullrecord">
            <summary>
              <span className="eod-report-index-mark" aria-hidden><FileText size={15} /></span>
              <span className="eod-report-index-title">Report text</span>
              <ChevronDown size={15} className="eod-report-chevron" aria-hidden />
            </summary>
            <div className="eod-letter-reading-text">{content}</div>
          </details>
        </> : <article className="eod-letter-reading-text" aria-label="End-of-day report">{content}</article> : <p className="eod-letter-reading-unavailable">The submitted report’s text is not available in this view.</p>}
      </div>
    </article>
  </section>;
}
