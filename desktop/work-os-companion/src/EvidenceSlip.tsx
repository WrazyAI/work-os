import { ArrowUpRight, ChevronLeft, ChevronRight, ListChecks, Paperclip } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { EvidencePrint, EvidenceSourceIcon } from "./EvidencePrints";
import { evidenceTimeLabel, type EvidenceRecord } from "./evidenceJournal";
import type { TaskEvidenceRecord } from "@wrazy/work-os-shared/completion-evidence";

export interface EvidenceRecordActions {
  onPreview?: ((attachment: TaskEvidenceRecord) => void) | undefined;
  onOpenTask?: ((task: { id: string; title: string }) => void) | undefined;
}

/** The postmark prints the page's own date. It says when the record is filed,
 * never that anyone checked it. */
function postmarkParts(day: string) {
  const date = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return {
    monthDay: new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(date),
    year: String(date.getUTCFullYear()),
  };
}

export function EvidenceArt({ record, day }: { record: EvidenceRecord; day: string }) {
  const postmark = postmarkParts(day);
  return <div className="evidence-art" data-stock={record.stock}>
    <EvidencePrint stock={record.stock} mirrored={record.number % 2 === 0} />
    <span className="evidence-number"><span aria-hidden="true">№ {String(record.number).padStart(3, "0")}</span><span className="sr-only">Record number {record.number}</span></span>
    {postmark && <div className="evidence-postmark" aria-hidden="true">WRAZY HQ<strong>{postmark.monthDay}</strong>{postmark.year}</div>}
  </div>;
}

export function EvidenceByline({ record }: { record: EvidenceRecord }) {
  return <span className="evidence-byline">{record.sourceLabel} · {record.typeLabel}</span>;
}

/** Labels that change how far a record can be trusted, always as words. */
export function EvidenceMarks({ record }: { record: EvidenceRecord }) {
  return <>
    <span className="evidence-mark" data-kind={record.attribution.kind}>{record.attribution.label}</span>
    {record.correction && <span className="evidence-mark" data-kind="correction">{record.correction.label}</span>}
  </>;
}

/** Stops at both ends instead of wrapping, and stays focusable there so a
 * keyboard user is not thrown out of the control. */
export function EvidencePager({ index, total, onStep }: { index: number; total: number; onStep: (delta: -1 | 1) => void }) {
  if (total < 2) return null;
  const button = (delta: -1 | 1, label: string, icon: ReactNode) => {
    const ended = delta < 0 ? index <= 0 : index >= total - 1;
    return <button type="button" className="evidence-round" aria-label={label} title={label} aria-disabled={ended || undefined} onClick={() => { if (!ended) onStep(delta); }}>{icon}</button>;
  };
  return <span className="evidence-pager">
    {button(-1, "Previous record", <ChevronLeft size={17} aria-hidden="true" />)}
    {button(1, "Next record", <ChevronRight size={17} aria-hidden="true" />)}
  </span>;
}

/** The one follow-on a record really has: its source page, file, or task. */
export function EvidenceRecordAction({ record, only, onPreview, onOpenTask }: EvidenceRecordActions & { record: EvidenceRecord; only?: "link" | "file" | "task" | undefined }) {
  const wants = (kind: "link" | "file" | "task") => !only || only === kind;
  if (wants("link") && record.link) return <a className="evidence-quiet" href={record.link.href} target="_blank" rel="noopener noreferrer">{record.link.label}<ArrowUpRight size={15} aria-hidden="true" /><span className="sr-only"> (opens in your browser)</span></a>;
  if (wants("file") && record.attachment && onPreview) return <button type="button" className="evidence-quiet" onClick={() => onPreview(record.attachment!)}><Paperclip size={15} aria-hidden="true" />Preview file</button>;
  if (wants("task") && record.task && onOpenTask) return <button type="button" className="evidence-quiet" onClick={() => onOpenTask(record.task!)}><ListChecks size={15} aria-hidden="true" />Open task</button>;
  return null;
}

export function EvidenceSlip({ record, day, timezone, index, total, onStep, onView, animate, ...actions }: EvidenceRecordActions & {
  record: EvidenceRecord;
  day: string;
  timezone?: string | undefined;
  index: number;
  total: number;
  onStep: (delta: -1 | 1) => void;
  onView: (event: MouseEvent<HTMLButtonElement>) => void;
  /** Pointer selections settle in; keyboard browsing changes at once. */
  animate: boolean;
}) {
  return <aside className="evidence-slip" aria-label="Selected record">
    <article key={record.id} className="evidence-ticket" data-settle={animate || undefined}>
      <EvidenceArt record={record} day={day} />
      <div className="evidence-ticket-copy">
        <div className="evidence-ticket-source">
          <EvidenceSourceIcon record={record} />
          <EvidenceByline record={record} />
          <time dateTime={record.time.kind === "at" ? record.time.iso : undefined}>{evidenceTimeLabel(record, day, timezone)}</time>
        </div>
        <h2>{record.title}</h2>
        {record.summary ? <p className="evidence-ticket-summary">{record.summary}</p> : <p className="evidence-ticket-summary is-missing">No summary was recorded.</p>}
        {record.task?.title && <p className="evidence-ticket-task">Task: {record.task.title}</p>}
        <div className="evidence-ticket-actions">
          <button type="button" className="evidence-solid" data-evidence-view onClick={onView}>View record<ArrowUpRight size={15} aria-hidden="true" /></button>
          <EvidenceRecordAction record={record} {...actions} />
        </div>
      </div>
      <div className="evidence-tear">
        <span className="evidence-barcode" aria-hidden="true" />
        <p><EvidenceMarks record={record} /><span>{record.correction?.note ?? record.attribution.note}</span></p>
      </div>
    </article>
    <div className="evidence-slip-foot">
      <span aria-live="polite">Record {index + 1} of {total}</span>
      <EvidencePager index={index} total={total} onStep={onStep} />
    </div>
  </aside>;
}
