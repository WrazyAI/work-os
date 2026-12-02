import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, Pencil, Trash2, Video, X } from "lucide-react";
import type { DailyPlan } from "./types";
import { AnnotationPopover, SelectionAnnotator, rectFromElement, type SelectionRect } from "./SelectionAnnotator";
import { FadeArc, Wave } from "./LoadingUi";
import { formatWorkOsDate } from "./dateFormat";
import { CheckedMoment } from "./CheckedMoment";
import { useModalScrollLock } from "./modalScrollLock";
import {
  annotationsForTarget,
  annotatedTextSegments,
  applyEditsToCommitments,
  countAnnotationsForCommitment,
  diffEditedCommitments,
  isAnnotationCommentValid,
  isAnnotationRangeValid,
  parseCriteriaLines,
  sanitizeComment,
  sanitizeQuote,
  type PlanAnnotation,
  type PlanDraftEdit,
} from "./planningAnnotations";
import { PLAN_SAVE_FALLBACK, type PlanningConfirmResult } from "./planningSave";

/** The date rail at the left of the brief. Work OS dates are calendar dates,
 * so a stored shift date is formatted in UTC and never shifts with the
 * viewer's timezone; a missing date falls back to the local day. */
function planningDateParts(value?: string | null) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? "");
  const date = match ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12)) : new Date();
  if (Number.isNaN(date.getTime())) return { label: "Today", day: "", month: "" };
  const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", {
    ...options,
    ...(match ? { timeZone: "UTC" as const } : {}),
  }).format(date);
  return {
    label: format({ weekday: "long", month: "long", day: "numeric" }),
    day: format({ day: "numeric" }),
    month: format({ month: "long" }),
  };
}

export type PlanningSessionState = "idle" | "drafting" | "interpreting" | "refining" | "clarifying" | "reviewing" | "saving" | "saved" | "confirmed" | "offline_fallback" | "ai_unavailable" | "save_error" | "conflict";
/** The planning modal is a two-view flow: the input view and the drafted plan. */
export type PlanningView = "compose" | "review";
/** The one primary forward action the footer offers for the visible view. */
export function planningPrimaryAction(view: PlanningView, hasDraft: boolean, fallbackSave: boolean): "build" | "review" | "confirm" {
  if (!hasDraft) return fallbackSave ? "confirm" : "build";
  return view === "compose" ? "review" : "confirm";
}
export const LOOM_ONLY_PLAN_INTENT = "Use the attached Loom recording to build today's plan.";
/** The compose view's build gate. A pasted link or a pasted transcript is the
 * source, so an unread link still enables Build: the click reads it first.
 * A recording Loom already says is unusable for the day stays blocked. */
export function planningBuildState(
  input: string,
  loomUrl: string,
  loomTranscript: string,
  loomReadback: { usableForDay: boolean } | null,
) {
  const hasLoomSource = Boolean(loomUrl.trim() || loomTranscript.trim());
  const effectiveInput = input.trim() || (hasLoomSource ? LOOM_ONLY_PLAN_INTENT : "");
  return {
    hasLoomSource,
    effectiveInput,
    canBuild: Boolean(effectiveInput) && loomReadback?.usableForDay !== false,
  };
}
export type LoomReadback = { title: string | null; durationSeconds: number | null; createdLocalDate: string | null; verdict: string; usableForDay: boolean; metadataAvailable: boolean };
export type PlanningInterpretation = {
  buildId?: string;
  rawIntent: string;
  summary: string;
  commitments: Array<{ clientId: string; linkedTaskId?: string; title: string; objective: string; successCriteria: string[]; dependency?: string; blocker?: string; estimatedMinutes?: number; sourceRefs: Array<{ provider: string; type: string; id: string; label?: string }>; confidence: number }>;
  clarifications: Array<{ id: string; commitmentId?: string; question: string; reason: string }>;
  readiness: "ready" | "needs_one_clarification" | "needs_multiple_clarifications";
};

export type EditedCommitmentFields = { title: string; objective: string; successCriteria: string[] };

/** Renders only the exact selected ranges, including repeated phrases. */
function annotatedNodes(text: string, target: string, annotations: PlanAnnotation[], keyPrefix: string, onOpen?: (ids: string[], element: Element) => void): ReactNode[] {
  return annotatedTextSegments(text, annotations, target).map((segment, index) => segment.annotationCount
    ? <mark
      key={`${keyPrefix}-${index}`}
      className="planning-annotation-mark"
      role={onOpen ? "button" : undefined}
      tabIndex={onOpen ? 0 : undefined}
      title={onOpen ? "Review annotation feedback" : undefined}
      onClick={onOpen ? (event) => { event.stopPropagation(); onOpen(segment.annotationIds, event.currentTarget); } : undefined}
      onKeyDown={onOpen ? (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpen(segment.annotationIds, event.currentTarget); } } : undefined}
    >{segment.text}</mark>
    : segment.text);
}

/** Read-only multi-line text renders one hanging-indent row per line so every
 * row carries its own bullet. Annotation ranges are document-relative, so each
 * row rebases the ranges that fall inside it, and a hidden newline separator
 * stays between rows so text selections measure the same newline-joined
 * offsets as the stored value. */
function annotatedLineNodes(text: string, target: string, annotations: PlanAnnotation[], keyPrefix: string, onOpen?: (ids: string[], element: Element) => void): ReactNode[] {
  const lines = text.split("\n");
  let offset = 0;
  return lines.map((line, index) => {
    const start = offset;
    offset += line.length + 1;
    const lineAnnotations = annotations
      .filter((annotation) => annotation.target === target && annotation.end > start && annotation.start <= start + line.length)
      .map((annotation) => ({ ...annotation, start: Math.max(0, annotation.start - start), end: Math.min(line.length, annotation.end - start) }));
    return <Fragment key={`${keyPrefix}-line-${index}`}>
      {index > 0 && <span className="planning-document-break" aria-hidden="true">{"\n"}</span>}
      <span className="planning-document-line">{annotatedNodes(line, target, lineAnnotations, `${keyPrefix}-${index}`, onOpen)}</span>
    </Fragment>;
  });
}

