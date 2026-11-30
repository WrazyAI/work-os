"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { payrollBriefText } from "@wrazy/work-os-shared/payroll/briefs";
import { payrollFullDate, payrollFullDateTime, payrollTimeLabel } from "@wrazy/work-os-shared/payroll/dates";
import type {
  PayrollCitation, PayrollCitationSummary, PayrollEvidenceCard, PayrollRecapEvidence,
} from "@/modules/work-os/payroll/contracts";
import { payrollApi } from "./api";

const FINDING_LABELS: Record<string, string> = {
  inactivity: "Inactivity", break: "Unpaid break", outside_window: "Outside schedule",
  unverified_gap: "Unverified coverage", low_evidence: "Low evidence",
  activity_during_break: "Activity during break", break_mismatch: "Conflicting break records",
  possible_work: "Possible work", manual_adjustment: "Manual adjustment", no_work: "No recorded work",
  no_schedule: "Schedule correction", no_session: "Missing session", timezone_changed: "Time zone changed",
  source_conflict: "Source conflict",
};

function fallbackLabel(citation: PayrollCitation): string {
  if (citation.type === "interval") return "Recap · source unavailable";
  if (citation.type === "task") return "Task · source unavailable";
  if (citation.type === "output") return "Output · source unavailable";
  if (citation.type === "day") return "Payroll day · source unavailable";
  if (citation.type === "finding") return "Payroll finding · source unavailable";
  if (citation.type === "brief") return `Week ${citation.id} brief`;
  if (citation.type === "approval") return "Payroll approval";
  return "Evidence source unavailable";
}

function safeHref(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function statusTone(value: string | null | undefined): "ok" | "warn" | "neutral" {
  if (!value) return "neutral";
  const text = value.toLowerCase();
  if (text.includes("inferred") || text.includes("unavailable") || text.includes("needs")) return "warn";
  if (text.includes("confirmed") || text.includes("reviewed") || text.includes("receipt") || text.includes("completed")) return "ok";
  return "neutral";
}

export function PayrollSources({ reviewId, citations, labels }: {
  reviewId: string; citations: PayrollCitation[]; labels?: Record<string, PayrollCitationSummary>;
}) {
  const [open, setOpen] = useState<PayrollCitation | null>(null);
  if (!citations.length) return null;
  return <>
    <details className="payroll-sources">
      <summary>Sources ({citations.length})</summary>
      <ul>{citations.map((citation) => {
        const summary = labels?.[`${citation.type}:${citation.id}`];
        return <li key={`${citation.type}:${citation.id}:${citation.revision}`}>
          <button type="button" className="payroll-source-link" onClick={() => setOpen(citation)}>
            {summary?.label ?? fallbackLabel(citation)}
          </button>
          {summary?.title ? <span className="payroll-source-title">{summary.title}</span> : null}
          {summary?.status ? <span className="payroll-source-state" data-tone={statusTone(summary.status)}>{summary.status}</span> : null}
        </li>;
      })}</ul>
    </details>
    {open ? <PayrollEvidenceDialog key={`${open.type}:${open.id}:${open.revision}`} reviewId={reviewId} citation={open} onClose={() => setOpen(null)} /> : null}
  </>;
}

export function PayrollEvidenceDialog({ reviewId, citation, onClose }: {
  reviewId: string; citation: PayrollCitation; onClose: () => void;
}) {
  const [card, setCard] = useState<PayrollEvidenceCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    void payrollApi.citation(reviewId, citation, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setCard(result); })
      .catch((issue) => { if (!controller.signal.aborted) setError((issue as Error).message); });
    return () => controller.abort();
  }, [reviewId, citation]);
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, []);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { onClose(); return; }
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const summary = card?.summary;
  if (typeof document === "undefined") return null;
  return createPortal(<div className="payroll-overlay payroll-evidence-overlay" role="dialog" aria-modal="true" aria-labelledby="payroll-evidence-title" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div ref={dialogRef} className="payroll-dialog payroll-evidence-dialog">
      <div className="payroll-dialog-head payroll-evidence-head">
        <div>
          <p className="payroll-kicker">Evidence source</p>
          <h3 id="payroll-evidence-title">{summary?.label ?? fallbackLabel(citation)}</h3>
        </div>
        <button ref={closeRef} type="button" onClick={onClose}>Close</button>
      </div>
      {!card && !error ? <div className="payroll-evidence-loading" role="status">
        <span className="payroll-skeleton-row"><i /><i /></span>
        <span className="payroll-skeleton-row"><i /><i /></span>
        <span className="payroll-skeleton-row"><i /><i /></span>
      </div> : null}
      {error ? <p className="payroll-blocker" role="alert">{error}</p> : null}
      {card ? <PayrollEvidenceCardView card={card} /> : null}
      {card?.kind === "recap" && card.recap.reviewVersion !== citation.revision ? <p className="payroll-blocker">
        This recap changed after the brief cited revision {citation.revision}; showing revision {card.recap.reviewVersion}.
      </p> : null}
      <p className="payroll-footnote">Source revision {citation.revision} · read from this payroll review’s frozen evidence.</p>
    </div>
  </div>, document.body);
}

