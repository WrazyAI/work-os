import { useId, type ReactNode } from "react";
import { ArrowRight, Check, ChevronDown, CircleDashed, ExternalLink, Lock } from "lucide-react";
import { formatWorkOsFullDate } from "./dateFormat";
import { EodEvidenceIcon } from "./EodEvidenceIcon";
import type { EodEvidenceGroup, EodStructuredReport } from "./eodStructured";
import { LinkedText } from "./LinkedText";
import "./styles/eod-reader.css";

function statusLabel(status: string | null): string | null {
  if (status === "approved") return "Approved";
  if (status === "pending_review" || status === "submitted") return "Pending review";
  if (status === "rejected") return "Changes requested";
  if (status === "draft") return "Draft";
  return null;
}

function formatAt(value: string | null): string | null {
  if (!value) return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function Section({ icon, title, lines }: { icon: ReactNode; title: string; lines: string[] }) {
  return (
    <section className="eod-reading-section">
      <header>
        <span className="eod-reading-section-icon">{icon}</span>
        <h4>{title}</h4>
        <span className="eod-reading-section-count">{lines.length}</span>
      </header>
      {lines.length ? <ul>{lines.map((line, index) => <li key={`${line}-${index}`}><LinkedText text={line} /></li>)}</ul> : <p>No entry recorded.</p>}
    </section>
  );
}

function EvidenceSource({ group }: { group: EodEvidenceGroup }) {
  const count = group.items.length;
  return (
    <details className="eod-reading-source">
      <summary>
        <EodEvidenceIcon source={group.source} />
        <span className="eod-reading-source-label">{group.label || group.source}</span>
        <small>{count} {count === 1 ? "record" : "records"}</small>
        <ChevronDown size={14} className="eod-reading-chevron" aria-hidden />
      </summary>
      {count ? <ul className="eod-reading-records">
        {group.items.map((item) => {
          const time = formatAt(item.at);
          return <li key={item.id}>
            <div>
              {item.url ? <a href={item.url} target="_blank" rel="noreferrer">{item.title} <ExternalLink size={12} aria-hidden /></a> : <strong>{item.title}</strong>}
              {item.summary ? <p><LinkedText text={item.summary} /></p> : null}
              {item.meta ? <small>{item.meta}</small> : null}
            </div>
            {time && item.at ? <time dateTime={item.at}>{time}</time> : null}
          </li>;
        })}
      </ul> : <p className="eod-reading-empty">No records from this source.</p>}
    </details>
  );
}

/** The employee receipt and admin review share the filed content and provenance. */
export function EodStructuredReadingView({
  report,
  variant = "admin",
  personName = null,
  date = null,
  status = null,
  fullRecord = null,
  part = "all",
}: {
  report: EodStructuredReport;
  variant?: "employee" | "admin";
  personName?: string | null;
  date?: string | null;
  status?: string | null;
  fullRecord?: ReactNode;
  /** A reader that gives the report and its evidence separate sections asks for
   * one at a time. */
  part?: "all" | "report" | "evidence";
}) {
  const id = useId();
  const summaryOwner = report.summarySource === "assembled"
    ? report.summaryLead
      ? variant === "employee" ? "Assembled from your entries and recorded activity" : "Assembled from the employee's entries and recorded activity"
      : variant === "employee" ? "Assembled from your entries" : "Assembled from the employee's entries"
    : report.summarySource === "otto"
      ? variant === "employee" ? "Otto · written from your entries and recorded activity" : "Otto · written from the employee's entries and recorded activity"
      : variant === "employee" ? "Summary from your report" : "Summary from the employee's report";
  const statusText = statusLabel(status);

  return (
    <div className="eod-reading" data-variant={variant}>
      {personName || date || statusText ? <div className="eod-reading-meta">
        {personName ? <strong>{personName}</strong> : null}
        {date ? <span>{formatWorkOsFullDate(date)}</span> : null}
        {statusText ? <span>{statusText}</span> : null}
      </div> : null}
      {part === "evidence" ? null : <section className="eod-reading-summary" aria-labelledby={`${id}-summary`}>
        <header>
          <h3 id={`${id}-summary`}>Day summary</h3>
          {summaryOwner && report.summary ? <span>{summaryOwner}</span> : null}
        </header>
        <p>{report.summary ? <LinkedText text={report.summary} /> : "No summary was written."}</p>
      </section>}

      <div className="eod-reading-body">
        {part === "evidence" ? null : <section className="eod-reading-entries" aria-labelledby={`${id}-entries`}>
          <h3 id={`${id}-entries`}>Work update</h3>
          <Section icon={<Check size={15} aria-hidden />} title="Completed" lines={report.completed} />
          <Section icon={<CircleDashed size={15} aria-hidden />} title="In progress" lines={report.inProgress} />
          <Section icon={<ArrowRight size={15} aria-hidden />} title="Next" lines={report.next} />
        </section>}

        {part === "report" ? null : <section className="eod-reading-evidence" aria-labelledby={`${id}-evidence`}>
          <header>
            <h3 id={`${id}-evidence`}>{part === "evidence" ? "Filed with the report" : "Recorded evidence"}</h3>
            <span><Lock size={12} aria-hidden /> Read-only</span>
          </header>
          {report.evidence.length ? (
            <div className="eod-reading-sources">
              {report.evidence.map((group) => <EvidenceSource key={group.source} group={group} />)}
            </div>
          ) : <p className="eod-reading-empty">No evidence was recorded for this report.</p>}
          {report.loomUrl ? <details className="eod-reading-source eod-reading-attachment">
            <summary>
              <EodEvidenceIcon source="loom" />
              <span className="eod-reading-source-label">Loom recording attached</span>
              <ChevronDown size={14} className="eod-reading-chevron" aria-hidden />
            </summary>
            <div className="eod-reading-attachment-body">
              <small>{variant === "employee" ? "Added by you" : "Added by the employee"}</small>
              <a href={report.loomUrl} target="_blank" rel="noreferrer">Open recording <ExternalLink size={12} aria-hidden /></a>
            </div>
          </details> : null}
        </section>}
      </div>

      {fullRecord}
    </div>
  );
}