export function PlanningDocumentText({
  className,
  target,
  value,
  annotations,
  editing,
  label,
  maxLength,
  onOpenAnnotation,
  onDocumentInput,
  onChange,
  lines = false,
}: {
  className: string;
  target: string;
  value: string;
  annotations: PlanAnnotation[];
  editing: boolean;
  label: string;
  maxLength: number;
  onOpenAnnotation?: (ids: string[], element: Element) => void;
  onDocumentInput?: () => void;
  onChange: (value: string) => void;
  /** Render each row of a multi-line value as its own bulletted line (read-only). */
  lines?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  // While the field is editable the DOM owns its text. React rendering the
  // value as a child on every keystroke re-set the text node and dropped the
  // caret back to the start of the sentence; the effect now only fills
  // external changes, and it never fights a focused field.
  useDocumentLayoutEffect(() => {
    const element = ref.current;
    if (!element || !editing) return;
    if (document.activeElement === element) return;
    if (element.textContent !== value) element.textContent = value;
  }, [editing, value]);
  /** Park the caret after the last character; used after truncating an
   * oversized insertion so the browser's own post-input fix-up cannot snap it
   * back to the start. */
  const placeCaretAtEnd = (element: HTMLElement) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(false);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  };
  return <div
    // The editable field owns its text node while React renders no children.
    // Switching modes must start from a clean node, or React appends the
    // read-only value beside the text the layout effect wrote.
    key={editing ? "editing" : "read"}
    ref={ref}
    className={className}
    data-annotate-target={target}
    contentEditable={editing}
    suppressContentEditableWarning
    role={editing ? "textbox" : undefined}
    aria-label={label}
    aria-multiline={editing || undefined}
    spellCheck={editing}
    onBeforeInput={(event) => {
      const data = (event.nativeEvent as InputEvent).data;
      const element = event.currentTarget;
      if (!editing || typeof data !== "string" || !data) return;
      const current = element.textContent ?? "";
      const selection = window.getSelection();
      const selected = selection && selection.rangeCount && selection.anchorNode && element.contains(selection.anchorNode)
        ? selection.toString().length
        : 0;
      if (current.length - selected + data.length <= maxLength) return;
      // Insert the truncated remainder ourselves: preventing the default keeps
      // the browser from reasserting the original insertion's caret afterwards.
      event.preventDefault();
      const range = selection && selection.rangeCount && selection.anchorNode && element.contains(selection.anchorNode)
        ? selection.getRangeAt(0)
        : null;
      const remaining = Math.max(0, maxLength - (current.length - selected));
      if (range) {
        range.deleteContents();
        if (remaining > 0) {
          const text = document.createTextNode(data.slice(0, remaining));
          range.insertNode(text);
          range.setStartAfter(text);
          range.collapse(true);
          selection?.removeAllRanges();
          selection?.addRange(range);
        }
      } else {
        element.textContent = current.slice(0, maxLength);
        placeCaretAtEnd(element);
      }
      onDocumentInput?.();
      onChange(element.textContent ?? "");
    }}
    onInput={(event) => {
      const element = event.currentTarget;
      const next = element.textContent ?? "";
      if (next.length > maxLength) {
        // Fallback for paths without beforeinput data (composition): truncate
        // and restore the caret after the browser finishes its own fix-up.
        element.textContent = next.slice(0, maxLength);
        placeCaretAtEnd(element);
        requestAnimationFrame(() => placeCaretAtEnd(element));
        onDocumentInput?.();
        onChange(element.textContent ?? "");
        return;
      }
      onDocumentInput?.();
      onChange(next);
    }}
  >{editing ? null : lines ? annotatedLineNodes(value, target, annotations, target, onOpenAnnotation) : annotatedNodes(value, target, annotations, target, onOpenAnnotation)}</div>;
}

/** Layout-timed before paint on the client; a plain effect in SSR tests. */
const useDocumentLayoutEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;

/** The confirmation that replaces the plan workspace the instant the write
 * lands: the checked animation plays once and holds its last frame. It closes
 * on OK, Escape, or a press outside the card — never on its own. */
