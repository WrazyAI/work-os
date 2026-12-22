import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ExternalLink,
  FileText,
  Plus,
  RotateCw,
  Trash2,
  X,
} from "lucide-react";
import { formatWorkOsDateTime } from "./dateFormat";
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
  type EodEvidenceGroup,
  type EodStructuredReport,
} from "./eodStructured";

export type EodStructuredSaveResult = "saved" | "queued";

export type EodReturnedFeedback = {
  managerNotes: string | null;
  reviewedAt: string | null;
};

export type EodStructuredComposerProps = {
  reportId: string;
  structured: EodStructuredReport;
  reportDate?: string | null;
  dayLabel?: string;
  authorName?: string | null;
  recipientLabel?: string;
  returnedFeedback?: EodReturnedFeedback | null;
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
  /** Fetches the saved report again; settles when that read finishes. */
  onReload?: () => void | Promise<unknown>;
  onShowAllEods?: () => void;
};

type FieldKey = "completed" | "inProgress" | "next";
type Step = FieldKey | "review";
type SaveState = "saved" | "saving" | "queued" | "error";

const FIELD_META = {
  completed: {
    title: "Completed",
    question: "What did you finish today?",
    source: "From today's record",
    placeholder: "Add what landed…",
  },
  inProgress: {
    title: "In progress",
    question: "What’s still in progress?",
    source: "From your recap",
    placeholder: "Add what is still moving…",
  },
  next: {
    title: "Next",
    question: "What will you pick up next?",
    source: "From your plan",
    placeholder: "Add where tomorrow starts…",
  },
} satisfies Record<FieldKey, { title: string; question: string; source: string; placeholder: string }>;
const FIELDS: FieldKey[] = ["completed", "inProgress", "next"];
const MAX_LINES = EOD_MAX_LINES;
const SAVE_DEBOUNCE_MS = 700;

function linesFor(value: string[]): string[] {
  return value.length ? value : [""];
}

/** A saved report comes back cleaned: blank lines dropped, whitespace trimmed.
 * When that is the only difference, the employee's own fields stay as typed so
 * a new line, a trailing space and the caret all survive an autosave. */
function adoptLines(local: string[], saved: string[]): string[] {
  return JSON.stringify(cleanEodLines(local)) === JSON.stringify(cleanEodLines(saved)) ? local : linesFor(saved);
}

function draftFingerprint({ completed, inProgress, next, summary, summarySource, summarySignature, loomUrl }: EodCompositionInput) {
  return JSON.stringify([
    eodCompositionSignature({ completed, inProgress, next }),
    cleanEodText(summary, EOD_MAX_SUMMARY_CHARS),
    summarySource ?? null,
    summarySignature ?? null,
    normalizeLoomShareUrl(loomUrl),
  ]);
}

function summarySourceLabel(source: EodStructuredReport["summarySource"], hasSummary: boolean): string {
  if (source === "assembled") return "Assembled from your entries";
  if (source === "otto") return "Otto · written from your entries";
  return hasSummary ? "Written by you" : "Summary from your report";
}

function structuredEvidenceCount(groups: readonly EodEvidenceGroup[]): number {
  return groups.reduce((count, group) => count + group.items.length, 0);
}

/** The desktop structured composer. The server owns suggestions and evidence;
 * this component owns the employee's words, the summary, the Loom link, the
 * step-by-step final review, and the save/submit surface. */
