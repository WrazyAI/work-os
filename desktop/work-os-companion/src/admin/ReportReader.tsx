import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { formatWorkOsDateTime, formatWorkOsFullDate, formatWorkOsTime } from "../dateFormat";
import EodSectionIcon from "../EodSectionIcon";
import { eodStructuredFromReport } from "../eodStructured";
import { EodEvidenceIcon } from "../EodEvidenceIcon";
import { EodStructuredReadingView } from "../EodStructuredReadingView";
import { LinkedText } from "../LinkedText";
import { ScreenshotImage } from "../ScreenshotImage";
import ConcernFlag from "./ConcernFlag";
import {
  ADMIN_DETAIL_STALE_MS,
  adminKeys,
  evidenceSourceLabel,
  fetchReportEvidence,
  fetchReportIntervals,
  normalizeEvidence,
  normalizeIntervals,
  statusLabel,
  todayIso,
} from "./data";
import { eodMetricFacts, parseEodMarkdown, type EodDocument, type EodSection } from "./eod";
import { ExitMotion } from "./ExitMotion";
import { filedText, managerVersion, personIdOf, personNameOf, reportDay, reportStatusText, versionText, type Decision } from "./reviewModel";
import { useKept, useSection, type SectionMemory } from "./sectionMemory";
import { one, type ActivityIntervalView, type EvidenceResponse, type EvidenceRow, type WorkOsReportRow } from "./types";
import { AdminButton, Notice } from "./ui";

const SECTIONS = ["Report", "Evidence", "Recaps", "History"] as const;
type ReportSection = typeof SECTIONS[number];
/** Both reads stop at these rows (see `fetchReportEvidence` and `fetchReportIntervals`). */
const EVIDENCE_LIMIT = 100;
const RECAP_LIMIT = 40;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
const webAddress = (url: string | null | undefined) => url && /^https?:\/\//i.test(url) ? url : null;
/** The clock alone on the report's own day, with the date on any other. */
const stamp = (at: string, day: string | null) => todayIso(new Date(at)) === day ? formatWorkOsTime(at) : formatWorkOsDateTime(at);

export function screenshotOf(row: EvidenceRow): { summaryId: string; title: string } | null {
  const shot = one<{ id?: unknown; deleted_at?: unknown }>(row.event?.screenshot);
  if (!shot || shot.deleted_at) return null;
  const summaryId = typeof shot.id === "string" ? shot.id : "";
  return summaryId ? { summaryId, title: row.title } : null;
}

/** Skipping quickly through the queue must not ask the ledger about every
 * report on the way, so the concern read waits until one stays open. */
function useSettled(value: string, delay = 200) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), delay);
    return () => window.clearTimeout(timer);
  }, [delay, value]);
  return settled === value;
}