export function PayrollEvidenceCardView({ card }: { card: PayrollEvidenceCard }) {
  if (card.kind === "recap") return <RecapEvidenceCard recap={card.recap} />;
  if (card.kind === "task") {
    const href = safeHref(card.task.url);
    return <section className="payroll-evidence-card">
      <h4>{card.task.title}</h4>
      <p className="payroll-quiet">{card.task.completed ? "Completed" : card.task.status} {card.task.dueDate ? `· due ${payrollFullDate(card.task.dueDate)}` : ""}</p>
      {href ? <a className="payroll-link" href={href} rel="noreferrer">Open task</a> : null}
    </section>;
  }
  if (card.kind === "output") {
    const href = safeHref(card.output.artifactUrl);
    return <section className="payroll-evidence-card">
      <h4>{card.output.title}</h4>
      <p className="payroll-quiet">{card.output.provider} · {payrollFullDateTime(card.output.occurredAt)} · {card.output.evidenceClass.replaceAll("_", " ")}</p>
      <p>{card.output.summary || "No summary was recorded for this output."}</p>
      {href ? <a className="payroll-link" href={href} target="_blank" rel="noreferrer">Open output</a> : null}
    </section>;
  }
  if (card.kind === "day") return <section className="payroll-evidence-card">
    <h4>{payrollFullDate(card.day.date)}</h4>
    <div className="payroll-evidence-grid">
      <span><b>{card.day.minutes.recommended}</b> payable min</span>
      <span><b>{card.day.minutes.recorded}</b> recorded</span>
      <span><b>{card.day.minutes.held}</b> held</span>
      <span><b>{card.day.findings.length}</b> flags</span>
    </div>
    {card.day.blockers.length ? <ul className="payroll-evidence-list">{card.day.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul> : null}
    {card.day.findings.length ? <ul className="payroll-evidence-list">{card.day.findings.map((finding) => <li key={finding.key}><strong>{FINDING_LABELS[finding.kind] ?? finding.kind}</strong> · {finding.reason}</li>)}</ul> : null}
  </section>;
  if (card.kind === "finding") return <section className="payroll-evidence-card">
    <h4>{FINDING_LABELS[card.finding.kind] ?? card.finding.kind}</h4>
    <p className="payroll-quiet">{payrollFullDate(card.finding.date)} · {card.finding.minutes} min · {card.finding.status.replaceAll("_", " ")}</p>
    <p>{card.finding.reason}</p>
  </section>;
  if (card.kind === "brief") return <section className="payroll-evidence-card">
    <h4>{card.brief.title || `Week ${card.brief.week} progress brief`}</h4>
    <p>{payrollBriefText(card.brief.summary) || "No summary was recorded."}</p>
    {card.brief.themes.length ? <ul className="payroll-evidence-list">{card.brief.themes.map((theme, index) => <li key={index}><strong>{payrollBriefText(theme.heading)}</strong> {payrollBriefText(theme.detail)}</li>)}</ul> : null}
    {card.brief.gaps.length ? <ul className="payroll-evidence-list">{card.brief.gaps.map((gap, index) => <li key={index}>{payrollBriefText(gap)}</li>)}</ul> : null}
  </section>;
  if (card.kind === "approval") return <section className="payroll-evidence-card">
    <h4>{card.approval.identity.displayName || "Payroll"} receipt</h4>
    <p className="payroll-quiet">{payrollFullDateTime(card.approval.approvedAt, card.approval.period.timezone)} · {card.approval.totals.approved} approved minutes</p>
    <p>Receipt {card.approval.snapshotHash.slice(0, 16)} · revision {card.approval.revision}</p>
    <a className="payroll-link" href={`/work-os/admin/payroll/approvals/${encodeURIComponent(card.approval.id)}/print`}>Open approved record</a>
  </section>;
  return <section className="payroll-evidence-card">
    <h4>Source unavailable</h4>
    <p>{card.reason}</p>
  </section>;
}

function RecapEvidenceCard({ recap }: { recap: PayrollRecapEvidence }) {
  const status = recap.reviewSource === "payroll_auto" ? "Payroll reviewed"
    : recap.reviewStatus === "amended" ? "Employee corrected"
      : recap.reviewStatus === "confirmed" ? "Employee confirmed" : "AI-inferred, not reviewed";
  return <section className="payroll-evidence-card payroll-recap-evidence">
    <div className="payroll-recap-head">
      <h4>{recap.headline || "Activity recap"}</h4>
      <span className="payroll-pill" data-tone={statusTone(status)}>{status}</span>
    </div>
    {recap.detail ? <p>{recap.detail}</p> : <p className="payroll-empty">No recap text was recorded for this interval.</p>}
    {recap.activities.length ? <section className="payroll-evidence-section">
      <h5>Observed activity</h5>
      <ul className="payroll-evidence-list">{recap.activities.map((activity) => <li key={activity}>{activity}</li>)}</ul>
    </section> : null}
    {recap.workflow.length > 1 ? <p className="payroll-quiet"><strong>Flow:</strong> {recap.workflow.join(" → ")}</p> : null}
    {recap.employeeFeedback ? <section className="payroll-evidence-note"><strong>Employee note</strong><p>{recap.employeeFeedback}</p></section> : null}
    {recap.uncertainties.length ? <section className="payroll-evidence-section">
      <h5>Limits noted in the recap</h5>
      <ul className="payroll-evidence-list">{recap.uncertainties.map((note) => <li key={note}>{note}</li>)}</ul>
    </section> : null}
    <details className="payroll-evidence-section payroll-evidence-disclosure">
      <summary>Evidence · {recap.evidence.length} {recap.evidence.length === 1 ? "frame" : "frames"}</summary>
      {recap.evidence.length ? <ul className="payroll-evidence-frames">{recap.evidence.map((frame, index) => <li key={`${frame.summaryId ?? index}-${frame.capturedAt}`}>
        <span className="payroll-quiet">{payrollTimeLabel(frame.capturedAt, recap.timezone)}</span>
        {frame.visibleApp ? <strong>{frame.visibleApp}</strong> : null}
        <span>{frame.frameSummary || "Frame retained without a text summary."}</span>
        {frame.usedInModel ? <em>used in recap</em> : null}
        {!frame.retained ? <em>image expired</em> : null}
      </li>)}</ul> : <p className="payroll-quiet">{recap.evidenceExpired ? "Screenshots expired under the 30-day retention policy. The recap text is kept." : "No frames are linked to this recap."}</p>}
      {recap.coverage?.framesAnalyzed != null ? <p className="payroll-footnote">{recap.coverage.framesRecorded != null && recap.coverage.framesRecorded > recap.coverage.framesAnalyzed
        ? `${recap.coverage.framesAnalyzed} of ${recap.coverage.framesRecorded} frames analyzed`
        : `${recap.coverage.framesAnalyzed} frame${recap.coverage.framesAnalyzed === 1 ? "" : "s"} analyzed`}</p> : null}
    </details>
    {recap.reviewedAt ? <p className="payroll-footnote">Reviewed {payrollFullDateTime(recap.reviewedAt, recap.timezone)} · revision {recap.reviewVersion}</p> : null}
  </section>;
}
