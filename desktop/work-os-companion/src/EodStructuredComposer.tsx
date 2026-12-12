import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, Clock3, ExternalLink, FileText, Plus, RotateCw, SquareCheck, Trash2 } from "lucide-react";
import { EodEvidenceDrawer, type EodScreenshotContent } from "./EodEvidenceDrawer";
import "./styles/eod-guided.css";
import {
  EOD_MAX_LINE_CHARS,
  EOD_MAX_LINES,
  EOD_MAX_SUMMARY_CHARS,
  cleanEodLines,
  cleanEodText,
  createSaveFlight,
  eodCompositionIsComplete,
  eodCompositionSignature,
  eodSummaryIsCurrent,
  normalizeLoomShareUrl,
  saveFailureNotice,
  type EodCompositionInput,
  type EodStructuredReport,
} from "./eodStructured";

export type EodStructuredSaveResult = "saved" | "queued";

export type EodStructuredComposerProps = {
  reportId: string;
  structured: EodStructuredReport;
  dayLabel?: string;
  clockedOut?: boolean;
  shiftOpen?: boolean;
  loomEnabled?: boolean;
  summaryStreaming?: boolean;
  screenshots?: EodScreenshotContent | null;
  onOpenDashboard?: () => void;
  onSave: (input: EodCompositionInput) => Promise<EodStructuredSaveResult>;
  onWriteSummary: (
    input: EodCompositionInput,
    onChunk: (text: string) => void,
    signal: AbortSignal,
  ) => Promise<{ source: "otto" | "assembled" }>;
  onSubmit: (input: EodCompositionInput, idempotencyKey: string) => Promise<EodStructuredSaveResult>;
  onRedraft: () => void;
  onDelete?: () => void;
  onReload?: () => void;
};

type FieldKey = "completed" | "inProgress" | "next";
type Step = FieldKey | "review";
type SaveState = "saved" | "saving" | "queued" | "error";

const FIELD_META = {
  completed: {
    title: "Completed",
    question: "What did you finish today?",
    prompt: "Name the work you finished. A short line is enough.",
    icon: SquareCheck,
    source: "From today's record",
    placeholder: "Add what landed…",
  },
  inProgress: {
    title: "In progress",
    question: "What’s still in progress?",
    prompt: "Name ongoing work your reviewer should know about.",
    icon: Clock3,
    source: "From your recap",
    placeholder: "Add what is still moving…",
  },
  next: {
    title: "Next",
    question: "What will you pick up next?",
    prompt: "Leave a clear next step for when work resumes.",
    icon: ArrowUpRight,
    source: "From your plan",
    placeholder: "Add where tomorrow starts…",
  },
} satisfies Record<FieldKey, { title: string; question: string; prompt: string; icon: typeof Check; source: string; placeholder: string }>;
const FIELDS: FieldKey[] = ["completed", "inProgress", "next"];
const MAX_LINES = EOD_MAX_LINES;
const SAVE_DEBOUNCE_MS = 700;

function linesFor(value: string[]): string[] {
  return value.length ? value : [""];
}

function draftFingerprint({ completed, inProgress, next, summary, summarySignature, loomUrl }: EodCompositionInput) {
  return JSON.stringify([
    eodCompositionSignature({ completed, inProgress, next }),
    cleanEodText(summary, EOD_MAX_SUMMARY_CHARS),
    summarySignature ?? null,
    normalizeLoomShareUrl(loomUrl),
  ]);
}

function Suggestions({ label, suggestions, used, disabled, onAdd }: {
  label: string;
  suggestions: string[];
  used: Set<string>;
  disabled: boolean;
  onAdd: (text: string) => void;
}) {
  return (
    <div className="eod-desk-suggest">
      <p>{label}</p>
      <div role="group" aria-label={label}>
        {suggestions.map((text) => {
          const consumed = used.has(text.toLowerCase());
          return <button key={text} type="button" className={`eod-desk-chip${consumed ? " is-consumed" : ""}`} onClick={() => onAdd(text)} disabled={disabled || consumed}>
            <span>{text}</span>{consumed ? <small>Added</small> : <Plus size={15} aria-hidden />}
          </button>;
        })}
      </div>
    </div>
  );
}

/** The desktop structured composer. The server owns suggestions and evidence;
 * this component owns only the employee's words, the summary, the Loom link,
 * and the save/submit surface. */