export function ReportReader({ report, position, total, drafts, saving, error, onStep, onBack, onDecide, onOpenConcerns, onOpenEvidence, onOpenRecaps, memory }: {
  report: WorkOsReportRow;
  position: number;
  total: number;
  /** Decisions with notes typed but not sent. */
  drafts: Decision[];
  saving: Decision | null;
  /** A decision on this report that the server refused. */
  error: string | null;
  onStep: (offset: 1 | -1) => void;
  onBack: () => void;
  onDecide: (decision: Decision) => void;
  onOpenConcerns?: (personId: string, name: string) => void;
  onOpenEvidence?: (personId: string) => void;
  onOpenRecaps?: () => void;
  memory?: SectionMemory;
}) {
  const { slot } = useSection(memory);
  const id = useId();
  // A newly opened report always starts at its own first section.
  const [shown, setShown] = useKept<{ report: string; section: ReportSection }>(slot, "reader", { report: report.id, section: "Report" });
  if (shown.report !== report.id) setShown({ report: report.id, section: "Report" });
  const section = shown.report === report.id ? shown.section : "Report";
  const scroller = useRef<HTMLDivElement | null>(null);
  const settled = useSettled(report.id);
  const personId = personIdOf(report);
  const name = personNameOf(report);
  const view = `${report.id}:${section}`;
  useLayoutEffect(() => { if (scroller.current) scroller.current.scrollTop = 0; }, [view]);

  return (
    <article className="db-page" aria-label={`${name}, ${formatWorkOsFullDate(report.report_date, "no date")}`}>
      <button type="button" className="db-back" onClick={onBack}><ArrowLeft size={17} aria-hidden />All reports</button>
      <header className="db-head">
        <div className="db-who">
          <h2 tabIndex={-1}>{name}</h2>
          <p>{formatWorkOsFullDate(report.report_date, "No date")}<i aria-hidden>·</i>{reportStatusText(report.status)}</p>
        </div>
        {personId && settled ? (
          <ConcernFlag personId={personId} personName={report.person?.display_name} date={report.report_date} onOpen={() => onOpenConcerns?.(personId, name)} />
        ) : null}
        <nav className="db-pager" aria-label="Reports in this view">
          <span aria-live="polite">{position} of {total}</span>
          {/* aria-disabled, not disabled: focus stays put at either end of the queue. */}
          <button type="button" aria-label="Previous report" aria-disabled={position <= 1} onClick={() => { if (position > 1) onStep(-1); }}><ChevronLeft size={18} aria-hidden /></button>
          <button type="button" aria-label="Next report" aria-disabled={position >= total} onClick={() => { if (position < total) onStep(1); }}><ChevronRight size={18} aria-hidden /></button>
        </nav>
      </header>
      <SectionTabs id={id} value={section} onChange={(next) => setShown({ report: report.id, section: next })} />
      <div className="db-scroll" ref={scroller} id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${section}`} tabIndex={0}>
        <div className="db-content" key={view}>
          {section === "Report" ? <ReportBody report={report} />
            : section === "Evidence" ? <EvidenceBody report={report} personId={personId} onOpenEvidence={onOpenEvidence} />
              : section === "Recaps" ? <RecapsBody report={report} personId={personId} onOpenRecaps={onOpenRecaps} />
                : <HistoryBody report={report} />}
        </div>
      </div>
      <footer className="db-decide">
        {error ? <p className="is-error" role="alert">{error}</p>
          : report.status === "pending_review"
            ? <p>{drafts.length ? `Unsent notes kept for ${drafts.map((draft) => draft === "approved" ? "Approve" : "Request changes").join(" and ")}` : ""}</p>
            : <p>{report.status === "draft" ? "Not submitted yet. A report can be decided once the employee submits it."
              : `${reportStatusText(report.status)}${report.reviewed_at ? ` ${formatWorkOsDateTime(report.reviewed_at)}` : ""}`}</p>}
        {report.status === "pending_review" ? (
          <div>
            <AdminButton icon={X} disabled={saving !== null} onClick={() => onDecide("rejected")}>{saving === "rejected" ? "Sending…" : "Request changes"}</AdminButton>
            <AdminButton variant="primary" icon={Check} disabled={saving !== null} onClick={() => onDecide("approved")}>{saving === "approved" ? "Approving…" : "Approve"}</AdminButton>
          </div>
        ) : null}
      </footer>
    </article>
  );
}

function SectionTabs({ id, value, onChange }: { id: string; value: ReportSection; onChange: (next: ReportSection) => void }) {
  const list = useRef<HTMLDivElement | null>(null);
  const mark = useRef<HTMLElement | null>(null);
  // One underline travels between the names. It is measured, so it follows the
  // font, the zoom level and the width of the page.
  useLayoutEffect(() => {
    const bar = list.current;
    if (!bar) return;
    const place = () => {
      const tab = bar.querySelector<HTMLElement>('[aria-selected="true"]');
      if (tab && mark.current) mark.current.style.transform = `translateX(${tab.offsetLeft}px) scaleX(${tab.offsetWidth / 100})`;
    };
    place();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(place);
    for (const tab of bar.querySelectorAll("button")) observer.observe(tab);
    return () => observer.disconnect();
  }, [value]);
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const last = SECTIONS.length - 1;
    const target = ({ ArrowLeft: index ? index - 1 : last, ArrowRight: index === last ? 0 : index + 1, Home: 0, End: last } as Record<string, number>)[event.key];
    if (target === undefined) return;
    event.preventDefault();
    onChange(SECTIONS[target]!);
    list.current?.querySelectorAll<HTMLElement>("button")[target]?.focus();
  };
  return (
    <div className="db-tabs" role="tablist" aria-label="Report sections" ref={list}>
      {SECTIONS.map((label, index) => (
        <button key={label} type="button" role="tab" id={`${id}-${label}`} aria-selected={value === label} aria-controls={`${id}-panel`} tabIndex={value === label ? 0 : -1} onClick={() => onChange(label)} onKeyDown={(event) => onKeyDown(event, index)}>{label}</button>
      ))}
      <i ref={mark} aria-hidden />
    </div>
  );
}

/** A native disclosure. Its body mounts on the first opening, so closed groups
 * never request the images inside them. */
function Disclosure({ title, meta, lead, children }: { title: string; meta?: string; lead?: ReactNode; children: ReactNode }) {
  const [opened, setOpened] = useState(false);
  return (
    <details className="db-fold" onToggle={(event) => { if (event.currentTarget.open) setOpened(true); }}>
      <summary onClick={() => setOpened(true)}>{lead}<b>{title}</b>{meta ? <small>{meta}</small> : null}<ChevronDown size={16} aria-hidden /></summary>
      <div className="db-fold-body">{opened ? children : null}</div>
    </details>
  );
}

function Lines({ section }: { section: EodSection }) {
  return section.lines.length ? (
    <ul>{section.lines.map((line, index) => <li key={index} className={line.kind === "note" ? "is-note" : undefined}><LinkedText text={line.text} /></li>)}</ul>
  ) : <p className="db-quiet">No entry recorded.</p>;
}

const rowsIn = (sections: EodSection[]) => sections.reduce((count, section) => count + section.lines.filter((line) => line.kind === "bullet").length, 0);

function Facts({ document, report }: { document: EodDocument; report: WorkOsReportRow }) {
  const facts = [...document.meta, ...eodMetricFacts(report.metrics)];
  return facts.length ? <dl className="db-facts">{facts.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> : null;
}

function ReportBody({ report }: { report: WorkOsReportRow }) {
  const structured = eodStructuredFromReport(report);
  const text = filedText(report);
  const document = parseEodMarkdown(text);
  const sections = document.sections.filter((section) => section.key !== "evidence");
  const hasFacts = document.meta.length > 0 || eodMetricFacts(report.metrics).length > 0;
  return <>
    {report.manager_notes ? <ManagerNotes text={report.manager_notes} /> : null}
    {structured ? <EodStructuredReadingView report={structured} variant="admin" part="report" /> : <>
      <Facts document={document} report={report} />
      {sections.length ? sections.map((section, index) => (
        <section className="db-legacy" key={`${section.heading}-${index}`} data-kind={section.key}><h3>{section.key === "summary" ? null : <EodSectionIcon heading={section.heading} size={15} />}{section.heading}</h3><Lines section={section} /></section>
      )) : <pre className="db-text">{text.trim() ? <LinkedText text={text.trim()} /> : "No report text was recorded."}</pre>}
    </>}
    {(structured && hasFacts) || document.appendix.length ? (
      <div className="db-folds">
        {structured && hasFacts ? <Disclosure title="Report context"><Facts document={document} report={report} /></Disclosure> : null}
        {document.appendix.length ? (
          <Disclosure title="Full record" meta={plural(rowsIn(document.appendix), "row")}>
            {document.appendix.map((section, index) => <section className="db-legacy" key={`${section.heading}-${index}`}><h4>{section.heading}</h4><Lines section={section} /></section>)}
          </Disclosure>
        ) : null}
      </div>
    ) : null}
    {document.closing ? <p className="db-quiet">{document.closing}</p> : null}
  </>;
}

function ManagerNotes({ text }: { text: string }) {
  return <aside className="db-note"><h3>Manager notes</h3><p><LinkedText text={text} /></p></aside>;
}

function PanelSkeleton({ label }: { label: string }) {
  return <div className="db-lines" role="group" aria-label={label} aria-busy="true">{[0, 1, 2].map((line) => <i key={line} className="skeleton db-bone" />)}</div>;
}

function EvidenceBody({ report, personId, onOpenEvidence }: { report: WorkOsReportRow; personId: string | null; onOpenEvidence?: (personId: string) => void }) {
  const day = reportDay(report);
  const structured = eodStructuredFromReport(report);
  const filed = structured ? [] : parseEodMarkdown(filedText(report)).sections.filter((section) => section.key === "evidence");
  const loom = structured ? null : webAddress(report.loom_url);
  const [preview, setPreview] = useState<{ summaryId: string; title: string } | null>(null);
  const evidence = useQuery<EvidenceResponse>({
    queryKey: adminKeys.reportEvidence(personId ?? "", day ?? ""),
    queryFn: () => fetchReportEvidence(personId!, day!),
    select: normalizeEvidence,
    enabled: Boolean(personId && day),
    staleTime: ADMIN_DETAIL_STALE_MS,
  });
  const rows = evidence.data?.evidence ?? [];
  const sources = [...new Set(rows.map((row) => row.source))];
  return <>
    {structured ? <EodStructuredReadingView report={structured} variant="admin" part="evidence" /> : (
      <section className="db-block">
        <h3>Filed with the report</h3>
        {filed.map((section, index) => <Disclosure key={index} title={section.heading} lead={<EodEvidenceIcon source="evidence" />}><div className="db-legacy"><Lines section={section} /></div></Disclosure>)}
        {loom ? <p><a className="db-link" href={loom} target="_blank" rel="noreferrer">Open the Loom recording<ArrowUpRight size={14} aria-hidden /></a></p> : null}
        {filed.length || loom ? null : <p className="db-quiet">No evidence was filed with this report.</p>}
      </section>
    )}
    <section className="db-block">
      <header><h3>Recorded that day</h3>{rows.length ? <small>{rows.length >= EVIDENCE_LIMIT ? `Newest ${EVIDENCE_LIMIT} records` : plural(rows.length, "record")}</small> : null}</header>
      <p className="db-quiet">Recorded activity gives context. It does not prove attendance, productivity or finished work.</p>
      {!personId || !day ? <p className="db-quiet">This report is not linked to a person and day, so there is nothing to look up.</p>
        : evidence.isPending ? <PanelSkeleton label="Loading evidence" />
          : evidence.isError && !rows.length ? <Notice tone="err" action={<AdminButton onClick={() => void evidence.refetch()}>Try again</AdminButton>}>The evidence for this day did not load.</Notice>
            : sources.length ? <div className="db-folds">{sources.map((source) => {
              const items = rows.filter((row) => row.source === source);
              return (
                <Disclosure key={source} title={evidenceSourceLabel(source)} meta={plural(items.length, "record")} lead={<EodEvidenceIcon source={source} />}>
                  <ul className="db-records">{items.map((row) => <EvidenceItem key={row.id} row={row} day={day} onPreview={setPreview} />)}</ul>
                </Disclosure>
              );
            })}</div> : <p className="db-quiet">No activity was recorded for this day.</p>}
      {personId && onOpenEvidence ? <AdminButton icon={ArrowUpRight} onClick={() => onOpenEvidence(personId)}>See all evidence</AdminButton> : null}
    </section>
    {preview ? <EvidencePreviewDialog preview={preview} onClose={() => setPreview(null)} /> : null}
  </>;
}

function EvidenceItem({ row, day, onPreview }: { row: EvidenceRow; day: string | null; onPreview: (shot: { summaryId: string; title: string }) => void }) {
  const shot = screenshotOf(row);
  const url = webAddress(row.url);
  const correction = row.event?.correction_status;
  const at = row.recorded_at ?? row.created_at;
  const notes = [
    row.ghl?.actorLabel,
    correction && correction !== "none" ? statusLabel(correction) : null,
    at && Number.isFinite(Date.parse(at)) ? stamp(at, day) : null,
  ].filter(Boolean);
  return (
    <li>
      {shot ? (
        <button type="button" className="db-thumb" aria-label={`Open the evidence image for ${row.title}`} onClick={() => onPreview(shot)}>
          <ScreenshotImage summaryId={shot.summaryId} size="thumb" alt="" unavailableLabel="Private" />
        </button>
      ) : null}
      <div>
        {url ? <a className="db-link" href={url} target="_blank" rel="noreferrer">{row.title}<ArrowUpRight size={14} aria-hidden /></a> : <strong>{row.title}</strong>}
        {row.summary ? <p><LinkedText text={row.summary} /></p> : null}
        {notes.length ? <small>{notes.join(" · ")}</small> : null}
      </div>
    </li>
  );
}

function EvidencePreviewDialog({ preview, onClose }: { preview: { summaryId: string; title: string }; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const closeHandler = useRef(onClose);
  closeHandler.current = onClose;
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        event.stopImmediatePropagation();
        closeHandler.current();
        return;
      }
      // The dialog has one focusable control. Keep Tab on it instead of
      // letting focus drift to the page behind.
      if (event.key === "Tab") {
        event.preventDefault();
        closeRef.current?.focus();
      }
    };
    // Capture, so Escape closes the frame and never the report underneath it.
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      previous?.focus();
    };
  }, []);
  return (
    <div className="admin-shot-modal db-frame" role="dialog" aria-modal="true" aria-label={preview.title} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="admin-shot-dialog">
        <header>
          <strong>{preview.title}</strong>
          <button ref={closeRef} type="button" className="admin-shot-close" aria-label="Close evidence image" onClick={onClose}><X size={16} aria-hidden /></button>
        </header>
        <ScreenshotImage summaryId={preview.summaryId} size="preview" alt={`Screenshot: ${preview.title}`} unavailableLabel="This screenshot is not available to your account" />
      </div>
      <ExitMotion layer=".db-frame" />
    </div>
  );
}

const REVIEWED_BY: Record<string, string> = { employee: "by the employee", admin: "by an admin", payroll_auto: "automatically with payroll approval" };

function RecapsBody({ report, personId, onOpenRecaps }: { report: WorkOsReportRow; personId: string | null; onOpenRecaps?: () => void }) {
  const day = reportDay(report);
  const intervals = useQuery({
    queryKey: adminKeys.reportIntervals(personId ?? "", day ?? ""),
    queryFn: () => fetchReportIntervals(personId!, day!),
    select: normalizeIntervals,
    enabled: Boolean(personId && day),
    staleTime: ADMIN_DETAIL_STALE_MS,
  });
  const rows = intervals.data?.intervals ?? [];
  return (
    <section className="db-block">
      <header><h3>Recaps from that day</h3>{rows.length ? <small>{rows.length >= RECAP_LIMIT ? `First ${RECAP_LIMIT} recaps` : plural(rows.length, "recap")}</small> : null}</header>
      {!personId || !day ? <p className="db-quiet">This report is not linked to a person and day, so there is nothing to look up.</p>
        : intervals.isPending ? <PanelSkeleton label="Loading recaps" />
          : intervals.isError && !rows.length ? <Notice tone="err" action={<AdminButton onClick={() => void intervals.refetch()}>Try again</AdminButton>}>The recaps for this day did not load.</Notice>
            : rows.length ? <ol className="db-recaps">{rows.map((row) => <Recap key={row.id} row={row} day={day} />)}</ol>
              : <p className="db-quiet">No recaps were recorded for this day.</p>}
      {onOpenRecaps ? <AdminButton icon={ArrowUpRight} onClick={onOpenRecaps}>See all recaps</AdminButton> : null}
    </section>
  );
}

function Recap({ row, day }: { row: ActivityIntervalView; day: string }) {
  const provenance = [
    row.generatedAt ? `Written ${stamp(row.generatedAt, day)}` : null,
    row.reviewedAt ? `${row.reviewStatus === "amended" ? "Amended" : "Reviewed"} ${stamp(row.reviewedAt, day)}${row.reviewSource ? ` ${REVIEWED_BY[row.reviewSource] ?? ""}` : ""}` : null,
    row.evidenceExpired ? "Screenshots expired" : null,
    row.failureReason,
  ].filter(Boolean);
  return (
    <li>
      <p className="db-recap-meta"><b>{row.label}</b><span data-status={row.reviewStatus}>{row.reviewStatus === "inferred" ? "Not reviewed" : statusLabel(row.reviewStatus)}</span><small>{plural(row.evidenceCount, "evidence item")}</small></p>
      <h4>{row.headline || "No headline was recorded"}</h4>
      {row.detail ? <p>{row.detail}</p> : null}
      {row.employeeFeedback ? <blockquote><b>Employee’s note</b><p>{row.employeeFeedback}</p></blockquote> : null}
      {row.recordedActivity?.length ? (
        <ul>{row.recordedActivity.map((entry, index) => {
          const url = webAddress(entry.url);
          return <li key={entry.eventId ?? index}><span>{entry.relation === "performed" ? "Performed" : "Triggered by their work"}</span>{url ? <a href={url} target="_blank" rel="noreferrer">{entry.description}</a> : entry.description}</li>;
        })}</ul>
      ) : null}
      {provenance.length ? <small className="db-quiet">{provenance.join(" · ")}</small> : null}
    </li>
  );
}

function HistoryBody({ report }: { report: WorkOsReportRow }) {
  const text = filedText(report);
  const edited = managerVersion(report);
  const events = [
    ...(report.versions ?? []).map((version) => ({ id: version.id, at: version.created_at, label: versionText(version.version_kind) })),
    ...(report.reviewed_at ? [{ id: "decision", at: report.reviewed_at, label: reportStatusText(report.status) }] : []),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return <>
    <section className="db-block">
      <header><h3>History</h3>{report.versions?.length ? <small>{plural(report.versions.length, "version")}</small> : null}</header>
      {events.length ? <ol className="db-events">{events.map((event) => <li key={event.id}><b>{event.label}</b><time dateTime={event.at}>{formatWorkOsDateTime(event.at)}</time></li>)}</ol>
        : <p className="db-quiet">No versions were recorded for this report.</p>}
    </section>
    {report.manager_notes ? <ManagerNotes text={report.manager_notes} /> : null}
    <div className="db-folds">
      {edited ? <Disclosure title="Manager version"><pre className="db-text">{edited}</pre></Disclosure> : null}
      {text ? <Disclosure title="Raw report text" meta={report.submitted_markdown ? "As submitted" : "Working draft"}><pre className="db-text">{text}</pre></Disclosure> : null}
    </div>
  </>;
}
