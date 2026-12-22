import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleCheck,
  Clock3,
  ContactRound,
  ExternalLink,
  FileText,
  GitPullRequest,
  Plus,
  RotateCw,
  Sparkles,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { formatWorkOsDateTime, formatWorkOsLetterDate } from "./dateFormat";
import { EodEvidenceDrawer, type EodScreenshotContent } from "./EodEvidenceDrawer";
import { EodLetterStamp } from "./EodLetterArt";
import "./styles/eod-guided.css";
import "./styles/eod-letter-study.css";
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

export type EodLetterComposerProps = {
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
  onReload?: () => void;
  onShowAllEods?: () => void;
};

type FieldKey = "completed" | "inProgress" | "next";
type ConfigView = "compose" | "review";
type SaveState = "saved" | "saving" | "queued" | "error";

const FIELD_META = {
  completed: {
    title: "Completed",
    source: "From today's record",
    placeholder: "Add what landed…",
  },
  inProgress: {
    title: "In progress",
    source: "From your recap",
    placeholder: "Add what is still moving…",
  },
  next: {
    title: "Next",
    source: "From your plan",
    placeholder: "Add where tomorrow starts…",
  },
} satisfies Record<FieldKey, { title: string; source: string; placeholder: string }>;
const FIELDS: FieldKey[] = ["completed", "inProgress", "next"];
const MAX_LINES = EOD_MAX_LINES;
const SAVE_DEBOUNCE_MS = 700;

export type EodDayRecordRow = {
  key: string;
  label: string;
  count: number;
  source: string;
};

/** The day record mirrors the real evidence snapshot. Sources are merged the
 * same way the drawer merges its tabs, and each count is the exact number of
 * records a click reveals. A mixed task group keeps the neutral "Tasks" label
 * instead of claiming every row was a completion. */
export function eodDayRecordRows(groups: readonly EodEvidenceGroup[]): EodDayRecordRow[] {
  const merged = new Map<string, { label: string; items: EodEvidenceGroup["items"] }>();
  for (const group of groups) {
    const source = group.source || "evidence";
    const previous = merged.get(source);
    if (previous) {
      previous.items = [...previous.items, ...group.items];
      if ((!previous.label || previous.label === source) && group.label) previous.label = group.label;
    } else {
      merged.set(source, { label: group.label || source, items: [...group.items] });
    }
  }
  return [...merged.entries()].map(([source, group]) => {
    const items = group.items;
    const allCompleted = source === "tasks" && items.length > 0 && items.every((item) => item.kind === "completed");
    const allRecaps = source === "worktivity" && items.length > 0 && items.every((item) => item.kind === "recap");
    const allHours = source === "worktivity" && items.length > 0 && items.every((item) => item.kind === "hour");
    const label = allCompleted ? "Tasks completed" : allRecaps ? "Recaps" : allHours ? "Activity context" : group.label;
    return { key: source, label, count: items.length, source };
  });
}

function DayRecordIcon({ source }: { source: string }) {
  if (source === "tasks") return <CircleCheck aria-hidden />;
  if (source === "worktivity") return <Clock3 aria-hidden />;
  if (source === "github") return <GitPullRequest aria-hidden />;
  if (source === "loom") return <Video aria-hidden />;
  if (source === "ghl" || source === "gohighlevel") return <ContactRound aria-hidden />;
  return <FileText aria-hidden />;
}