export function EodStructuredComposer({
  structured,
  dayLabel = "today",
  clockedOut = false,
  shiftOpen = false,
  loomEnabled = true,
  summaryStreaming = false,
  screenshots = null,
  onOpenDashboard,
  onSave,
  onWriteSummary,
  onSubmit,
  onRedraft,
  onDelete,
  onReload,
}: EodStructuredComposerProps) {
  const [completed, setCompleted] = useState<string[]>(() => linesFor(structured.completed));
  const [inProgress, setInProgress] = useState<string[]>(() => linesFor(structured.inProgress));
  const [next, setNext] = useState<string[]>(() => linesFor(structured.next));
  const [summary, setSummary] = useState(structured.summary);
  const [summaryGeneratedAt, setSummaryGeneratedAt] = useState(structured.summaryGeneratedAt);
  const [summarySource, setSummarySource] = useState(structured.summarySource);
  const [summarySignature, setSummarySignature] = useState(structured.summarySignature);
  const [writing, setWriting] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [streamingText, setStreamingText] = useState("");
  const [loomUrl, setLoomUrl] = useState(structured.loomUrl ?? "");
  const [loomDraft, setLoomDraft] = useState("");
  const [loomError, setLoomError] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState<Record<FieldKey, boolean>>({
    completed: false,
    inProgress: false,
    next: false,
  });
  const [step, setStep] = useState<Step>("completed");
  const [animateStep, setAnimateStep] = useState(false);
  const [stepNotice, setStepNotice] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [notice, setNotice] = useState<{ tone: "error" | "info"; text: string; conflict?: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submissionSent, setSubmissionSent] = useState(false);
  const [recoveryAvailable, setRecoveryAvailable] = useState(false);
  const [reloadPending, setReloadPending] = useState(false);

  const setLines = useCallback((field: FieldKey, value: string[]) => {
    if (field === "completed") setCompleted(value);
    else if (field === "inProgress") setInProgress(value);
    else setNext(value);
  }, []);
  const linesOf = useCallback((field: FieldKey) => {
    if (field === "completed") return completed;
    if (field === "inProgress") return inProgress;
    return next;
  }, [completed, inProgress, next]);

  const composition = useMemo(() => ({
    completed: cleanEodLines(completed),
    inProgress: cleanEodLines(inProgress),
    next: cleanEodLines(next),
  }), [completed, inProgress, next]);
  const complete = eodCompositionIsComplete(composition);
  const current = eodSummaryIsCurrent({ ...composition, summary, summarySignature });
  const summaryPending = writing || summaryStreaming;
  const locked = summaryPending || submitting || submissionSent;
  const input: EodCompositionInput = {
    ...composition,
    summary,
    summaryGeneratedAt,
    summarySource,
    summarySignature,
    loomUrl: loomUrl || null,
  };

  const latest = useRef(input);
  const dirty = useRef(false);
  const queuedSnapshot = useRef<string | null>(null);
  const firstRender = useRef(true);
  const saveRef = useRef(onSave);
  const summaryAbort = useRef<AbortController | null>(null);
  const recovery = useRef<EodCompositionInput | null>(null);
  const suppressSave = useRef(false);
  const busy = useRef(false);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const entryFields = useRef<Array<HTMLTextAreaElement | null>>([]);
  const nextFocus = useRef<"heading" | number | null>(null);

  useEffect(() => { latest.current = input; }, [input]);
  useEffect(() => { busy.current = locked; }, [locked]);
  useEffect(() => { saveRef.current = onSave; }, [onSave]);
  useEffect(() => {
    if (nextFocus.current === "heading") stepHeading.current?.focus();
    if (typeof nextFocus.current === "number") entryFields.current[nextFocus.current]?.focus();
    nextFocus.current = null;
  });
  const adoptStructured = useCallback(() => {
    setCompleted(linesFor(structured.completed));
    setInProgress(linesFor(structured.inProgress));
    setNext(linesFor(structured.next));
    setSummary(structured.summary);
    setSummaryGeneratedAt(structured.summaryGeneratedAt);
    setSummarySource(structured.summarySource);
    setSummarySignature(structured.summarySignature);
    setLoomUrl(structured.loomUrl ?? "");
    dirty.current = false;
    queuedSnapshot.current = null;
  }, [structured]);

  useEffect(() => {
    if (busy.current) return;
    if (dirty.current && !reloadPending) return;
    if (queuedSnapshot.current && !reloadPending) {
      // A local queue acknowledgement does not mean a parent refresh has the
      // new draft. Keep it visible until the server returns the same content.
      if (queuedSnapshot.current !== draftFingerprint(structured)) return;
      setSaveState("saved");
    }
    adoptStructured();
    setReloadPending(false);
  }, [structured, reloadPending, adoptStructured]);

  const markDirty = useCallback(() => {
    dirty.current = true;
  }, []);

  const flight = useMemo(() => createSaveFlight<EodCompositionInput>(async (snapshot) => {
    setSaveState("saving");
    try {
      const result = await saveRef.current(snapshot);
      queuedSnapshot.current = result === "queued" ? draftFingerprint(snapshot) : null;
      setSaveState(result);
      setNotice(null);
      if (JSON.stringify(snapshot) === JSON.stringify(latest.current)) dirty.current = false;
    } catch (error) {
      setSaveState("error");
      setNotice(saveFailureNotice(error));
    }
  }), []);

  const persistLatest = useCallback(async () => {
    await flight(latest.current);
  }, [flight]);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (!dirty.current || writing || submitting || summaryStreaming) return;
    const timer = window.setTimeout(() => { void persistLatest(); }, SAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [completed, inProgress, next, summary, summaryGeneratedAt, summarySource, summarySignature, loomUrl, writing, submitting, summaryStreaming, persistLatest]);

  const flush = useCallback(() => {
    if (!suppressSave.current && dirty.current) void flight(latest.current);
  }, [flight]);

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [flush]);

  useEffect(() => () => {
    flush();
    summaryAbort.current?.abort();
  }, [flush]);

  const updateLine = (field: FieldKey, index: number, value: string) => {
    if (locked) return;
    const currentLines = linesOf(field);
    const nextLines = currentLines.length ? [...currentLines] : [""];
    nextLines[index] = value;
    setLines(field, nextLines);
    setStepNotice(null);
    markDirty();
  };

  const removeLine = (field: FieldKey, index: number) => {
    if (locked) return;
    const nextLines = linesOf(field).filter((_, currentIndex) => currentIndex !== index);
    nextFocus.current = Math.min(index, Math.max(0, nextLines.length - 1));
    setLines(field, nextLines.length ? nextLines : [""]);
    markDirty();
  };

  const addLine = (field: FieldKey) => {
    if (locked) return;
    const lines = linesOf(field);
    const blank = lines.findIndex((line) => !line.trim());
    if (blank >= 0) {
      entryFields.current[blank]?.focus();
      return;
    }
    if (lines.length >= MAX_LINES) return;
    nextFocus.current = lines.length;
    setLines(field, [...lines, ""]);
  };

  const addSuggestion = (field: FieldKey, text: string) => {
    if (locked) return;
    const currentLines = linesOf(field).filter((line) => line.trim());
    if (currentLines.some((line) => line.toLowerCase() === text.toLowerCase())) return;
    if (currentLines.length >= MAX_LINES) return;
    nextFocus.current = currentLines.length;
    setLines(field, [...currentLines, text]);
    setStepNotice(null);
    markDirty();
  };

  const writeSummary = async () => {
    if (!complete || locked || summaryAbort.current) return;
    const controller = new AbortController();
    summaryAbort.current = controller;
    const snapshot = { ...composition };
    setWriting(true);
    setStreamingText("");
    setSummaryError(null);
    let text = "";
    try {
      const result = await onWriteSummary(snapshot, (chunk) => {
        if (controller.signal.aborted) return;
        text += chunk;
        setStreamingText(text);
      }, controller.signal);
      if (controller.signal.aborted) return null;
      if (!text.trim()) throw new Error("The summary came back empty. Try again.");
      const at = new Date().toISOString();
      setSummary(text);
      setStreamingText("");
      setSummaryGeneratedAt(at);
      setSummarySource(result.source);
      setSummarySignature(eodCompositionSignature(snapshot));
      markDirty();
    } catch (error) {
      if (controller.signal.aborted) return;
      setStreamingText("");
      setSummaryError(error instanceof Error ? error.message : "The summary could not be written. Try again.");
    } finally {
      if (summaryAbort.current === controller) summaryAbort.current = null;
      if (!controller.signal.aborted) setWriting(false);
    }
  };

  const goToStep = (destination: Step, animate: boolean) => {
    if (step === destination || submitting || suppressSave.current) return;
    if (destination === "review") {
      const missing = FIELDS.find((field) => composition[field].length === 0);
      if (missing) {
        nextFocus.current = 0;
        setStep(missing);
        setAnimateStep(false);
        setStepNotice(`Add a line to ${FIELD_META[missing].title.toLowerCase()} before reviewing.`);
        if (step === missing) entryFields.current[0]?.focus();
        return;
      }
      if (!current) void writeSummary();
    }
    nextFocus.current = "heading";
    setStepNotice(null);
    setAnimateStep(animate);
    setStep(destination);
  };

  const attachLoom = () => {
    if (locked) return;
    const normalized = normalizeLoomShareUrl(loomDraft);
    if (!normalized) {
      setLoomError(Boolean(loomDraft.trim()));
      return;
    }
    setLoomUrl(normalized);
    setLoomDraft("");
    setLoomError(false);
    markDirty();
  };

  const removeLoom = () => {
    if (locked) return;
    setLoomUrl("");
    markDirty();
  };

  const submit = async () => {
    if (step !== "review" || !complete || !current || locked || suppressSave.current) return;
    suppressSave.current = true;
    setSubmitting(true);
    setNotice(null);
    try {
      const result = await onSubmit(input, crypto.randomUUID());
      dirty.current = false;
      setSubmissionSent(true);
      if (result === "queued") {
        setNotice({ tone: "info", text: "Queued on this device — your report will be sent when the connection returns." });
      }
    } catch (error) {
      suppressSave.current = false;
      setNotice({ tone: "error", text: error instanceof Error ? error.message : "The report could not be submitted." });
    } finally {
      setSubmitting(false);
    }
  };

  const reloadReport = () => {
    recovery.current = latest.current;
    setRecoveryAvailable(true);
    setReloadPending(true);
    setNotice({ tone: "info", text: "The saved report is loaded. Your earlier text is kept; restore it if it is still yours." });
    adoptStructured();
    setReloadPending(false);
    onReload?.();
  };

  const restoreRecovery = () => {
    const saved = recovery.current;
    if (!saved) return;
    setCompleted(linesFor(cleanEodLines(saved.completed)));
    setInProgress(linesFor(cleanEodLines(saved.inProgress)));
    setNext(linesFor(cleanEodLines(saved.next)));
    setSummary(typeof saved.summary === "string" ? saved.summary : "");
    setSummaryGeneratedAt(typeof saved.summaryGeneratedAt === "string" ? saved.summaryGeneratedAt : null);
    setSummarySource(saved.summarySource === "otto" || saved.summarySource === "assembled" ? saved.summarySource : null);
    setSummarySignature(typeof saved.summarySignature === "string" ? saved.summarySignature : null);
    setLoomUrl(normalizeLoomShareUrl(saved.loomUrl) ?? "");
    dirty.current = true;
    setRecoveryAvailable(false);
    setNotice(null);
  };

  const saveLabel = saveState === "saving"
    ? "Saving…"
    : saveState === "queued"
      ? "Queued — will send when online"
      : saveState === "error"
        ? "Not saved — your text is still here"
        : "Draft saved";
  const summaryOwner = summarySource === "assembled" ? "Assembled from your entries"
    : summarySource === "otto" ? "Otto · written from your entries" : "Summary from your report";
  const filledCount = FIELDS.filter((field) => composition[field].length > 0).length;
  const fieldIndex = step === "review" ? -1 : FIELDS.indexOf(step);
  const previousField = FIELDS[fieldIndex - 1];
  const nextField = FIELDS[fieldIndex + 1];
  const activeField = step === "review" ? null : FIELD_META[step];

  return (
    <section className="eod-composer eod-structured eod-guided" aria-label="End-of-day report">
      <header className="eod-desk-bar">
        <div className="eod-desk-day">
          <strong>{dayLabel === "today" ? "Today" : dayLabel}</strong>
          <span>Draft</span>
        </div>
        <div className="eod-structured-actions">
          <button type="button" className="quiet-action" onClick={onRedraft} disabled={saveState === "saving" || locked}>
            <RotateCw size={13} aria-hidden /> Rebuild from record
          </button>
          {onDelete ? <details className="eod-desk-menu">
            <summary aria-label="More report actions" title="More report actions">···</summary>
            <button type="button" className="eod-delete-draft" onClick={onDelete} disabled={saveState === "saving" || locked}>
              <Trash2 size={13} aria-hidden /> Delete draft
            </button>
          </details> : null}
        </div>
      </header>

      {shiftOpen && onOpenDashboard ? <p className="eod-shift-open-notice" role="status">
        Your shift is still open. <button type="button" className="eod-inline-action" onClick={onOpenDashboard}>Clock out from the dashboard</button> when you are done, then finish this report.
      </p> : null}

      <div className="eod-desk-body">
        <aside className="eod-guided-rail" aria-label="Report steps and evidence">
          <nav className="eod-guided-steps" aria-label="Report sections">
            <p className="eod-guided-progress"><span aria-hidden>{FIELDS.map((field) => <i key={field} data-filled={composition[field].length > 0} />)}</span>{filledCount} of 3 sections filled</p>
            <ol>
              {FIELDS.map((field, index) => <li key={field}>
                <button type="button" aria-current={step === field ? "step" : undefined} disabled={submitting || submissionSent}
                  onClick={(event) => goToStep(field, event.detail > 0)}>
                  <span className="eod-guided-step-mark" aria-hidden data-filled={composition[field].length > 0}>
                    {composition[field].length > 0 ? <Check size={15} /> : index + 1}
                  </span>{FIELD_META[field].title}
                </button>
              </li>)}
              <li><button type="button" aria-current={step === "review" ? "step" : undefined} disabled={submitting || submissionSent}
                onClick={(event) => goToStep("review", event.detail > 0)}>
                <span className="eod-guided-step-mark" aria-hidden><FileText size={15} /></span>Review
              </button></li>
            </ol>
          </nav>
          <EodEvidenceDrawer dayLabel={dayLabel} groups={structured.evidence} screenshots={screenshots} loomAttached={Boolean(loomUrl)} loomEditor={loomEnabled ? (
            <section className="eod-evidence-loom" aria-label="Your Loom attachment">
              <p className="eod-evidence-note">Optional · Added by you · Not analyzed by Otto</p>
              {loomUrl ? <div className="eod-evidence-loom-row">
                <a href={loomUrl} target="_blank" rel="noreferrer">Open attached Loom <ExternalLink size={14} aria-hidden /></a>
                <button type="button" className="quiet-action" onClick={removeLoom} disabled={locked}>Remove</button>
              </div> : <form noValidate onSubmit={(event) => { event.preventDefault(); attachLoom(); }}>
                <label htmlFor="eod-loom-link">Loom share link</label>
                <div className="eod-evidence-loom-row">
                  <input id="eod-loom-link" type="url" value={loomDraft} onChange={(event) => { setLoomDraft(event.target.value); setLoomError(false); }}
                    placeholder="https://www.loom.com/share/…" readOnly={locked} aria-invalid={loomError} aria-describedby={loomError ? "eod-loom-error" : undefined} />
                  <button type="submit" className="quiet-action" disabled={locked || !loomDraft.trim()}>Attach</button>
                </div>
                {loomError ? <p id="eod-loom-error" className="eod-guided-error" role="status">Use a loom.com share link.</p> : null}
              </form>}
            </section>
          ) : null} />
        </aside>

        <article className="eod-guided-card" aria-labelledby="eod-guided-heading">
          <header className="eod-guided-card-head">
            <h2 id="eod-guided-heading" ref={stepHeading} tabIndex={-1}>{activeField?.question ?? "Review your report"}</h2>
            {activeField ? <span>Step {fieldIndex + 1} of 3</span> : null}
          </header>
          <div key={step} className={`eod-guided-content${animateStep ? " eod-guided-enter" : ""}`}>
            {clockedOut ? <p className="eod-guided-note">Your shift was clocked out automatically when this draft was created.</p> : null}
            {step === "review" ? <>
              <section className="eod-guided-summary" aria-labelledby="eod-guided-summary-title">
                <h3 id="eod-guided-summary-title">Summary</h3>
                {summaryPending ? <p className="eod-guided-writing" role="status">Otto is writing your summary…</p> : null}
                <div aria-live="polite" aria-busy={summaryPending}>
                  {summaryPending ? streamingText && <p className="eod-desk-summary-text">{streamingText}</p>
                    : current ? <><p className="eod-desk-summary-text">{summary}</p><p className="eod-guided-note">{summaryOwner}</p></>
                    : <>
                      <p className={summaryError ? "eod-guided-error" : "eod-guided-note"}>{summaryError ?? "Write a summary from the current report entries."}</p>
                      {complete ? <button type="button" className="quiet-action" onClick={() => { stepHeading.current?.focus(); void writeSummary(); }}>
                        {summaryError ? "Retry summary" : "Write summary"}
                      </button> : null}
                    </>}
                </div>
              </section>
              {FIELDS.map((field) => {
                const { title, icon: Icon } = FIELD_META[field];
                return <section key={field} className="eod-guided-readback">
                  <h3><Icon size={18} aria-hidden />{title}</h3>
                  {composition[field].length ? <ul>{composition[field].map((line, index) => <li key={index}>{line}</li>)}</ul> : <p className="eod-guided-note">No entry yet.</p>}
                </section>;
              })}
            </> : <>
              <p className="eod-guided-prompt">{FIELD_META[step].prompt}</p>
              <div className="eod-desk-lines">
                {linesOf(step).map((line, index) => <div key={index} className="eod-desk-line">
                  <span className="eod-desk-bullet" aria-hidden />
                  <div className="eod-desk-entry" data-draft-line={line}>
                    <textarea ref={(node) => { entryFields.current[index] = node; }} rows={1} value={line}
                      onChange={(event) => updateLine(step, index, event.target.value)}
                      readOnly={locked} aria-label={`${FIELD_META[step].title} line ${index + 1}`}
                      maxLength={EOD_MAX_LINE_CHARS} placeholder={index === 0 ? FIELD_META[step].placeholder : "Add another line…"} />
                  </div>
                  <button type="button" className="eod-desk-line-remove" onClick={() => removeLine(step, index)}
                    aria-label={`Delete ${FIELD_META[step].title} line ${index + 1}`} title="Delete this line" disabled={locked}>
                    <Trash2 size={15} aria-hidden />
                  </button>
                </div>)}
              </div>
              <div className="eod-guided-entry-actions">
                <button type="button" className="eod-desk-add" onClick={() => addLine(step)} disabled={locked || linesOf(step).length >= MAX_LINES}>
                  <Plus size={16} aria-hidden /> Add a line
                </button>
                {structured.suggestions[step].length > 0 ? <button type="button" className="eod-desk-suggest-toggle"
                  aria-expanded={suggestOpen[step]} onClick={() => setSuggestOpen((current) => ({ ...current, [step]: !current[step] }))}>
                  {structured.suggestions[step].length} {structured.suggestions[step].length === 1 ? "suggestion" : "suggestions"} <ChevronDown size={15} aria-hidden />
                </button> : null}
              </div>
              {suggestOpen[step] ? <Suggestions label={FIELD_META[step].source} suggestions={structured.suggestions[step]}
                used={new Set(composition[step].map((line) => line.toLowerCase()))}
                disabled={locked || composition[step].length >= MAX_LINES} onAdd={(text) => addSuggestion(step, text)} /> : null}
              {stepNotice ? <p className="eod-guided-error" role="status">{stepNotice}</p> : null}
            </>}
          </div>

          {notice ? <p className={`eod-structured-notice is-${notice.tone}`} role="status">
            {notice.text}
            {notice.conflict && onReload ? <button type="button" className="eod-structured-reload" disabled={locked} onClick={reloadReport}>Reload report</button> : null}
            {recoveryAvailable ? <button type="button" className="eod-structured-reload" disabled={locked} onClick={restoreRecovery}>Restore my text</button> : null}
          </p> : null}

          <footer className="eod-structured-footer">
            <span className={`eod-structured-save is-${saveState}`} role="status"><i aria-hidden /> {saveLabel}</span>
            <div className="eod-guided-forward">
              {step === "review" ? <>
                <button type="button" className="quiet-action" disabled={submitting || submissionSent} onClick={(event) => goToStep("next", event.detail > 0)}>
                  <ArrowLeft size={16} aria-hidden /> Back to draft
                </button>
                <button type="button" className="eod-structured-submit" onClick={() => void submit()} disabled={!complete || !current || locked}>
                  {submitting ? "Submitting…" : "Submit for review"} <ArrowRight size={16} aria-hidden />
                </button>
              </> : <>
                {previousField ? <button type="button" className="quiet-action" onClick={(event) => goToStep(previousField, event.detail > 0)}>
                  <ArrowLeft size={16} aria-hidden /> Back
                </button> : null}
                <button type="button" className="eod-structured-submit"
                  onClick={(event) => {
                    if (!composition[step].length) {
                      setStepNotice(`Add a line to ${FIELD_META[step].title.toLowerCase()} before continuing.`);
                      entryFields.current[0]?.focus();
                      return;
                    }
                    goToStep(nextField ?? "review", event.detail > 0);
                  }}>
                  {nextField ? `Continue to ${FIELD_META[nextField].title.toLowerCase()}` : "Review report"} <ArrowRight size={16} aria-hidden />
                </button>
              </>}
            </div>
          </footer>
        </article>
      </div>
    </section>
  );
}
