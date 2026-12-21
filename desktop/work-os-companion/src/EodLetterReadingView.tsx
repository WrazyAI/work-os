import { useId, type ReactNode } from "react";
import { ChevronDown, ExternalLink, Lock } from "lucide-react";
import { EodEvidenceIcon } from "./EodEvidenceIcon";
import type { EodEvidenceGroup, EodStructuredReport } from "./eodStructured";
import "./styles/eod-letter.css";

const FIELD_META = [
  { key: "completed", title: "Completed" },
  { key: "inProgress", title: "In progress" },
  { key: "next", title: "Next" },
] as const;

function summaryOwner(report: EodStructuredReport): string {
  if (report.summarySource === "assembled") {
    return report.summaryLead
      ? "Assembled from your entries and recorded activity"
      : "Assembled from your entries";
  }
  if (report.summarySource === "otto") return "Otto · written from your entries and recorded activity";
  return "Summary from your report";
}

function formatAt(value: string | null): string | null {
  if (!value) return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function EvidenceSource({ group }: { group: EodEvidenceGroup }) {
  const count = group.items.length;
  return <details className="eod-letter-reading-source">
    <summary>
      <EodEvidenceIcon source={group.source} />
      <span className="eod-letter-reading-source-label">{group.label || group.source}</span>
      <small>{count} {count === 1 ? "record" : "records"}</small>
      <ChevronDown size={14} className="eod-letter-reading-chevron" aria-hidden />
    </summary>
    {count ? <ul className="eod-letter-reading-records">
      {group.items.map((item, index) => {
        const time = formatAt(item.at);
        return <li key={`${item.id}-${index}`}>
          <div>
            {item.url ? <a href={item.url} target="_blank" rel="noreferrer">{item.title} <ExternalLink size={12} aria-hidden /></a> : <strong>{item.title}</strong>}
            {item.summary ? <p>{item.summary}</p> : null}
            {item.meta ? <small>{item.meta}</small> : null}
          </div>
          {time && item.at ? <time dateTime={item.at}>{time}</time> : null}
        </li>;
      })}
    </ul> : <p className="eod-letter-reading-empty">No records from this source.</p>}
  </details>;
}

/** The employee's finished Letter document. It is the same structured report
 * contract used by the shared reader, typeset as the employee's own filed
 * account. Admin review keeps EodStructuredReadingView unchanged. */
export function EodLetterReadingView({
  report,
  variant = "employee",
  fullRecord = null,
}: {
  report: EodStructuredReport;
  variant?: "employee" | "admin";
  fullRecord?: ReactNode;
}) {
  const id = useId().replace(/:/g, "");
  const owner = summaryOwner(report);
  const ownerText = variant === "admin" ? owner.replace("your entries", "the employee's entries").replace("your report", "the employee's report") : owner;
  return <div className="eod-letter-reading">
    <section className="eod-letter-reading-summary" aria-labelledby={`${id}-summary`}>
      <header>
        <strong id={`${id}-summary`}>Summary</strong>
        {report.summary ? <small>{ownerText}</small> : null}
      </header>
      <p>{report.summary || "No summary was written."}</p>
    </section>

    <div className="eod-letter-reading-sections">
      {FIELD_META.map((meta, index) => {
        const lines = report[meta.key];
        return <section key={meta.key} className="eod-letter-section" aria-labelledby={`${id}-${meta.key}`}>
          <header className="eod-letter-section-head">
            <span className="eod-letter-section-num" aria-hidden>0{index + 1}</span>
            <h3 id={`${id}-${meta.key}`}>{meta.title}</h3>
          </header>
          {lines.length ? <ul className="eod-letter-review-lines">
            {lines.map((line, lineIndex) => <li key={`${line}-${lineIndex}`}>
              <i aria-hidden />
              <span>{line}</span>
            </li>)}
          </ul> : <p className="eod-letter-review-empty">No entry recorded.</p>}
        </section>;
      })}
    </div>

    {report.loomUrl ? <section className="eod-letter-reading-loom" aria-label="Attached recording">
      <EodEvidenceIcon source="loom" />
      <div>
        <strong>Loom recording attached</strong>
        <small>{variant === "employee" ? "Added by you" : "Added by the employee"}</small>
      </div>
      <a href={report.loomUrl} target="_blank" rel="noreferrer">Open recording <ExternalLink size={12} aria-hidden /></a>
    </section> : null}

    <section className="eod-letter-reading-evidence" aria-labelledby={`${id}-evidence`}>
      <header>
        <div>
          <p className="eod-letter-eyebrow">Recorded</p>
          <h3 id={`${id}-evidence`}>Recorded evidence</h3>
        </div>
        <span><Lock size={12} aria-hidden /> Read-only</span>
      </header>
      {report.evidence.length ? <div className="eod-letter-reading-sources">
        {report.evidence.map((group, index) => <EvidenceSource key={`${group.source}-${index}`} group={group} />)}
      </div> : <p className="eod-letter-reading-empty">No evidence was recorded for this report.</p>}
    </section>

    {fullRecord}
  </div>;
}