function linesFor(value: string[]): string[] {
  return value.length ? value : [""];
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

function summarySourceLabel(source: EodStructuredReport["summarySource"], hasLead: boolean, hasSummary: boolean): string {
  if (source === "assembled") {
    return hasLead ? "Assembled from your entries and recorded activity" : "Assembled from your entries";
  }
  if (source === "otto") return "Otto · written from your entries and recorded activity";
  return hasSummary ? "Written by you" : "Summary from your report";
}

/** The desktop structured EOD Letter. The server owns suggestions and evidence;
 * this component owns the employee's words, the summary, the Loom link, the
 * in-place final review, and the save/submit surface. */
export function EodLetterComposer({
  structured,
  reportDate = null,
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
}: EodLetterComposerProps) {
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
  const [summaryEditing, setSummaryEditing] = useState(false);
  const [summaryConfirmRegenerate, setSummaryConfirmRegenerate] = useState(false);
  const [loomUrl, setLoomUrl] = useState(structured.loomUrl ?? "");
  const [loomDraft, setLoomDraft] = useState("");
  const [loomError, setLoomError] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState<FieldKey | null>(null);
  const [view, setView] = useState<ConfigView>("compose");
  const [fieldNotice, setFieldNotice] = useState<{ field: FieldKey; text: string } | null>(null);
  const [newLine, setNewLine] = useState<{ field: FieldKey; index: number } | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [notice, setNotice] = useState<{ tone: "error" | "info"; text: string; conflict?: boolean } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submissionSent, setSubmissionSent] = useState(false);
  const [recoveryAvailable, setRecoveryAvailable] = useState(false);
  const [reloadPending, setReloadPending] = useState(false);
  const loomInputId = useId();
  const loomErrorId = useId();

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
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const sheetHeading = useRef<HTMLHeadingElement>(null);
  const summaryHeading = useRef<HTMLElement>(null);
  const entryFields = useRef<Record<FieldKey, Array<HTMLTextAreaElement | null>>>({ completed: [], inProgress: [], next: [] });
  const nextFocus = useRef<{ field: FieldKey; index: number } | null>(null);
  const confirmDialog = useRef<HTMLDialogElement>(null);
  const confirmOpener = useRef<HTMLElement | null>(null);
  const ctaRef = useRef<HTMLButtonElement>(null);
  const submissionKey = useRef<string | null>(null);
  const previousView = useRef<ConfigView>("compose");

  useEffect(() => { latest.current = input; }, [input]);
  useEffect(() => { busy.current = locked; }, [locked]);
  useEffect(() => { saveRef.current = onSave; }, [onSave]);
  useEffect(() => {
    if (!nextFocus.current) return;
    const target = nextFocus.current;
    nextFocus.current = null;
    entryFields.current[target.field][target.index]?.focus();
  });
  useEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    if (view === "review") reviewHeading.current?.focus({ preventScroll: true });
    else sheetHeading.current?.focus({ preventScroll: true });
  }, [view]);
  useEffect(() => {
    if (!newLine) return;
    const timer = window.setTimeout(() => setNewLine(null), 220);
    return () => window.clearTimeout(timer);
  }, [newLine]);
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
    setCompleted(linesFor(structured.completed));
    setInProgress(linesFor(structured.inProgress));
    setNext(linesFor(structured.next));
    setSummary(structured.summary);
    setSummaryGeneratedAt(structured.summaryGeneratedAt);
    setSummarySource(structured.summarySource);
    setSummarySignature(structured.summarySignature);
    setSummaryEditing(false);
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
    setNewLine({ field, index: lines.length });
    setLines(field, [...lines, ""]);
    setFieldNotice(null);
    markDirty();
  };

  const handleLineKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>, field: FieldKey, index: number) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    if (locked) return;
    event.preventDefault();
    const lines = linesOf(field);
    if (index < lines.length - 1) {
      nextFocus.current = { field, index: index + 1 };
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
    setNewLine({ field, index: currentLines.length });
    setLines(field, [...currentLines, text]);
    setSuggestOpen(null);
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
      setSummaryEditing(false);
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

  const enterReview = () => {
    if (submitting || submissionSent || suppressSave.current) return;
    const missing = FIELDS.find((field) => composition[field].length === 0);
    if (missing) {
      setView("compose");
      setFieldNotice({ field: missing, text: `Add a line to ${FIELD_META[missing].title.toLowerCase()} before reviewing.` });
      nextFocus.current = { field: missing, index: 0 };
      setNotice(null);
      return;
    }
    setFieldNotice(null);
    setNotice(null);
    setSuggestOpen(null);
    setView("review");
    const editedStaleSummary = Boolean(summary.trim()) && summarySource === null;
    if (!current && !editedStaleSummary) void writeSummary();
  };

  const backToDraft = () => {
    if (submitting || submissionSent) return;
    setSummaryConfirmRegenerate(false);
    setFieldNotice(null);
    setView("compose");
  };

  const openConfirm = () => {
    if (view !== "review" || submitting || submissionSent || locked) return;
    const missing = FIELDS.find((field) => composition[field].length === 0);
    if (missing) {
      setView("compose");
      setFieldNotice({ field: missing, text: `Add a line to ${FIELD_META[missing].title.toLowerCase()} before sending.` });
      nextFocus.current = { field: missing, index: 0 };
      return;
    }
    if (!current) {
      if (summary.trim() && summarySource === null) {
        setSummaryConfirmRegenerate(false);
        return;
      }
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
    if (view !== "review" || !complete || !current || locked || suppressSave.current) return;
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
    setSummaryEditing(Boolean(typeof saved.summary === "string" && saved.summary.trim()));
    setLoomUrl(normalizeLoomShareUrl(saved.loomUrl) ?? "");
    dirty.current = true;
    submissionKey.current = null;
    setRecoveryAvailable(false);
    setNotice(null);
  };

  const editSummary = (value: string) => {
    if (locked) return;
    setSummary(value.slice(0, EOD_MAX_SUMMARY_CHARS));
    setSummaryEditing(true);
    // Manual edits are the employee's own words; provenance stays truthful
    // instead of claiming Otto wrote text the employee rewrote. The current
    // composition signature makes the employee's replacement eligible to send.
    setSummarySource(null);
    setSummaryGeneratedAt(null);
    setSummarySignature(eodCompositionSignature(composition));
    setSummaryError(null);
    markDirty();
  };

  const requestRegenerate = () => {
    if (locked || !complete) return;
    if (summary.trim() && summarySource === null) {
      setSummaryConfirmRegenerate(true);
      return;
    }
    void writeSummary();
  };

  const saveLabel = saveState === "saving"
    ? "Saving…"
    : saveState === "queued"
      ? "Queued — will send when online"
      : saveState === "error"
        ? "Not saved — your text is still here"
        : "Draft saved";
  const summaryOwner = summarySourceLabel(summarySource, Boolean(structured.summaryLead), Boolean(summary.trim()));
  const editedSummary = Boolean(summary.trim()) && summarySource === null;
  const showSummaryEditor = !summaryPending && (summaryEditing || (current && Boolean(summary.trim())) || editedSummary);
  const filledCount = FIELDS.filter((field) => composition[field].length > 0).length;
  const dateLabel = reportDate ? formatWorkOsLetterDate(reportDate) : dayLabel === "today" ? "Today’s report" : dayLabel;
  const evidenceRows = eodDayRecordRows(structured.evidence);
  const loomGroup = structured.evidence.find((group) => group.source === "loom");
  const loomRecordedCount = loomGroup?.items.length ?? 0;
  const showLoomRow = loomEnabled || Boolean(loomGroup) || Boolean(loomUrl);
  const hasStaleSummaryNote = view === "compose" && Boolean(summary.trim()) && !current && !summaryPending && !summaryError;
  const ticketTitle = view === "review"
    ? summaryPending
      ? "Reviewing your day"
      : complete && current
        ? "Ready to send"
        : "Almost ready"
    : filledCount === 0
      ? "Start your report"
      : filledCount === 3
        ? "Ready for review"
        : "Draft in progress";
  const ticketNote = view === "compose" && hasStaleSummaryNote
    ? "Summary needs a rewrite after your edits."
    : !complete && view === "compose"
      ? "Each section needs a line before review."
      : null;
  const ctaDisabled = view === "compose"
    ? submitting || submissionSent
    : submitting || submissionSent || !complete || !current || summaryPending;
  const ctaLabel = view === "compose" ? "Review report" : submitting ? "Sending…" : "Submit for review";
  const summaryStreamingDisplay = streamingText || "Otto is reading your day…";
  const reviewedLabel = returnedFeedback?.reviewedAt ? formatWorkOsDateTime(returnedFeedback.reviewedAt) : null;

  return (
    <section
      className="eod-letter"
      data-view={view}
      data-testid="eod-letter"
      aria-label="End-of-day report"
    >
      <div className="eod-letter-grid">
        <article className="eod-letter-sheet" data-view={view} aria-labelledby="eod-letter-title">
          <header className="eod-letter-head">
            <div className="eod-letter-titleblock">
              <p className="eod-letter-eyebrow">
                {view === "review" ? "Daily report / Ready to review" : "Daily report / Draft"}
              </p>
              <h2 className="eod-letter-date" id="eod-letter-title" ref={sheetHeading} tabIndex={-1}>
                {dateLabel}
              </h2>
              <p className="eod-letter-byline">
                {authorName ? <><span>{authorName}</span><ArrowRight aria-hidden /></> : null}
                <span>{recipientLabel}</span>
              </p>
            </div>
            <EodLetterStamp />
          </header>

          {shiftOpen && onOpenDashboard ? <p className="eod-letter-shift-notice eod-shift-open-notice" role="status">
            Your shift is still open. <button type="button" className="eod-inline-action" onClick={onOpenDashboard}>Clock out from the dashboard</button> when you are done, then finish this report.
          </p> : null}

          {clockedOut ? <p className="eod-letter-summary-status">Your shift was clocked out automatically when this draft was created.</p> : null}

          {returnedFeedback ? <aside className="eod-letter-feedback" aria-label="Manager feedback">
            <AlertCircle aria-hidden />
            <div>
              <strong>Changes requested</strong>
              {returnedFeedback.managerNotes ? <p>{returnedFeedback.managerNotes}</p> : <p>Update the report and resubmit it for review.</p>}
              {reviewedLabel ? <small>Reviewed {reviewedLabel}</small> : null}
            </div>
          </aside> : null}

          {notice ? <p className={`eod-letter-notice${notice.tone === "info" ? " is-info" : ""}`} role="status">
            {notice.text}
            {notice.conflict && onReload ? <button type="button" disabled={locked} onClick={reloadReport}>Reload report</button> : null}
            {recoveryAvailable ? <button type="button" disabled={locked} onClick={restoreRecovery}>Restore my text</button> : null}
          </p> : null}

          {view === "compose" ? (
            <div className="eod-letter-view" key="compose">
              {FIELDS.map((field, index) => {
                const meta = FIELD_META[field];
                const lines = linesOf(field);
                const suggestions = structured.suggestions[field];
                const used = new Set(composition[field].map((line) => line.toLowerCase()));
                const allUsed = suggestions.length > 0 && suggestions.every((text) => used.has(text.toLowerCase()));
                const fieldsLocked = locked || composition[field].length >= MAX_LINES;
                return <section key={field} className="eod-letter-section" data-filled={composition[field].length > 0}>
                  <header className="eod-letter-section-head">
                    <span className="eod-letter-section-num" aria-hidden>0{index + 1}</span>
                    <h3>{meta.title}</h3>
                    <button
                      type="button"
                      className="eod-letter-suggest-toggle"
                      aria-expanded={suggestOpen === field}
                      aria-controls={`eod-letter-${field}-suggestions`}
                      aria-label={suggestions.length === 0
                        ? `No ${meta.title.toLowerCase()} suggestions yet`
                        : allUsed
                          ? `All ${meta.title.toLowerCase()} suggestions added`
                          : `${meta.title} suggestions`}
                      disabled={locked || suggestions.length === 0 || allUsed}
                      title={suggestions.length === 0 ? "No suggestions from this record yet." : allUsed ? "All suggestions are already in your report." : undefined}
                      onClick={() => setSuggestOpen((currentOpen) => currentOpen === field ? null : field)}
                    >
                      <Sparkles aria-hidden /> {allUsed ? "Added" : "Suggestions"} <ChevronDown aria-hidden />
                    </button>
                  </header>
                  {suggestOpen === field && suggestions.length > 0 ? <div className="eod-letter-suggest-panel" id={`eod-letter-${field}-suggestions`} role="region" aria-label={meta.source}>
                    <p>{meta.source} · Choose a line to add</p>
                    <div className="eod-letter-suggest-list" role="group" aria-label={`${meta.title} suggestions`}>
                      {suggestions.map((text) => {
                        const consumed = used.has(text.toLowerCase());
                        return <button
                          key={text}
                          type="button"
                          className={`eod-letter-suggest-chip${consumed ? " is-consumed" : ""}`}
                          disabled={locked || consumed || composition[field].length >= MAX_LINES}
                          onClick={() => addSuggestion(field, text)}
                        >
                          <span>{text}</span>{consumed ? <small>Added</small> : <Plus aria-hidden />}
                        </button>;
                      })}
                    </div>
                  </div> : null}
                  <div className="eod-letter-lines">
                    {lines.map((line, lineIndex) => <div
                      key={`${field}-${lineIndex}`}
                      className={`eod-letter-line${newLine?.field === field && newLine.index === lineIndex ? " is-new" : ""}`}
                    >
                      <i aria-hidden />
                      <div className="eod-letter-entry" data-draft-line={line}>
                        <textarea
                          ref={(node) => { entryFields.current[field][lineIndex] = node; }}
                          rows={1}
                          value={line}
                          onChange={(event) => updateLine(field, lineIndex, event.target.value)}
                          onKeyDown={(event) => handleLineKeyDown(event, field, lineIndex)}
                          readOnly={locked}
                          aria-label={`${meta.title} line ${lineIndex + 1}`}
                          maxLength={EOD_MAX_LINE_CHARS}
                          placeholder={lineIndex === 0 ? meta.placeholder : "Add another line…"}
                        />
                      </div>
                      <button
                        type="button"
                        className="eod-letter-line-remove"
                        onClick={() => removeLine(field, lineIndex)}
                        aria-label={`Delete ${meta.title} line ${lineIndex + 1}`}
                        title="Delete this line"
                        disabled={locked}
                      >
                        <X aria-hidden />
                      </button>
                    </div>)}
                  </div>
                  <button
                    type="button"
                    className="eod-letter-add"
                    onClick={() => addLine(field)}
                    disabled={locked || lines.length >= MAX_LINES}
                  >
                    <Plus aria-hidden /> Add a line
                  </button>
                  {fieldNotice?.field === field ? <p className="eod-letter-section-note" role="status">{fieldNotice.text}</p> : null}
                </section>;
              })}
            </div>
          ) : (
            <div className="eod-letter-view is-entering" key="review">
              <h2 id="eod-letter-review-heading" className="sr-only" ref={reviewHeading} tabIndex={-1}>Review your report</h2>
              {FIELDS.map((field, index) => {
                const meta = FIELD_META[field];
                const lines = composition[field];
                return <section key={field} className="eod-letter-section" data-filled={lines.length > 0} aria-labelledby={`eod-letter-review-${field}`}>
                  <header className="eod-letter-section-head">
                    <span className="eod-letter-section-num" aria-hidden>0{index + 1}</span>
                    <h3 id={`eod-letter-review-${field}`}>{meta.title}</h3>
                  </header>
                  {lines.length ? <ul className="eod-letter-review-lines">
                    {lines.map((line, lineIndex) => <li key={`${line}-${lineIndex}`}>
                      <i aria-hidden />
                      <span>{line}</span>
                    </li>)}
                  </ul> : <p className="eod-letter-review-empty">No lines in this section. Go back to editing to add one.</p>}
                </section>;
              })}

              <section className="eod-letter-summary" aria-labelledby="eod-letter-summary-title">
                <header className="eod-letter-summary-head">
                  <strong id="eod-letter-summary-title" ref={summaryHeading} tabIndex={-1}>Summary</strong>
                  {summary.trim() && !summaryPending ? <small>{summaryOwner}</small> : null}
                  <div className="eod-letter-summary-actions">
                    {summaryPending ? <button type="button" onClick={cancelSummary}>Cancel</button> : null}
                    {!summaryPending && current && summary.trim() ? <button type="button" onClick={requestRegenerate} disabled={locked || !complete}>
                      <RotateCw aria-hidden /> Regenerate
                    </button> : null}
                  </div>
                </header>
                {summaryPending ? <>
                  <p className="eod-letter-summary-text eod-desk-summary-text" aria-live="polite" aria-busy="true">
                    {summaryStreamingDisplay}<span className="eod-letter-summary-caret" aria-hidden />
                  </p>
                  <p className="eod-letter-summary-status" role="status">Otto is writing your summary…</p>
                </> : showSummaryEditor ? <>
                  <div className="eod-letter-summary-entry" data-draft-summary={summary}>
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
                  {!summary.trim() ? <p className="eod-letter-summary-status">Write a summary before sending.</p> : null}
                  {summaryError ? <p className="eod-letter-summary-status is-error" role="status">{summaryError}</p> : null}
                  {!current && summary.trim() && !summaryConfirmRegenerate ? <div className="eod-letter-summary-confirm" role="status">
                    <span>{editedSummary
                      ? "Entries changed since you edited this summary. Rewriting will replace your text."
                      : complete
                        ? "Entries changed since this summary. Write a fresh summary before sending."
                        : "Complete all three sections to rewrite the summary."}</span>
                    <button type="button" onClick={() => editedSummary ? setSummaryConfirmRegenerate(true) : void writeSummary()} disabled={locked || !complete}>
                      {editedSummary ? "Rewrite summary" : summaryError ? "Retry summary" : "Write summary"}
                    </button>
                  </div> : null}
                  {current && summary.trim() && summaryError ? <button type="button" className="eod-letter-summary-retry" onClick={requestRegenerate} disabled={locked}>
                    Retry summary
                  </button> : null}
                  {summaryConfirmRegenerate ? <div className="eod-letter-summary-confirm" role="status">
                    <span>Replace your edited summary with a new one?</span>
                    <button type="button" onClick={() => void writeSummary()} disabled={locked || !complete}>Replace</button>
                    <button type="button" onClick={() => setSummaryConfirmRegenerate(false)} disabled={locked}>Cancel</button>
                  </div> : null}
                </> : <>
                  <p className={`eod-letter-summary-status${summaryError ? " is-error" : ""}`} role="status">
                    {summaryError ?? (summary.trim()
                      ? complete
                        ? "Entries changed since this summary. Write a fresh summary before sending."
                        : "Complete all three sections to rewrite the summary."
                      : complete
                        ? "Write the opening paragraph once each section has a line."
                        : "Your opening paragraph writes itself once Completed, In progress and Next each carry a line.")}
                  </p>
                  {complete ? <button type="button" className="eod-letter-summary-retry" onClick={() => void writeSummary()} disabled={locked}>
                    {summaryError ? "Retry summary" : "Write summary"}
                  </button> : null}
                </>}
              </section>

              <footer className="eod-letter-sheet-foot">
                <span className={`eod-letter-save is-${saveState}`} role="status"><i aria-hidden /> {saveLabel}</span>
                <div className="eod-letter-foot-actions">
                  <button type="button" onClick={backToDraft} disabled={submitting || submissionSent}>
                    <ArrowLeft aria-hidden /> Back to editing
                  </button>
                </div>
              </footer>
            </div>
          )}
        </article>

        <EodEvidenceDrawer
          groups={structured.evidence}
          screenshots={screenshots}
          loomAttached={Boolean(loomUrl)}
          dayLabel={dateLabel}
          loomEditor={loomEnabled ? (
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
          ) : null}
          renderTriggers={(openEvidence) => <aside className="eod-letter-aside" aria-label="Report status and day record">
            <section className="eod-letter-ticket" aria-label="Report status">
              <p className="eod-letter-ticket-label">Report status</p>
              <h2>{ticketTitle}</h2>
              <div className="eod-letter-progress" aria-hidden>
                {FIELDS.map((field) => <i key={field} data-filled={composition[field].length > 0} />)}
              </div>
              <p className="eod-letter-ticket-count" aria-live="polite">{filledCount} of 3 sections filled</p>
              {ticketNote ? <p className="eod-letter-ticket-note">{ticketNote}</p> : null}
              <button
                type="button"
                ref={ctaRef}
                className="eod-letter-cta eod-structured-submit"
                disabled={ctaDisabled}
                onClick={() => view === "compose" ? enterReview() : openConfirm()}
              >
                {ctaLabel} <ArrowRight aria-hidden />
              </button>
            </section>

            <section className="eod-letter-record" aria-labelledby="eod-letter-record-title">
              <h3 id="eod-letter-record-title">Day record</h3>
              {evidenceRows.length === 0 ? <p className="eod-letter-record-empty">No recorded evidence for this day.</p> : null}
              {evidenceRows.length > 0 ? <ul className="eod-letter-record-list">
                {evidenceRows.map((row) => <li key={row.key}>
                  <button type="button" className="eod-letter-record-row has-count" onClick={(event) => openEvidence(event.currentTarget, row.source)}>
                    <DayRecordIcon source={row.source} />
                    <span className="eod-letter-record-label">{row.label}</span>
                    <strong>{row.count}</strong>
                    <ArrowUpRight aria-hidden />
                  </button>
                </li>)}
              </ul> : null}
              {showLoomRow ? <ul className="eod-letter-record-list">
                <li>
                  <button type="button" className="eod-letter-record-row is-loom" onClick={(event) => openEvidence(event.currentTarget, "loom")}>
                    <DayRecordIcon source="loom" />
                    <span className="eod-letter-record-label">{loomUrl ? "Edit Loom video" : loomRecordedCount ? "Loom recordings" : "Add Loom video"}</span>
                    {loomRecordedCount > 0 ? <>
                      <strong>{loomRecordedCount}</strong>
                      <ArrowUpRight aria-hidden />
                    </> : loomUrl ? <Check aria-hidden /> : <Plus aria-hidden />}
                  </button>
                </li>
              </ul> : null}
              {evidenceRows.length > 0 && !showLoomRow ? <ul className="eod-letter-record-list" aria-hidden /> : null}

              <div className="eod-letter-record-foot">
                <span className={`eod-letter-save is-${saveState}`} role="status"><i aria-hidden /> {saveLabel}</span>
                <div className="eod-letter-record-actions">
                  {onShowAllEods ? <button type="button" onClick={onShowAllEods}>All EODs</button> : null}
                  <button type="button" onClick={onRedraft} disabled={saveState === "saving" || locked}>
                    <RotateCw aria-hidden /> Rebuild from record
                  </button>
                  {onDelete ? <button type="button" className="eod-letter-delete" onClick={onDelete} disabled={saveState === "saving" || locked}>
                    <Trash2 aria-hidden /> Delete draft
                  </button> : null}
                </div>
              </div>
            </section>
          </aside>} />
      </div>

      <dialog
        ref={confirmDialog}
        className="eod-letter-dialog"
        aria-labelledby="eod-letter-confirm-title"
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
            <div>
              <p className="eod-letter-eyebrow">Final review</p>
              <h2 id="eod-letter-confirm-title">Send this report?</h2>
            </div>
            <button type="button" className="eod-letter-dialog-close" aria-label="Close confirmation" onClick={closeConfirm} disabled={submitting}>
              <X aria-hidden />
            </button>
          </header>
          <p>
            {dateLabel} will be submitted to your {recipientLabel.toLowerCase()} for review. You can edit it again if changes are requested.
          </p>
          <div className="eod-letter-confirm-letter">
            <strong>{authorName ? `${authorName} → ${recipientLabel}` : recipientLabel}</strong>
            <dl>
              <div><dt>Date</dt><dd>{dateLabel}</dd></div>
              <div><dt>Completed</dt><dd>{composition.completed.length} {composition.completed.length === 1 ? "line" : "lines"}</dd></div>
              <div><dt>In progress</dt><dd>{composition.inProgress.length} {composition.inProgress.length === 1 ? "line" : "lines"}</dd></div>
              <div><dt>Next</dt><dd>{composition.next.length} {composition.next.length === 1 ? "line" : "lines"}</dd></div>
              {structuredEvidenceCount(structured.evidence) > 0 ? <div><dt>Day record</dt><dd>{structuredEvidenceCount(structured.evidence)} recorded {structuredEvidenceCount(structured.evidence) === 1 ? "record" : "records"}</dd></div> : null}
              {loomUrl ? <div><dt>Loom</dt><dd>Attached</dd></div> : null}
            </dl>
            {summary.trim() && current ? <p className="eod-letter-confirm-draft">{summary}</p> : null}
          </div>
          {confirmError ? <p className="eod-letter-confirm-error" role="alert">{confirmError}</p> : null}
          <footer>
            <button type="button" className="eod-letter-dialog-secondary" onClick={closeConfirm} disabled={submitting}>Cancel</button>
            <button type="button" className="eod-letter-dialog-primary" onClick={() => void submit()} disabled={submitting || !complete || !current || locked}>
              {submitting ? "Sending…" : "Send report"} <ArrowRight aria-hidden />
            </button>
          </footer>
        </article>
      </dialog>
    </section>
  );
}

function structuredEvidenceCount(groups: readonly EodEvidenceGroup[]): number {
  return groups.reduce((count, group) => count + group.items.length, 0);
}
