import { useId, type ReactNode } from "react";
import { Check, ChevronDown, CircleDashed, CornerDownRight, ExternalLink, Lock } from "lucide-react";
import { EodEvidenceIcon } from "./EodEvidenceIcon";
import type { EodEvidenceGroup, EodStructuredReport } from "./eodStructured";
import "./styles/eod-report.css";

const FIELD_META = [
  { key: "completed", title: "Completed today" },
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
  // Clearing the author and re-signing the entries is what an employee's own
  // edit does. Older and imported summaries carry no signature.
  return report.summarySignature ? "Written by you" : "Summary from your report";
}

function formatAt(value: string | null): string | null {
  if (!value) return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function EvidenceSource({ group }: { group: EodEvidenceGroup }) {
  const count = group.items.length;
  return <details className="eod-report-source">
    <summary>
      <span className="eod-report-source-mark"><EodEvidenceIcon source={group.source} /></span>
      <span className="eod-report-source-label">{group.label || group.source}</span>
      <small>{count} {count === 1 ? "record" : "records"}</small>
      <ChevronDown size={15} className="eod-report-chevron" aria-hidden />
    </summary>
    {count ? <ul className="eod-report-records">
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
    </ul> : <p className="eod-report-empty eod-report-source-empty">No records from this source.</p>}
  </details>;
}

function Lane({ kind, title, lines }: { kind: "progress" | "next"; title: string; lines: string[] }) {
  const Icon = kind === "progress" ? CircleDashed : CornerDownRight;
  return <section className={`eod-report-lane is-${kind}`} aria-label={title}>
    <header className="eod-report-lane-head">
      <span className="eod-report-lane-mark" aria-hidden><Icon size={15} /></span>
      <h3>{title}</h3>
      <span className="eod-report-lane-count">{lines.length}</span>
    </header>
    {lines.length
      ? <ul className="eod-report-lane-list">{lines.map((line, index) => <li key={`${line}-${index}`}>{line}</li>)}</ul>
      : <p className="eod-report-empty">No entry recorded.</p>}
  </section>;
}

/** The employee's finished report. It keeps the same structured contract used
 * by the shared reader, typeset as the employee's own filed account. Admin
 * review keeps EodStructuredReadingView unchanged. */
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
  const ownerText = variant === "admin" ? owner.replace("your entries", "the employee's entries").replace("your report", "the employee's report").replace("by you", "by the employee") : owner;
  const completed = report.completed;
  const progress = report.inProgress;
  const next = report.next;
  const completedTitle = FIELD_META[0].title;

  return <div className="eod-report eod-letter-reading" data-variant={variant}>
    <section className="eod-report-lead" aria-label="Summary">
      <p className="eod-report-lead-text">{report.summary || "No summary was written."}</p>
      {report.summary ? <p className="eod-report-provenance">{ownerText}</p> : null}
    </section>

    <section className="eod-report-block eod-report-completed" aria-labelledby={`${id}-completed`}>
      <header className="eod-report-block-head">
        <span className="eod-report-mark is-completed" aria-hidden><Check size={16} strokeWidth={2.7} /></span>
        <h3 id={`${id}-completed`}>{completedTitle}</h3>
        <span className="eod-report-count">{completed.length}</span>
      </header>
      {completed.length
        ? <div className="eod-report-groups is-single">
          <div className="eod-report-group">
            <ul className="eod-report-task-list">
              {completed.map((line, index) => <li key={`${line}-${index}`} className="eod-report-task">
                <span className="eod-report-check" aria-hidden><Check size={12} strokeWidth={3} /></span>
                <span className="eod-report-task-title">{line}</span>
              </li>)}
            </ul>
          </div>
        </div>
        : <p className="eod-report-empty">No entry recorded.</p>}
    </section>

    <div className="eod-report-lanes">
      <Lane kind="progress" title={FIELD_META[1].title} lines={progress} />
      <Lane kind="next" title={FIELD_META[2].title} lines={next} />
    </div>

    {report.loomUrl ? <section className="eod-report-loom" aria-label="Attached recording">
      <span className="eod-report-loom-mark"><EodEvidenceIcon source="loom" /></span>
      <div className="eod-report-loom-copy">
        <strong>Loom recording attached</strong>
        <small>{variant === "employee" ? "Added by you" : "Added by the employee"}</small>
      </div>
      <a href={report.loomUrl} target="_blank" rel="noreferrer">Open recording <ExternalLink size={12} aria-hidden /></a>
    </section> : null}

    <section className="eod-report-evidence" aria-labelledby={`${id}-evidence`}>
      <header className="eod-report-index-head">
        <h3 id={`${id}-evidence`}>Recorded evidence</h3>
        <span className="eod-report-readonly"><Lock size={12} aria-hidden /> Read-only</span>
      </header>
      {report.evidence.length ? <div className="eod-report-sources">
        {report.evidence.map((group, index) => <EvidenceSource key={`${group.source}-${index}`} group={group} />)}
      </div> : <p className="eod-report-empty">No evidence was recorded for this report.</p>}
    </section>

    {fullRecord}
  </div>;
}