export function EodStructuredComposer({
  structured,
  dayLabel = "today",
  authorName = null,
  recipientLabel = "Manager",
  returnedFeedback = null,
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
  onShowAllEods,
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
  const [summaryConfirmRegenerate, setSummaryConfirmRegenerate] = useState(false);
  const [loomUrl, setLoomUrl] = useState(structured.loomUrl ?? "");
  const [loomDraft, setLoomDraft] = useState("");
  const [loomError, setLoomError] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState<FieldKey | null>(null);
  const [step, setStep] = useState<Step>("completed");
  const [animateStep, setAnimateStep] = useState(false);
  const [fieldNotice, setFieldNotice] = useState<{ field: FieldKey; text: string } | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [notice, setNotice] = useState<{ tone: "error" | "info"; text: string; conflict?: boolean } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submissionSent, setSubmissionSent] = useState(false);
  const [recoveryState, setRecoveryState] = useState<"loading" | "ready" | "failed" | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const loomInputId = useId();
  const loomErrorId = useId();
  const confirmTitleId = useId();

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
  const editedSummary = Boolean(summary.trim()) && summarySource === null;
  const delivering = summaryPending || submitting || submissionSent;
  // While the saved report reloads the sheet still shows the older copy, and an
  // edit to it would keep the newer one out and then save over it.
  const locked = delivering || recoveryState === "loading";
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
  const summaryHeading = useRef<HTMLHeadingElement>(null);
  const entryFields = useRef<Record<FieldKey, Array<HTMLTextAreaElement | null>>>({ completed: [], inProgress: [], next: [] });
  const nextFocus = useRef<{ field: FieldKey; index: number } | "heading" | null>(null);
  const confirmDialog = useRef<HTMLDialogElement>(null);
  const confirmOpener = useRef<HTMLElement | null>(null);
  const ctaRef = useRef<HTMLButtonElement>(null);
  const submissionKey = useRef<string | null>(null);
  const actionsMenu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = () => { if (actionsMenu.current) actionsMenu.current.open = false; };
    const onPointerDown = (event: PointerEvent) => {
      if (!actionsMenu.current?.contains(event.target as Node)) close();
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      close();
      actionsMenu.current?.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);
  useEffect(() => { latest.current = input; }, [input]);
  useEffect(() => { busy.current = delivering; }, [delivering]);
  useEffect(() => { saveRef.current = onSave; }, [onSave]);
  useEffect(() => {
    if (!nextFocus.current) return;
    const target = nextFocus.current;
    nextFocus.current = null;
    if (target === "heading") stepHeading.current?.focus();
    else entryFields.current[target.field][target.index]?.focus();
  });
  useEffect(() => {
    const dialog = confirmDialog.current;
    if (!dialog) return;
    if (confirmOpen) {
      if (!dialog.open) {
        if (typeof dialog.showModal === "function") dialog.showModal();
        else dialog.setAttribute("open", "");
      }
    } else if (dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
  }, [confirmOpen]);

  const adoptStructured = useCallback(() => {
    // A retry key belongs to the report it first sent, not a different draft.
    if (draftFingerprint(structured) !== draftFingerprint(latest.current)) submissionKey.current = null;
    setCompleted((local) => adoptLines(local, structured.completed));
    setInProgress((local) => adoptLines(local, structured.inProgress));
    setNext((local) => adoptLines(local, structured.next));
    setSummary((local) => cleanEodText(local, EOD_MAX_SUMMARY_CHARS) === cleanEodText(structured.summary, EOD_MAX_SUMMARY_CHARS)
      ? local : structured.summary);
    setSummaryGeneratedAt(structured.summaryGeneratedAt);
    setSummarySource(structured.summarySource);
    setSummarySignature(structured.summarySignature);
    setLoomUrl(structured.loomUrl ?? "");
    dirty.current = false;
    queuedSnapshot.current = null;
  }, [structured]);

  useEffect(() => {
    if (busy.current || dirty.current) return;
    if (queuedSnapshot.current) {
      // A local queue acknowledgement does not mean a parent refresh has the
      // new draft. Keep it visible until the server returns the same content.
      if (queuedSnapshot.current !== draftFingerprint(structured)) return;
      setSaveState("saved");
    }
    adoptStructured();
  }, [structured, adoptStructured]);

  const markDirty = useCallback(() => {
    dirty.current = true;
    submissionKey.current = null;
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
    setFieldNotice(null);
    markDirty();
  };

  const removeLine = (field: FieldKey, index: number) => {
    if (locked) return;
    const nextLines = linesOf(field).filter((_, currentIndex) => currentIndex !== index);
    nextFocus.current = { field, index: Math.min(index, Math.max(0, nextLines.length - 1)) };
    setLines(field, nextLines.length ? nextLines : [""]);
    markDirty();
  };

  const addLine = (field: FieldKey) => {
    if (locked) return;
    const lines = linesOf(field);
    const blank = lines.findIndex((line) => !line.trim());
    if (blank >= 0) {
      entryFields.current[field][blank]?.focus();
      return;
    }
    if (lines.length >= MAX_LINES) return;
    nextFocus.current = { field, index: lines.length };
    // A blank line is not report content yet, so there is nothing to save.
    setLines(field, [...lines, ""]);
    setFieldNotice(null);
  };

  const handleLineKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>, field: FieldKey, index: number) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    if (locked) return;
    event.preventDefault();
    const lines = linesOf(field);
    if (index < lines.length - 1) {
      entryFields.current[field][index + 1]?.focus();
      return;
    }
    if (!lines[index]?.trim()) return;
    addLine(field);
  };

  const addSuggestion = (field: FieldKey, text: string) => {
    if (locked) return;
    const currentLines = linesOf(field).filter((line) => line.trim());
    if (currentLines.some((line) => line.toLowerCase() === text.toLowerCase())) return;
    if (currentLines.length >= MAX_LINES) return;
    nextFocus.current = { field, index: currentLines.length };
    setLines(field, [...currentLines, text]);
    setFieldNotice(null);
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
    setSummaryConfirmRegenerate(false);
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

  const cancelSummary = () => {
    if (!summaryAbort.current && !summaryPending) return;
    summaryAbort.current?.abort();
    summaryAbort.current = null;
    setWriting(false);
    setStreamingText("");
    setSummaryError(null);
    setNotice({ tone: "info", text: "Summary generation stopped. Your draft is still here." });
    window.requestAnimationFrame(() => summaryHeading.current?.focus({ preventScroll: true }));
  };

  const editSummary = (value: string) => {
    if (locked) return;
    setSummary(value.slice(0, EOD_MAX_SUMMARY_CHARS));
    // Manual edits are the employee's own words; provenance stays truthful
    // instead of claiming Otto wrote text the employee rewrote. The current
    // composition signature makes the employee's replacement eligible to send.
    setSummarySource(null);
    setSummaryGeneratedAt(null);
    setSummarySignature(eodCompositionSignature(composition));
    setSummaryError(null);
    markDirty();
  };

  /** The employee vouches that their own summary still fits the changed entries. */
  const keepSummary = () => {
    if (locked || !complete || !editedSummary) return;
    setSummarySignature(eodCompositionSignature(composition));
    setSummaryConfirmRegenerate(false);
    setSummaryError(null);
    markDirty();
    window.requestAnimationFrame(() => ctaRef.current?.focus({ preventScroll: true }));
  };

  const requestRegenerate = () => {
    if (locked || !complete) return;
    if (summary.trim() && summarySource === null) {
      setSummaryConfirmRegenerate(true);
      return;
    }
    void writeSummary();
  };

  const goToStep = (destination: Step, animate: boolean) => {
    if (step === destination || submitting || submissionSent || suppressSave.current) return;
    if (destination === "review") {
      const missing = FIELDS.find((field) => composition[field].length === 0);
      if (missing) {
        nextFocus.current = { field: missing, index: 0 };
        setStep(missing);
        setAnimateStep(false);
        setFieldNotice({ field: missing, text: `Add a line to ${FIELD_META[missing].title.toLowerCase()} before reviewing.` });
        setNotice(null);
        return;
      }
      setFieldNotice(null);
      setNotice(null);
      setSuggestOpen(null);
      nextFocus.current = "heading";
      setAnimateStep(animate);
      setStep("review");
      if (!current && !editedSummary) void writeSummary();
      return;
    }
    nextFocus.current = "heading";
    setFieldNotice(null);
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

  const openConfirm = () => {
    if (step !== "review" || submitting || submissionSent || locked) return;
    const missing = FIELDS.find((field) => composition[field].length === 0);
    if (missing) {
      setStep(missing);
      setFieldNotice({ field: missing, text: `Add a line to ${FIELD_META[missing].title.toLowerCase()} before sending.` });
      nextFocus.current = { field: missing, index: 0 };
      return;
    }
    if (!current) {
      if (summary.trim() && summarySource === null) return;
      if (!summaryPending) void writeSummary();
      setNotice({ tone: "info", text: "A fresh summary is being written from your current entries. Review it before sending." });
      return;
    }
    if (!confirmOpen) {
      confirmOpener.current = ctaRef.current;
      if (!submissionKey.current) submissionKey.current = crypto.randomUUID();
      setConfirmError(null);
      setConfirmOpen(true);
    }
  };

  const closeConfirm = () => {
    if (submitting) return;
    setConfirmOpen(false);
    setConfirmError(null);
    const opener = confirmOpener.current;
    window.requestAnimationFrame(() => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      else ctaRef.current?.focus({ preventScroll: true });
    });
  };

  const submit = async () => {
    if (step !== "review" || !complete || !current || locked || suppressSave.current) return;
    if (!submissionKey.current) submissionKey.current = crypto.randomUUID();
    const key = submissionKey.current;
    suppressSave.current = true;
    setSubmitting(true);
    setConfirmError(null);
    setNotice(null);
    try {
      const result = await onSubmit(input, key);
      dirty.current = false;
      setSubmissionSent(true);
      setConfirmOpen(false);
      if (result === "queued") {
        setNotice({ tone: "info", text: "Queued on this device — your report will be sent when the connection returns." });
      }
    } catch (error) {
      suppressSave.current = false;
      const message = error instanceof Error ? error.message : "The report could not be submitted.";
      setConfirmError(message);
      setNotice({ tone: "error", text: message });
    } finally {
      setSubmitting(false);
    }
  };

  const reloadReport = async () => {
    recovery.current = latest.current;
    setRecoveryState("loading");
    setNotice(null);
    setSaveState("saved");
    adoptStructured();
    // A restore or dismissal while the report loads already settled this.
    const settle = (state: "ready" | "failed") => setRecoveryState((current) => current === "loading" ? state : current);
    try {
      await onReload?.();
      settle("ready");
    } catch {
      settle("failed");
    }
  };

  const dismissRecovery = () => {
    recovery.current = null;
    setRecoveryState(null);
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
    submissionKey.current = null;
    dismissRecovery();
    setNotice(null);
  };

  const saveLabel = saveState === "saving"
    ? "Saving…"
    : saveState === "queued"
      ? "Queued — will send when online"
      : saveState === "error"
        ? "Not saved — your text is still here"
        : "Draft saved";
  const summaryOwner = summarySourceLabel(summarySource, Boolean(summary.trim()));
  const summaryStreamingDisplay = streamingText || "Otto is reading your day…";
  const filledCount = FIELDS.filter((field) => composition[field].length > 0).length;
  const fieldIndex = step === "review" ? -1 : FIELDS.indexOf(step);
  const previousField = FIELDS[fieldIndex - 1];
  const nextField = FIELDS[fieldIndex + 1];
  const activeField = step === "review" ? null : FIELD_META[step];
  const dateLabel = dayLabel === "today" ? "Today’s report" : dayLabel;
  const reviewedLabel = returnedFeedback?.reviewedAt ? formatWorkOsDateTime(returnedFeedback.reviewedAt) : null;
  const evidenceCount = structuredEvidenceCount(structured.evidence);

  return (
    <section className="eod-structured eod-guided" aria-label="End-of-day report">
      <header className="eod-desk-bar">
        <div className="eod-desk-day">
          <strong>{dayLabel === "today" ? "Today" : dayLabel}</strong>
          <span>{returnedFeedback ? "Returned" : "Draft"}</span>
        </div>
        <div className="eod-structured-actions">
          {onShowAllEods ? <button type="button" className="eod-desk-all" onClick={onShowAllEods}>All EODs</button> : null}
          <button type="button" className="eod-desk-rebuild" onClick={onRedraft} disabled={saveState === "saving" || locked}>
            <RotateCw size={13} aria-hidden /> Rebuild from record
          </button>
          {onDelete ? <details className="eod-desk-menu" ref={actionsMenu} onToggle={(event) => setMenuOpen(event.currentTarget.open)}>
            <summary aria-label="More report actions" title="More report actions">···</summary>
            <button type="button" className="eod-delete-draft" onClick={onDelete} disabled={saveState === "saving" || locked}>
              <Trash2 size={13} aria-hidden /> Delete draft
            </button>
          </details> : null}
        </div>
      </header>

      {shiftOpen && onOpenDashboard ? <p className="eod-shift-open-notice eod-desk-shift" role="status">
        Your shift is still open. <button type="button" className="eod-inline-action" onClick={onOpenDashboard}>Clock out from the dashboard</button> when you are done, then finish this report.
      </p> : null}

      {returnedFeedback ? <aside className="eod-guided-feedback" aria-label="Manager feedback">
        <AlertCircle size={16} aria-hidden />
        <div>
          <strong>Changes requested</strong>
          {returnedFeedback.managerNotes ? <p>{returnedFeedback.managerNotes}</p> : <p>Update the report and resubmit it for review.</p>}
          {reviewedLabel ? <small>Reviewed {reviewedLabel}</small> : null}
        </div>
      </aside> : null}

      <div className="eod-desk-body">
        <aside className="eod-guided-rail" aria-label="Report steps and evidence">
          <nav className="eod-guided-steps" aria-label="Report sections">
            <p className="eod-guided-progress" aria-label={`${filledCount} of 3 sections filled`}>
              <span aria-hidden>{FIELDS.map((field) => <i key={field} data-filled={composition[field].length > 0} />)}</span>
              <em>{filledCount} of 3</em>
            </p>
            <ol>
              {FIELDS.map((field, index) => <li key={field}>
                <button type="button" aria-current={step === field ? "step" : undefined} disabled={submitting || submissionSent}
                  onClick={(event) => goToStep(field, event.detail > 0)}>
                  <span className="eod-guided-step-mark" aria-hidden data-filled={composition[field].length > 0} data-current={step === field}>
                    {composition[field].length > 0 ? <Check size={15} /> : index + 1}
                  </span>{FIELD_META[field].title}
                </button>
              </li>)}
              <li><button type="button" aria-current={step === "review" ? "step" : undefined} disabled={submitting || submissionSent}
                onClick={(event) => goToStep("review", event.detail > 0)}>
                <span className="eod-guided-step-mark" aria-hidden data-current={step === "review"}><FileText size={15} /></span>Review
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
                <label htmlFor={loomInputId}>Loom share link</label>
                <div className="eod-evidence-loom-row">
                  <input id={loomInputId} type="url" value={loomDraft} onChange={(event) => { setLoomDraft(event.target.value); setLoomError(false); }}
                    placeholder="https://www.loom.com/share/…" readOnly={locked} aria-invalid={loomError} aria-describedby={loomError ? loomErrorId : undefined} />
                  <button type="submit" className="quiet-action" disabled={locked || !loomDraft.trim()}>Attach</button>
                </div>
                {loomError ? <p id={loomErrorId} className="eod-guided-error" role="status">Use a loom.com share link.</p> : null}
              </form>}
            </section>
          ) : loomUrl ? (
            <section className="eod-evidence-loom" aria-label="Attached Loom recording">
              <p className="eod-evidence-note">Added by you · Read-only on this workspace</p>
              <div className="eod-evidence-loom-row">
                <a href={loomUrl} target="_blank" rel="noreferrer">Open attached Loom <ExternalLink size={14} aria-hidden /></a>
              </div>
            </section>
          ) : null} />
        </aside>

        <article className="eod-guided-card" aria-labelledby="eod-guided-heading">
          <header className="eod-guided-card-head">
            <h2 id="eod-guided-heading" ref={stepHeading} tabIndex={-1}>{activeField?.question ?? "Review your report"}</h2>
          </header>
          <div key={step} className={`eod-guided-content${animateStep ? " eod-guided-enter" : ""}`} data-step={step}>
            {clockedOut ? <p className="eod-guided-note eod-guided-auto-note">Your shift was clocked out automatically when this draft was created.</p> : null}
            {step === "review" ? <>
              <section className="eod-guided-summary" aria-labelledby="eod-guided-summary-title">
                <header className="eod-guided-summary-head">
                  <h3 id="eod-guided-summary-title" ref={summaryHeading} tabIndex={-1}>Summary</h3>
                  {summary.trim() && !summaryPending ? <small>{summaryOwner}</small> : null}
                  <div className="eod-guided-summary-actions">
                    {summaryPending ? <button type="button" onClick={cancelSummary}>Cancel</button> : null}
                    {!summaryPending && current && summary.trim() ? <button type="button" onClick={requestRegenerate} disabled={locked || !complete}>
                      <RotateCw size={13} aria-hidden /> Regenerate
                    </button> : null}
                  </div>
                </header>
                <div aria-busy={summaryPending}>
                  {summaryPending ? <>
                    <p className="eod-desk-summary-text">
                      {summaryStreamingDisplay}<span className="eod-guided-caret" aria-hidden />
                    </p>
                    <p className="eod-guided-note" role="status">Otto is writing your summary…</p>
                  </> : <>
                    <div className="eod-guided-summary-entry" data-draft-summary={summary}>
                      <textarea
                        rows={1}
                        value={summary}
                        onChange={(event) => editSummary(event.target.value)}
                        readOnly={locked}
                        aria-label="Summary"
                        maxLength={EOD_MAX_SUMMARY_CHARS}
                        placeholder="Sum up the day…"
                      />
                    </div>
                    {summaryError ? <p className="eod-guided-error" role="status">{summaryError}</p> : null}
                    {!current && !summaryConfirmRegenerate ? <div className="eod-guided-summary-confirm" role="status">
                      <span>{!summary.trim()
                        ? "Write your own summary above, or let Otto write one from your entries."
                        : editedSummary
                          ? "Your entries changed after you wrote this summary."
                          : "Your entries changed after this summary. Write a fresh one, or edit it yourself."}</span>
                      {editedSummary ? <button type="button" onClick={keepSummary} disabled={locked || !complete}>Keep my summary</button> : null}
                      <button type="button" onClick={requestRegenerate} disabled={locked || !complete}>
                        {editedSummary ? "Rewrite with Otto" : summaryError ? "Retry summary" : "Write summary"}
                      </button>
                    </div> : null}
                    {current && summaryError ? <button type="button" className="eod-guided-summary-retry" onClick={requestRegenerate} disabled={locked}>
                      Retry summary
                    </button> : null}
                    {summaryConfirmRegenerate ? <div className="eod-guided-summary-confirm" role="status">
                      <span>Replace your edited summary with a new one?</span>
                      <button type="button" onClick={() => void writeSummary()} disabled={locked || !complete}>Replace</button>
                      <button type="button" onClick={() => setSummaryConfirmRegenerate(false)} disabled={locked}>Cancel</button>
                    </div> : null}
                  </>}
                </div>
              </section>
              {FIELDS.map((field, index) => {
                const { title } = FIELD_META[field];
                return <section key={field} className="eod-guided-readback" aria-labelledby={`eod-guided-readback-${field}`}>
                  <h3 id={`eod-guided-readback-${field}`}><span className="eod-guided-readback-num" aria-hidden>0{index + 1}</span>{title}</h3>
                  {composition[field].length ? <ul>{composition[field].map((line, lineIndex) => <li key={lineIndex}>{line}</li>)}</ul>
                    : <p className="eod-guided-note">No entry yet.</p>}
                </section>;
              })}
            </> : <>
              <div className="eod-desk-lines">
                {linesOf(step).map((line, index) => <div key={index} className="eod-desk-line">
                  <span className="eod-desk-bullet" aria-hidden />
                  <div className="eod-desk-entry" data-draft-line={line}>
                    <textarea
                      ref={(node) => { entryFields.current[step][index] = node; }}
                      rows={1}
                      value={line}
                      onChange={(event) => updateLine(step, index, event.target.value)}
                      onKeyDown={(event) => handleLineKeyDown(event, step, index)}
                      readOnly={locked}
                      aria-label={`${FIELD_META[step].title} line ${index + 1}`}
                      maxLength={EOD_MAX_LINE_CHARS}
                      placeholder={index === 0 ? FIELD_META[step].placeholder : "Add another line…"}
                    />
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
                  aria-expanded={suggestOpen === step} aria-controls={`eod-guided-suggest-${step}`}
                  onClick={() => setSuggestOpen((open) => open === step ? null : step)}>
                  {structured.suggestions[step].length} {structured.suggestions[step].length === 1 ? "suggestion" : "suggestions"} <ChevronDown size={15} aria-hidden />
                </button> : null}
              </div>
              {suggestOpen === step && structured.suggestions[step].length > 0 ? <div className="eod-desk-suggest" id={`eod-guided-suggest-${step}`} role="region" aria-label={FIELD_META[step].source}>
                <p>{FIELD_META[step].source}</p>
                <div role="group" aria-label={`${FIELD_META[step].title} suggestions`}>
                  {structured.suggestions[step].map((text) => {
                    const consumed = composition[step].some((line) => line.toLowerCase() === text.toLowerCase());
                    return <button key={text} type="button" className={`eod-desk-chip${consumed ? " is-consumed" : ""}`}
                      onClick={() => addSuggestion(step, text)}
                      disabled={locked || consumed || composition[step].length >= MAX_LINES}>
                      <span>{text}</span>{consumed ? <small>Added</small> : <Plus size={15} aria-hidden />}
                    </button>;
                  })}
                </div>
              </div> : null}
              {fieldNotice?.field === step ? <p className="eod-guided-error" role="status">{fieldNotice.text}</p> : null}
            </>}
          </div>

          {notice ? <p className={`eod-structured-notice is-${notice.tone}`} role="status">
            {notice.text}
            {notice.conflict && onReload ? <button type="button" className="eod-structured-reload" disabled={locked} onClick={() => void reloadReport()}>Reload report</button> : null}
          </p> : null}
          {recoveryState ? <div className="eod-structured-notice is-info" role="status">
            {recoveryState === "loading" ? "Loading the saved report. Your earlier text is kept."
              : recoveryState === "failed" ? "The saved report could not be loaded again. Your earlier text is kept."
                : "The saved report is loaded. Your earlier text is kept until you restore or dismiss it."}
            <button type="button" className="eod-structured-reload" disabled={delivering} onClick={restoreRecovery}>Restore my text</button>
            <button type="button" className="eod-structured-reload" disabled={locked} onClick={dismissRecovery}>Dismiss</button>
          </div> : null}

          <footer className="eod-structured-footer">
            <span className={`eod-structured-save is-${saveState}`} role="status"><i aria-hidden /> {saveLabel}</span>
            <div className="eod-guided-forward">
              {step === "review" ? <>
                <button type="button" className="quiet-action eod-guided-back" disabled={submitting || submissionSent} onClick={(event) => goToStep("next", event.detail > 0)}>
                  <ArrowLeft size={16} aria-hidden /> Back to draft
                </button>
                <button type="button" ref={ctaRef} className="eod-structured-submit eod-guided-submit" onClick={openConfirm}
                  disabled={!complete || !current || locked}>
                  Submit for review <ArrowRight size={16} aria-hidden />
                </button>
              </> : <>
                {previousField ? <button type="button" className="quiet-action eod-guided-back" onClick={(event) => goToStep(previousField, event.detail > 0)}>
                  <ArrowLeft size={16} aria-hidden /> Back
                </button> : null}
                <button type="button" className="eod-structured-submit"
                  onClick={(event) => {
                    if (!composition[step].length) {
                      setFieldNotice({ field: step, text: `Add a line to ${FIELD_META[step].title.toLowerCase()} before continuing.` });
                      entryFields.current[step][0]?.focus();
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

      <dialog
        ref={confirmDialog}
        className="eod-guided-dialog"
        aria-labelledby={confirmTitleId}
        onCancel={(event) => {
          event.preventDefault();
          if (!submitting) closeConfirm();
        }}
        onClose={() => { if (!submitting && confirmOpen) setConfirmOpen(false); }}
        onClick={(event) => {
          if (event.target === event.currentTarget && !submitting) closeConfirm();
        }}
      >
        <article>
          <header>
            <h2 id={confirmTitleId}>Send this report?</h2>
            <button type="button" className="eod-guided-dialog-close" aria-label="Close confirmation" onClick={closeConfirm} disabled={submitting}>
              <X size={17} aria-hidden />
            </button>
          </header>
          <p>{dateLabel} will be sent to your {recipientLabel.toLowerCase()} for review.</p>
          <dl className="eod-guided-confirm-meta">
            {authorName ? <div><dt>From</dt><dd>{authorName}</dd></div> : null}
            <div><dt>Completed</dt><dd>{composition.completed.length} {composition.completed.length === 1 ? "line" : "lines"}</dd></div>
            <div><dt>In progress</dt><dd>{composition.inProgress.length} {composition.inProgress.length === 1 ? "line" : "lines"}</dd></div>
            <div><dt>Next</dt><dd>{composition.next.length} {composition.next.length === 1 ? "line" : "lines"}</dd></div>
            {evidenceCount > 0 ? <div><dt>Day record</dt><dd>{evidenceCount} recorded {evidenceCount === 1 ? "record" : "records"}</dd></div> : null}
            {loomUrl ? <div><dt>Loom</dt><dd>Attached</dd></div> : null}
          </dl>
          {summary.trim() && current ? <p className="eod-guided-confirm-summary">{summary}</p> : null}
          {confirmError ? <p className="eod-guided-confirm-error" role="alert">{confirmError}</p> : null}
          <footer>
            <button type="button" className="quiet-action" onClick={closeConfirm} disabled={submitting}>Cancel</button>
            <button type="button" className="eod-guided-dialog-primary" onClick={() => void submit()} disabled={submitting || !complete || !current || locked}>
              {submitting ? "Sending…" : "Send report"} <ArrowRight size={16} aria-hidden />
            </button>
          </footer>
        </article>
      </dialog>
    </section>
  );
}
