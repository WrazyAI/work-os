import { useCallback, useId, useState } from "react";
import { Check, Download, FileText, Paperclip, X } from "lucide-react";
import { FadeArc } from "./LoadingUi";
import { formatWorkOsDateTime } from "./dateFormat";
import { EvidencePreviewDialog, EvidenceSelectionPreview, EvidenceThumbnail, type EvidenceLoader } from "./EvidencePreview";
import { safeTaskText } from "./taskWorkspace";
import {
  COMPLETION_EVIDENCE_ACCEPT,
  COMPLETION_EVIDENCE_MAX_BYTES,
  COMPLETION_EVIDENCE_MAX_NOTE,
  completionEvidenceTypeLabel,
  formatEvidenceFileSize,
  taskRequiresCompletionEvidence,
  validateCompletionEvidenceUpload,
  type TaskEvidenceRecord,
} from "@wrazy/work-os-shared/completion-evidence";

export type TaskEvidenceDialogPhase = "idle" | "saving" | "failed" | "evidence_saved" | "done";

export type TaskEvidenceAttachResult = {
  outcome: "completed" | "attached" | "completion_failed";
  evidence: TaskEvidenceRecord;
  error?: string;
};

function errorMessage(value: unknown, fallback: string) {
  return value instanceof Error && value.message.trim() ? value.message : fallback;
}

/** The dialog's title already says the evidence is saved, so the server's reason
 *  is shown without its "Evidence saved." lead. */
function completionFailureReason(value: string | null | undefined) {
  return value?.replace(/^Evidence saved\.\s*/, "").trim() || "The task could not be completed. Try again.";
}

function validateFile(file: File) {
  try {
    validateCompletionEvidenceUpload({ contentType: file.type, fileName: file.name, size: file.size, note: "" });
    return null;
  } catch (error) {
    return errorMessage(error, "This file cannot be attached.");
  }
}

/**
 * The completion step for an employee-owned task. Evidence is optional for a
 * simple task and required when the task records an expected outcome (the
 * same predicate the server enforces). The dialog never confirms completion
 * before the server does: an upload failure keeps the file and note for retry,
 * and a completion failure shows the saved evidence instead of a false success.
 */
