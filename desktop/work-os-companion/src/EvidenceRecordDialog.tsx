import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Download, X } from "lucide-react";
import { completionEvidenceTypeLabel, formatEvidenceFileSize, type TaskEvidenceRecord } from "@wrazy/work-os-shared/completion-evidence";
import { EvidencePreviewDialog, EvidenceThumbnail, type EvidenceLoader } from "./EvidencePreview";
import { EvidenceSourceIcon } from "./EvidencePrints";
import { EvidenceArt, EvidenceByline, EvidenceMarks, EvidencePager, EvidenceRecordAction } from "./EvidenceSlip";
import { evidenceTimeLabel, formatEvidenceMinutes, type EvidenceRecord } from "./evidenceJournal";
import { formatWorkOsDateTime, formatWorkOsLetterDate } from "./dateFormat";
import { useModalScrollLock } from "./modalScrollLock";
import { renderViewportSurface } from "./viewportSurface";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

function zoneLabel(iso: string, timezone?: string) {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: timezone, timeZoneName: "short" }).formatToParts(new Date(iso)).find((part) => part.type === "timeZoneName")?.value ?? "";
  } catch {
    return "";
  }
}

function happened(record: EvidenceRecord, timezone?: string) {
  if (record.time.kind === "all-day") return "Total for the day";
  if (record.time.kind === "unknown") return "The source didn’t record a time";
  return `${formatWorkOsDateTime(record.time.iso, timezone, "Time unavailable")} ${zoneLabel(record.time.iso, timezone)}`.trim();
}

/** Worth a line only when a record arrived later than it happened. */
function addedLater(record: EvidenceRecord) {
  if (!record.addedAt) return false;
  return record.time.kind !== "at" || Math.abs(Date.parse(record.addedAt) - Date.parse(record.time.iso)) >= 60_000;
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt>{label}</dt><dd>{children}</dd></div>;
}

/** The complete record behind a slip. It owns its focus trap, hands the trap to
 * a file preview opened above it, and leaves focus restoration to the journal,
 * which knows the row the reader finished on. */
export function EvidenceRecordDialog({ record, day, timezone, index, total, onStep, onClose, onOpenTask, loadFile, onDownloadFile }: {
  record: EvidenceRecord;
  day: string;
  timezone?: string | undefined;
  index: number;
  total: number;
  onStep: (delta: -1 | 1) => void;
  onClose: () => void;
  onOpenTask?: ((task: { id: string; title: string }) => void) | undefined;
  loadFile: EvidenceLoader;
  onDownloadFile: (attachment: TaskEvidenceRecord) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [preview, setPreview] = useState<TaskEvidenceRecord | null>(null);
  const latest = useRef({ onClose, onStep, index, total, previewOpen: false });
  latest.current = { onClose, onStep, index, total, previewOpen: !!preview };
  useModalScrollLock(true);

  useEffect(() => {
    dialogRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      const { previewOpen, onClose: close, onStep: step, index: at, total: count } = latest.current;
      const dialog = dialogRef.current;
      if (previewOpen || !dialog) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close();
        return;
      }
      if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
        const delta = event.key === "ArrowLeft" ? -1 : 1;
        if (at + delta < 0 || at + delta >= count) return;
        event.preventDefault();
        step(delta);
        return;
      }
      if (event.key !== "Tab") return;
      const stops = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      if (!dialog.contains(active)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && (active === first || active === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, []);

  // A new record starts at its top; a control that left with the old record
  // must not drop focus to the page behind.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    setPreview(null);
    const dialog = dialogRef.current;
    if (dialog && !dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true });
  }, [record.id]);

  const { attachment, activity } = record;
  return <>
    {renderViewportSurface(
      <div className="paper-evidence-layer" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
        <section ref={dialogRef} className="evidence-record" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
          <header className="evidence-record-head">
            <p aria-live="polite">Record {index + 1} of {total}<span> · {formatWorkOsLetterDate(day)}</span></p>
            <button type="button" className="evidence-round" aria-label="Close record" title="Close" onClick={onClose}><X size={18} aria-hidden="true" /></button>
          </header>
          <div ref={scrollRef} className="evidence-record-scroll" role="region" aria-label="Record details" tabIndex={0}>
            <EvidenceArt record={record} day={day} />
            <div className="evidence-record-body">
              <div className="evidence-ticket-source">
                <EvidenceSourceIcon record={record} />
                <EvidenceByline record={record} />
                <time dateTime={record.time.kind === "at" ? record.time.iso : undefined}>{evidenceTimeLabel(record, day, timezone)}</time>
              </div>
              <h2 id={titleId}>{record.title}</h2>
              <p className={`evidence-record-summary${record.summary ? "" : " is-missing"}`}>{record.summary || "No summary was recorded."}</p>

              {record.correction && <p className="evidence-record-notice"><strong>{record.correction.label}</strong>{record.correction.note}</p>}

              {attachment && <section className="evidence-record-file" aria-label="Attached file">
                <EvidenceThumbnail evidence={attachment} loadEvidence={loadFile} />
                <span className="evidence-record-file-copy"><strong>{attachment.fileName}</strong><small>{completionEvidenceTypeLabel(attachment.contentType)} · {formatEvidenceFileSize(attachment.sizeBytes)}</small></span>
                <span className="evidence-record-file-actions">
                  <EvidenceRecordAction record={record} only="file" onPreview={setPreview} />
                  <button type="button" className="evidence-round" aria-label={`Download ${attachment.fileName}`} title="Download" onClick={() => onDownloadFile(attachment)}><Download size={16} aria-hidden="true" /></button>
                </span>
              </section>}

              {activity && <section className="evidence-record-apps" aria-label="App and site time">
                <h3>{formatEvidenceMinutes(activity.totalMinutes)} tracked</h3>
                {activity.apps.length > 0 && <ul>{activity.apps.map((app, at) => <li key={`${app.name}-${at}`}><span>{app.name}</span><span>{formatEvidenceMinutes(app.minutes)}</span></li>)}</ul>}
              </section>}

              <dl className="evidence-record-facts">
                <Detail label="Attribution"><span className="evidence-record-marks"><EvidenceMarks record={{ ...record, correction: null }} /></span><small>{record.attribution.note}</small></Detail>
                <Detail label="Happened">{happened(record, timezone)}</Detail>
                {addedLater(record) && <Detail label="Added to Work OS">{formatWorkOsDateTime(record.addedAt, timezone, "Time unavailable")}</Detail>}
                <Detail label="Source">{record.sourceLabel}</Detail>
                {record.repository && <Detail label="Repository">{record.repository}</Detail>}
                {record.task && <Detail label="Task">{record.task.title || "Linked task"}</Detail>}
              </dl>
            </div>
          </div>
          <footer className="evidence-record-foot">
            <span className="evidence-record-links">
              <EvidenceRecordAction record={record} only="link" />
              <EvidenceRecordAction record={record} only="task" onOpenTask={onOpenTask} />
            </span>
            <EvidencePager index={index} total={total} onStep={onStep} />
          </footer>
        </section>
      </div>,
    )}
    {preview && <EvidencePreviewDialog evidence={preview} loadEvidence={loadFile} onDownload={onDownloadFile} onClose={closePreview} />}
  </>;

  function closePreview() { setPreview(null); }
}