export function PlanningConfirmation({ title, body, onClose }: { title: string; body: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return <div className="task-modal-backdrop planning-confirmation-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="checked-confirmation" role="dialog" aria-modal="true" aria-labelledby="planning-confirmation-title">
      <CheckedMoment />
      <h2 id="planning-confirmation-title">{title}</h2>
      <p>{body}</p>
      <div className="checked-confirmation-actions">
        <button type="button" autoFocus onClick={onClose}>OK</button>
      </div>
    </section>
  </div>;
}

export function PlanningSession({
  open,
  plan,
  active,
  busy,
  onClose,
  onInterpret,
  onRefine,
  onConfirm,
  seedInput,
  loomEnabled = false,
  onLoomPreview,
  lateReasonRequired = false,
  onSaveLateReason,
}: {
  open: boolean;
  plan: DailyPlan | null;
  active: boolean;
  busy: boolean;
  onClose: () => void;
  onInterpret: (input: string, loom?: { url?: string; transcript?: string }) => Promise<PlanningInterpretation>;
  onRefine: (input: string, draft: PlanningInterpretation, annotations: PlanAnnotation[], edits: PlanDraftEdit[], clarificationAnswers: Record<string, string>) => Promise<PlanningInterpretation>;
  onConfirm: (input: string, interpretation: PlanningInterpretation | null, clarificationAnswers: Record<string, string>) => Promise<PlanningConfirmResult>;
  /** Goal text handed off from the dock Focus panel. Takes precedence over the
   * saved plan when the modal opens, so Apply lands on the same intent. */
  seedInput?: string;
  /** True while this workday started 30+ minutes late with no recorded reason. */
  lateReasonRequired?: boolean;
  onSaveLateReason?: (reason: string) => Promise<void>;
  /** Loom analysis for the day's plan, opt-in per organization. */
  loomEnabled?: boolean;
  onLoomPreview?: (url: string) => Promise<LoomReadback | null>;
}) {
  const [input, setInput] = useState("");
  const [state, setState] = useState<PlanningSessionState>("idle");
  const [view, setView] = useState<PlanningView>("compose");
  const [loomOpen, setLoomOpen] = useState(false);
  const [loomUrl, setLoomUrl] = useState("");
  const [loomTranscript, setLoomTranscript] = useState("");
  const [loomReading, setLoomReading] = useState(false);
  const [loomError, setLoomError] = useState("");
  const [loomReadback, setLoomReadback] = useState<LoomReadback | null>(null);
  const [interpretation, setInterpretation] = useState<PlanningInterpretation | null>(null);
  const [builtIntent, setBuiltIntent] = useState("");
  const [clarificationAnswers, setClarificationAnswers] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [annotations, setAnnotations] = useState<PlanAnnotation[]>([]);
  const [feedbackMode, setFeedbackMode] = useState(false);
  const [feedbackDirty, setFeedbackDirty] = useState(false);
  const [deleteArmed, setDeleteArmed] = useState(false);
  const [edited, setEdited] = useState<Record<string, EditedCommitmentFields>>({});
  const [editedSummary, setEditedSummary] = useState<string | null>(null);
  const [pendingSelection, setPendingSelection] = useState<{ target: string; quote: string; start: number; end: number; rect: SelectionRect } | null>(null);
  const [openAnnotation, setOpenAnnotation] = useState<{ ids: string[]; rect: SelectionRect } | null>(null);
  const [pendingComment, setPendingComment] = useState("");
  const [lateReasonDraft, setLateReasonDraft] = useState("");
  const [lateReasonSaving, setLateReasonSaving] = useState(false);
  const [lateReasonSaved, setLateReasonSaved] = useState(false);
  const reviewRef = useRef<HTMLElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const intentRef = useRef<HTMLTextAreaElement | null>(null);
  useModalScrollLock(open);

  // Each view is its own screen: entering one starts at the top instead of
  // inheriting the other view's scroll position, and focus follows into the
  // drafted plan so keyboard users land on what just changed.
  useDocumentLayoutEffect(() => {
    if (!open) return;
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    if (view === "review") reviewRef.current?.focus();
  }, [open, view]);

  // The brief is one writing surface: let the field grow with the goal so a
  // long brief scrolls the page, never a nested textarea. Reopening remounts
  // the field with unchanged input, and a width change rewraps the same text,
  // so measure on open and observe the body's width as well as the input.
  useDocumentLayoutEffect(() => {
    const element = intentRef.current;
    if (!element) return;
    const measure = () => {
      element.style.height = "auto";
      element.style.height = `${Math.max(element.scrollHeight, 132)}px`;
    };
    measure();
    if (typeof ResizeObserver === "undefined" || !bodyRef.current) return;
    const observer = new ResizeObserver(measure);
    observer.observe(bodyRef.current);
    return () => observer.disconnect();
  }, [input, state, view, open]);

  useEffect(() => {
    if (!open) return;
    setInput(seedInput?.trim() ? seedInput : plan?.focus_summary ?? plan?.freeform_intent ?? "");
    setLoomOpen(false);
    setLoomUrl("");
    setLoomTranscript("");
    setLoomError("");
    setLoomReadback(null);
    setInterpretation(null);
    setBuiltIntent("");
    setView("compose");
    setClarificationAnswers(plan?.clarification_answers ?? {});
    setError("");
    setAnnotations([]);
    setFeedbackMode(false);
    setFeedbackDirty(false);
    setDeleteArmed(false);
    setEdited({});
    setEditedSummary(null);
    setPendingSelection(null);
    setPendingComment("");
    setOpenAnnotation(null);
    setState("drafting");
  }, [open, plan?.id]);

  if (!open) return null;

  // A submitted plan is done being edited: the plan workspace closes and hands
  // the moment to the checked confirmation.
  if (state === "confirmed" || state === "saved") {
    return <PlanningConfirmation
      title={state === "confirmed" ? "Plan confirmed" : "Plan saved"}
      body={state === "confirmed" ? "Your daily commitments are on the record." : "Your plan is saved. Confirm it when your shift starts."}
      onClose={onClose}
    />;
  }
  const hasDraft = interpretation !== null;
  const working = busy || state === "saving" || state === "interpreting" || state === "refining";
  const { hasLoomSource, effectiveInput, canBuild } = planningBuildState(input, loomUrl, loomTranscript, loomReadback);
  const planningInput = builtIntent || effectiveInput;
  const pendingValid = pendingSelection !== null && isAnnotationCommentValid(pendingComment);
  const unansweredClarifications = Boolean(interpretation?.clarifications.some((question) => !clarificationAnswers[question.id]?.trim()));
  const answeredClarifications = interpretation?.clarifications.filter((question) => clarificationAnswers[question.id]?.trim()) ?? [];
  const hasClarificationAnswers = answeredClarifications.length > 0;
  const editedCommitments = interpretation ? diffEditedCommitments(interpretation.commitments, edited) : [];
  const invalidEdits = (editedSummary !== null && !editedSummary.trim()) || Object.values(edited).some((fields) => !fields.title.trim() || !fields.objective.trim());
  const hasDocumentEdits = editedCommitments.length > 0 || (editedSummary !== null && editedSummary.trim() !== interpretation?.summary);
  const hasUnfinishedEditorWork = feedbackMode && (hasDocumentEdits || pendingSelection !== null || !!pendingComment.trim());
  const refineReady = hasDraft && !invalidEdits && (annotations.length > 0 || hasDocumentEdits || pendingValid || hasClarificationAnswers);
  // Escape hatch: when AI is down and the user is off-shift, a raw planning note
  // can still be saved. Every other path requires an AI-built draft first.
  const fallbackSave = state === "ai_unavailable" && !active && !hasDraft;
  const confirmBlockedReason = !hasDraft && !fallbackSave
    ? "Build your plan first — confirming unlocks after the first AI draft."
    : annotations.length > 0
      ? "Refine the plan or clear annotations to confirm."
      : invalidEdits
        ? "Plan titles, objectives, and the summary cannot be empty."
      : hasDocumentEdits || hasUnfinishedEditorWork
        ? "Finish your edits or refine before confirming."
        : unansweredClarifications
          ? "Answer the clarification questions to confirm."
          : hasClarificationAnswers
            ? "Refine the plan with your answers before confirming."
            : null;
  const confirmDisabled = working || !planningInput || confirmBlockedReason !== null;

  const resetDraftState = () => {
    setInterpretation(null);
    setClarificationAnswers({});
    setAnnotations([]);
    setFeedbackMode(false);
    setFeedbackDirty(false);
    setDeleteArmed(false);
    setEdited({});
    setEditedSummary(null);
    setPendingSelection(null);
    setPendingComment("");
    setBuiltIntent("");
  };

  /** Records the late-start reason on the session itself, independent of the
   * plan confirm so it survives closing the planner without saving a draft. */
  const saveLateReason = async () => {
    if (!onSaveLateReason || !lateReasonDraft.trim() || lateReasonSaving) return;
    setLateReasonSaving(true);
    try {
      await onSaveLateReason(lateReasonDraft.trim());
      setLateReasonDraft("");
      setLateReasonSaved(true);
    } catch (value) {
      setError(value instanceof Error ? value.message : "Your late-start reason could not be saved.");
      setState("save_error");
    } finally {
      setLateReasonSaving(false);
    }
  };

  /** Reads a pasted Loom link's public metadata and day verdict. Returns the
   * fresh result so Build can use it in the same click. */
  const readLoomSource = async (): Promise<LoomReadback | null> => {
    if (!loomUrl.trim() || !onLoomPreview || loomReading) return null;
    setLoomReading(true);
    setLoomError("");
    try {
      const result = await onLoomPreview(loomUrl.trim());
      setLoomReadback(result);
      if (!result) setLoomError("The Loom link could not be read. Check the link and try again.");
      return result;
    } catch {
      setLoomReadback(null);
      setLoomError("The Loom link could not be read. Check the link and try again.");
      return null;
    } finally {
      setLoomReading(false);
    }
  };
  const readLoom = () => void readLoomSource();

  const build = async (loomOnly = false) => {
    const requestedInput = loomOnly ? LOOM_ONLY_PLAN_INTENT : effectiveInput;
    if (!requestedInput) return;
    // A link the employee pasted but has not read yet is read now. Build stays
    // one action, and a recording Loom cannot use for the day stops before any
    // AI draft is requested.
    let readback = loomReadback;
    if (loomUrl.trim() && !readback) {
      readback = await readLoomSource();
      if (!readback || !readback.usableForDay) return;
    }
    if (readback?.usableForDay === false) return;
    resetDraftState();
    setState("interpreting");
    setError("");
    try {
      const transcript = loomTranscript.trim();
      const loom = loomUrl.trim()
        ? { url: loomUrl.trim(), ...(transcript ? { transcript } : {}) }
        : transcript ? { transcript } : undefined;
      const result = await onInterpret(requestedInput, loom);
      setInterpretation(result);
      setBuiltIntent(requestedInput);
      setView("review");
      setState(result.clarifications.length ? "clarifying" : "reviewing");
    } catch (value) {
      setError(value instanceof Error ? value.message : "Planning assistance is unavailable.");
      setState("ai_unavailable");
    }
  };

  /** Commits a valid pending selection+comment into the annotation list. Returns the settled list. */
  const flushPendingAnnotation = (current: PlanAnnotation[]): PlanAnnotation[] => {
    if (!pendingValid || !pendingSelection) return current;
    const next = [...current, { id: `annotation-${Date.now()}-${current.length}`, target: pendingSelection.target, start: pendingSelection.start, end: pendingSelection.end, quote: pendingSelection.quote, comment: sanitizeComment(pendingComment) }];
    setAnnotations(next);
    setPendingSelection(null);
    setPendingComment("");
    return next;
  };

  const refine = async () => {
    if (!interpretation || !planningInput || working || !refineReady) return;
    const settled = flushPendingAnnotation(annotations);
    const edits = editedCommitments;
    const answersForDraft = Object.fromEntries(interpretation.clarifications.flatMap((question) => {
      const answer = clarificationAnswers[question.id]?.trim();
      return answer ? [[question.id, answer]] : [];
    }));
    const draftForServer: PlanningInterpretation = {
      ...interpretation,
      summary: editedSummary?.trim() ? editedSummary.trim() : interpretation.summary,
      commitments: applyEditsToCommitments(interpretation.commitments, edited),
    };
    setFeedbackMode(false);
    setFeedbackDirty(false);
    setDeleteArmed(false);
    setPendingSelection(null);
    setPendingComment("");
    setOpenAnnotation(null);
    setState("refining");
    setView("review");
    setError("");
    try {
      const result = await onRefine(planningInput, draftForServer, settled, edits, answersForDraft);
      setInterpretation(result);
      setBuiltIntent(planningInput);
      setAnnotations([]);
      setEdited({});
      setEditedSummary(null);
      setClarificationAnswers((current) => Object.fromEntries(Object.entries(current).filter(([id]) => result.clarifications.some((question) => question.id === id))));
      setState(result.clarifications.length ? "clarifying" : "reviewing");
    } catch (value) {
      setError(value instanceof Error ? value.message : "Planning assistance is unavailable.");
      setState("ai_unavailable");
    }
  };

  const save = async () => {
    if (!planningInput || (!interpretation && !fallbackSave)) return;
    setState("saving");
    const effective = interpretation ? {
      ...interpretation,
      summary: editedSummary?.trim() ? editedSummary.trim() : interpretation.summary,
      commitments: applyEditsToCommitments(interpretation.commitments, edited),
    } : null;
    const answersForSave = interpretation ? Object.fromEntries(interpretation.clarifications.flatMap((question) => {
      const answer = clarificationAnswers[question.id]?.trim();
      return answer ? [[question.id, answer]] : [];
    })) : {};
    try {
      const result = await onConfirm(planningInput, effective, answersForSave);
      if (typeof result === "object") { setError(result.failed); setState("save_error"); return; }
      if (result === "confirmed") { setState("confirmed"); return; }
      if (result === "conflict") { setState("conflict"); return; }
      if (result === "rebuild") {
        // The AI build expired or was already used. Drop the stale draft so the
        // footer offers Build again instead of retrying a dead build id.
        resetDraftState();
        setView("compose");
        setError("The AI plan build expired. Build the plan again to confirm it.");
        setState("drafting");
        return;
      }
      setState(result === "queued" ? "offline_fallback" : "saved");
    } catch (value) {
      setError(value instanceof Error ? value.message : "");
      setState("save_error");
    }
  };

  const discardDraft = () => {
    resetDraftState();
    setState("drafting");
    setView("compose");
  };

  /** Back keeps the draft: it only returns to the plan input view. */
  const goToCompose = () => {
    if (busy || state === "saving") return;
    setDeleteArmed(false);
    setView("compose");
  };

  const toggleFeedback = () => {
    if (feedbackMode) {
      // Comments are explicit: leaving edit mode never submits unfinished feedback.
    setPendingSelection(null);
    setPendingComment("");
    setLateReasonDraft("");
    setLateReasonSaving(false);
    setLateReasonSaved(false);
      setOpenAnnotation(null);
      setFeedbackMode(false);
      setFeedbackDirty(false);
      setDeleteArmed(false);
    } else {
      setFeedbackMode(true);
      setDeleteArmed(false);
      setOpenAnnotation(null);
    }
  };

  const editFor = (clientId: string, fallback: EditedCommitmentFields): EditedCommitmentFields => edited[clientId] ?? fallback;
  const updateEdit = (clientId: string, fallback: EditedCommitmentFields, patch: Partial<EditedCommitmentFields>) => {
    setEdited((current) => ({ ...current, [clientId]: { ...editFor(clientId, fallback), ...patch } }));
    setFeedbackDirty(true);
  };

  /** Selection is valid only inside one semantic text block. */
  const captureDocumentSelection = () => {
    // Selection annotates in every mode; typing in the draft dismisses the pill
    // so selecting text to replace is never hijacked.
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) return;
    const range = selection.getRangeAt(0);
    const elementFor = (node: Node | null) => node instanceof Element ? node : node?.parentElement ?? null;
    const startHolder = elementFor(range.startContainer)?.closest?.("[data-annotate-target]") ?? null;
    const endHolder = elementFor(range.endContainer)?.closest?.("[data-annotate-target]") ?? null;
    const card = reviewRef.current;
    if (!startHolder || startHolder !== endHolder || !card || !card.contains(startHolder)) return;
    const target = startHolder.getAttribute("data-annotate-target");
    const text = startHolder.textContent ?? "";
    const quote = sanitizeQuote(range.toString());
    const before = document.createRange();
    before.selectNodeContents(startHolder);
    before.setEnd(range.startContainer, range.startOffset);
    const start = before.toString().length;
    const end = start + range.toString().length;
    if (!target || !quote || !isAnnotationRangeValid(text, start, end)) return;
    const box = range.getBoundingClientRect();
    setPendingSelection({ target, quote, start, end, rect: { top: box.top, left: box.left, width: box.width, height: box.height, bottom: box.bottom } });
    setOpenAnnotation(null);
    setFeedbackDirty(true);
  };

  const clearTransientAnnotator = () => {
    setPendingSelection(null);
    setPendingComment("");
    setOpenAnnotation(null);
  };

  const openAnnotationCard = (ids: string[], element: Element) => {
    const rect = rectFromElement(element);
    if (!rect) return;
    setPendingSelection(null);
    setPendingComment("");
    setOpenAnnotation({ ids, rect });
  };

  const updateAnnotation = (id: string, comment: string) => {
    setAnnotations((current) => current.map((annotation) => annotation.id === id ? { ...annotation, comment } : annotation));
    setFeedbackDirty(true);
  };

  const deleteAnnotation = (id: string) => {
    setAnnotations((current) => {
      const next = current.filter((annotation) => annotation.id !== id);
      setOpenAnnotation((open) => open ? { ...open, ids: open.ids.filter((candidate) => candidate !== id) } : null);
      return next;
    });
    setFeedbackDirty(true);
  };

  const effectiveSummary = interpretation && editedSummary !== null ? editedSummary : interpretation?.summary ?? "";
  const dateParts = planningDateParts(plan?.shift_date);
  const commitmentCount = interpretation?.commitments.length ?? 0;
  const materializeCopy = (() => {
    if (!interpretation) return "";
    const newGoals = interpretation.commitments.filter((commitment) => !commitment.linkedTaskId).length;
    const subtasks = interpretation.commitments.reduce((total, commitment) => total + commitment.successCriteria.length, 0);
    const taskCopy = `${newGoals} Work OS task${newGoals === 1 ? "" : "s"}`;
    const subtaskCopy = `${subtasks} subtask${subtasks === 1 ? "" : "s"}`;
    if (newGoals && subtasks) return `Confirming creates ${taskCopy} with ${subtaskCopy}.`;
    if (newGoals) return `Confirming creates ${taskCopy}.`;
    if (subtasks) return `Confirming adds ${subtaskCopy} to your existing tasks.`;
    return "";
  })();
  const footerHint = view === "review"
    ? confirmBlockedReason ?? materializeCopy
    : "One direction is enough. Otto will shape it into commitments.";

  const toggleLoom = () => {
    if (loomOpen) {
      setLoomOpen(false);
      setLoomUrl("");
      setLoomTranscript("");
      setLoomReadback(null);
      setLoomError("");
      return;
    }
    setLoomOpen(true);
  };

  return <div className="task-modal-backdrop planning-backdrop" role="presentation">
    <section className="planning-session planning-session--brief" role="dialog" aria-modal="true" aria-labelledby="planning-session-title">
      <header>
        {view === "review" && <button type="button" className="planning-back" aria-label="Back to plan input" title="Back" onClick={goToCompose} disabled={busy || state === "saving"}><ArrowLeft size={16} /></button>}
        <div className="planning-brief-heading">
          <small><span className="planning-brief-dot" aria-hidden="true" />{view === "review" ? `Draft · ${dateParts.label}` : dateParts.label}</small>
          <h2 id="planning-session-title">Plan your day</h2>
        </div>
        <button aria-label="Close planning session" onClick={onClose} disabled={busy || state === "saving"}><X size={16} /></button>
      </header>
      <div className={`planning-session-body is-${view} planning-brief-body`} ref={bodyRef}>
        <aside className="planning-brief-margin" aria-hidden="true">
          <span className="planning-brief-margin-label">{view === "review" ? "Draft" : "The day"}</span>
          <span className="planning-brief-day">{view === "review" ? String(commitmentCount).padStart(2, "0") : dateParts.day}</span>
          <span className="planning-brief-month">{view === "review" ? (commitmentCount === 1 ? "commitment" : "commitments") : dateParts.month}</span>
          <span className="planning-brief-rule" />
        </aside>
        <div className="planning-brief-content">
          {view === "compose" ? <>
            <label className="planning-brief-prompt" htmlFor="planning-intent">What is today for?</label>
            <div className="planning-brief-field">
              <textarea ref={intentRef} id="planning-intent" autoFocus maxLength={4000} value={input} disabled={busy || state === "saving" || state === "interpreting" || state === "refining"} onChange={(event) => { setInput(event.target.value); resetDraftState(); if (state !== "drafting") setState("drafting"); }} placeholder={loomEnabled ? "Add a direction, or build directly from your Loom below." : "Fix the failing integration test, then get the migration ready for review."} />
            </div>
            {loomEnabled && <div className="planning-loom">
              <button type="button" className={`planning-loom-toggle${loomOpen ? " active" : ""}`} aria-expanded={loomOpen} onClick={toggleLoom} disabled={working}>
                <span className="planning-loom-toggle-label"><Video size={15} /><span><strong>{loomOpen ? "Loom source attached" : "Plan from a Loom recording"}</strong><small>{loomOpen ? "Recording details and transcript" : "Use the recording instead of writing a brief"}</small></span></span>
                <span className="planning-loom-toggle-action">{loomOpen ? <><Trash2 size={13} aria-hidden="true" /><span className="sr-only">Remove the Loom source</span></> : "Add"}</span>
              </button>
              {loomOpen ? <div className="planning-loom-panel">
                <div className="planning-loom-heading"><div><strong>Recording link</strong></div><span className="planning-loom-badge">Optional</span></div>
                <div className="planning-loom-row">
                  <input value={loomUrl} onChange={(event) => { setLoomUrl(event.target.value); setLoomReadback(null); setLoomError(""); }} placeholder="https://www.loom.com/share/…" maxLength={500} aria-label="Loom share link" />
                  <button type="button" className="secondary" disabled={!loomUrl.trim() || loomReading || working} onClick={() => void readLoom()}>{loomReading ? "Reading…" : "Read Loom"}</button>
                </div>
                {loomError ? <p className="planning-loom-message is-error" role="alert"><AlertTriangle size={14} />{loomError}</p> : null}
                {loomReadback ? <div className={`planning-loom-readback${loomReadback.usableForDay ? "" : " is-warning"}`} role="status"><CheckCircle2 size={15} /><span><strong>{loomReadback.title ?? "Loom recording"}</strong><small>Recorded {loomReadback.createdLocalDate ? formatWorkOsDate(loomReadback.createdLocalDate) : "on an unverified date"}{loomReadback.durationSeconds ? ` - ${Math.round(loomReadback.durationSeconds / 60)} min` : ""}</small>{loomReadback.usableForDay ? <em>Ready for today's plan</em> : <em>Not usable for today's plan</em>}</span></div> : null}
                <details className="planning-loom-transcript"><summary>{loomTranscript.trim() ? "Transcript attached" : "Paste a transcript instead"}</summary><textarea value={loomTranscript} onChange={(event) => setLoomTranscript(event.target.value)} rows={3} maxLength={50000} placeholder="Paste the recording's transcript to build from it without the link." aria-label="Loom transcript" /></details>
                {hasLoomSource && input.trim() ? <button type="button" className="planning-loom-use" onClick={() => void build(true)} disabled={working || loomReading || loomReadback?.usableForDay === false}>Use Loom only <span>Build without the text above</span></button> : null}
              </div> : null}
            </div>}
            {lateReasonRequired && <div className="planning-notice planning-late-reason" role="status">
              <AlertTriangle size={16} />
              <span><strong>Late start.</strong> This workday began 30+ minutes after your scheduled start. Record the reason to clear Otto’s red signal.</span>
              <div className="planning-late-reason-field">
                <label htmlFor="planning-late-reason">Reason for the late start</label>
                <textarea id="planning-late-reason" maxLength={1000} value={lateReasonDraft} disabled={lateReasonSaving} onChange={(event) => setLateReasonDraft(event.target.value)} placeholder="What delayed your start?" />
                <button type="button" className="secondary" disabled={!lateReasonDraft.trim() || lateReasonSaving} onClick={() => void saveLateReason()}>{lateReasonSaving ? "Saving…" : "Save reason"}</button>
              </div>
            </div>}
            {lateReasonSaved && !lateReasonRequired && <div className="planning-confirmed" role="status"><CheckCircle2 size={17} /><span>Late-start reason recorded — Otto is back to his usual colour.</span></div>}
            {state === "interpreting" && <div className="planning-loading" role="status"><Wave className="planning-wave" /><span>Building a reviewable plan…</span></div>}
          </> : <>
            {state === "refining" && <div className="planning-loading" role="status"><FadeArc size={16} /><span>Refining your plan with your feedback…</span></div>}
            {interpretation && <section className={`planning-review${feedbackMode ? " is-editing" : ""}`} ref={reviewRef} tabIndex={-1} onMouseUp={captureDocumentSelection} onKeyUp={captureDocumentSelection}>
              <div className="planning-review-head">
                <div className="planning-brief-review-heading">
                  <h3 className="planning-brief-review-title">Here is the day, shaped.</h3>
                </div>
                <div className="planning-review-actions">
                  <button type="button" className={`planning-icon-button${feedbackMode ? " is-active" : ""}`} aria-pressed={feedbackMode} aria-label={feedbackMode ? "Finish feedback and edits" : "Give feedback or edit the draft"} title={feedbackMode ? "Finish feedback and edits" : "Give feedback or edit the draft"} onClick={toggleFeedback} disabled={working}>{feedbackMode ? <Check size={15} /> : <Pencil size={15} />}</button>
                  <button type="button" className={`planning-icon-button${deleteArmed ? " is-armed has-label" : ""}`} aria-label={deleteArmed ? "Confirm deletion of this draft" : "Delete this draft and start over"} title={deleteArmed ? "Click again to delete this draft" : "Delete this draft and start over"} onClick={() => { if (deleteArmed) discardDraft(); else setDeleteArmed(true); }} disabled={working}><Trash2 size={15} />{deleteArmed && <span>Delete?</span>}</button>
                </div>
              </div>
              {deleteArmed && <p className="planning-notice planning-delete-notice" role="status"><Trash2 size={15} /><span>Delete this draft and start over? Click the trash button again to confirm.</span></p>}
              {hasDraft && <p className="planning-status planning-feedback-hint" role="status"><Pencil size={15} /><span>{feedbackMode ? "Editing the draft — select text to attach feedback, or keep typing." : "Select text to attach feedback, or switch to Edit to change the wording."}</span></p>}
              {pendingSelection && <SelectionAnnotator quote={pendingSelection.quote} anchor={pendingSelection.rect} value={pendingComment} canSave={pendingValid} disabled={working} autoFocus={!feedbackMode} onChange={(value) => { setPendingComment(value); setFeedbackDirty(true); }} onSave={() => { flushPendingAnnotation(annotations); }} onCancel={() => { setPendingSelection(null); setPendingComment(""); }} />}
              {openAnnotation && (() => {
                const annotationsForCard = annotations.filter((annotation) => openAnnotation.ids.includes(annotation.id));
                return annotationsForCard.length ? <AnnotationPopover annotations={annotationsForCard} anchor={openAnnotation.rect} onEdit={updateAnnotation} onDelete={deleteAnnotation} onClose={() => setOpenAnnotation(null)} /> : null;
              })()}
              <div className="planning-document-summary-row"><PlanningDocumentText className="planning-document-summary" target="summary" value={effectiveSummary} annotations={annotations} editing={feedbackMode} label="Plan summary" maxLength={500} onOpenAnnotation={openAnnotationCard} onDocumentInput={clearTransientAnnotator} onChange={(value) => { setEditedSummary(value); setFeedbackDirty(true); }} />{!feedbackMode && annotationsForTarget(annotations, "summary").length > 0 && <span className="planning-annotation-bubble" aria-label={`${annotationsForTarget(annotations, "summary").length} annotations on the summary`}>{annotationsForTarget(annotations, "summary").length}</span>}</div>
              {interpretation.commitments.map((commitment, index) => {
                const targetTitle = `title:${commitment.clientId}`;
                const targetObjective = `objective:${commitment.clientId}`;
                const targetCriteria = `criteria:${commitment.clientId}`;
                const fields = editFor(commitment.clientId, { title: commitment.title, objective: commitment.objective, successCriteria: commitment.successCriteria });
                const bubbleCount = countAnnotationsForCommitment(annotations, commitment.clientId);
                const editable = feedbackMode;
                return <article key={commitment.clientId}>
                  <b><span className="planning-review-index">{String(index + 1).padStart(2, "0")}</span>{!feedbackMode && bubbleCount > 0 && <span className="planning-annotation-bubble" aria-label={`${bubbleCount} annotations on this commitment`}>{bubbleCount}</span>}</b>
                  <div>
                    <PlanningDocumentText className="planning-document-title" target={targetTitle} value={fields.title} annotations={annotations} editing={editable} label={`Commitment ${index + 1} title`} maxLength={240} onOpenAnnotation={openAnnotationCard} onDocumentInput={clearTransientAnnotator} onChange={(value) => updateEdit(commitment.clientId, { title: commitment.title, objective: commitment.objective, successCriteria: commitment.successCriteria }, { title: value })} />
                    <PlanningDocumentText className="planning-document-objective" target={targetObjective} value={fields.objective} annotations={annotations} editing={editable} label={`Commitment ${index + 1} objective`} maxLength={1000} onOpenAnnotation={openAnnotationCard} onDocumentInput={clearTransientAnnotator} onChange={(value) => updateEdit(commitment.clientId, { title: commitment.title, objective: commitment.objective, successCriteria: commitment.successCriteria }, { objective: value })} />
                    {(editable || fields.successCriteria.length > 0) && <>
                      <small>Done when</small>
                      <PlanningDocumentText className="planning-document-criteria" target={targetCriteria} value={fields.successCriteria.join("\n")} annotations={annotations} editing={editable} label={`Commitment ${index + 1} success criteria, one per line`} maxLength={1500} lines onOpenAnnotation={openAnnotationCard} onDocumentInput={clearTransientAnnotator} onChange={(value) => updateEdit(commitment.clientId, { title: commitment.title, objective: commitment.objective, successCriteria: commitment.successCriteria }, { successCriteria: parseCriteriaLines(value) })} />
                    </>}
                  </div>
                </article>;
              })}
              {interpretation.clarifications.length > 0 && <div className="planning-clarifications"><strong>{interpretation.clarifications.length === 1 ? "One thing to clarify" : `${interpretation.clarifications.length} things to clarify`}</strong>{interpretation.clarifications.map((question) => <label key={question.id} htmlFor={`planning-clarification-${question.id}`}><span>{question.question}</span><textarea id={`planning-clarification-${question.id}`} maxLength={1000} value={clarificationAnswers[question.id] ?? ""} disabled={busy || state === "saving" || state === "refining"} onChange={(event) => setClarificationAnswers((current) => ({ ...current, [question.id]: event.target.value }))} /></label>)}</div>}
            </section>}
          </>}
          {state === "ai_unavailable" && <div className="planning-notice"><AlertTriangle size={16} /><span>{error} {hasDraft ? "Your current draft is kept." : active ? "Try building again — confirming needs an AI-built plan while on shift." : "You can still save your own planning note."}</span></div>}
          {state === "offline_fallback" && <div className="planning-notice"><AlertTriangle size={16} /><span>{interpretation ? "Your structured plan is queued locally. It is not confirmed until sync succeeds." : "Your raw planning note is queued locally."}</span></div>}
          {state === "conflict" && <div className="planning-notice"><AlertTriangle size={16} /><span>Your workspace has a newer confirmed plan, and it is showing now. Close this and reopen the focus editor to change it.</span></div>}
          {state === "save_error" && <div className="planning-notice"><AlertTriangle size={16} /><span>{error || PLAN_SAVE_FALLBACK}</span></div>}
        </div>
      </div>
      <footer className="planning-brief-footer">
        {footerHint && <div className="planning-brief-hint">{footerHint}</div>}
        <div className="planning-brief-actions">
          {annotations.length > 0 && <span className="planning-annotation-pill">{annotations.length} Annotation{annotations.length === 1 ? "" : "s"}<button type="button" aria-label="Clear all annotations" title="Clear all annotations" onClick={() => { setAnnotations([]); setPendingSelection(null); setPendingComment(""); }}><X size={12} /></button></span>}
          <button className="secondary" onClick={onClose} disabled={busy || state === "saving"}>Close</button>
          {view === "review" && <button className="secondary planning-refine-button" onClick={() => void refine()} aria-busy={state === "refining"} disabled={!hasDraft || working || !refineReady} title={!hasDraft ? "Build your plan first" : !refineReady ? "Add feedback, edits, or answers to refine" : "Refine the draft with your feedback"}>{state === "refining" && <FadeArc size={14} aria-hidden="true" />}Refine plan{annotations.length > 0 && <span className="planning-refine-count" aria-label={`${annotations.length} annotations`}>{annotations.length}</span>}</button>}
          {(() => {
            const primary = planningPrimaryAction(view, hasDraft, fallbackSave);
            if (primary === "build") return <button className="primary" onClick={() => void build()} aria-busy={state === "interpreting"} disabled={!canBuild || working || loomReading}>{state === "interpreting" && <FadeArc size={14} aria-hidden="true" />}{loomReading ? "Reading Loom…" : input.trim() || !hasLoomSource ? "Build my plan" : "Build from Loom"}</button>;
            if (primary === "review") return <button className="primary" onClick={() => setView("review")} disabled={working}>Review draft</button>;
            return <button className="primary" onClick={() => void save()} disabled={confirmDisabled}>{active ? "Confirm my day" : "Save plan"}</button>;
          })()}
        </div>
      </footer>
    </section>
  </div>;
}