export function TaskEvidenceDialog({
  task,
  mode = "complete",
  busy = false,
  initialPhase = "idle",
  initialError = null,
  initialEvidence = null,
  initialFileName = "",
  onAttach,
  onRetryCompletion,
  onCompleteWithoutEvidence,
  onCompleted,
  onClose,
}: {
  task: Record<string, any>;
  mode?: "complete" | "attach";
  busy?: boolean;
  initialPhase?: TaskEvidenceDialogPhase;
  initialError?: string | null;
  initialEvidence?: TaskEvidenceRecord | null;
  initialFileName?: string;
  onAttach: (file: File, note: string, idempotencyKey: string) => Promise<TaskEvidenceAttachResult>;
  onRetryCompletion?: (evidence: TaskEvidenceRecord) => Promise<{ completed: boolean; error?: string }>;
  onCompleteWithoutEvidence?: () => Promise<{ completed: boolean; error?: string }>;
  onCompleted?: (evidence: TaskEvidenceRecord | null) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const [phase, setPhase] = useState<TaskEvidenceDialogPhase>(initialPhase);
  const [file, setFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState(initialFileName || initialEvidence?.fileName || "");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(initialError);
  const [evidence, setEvidence] = useState<TaskEvidenceRecord | null>(initialEvidence);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const requiresEvidence = taskRequiresCompletionEvidence(task);
  const taskTitle = safeTaskText(task.title, "this task");
  const saving = busy || phase === "saving";
  const finished = phase === "done" || phase === "evidence_saved";

  const chooseFile = (next: File | null) => {
    if (!next) return;
    const problem = validateFile(next);
    setFileName(next.name);
    if (problem) {
      setFile(null);
      setError(problem);
      return;
    }
    setFile(next);
    setError(null);
    setPhase("idle");
    setIdempotencyKey(crypto.randomUUID());
  };

  const submit = async () => {
    if (!file || saving) return;
    try {
      validateCompletionEvidenceUpload({
        contentType: file.type,
        fileName: file.name,
        size: file.size,
        note,
      });
    } catch (validationError) {
      setError(errorMessage(validationError, "The evidence could not be saved."));
      return;
    }
    setPhase("saving");
    setError(null);
    try {
      const result = await onAttach(file, note, idempotencyKey);
      setEvidence(result.evidence);
      if (result.outcome === "completion_failed" || (mode === "complete" && result.outcome === "attached")) {
        setPhase("evidence_saved");
        setError(result.error ?? null);
        return;
      }
      setPhase("done");
      onCompleted?.(result.evidence);
    } catch (attachError) {
      setPhase("failed");
      setError(errorMessage(attachError, "The evidence could not be saved. Check your connection and try again."));
    }
  };

  const retryCompletion = async () => {
    if (!evidence || !onRetryCompletion || saving) return;
    setPhase("saving");
    setError(null);
    try {
      const result = await onRetryCompletion(evidence);
      if (result.completed) {
        setPhase("done");
        onCompleted?.(evidence);
      } else {
        setPhase("evidence_saved");
        setError(result.error ?? "The task is still not complete. Try again.");
      }
    } catch (retryError) {
      setPhase("evidence_saved");
      setError(errorMessage(retryError, "The task is still not complete. Try again."));
    }
  };

  const completeWithoutEvidence = async () => {
    if (!onCompleteWithoutEvidence || saving) return;
    setPhase("saving");
    setError(null);
    try {
      const result = await onCompleteWithoutEvidence();
      if (result.completed) {
        setPhase("done");
        onCompleted?.(null);
      } else {
        setPhase("failed");
        setError(result.error ?? "The task could not be completed.");
      }
    } catch (completeError) {
      setPhase("failed");
      setError(errorMessage(completeError, "The task could not be completed."));
    }
  };

  const outcomeCopy = phase === "done"
    ? mode === "attach"
      ? "Evidence attached"
      : "Task complete"
    : phase === "evidence_saved" ? "Evidence saved" : null;
  const contextCopy = phase === "done"
    ? mode === "attach"
      ? null
      : evidence
        ? "Evidence is attached."
        : "No evidence was attached."
    : phase === "evidence_saved"
      ? "The task is still open."
      : mode === "attach"
        ? null
        : requiresEvidence
          ? "This task records an expected outcome, so completion needs a file."
          : "Attach a file if it helps the record. This is optional.";

  return <div className="task-modal-backdrop completion-evidence-backdrop" onMouseDown={(event) => { if (event.currentTarget === event.target && !saving) onClose(); }}>
    <section className={`task-modal completion-evidence-modal docket-modal${phase === "done" ? " is-done" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}>
      <header className="docket-head">
        <div className="docket-title">
          <span className="docket-stamp" aria-hidden="true">{phase === "done" ? <Check size={19} /> : mode === "attach" ? <Paperclip size={18} /> : <Check size={19} />}</span>
          <h2 id={titleId}>{outcomeCopy ?? (mode === "attach" ? "Attach evidence" : "Complete task")}</h2>
        </div>
        <div className="docket-head-actions">
          <span className="docket-barcode" aria-hidden="true" />
          <button aria-label="Close completion evidence" disabled={saving} onClick={onClose}><X size={18} /></button>
        </div>
      </header>
      <div className="task-modal-body completion-evidence-body">
        <p id={descriptionId} className="completion-evidence-task"><strong>{taskTitle}</strong>{contextCopy ? <small>{contextCopy}</small> : null}</p>
        {requiresEvidence && typeof task.expected_outcome === "string" && task.expected_outcome.trim() ? <p className="completion-evidence-outcome"><span>Expected outcome</span>{task.expected_outcome.trim()}</p> : null}

        {finished && evidence ? <div className="completion-evidence-saved">
          <span className="completion-evidence-saved-icon" aria-hidden="true">{phase === "done" ? <Check size={18} /> : <FileText size={18} />}</span>
          <div><strong>{evidence.fileName}</strong><small>{completionEvidenceTypeLabel(evidence.contentType)} · {formatEvidenceFileSize(evidence.sizeBytes)} · Employee-attached</small>{evidence.note ? <p>{evidence.note}</p> : null}</div>
        </div> : null}

        {!finished ? <>
          <div className="completion-evidence-field">
            <label htmlFor={`${titleId}-file`}>File</label>
            <div className={`evidence-drop${file || fileName ? " has-file" : ""}`}>
              <input
                id={`${titleId}-file`}
                className="evidence-file-input"
                type="file"
                accept={COMPLETION_EVIDENCE_ACCEPT}
                disabled={saving}
                autoFocus
                onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
              />
              <label htmlFor={`${titleId}-file`} className="evidence-drop-face">
                {file
                  ? <><EvidenceSelectionPreview file={file} /><span className="evidence-drop-replace">Choose a different file</span></>
                  : <span className="evidence-drop-empty">
                    <span className="evidence-drop-icon" aria-hidden="true"><Paperclip size={17} /></span>
                    <span className="evidence-drop-copy"><strong>{fileName || "Choose a file"}</strong><small>{fileName ? "Selected file · choose another to replace it" : "Click to choose a file from this device"}</small></span>
                  </span>}
              </label>
            </div>
            <small>One file · PNG, JPEG, WebP, PDF, Word, text, Markdown, CSV, ZIP, or 7Z · up to {COMPLETION_EVIDENCE_MAX_BYTES / (1024 * 1024)} MB.</small>
          </div>
          <div className="completion-evidence-field">
            <label htmlFor={`${titleId}-note`}>Note <em>optional</em></label>
            <textarea id={`${titleId}-note`} rows={3} maxLength={COMPLETION_EVIDENCE_MAX_NOTE} value={note} disabled={saving} placeholder="What does this file show?" onChange={(event) => { setNote(event.target.value); if (error && phase === "failed") { setError(null); setPhase("idle"); } }} />
            <small>{note.length}/{COMPLETION_EVIDENCE_MAX_NOTE}</small>
          </div>
          <p className="completion-evidence-provenance">Saved as employee-attached evidence. It is not a provider confirmation, and it never proves more than the file you chose.</p>
        </> : null}

        {error || phase === "evidence_saved" ? <p className="completion-evidence-error" role="alert">{phase === "evidence_saved" ? completionFailureReason(error) : error}</p> : null}
        {saving ? <p className="completion-evidence-status" role="status"><FadeArc size={14} /> {mode === "attach" ? "Saving evidence…" : "Saving evidence, then completing…"}</p> : null}
      </div>
      <footer>
        {phase === "done" ? <button className="primary" onClick={onClose}>Done</button> : phase === "evidence_saved" ? <>
          <button onClick={onClose}>Close</button>
          <button className="primary" disabled={saving} onClick={() => void retryCompletion()}>Retry completion</button>
        </> : <>
          <button disabled={saving} onClick={onClose}>Cancel</button>
          {mode === "complete" && !requiresEvidence && onCompleteWithoutEvidence ? <button disabled={saving} onClick={() => void completeWithoutEvidence()}>Complete without evidence</button> : null}
          <button className="primary" disabled={saving || !file} onClick={() => void submit()}>{saving ? <><FadeArc size={14} /> Saving…</> : phase === "failed" ? "Try again" : mode === "attach" ? "Attach evidence" : "Attach & complete"}</button>
        </>}
      </footer>
    </section>
  </div>;
}

/** The drawer's quiet evidence record. It names its provenance explicitly so
 * an employee file is never read as a screenshot or a provider confirmation.
 * Opening a row previews the file through the authenticated blob loader; the
 * download action remains a separate control. */
export function TaskEvidenceList({ evidence, loadEvidence, readOnly = false, busy = false, completed = false, onAttach, onDownload }: {
  evidence: TaskEvidenceRecord[];
  loadEvidence: EvidenceLoader;
  readOnly?: boolean;
  busy?: boolean;
  completed?: boolean;
  onAttach?: () => void;
  onDownload?: (evidence: TaskEvidenceRecord) => void;
}) {
  const [preview, setPreview] = useState<TaskEvidenceRecord | null>(null);
  const closePreview = useCallback(() => setPreview(null), []);
  const headingId = useId();
  return <section className="task-detail-evidence" aria-labelledby={headingId}>
    <header>
      <h3 id={headingId}>Completion evidence</h3>
      {evidence.length ? <small>{evidence.length} file{evidence.length === 1 ? "" : "s"}</small> : null}
    </header>
    {evidence.length ? <div className="task-detail-evidence-list">{evidence.map((item) => <article key={item.id} className="task-detail-evidence-row">
      <button type="button" className="task-detail-evidence-open" aria-label={`Preview ${item.fileName}`} disabled={busy} onClick={() => setPreview(item)}>
        <EvidenceThumbnail evidence={item} loadEvidence={loadEvidence} />
        <span className="task-detail-evidence-copy">
          <strong>{item.fileName}</strong>
          <small>{completionEvidenceTypeLabel(item.contentType)} · {formatEvidenceFileSize(item.sizeBytes)} · Employee-attached · {formatWorkOsDateTime(item.createdAt, undefined, "Time unavailable")}</small>
          {item.note ? <p>{item.note}</p> : null}
        </span>
      </button>
      {onDownload ? <button type="button" className="task-detail-evidence-download" aria-label={`Download ${item.fileName}`} disabled={busy} onClick={() => onDownload(item)}><Download size={13} /> Download</button> : null}
    </article>)}</div> : <p className="task-detail-evidence-empty">{completed ? "No completion evidence was attached." : "No evidence attached yet."}</p>}
    {!readOnly && onAttach ? <button type="button" className="task-detail-evidence-attach" disabled={busy} onClick={onAttach}><Paperclip size={14} /> Attach evidence</button> : null}
    {preview ? <EvidencePreviewDialog evidence={preview} loadEvidence={loadEvidence} onDownload={onDownload} onClose={closePreview} /> : null}
  </section>;
}
