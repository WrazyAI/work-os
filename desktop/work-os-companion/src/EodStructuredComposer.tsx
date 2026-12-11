import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, ChevronDown, ExternalLink, Lock, Plus, RotateCw, Trash2, Video } from "lucide-react";
import {
  EOD_MAX_LINE_CHARS,
  EOD_MAX_LINES,
  cleanEodLines,
  createSaveFlight,
  eodCompositionIsComplete,
  eodCompositionSignature,
  eodSummaryIsCurrent,
  eodSummaryMode,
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
  screenshots?: ReactNode;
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
type SaveState = "saved" | "saving" | "queued" | "error";

const FIELD_META: Record<FieldKey, { title: string; source: string; placeholder: string }> = {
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
};
const FIELDS: FieldKey[] = ["completed", "inProgress", "next"];
const MAX_LINES = EOD_MAX_LINES;
const SAVE_DEBOUNCE_MS = 700;

function formatAt(value: string | null): string | null {
  if (!value) return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function linesFor(value: string[]): string[] {
  return value.length ? value : [""];
}

/** The suggestion rail scrolls horizontally; a soft blur marks each edge where
 * more suggestions continue, so the last visible chip never ends on a hard
 * border. */
function SuggestionRail({ label, suggestions, used, disabled, onAdd }: {
  label: string;
  suggestions: string[];
  used: Set<string>;
  disabled: boolean;
  onAdd: (text: string) => void;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  useEffect(() => {
    const node = rail.current;
    if (!node) return;
    const update = () => {
      const end = node.scrollLeft + node.clientWidth < node.scrollWidth - 2;
      const start = node.scrollLeft > 2;
      setEdges((current) => current.start === start && current.end === end ? current : { start, end });
    };
    update();
    node.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      node.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [suggestions.length]);

  return (
    <div className={`eod-desk-suggest${edges.start ? " has-start" : ""}${edges.end ? " has-end" : ""}`}>
      <div className="eod-desk-suggest-rail" ref={rail} role="group" aria-label={label}>
        {suggestions.map((text) => {
          const consumed = used.has(text.toLowerCase());
          return <button key={text} type="button" className={`eod-desk-chip${consumed ? " is-consumed" : ""}`} onClick={() => onAdd(text)} disabled={disabled || consumed}>
            <span aria-hidden>+</span><span>{text}</span>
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
  const [streamingText, setStreamingText] = useState("");
  const [loomUrl, setLoomUrl] = useState(structured.loomUrl ?? "");
  const [loomDraft, setLoomDraft] = useState("");
  const [loomError, setLoomError] = useState(false);
  const [openSource, setOpenSource] = useState<string | null>(structured.evidence[0]?.source ?? null);
  const [suggestOpen, setSuggestOpen] = useState<Record<FieldKey, boolean>>({
    completed: true,
    inProgress: true,
    next: true,
  });
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [notice, setNotice] = useState<{ tone: "error" | "info"; text: string; conflict?: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitPhase, setSubmitPhase] = useState<"idle" | "summary" | "report">("idle");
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
  const mode = eodSummaryMode({
    ...composition,
    summary,
    summarySignature,
    writing: writing || summaryStreaming,
  });
  const locked = writing || submitting || summaryStreaming;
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
  const firstRender = useRef(true);
  const saveRef = useRef(onSave);
  const summaryAbort = useRef<AbortController | null>(null);
  const recovery = useRef<EodCompositionInput | null>(null);
  const suppressSave = useRef(false);
  const busy = useRef(false);

  useEffect(() => { latest.current = input; }, [input]);
  useEffect(() => { busy.current = writing || submitting || summaryStreaming; }, [writing, submitting, summaryStreaming]);
  useEffect(() => { saveRef.current = onSave; }, [onSave]);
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
  }, [structured]);

  useEffect(() => {
    if (busy.current) return;
    if (dirty.current && !reloadPending) return;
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
    markDirty();
  };

  const removeLine = (field: FieldKey, index: number) => {
    if (locked) return;
    const nextLines = linesOf(field).filter((_, currentIndex) => currentIndex !== index);
    setLines(field, nextLines.length ? nextLines : [""]);
    markDirty();
  };

  const addLine = (field: FieldKey) => {
    if (locked) return;
    if (linesOf(field).filter((line) => line.trim()).length >= MAX_LINES) return;
    setLines(field, [...linesOf(field), ""]);
    markDirty();
  };

  const addSuggestion = (field: FieldKey, text: string) => {
    if (locked) return;
    const currentLines = linesOf(field).filter((line) => line.trim());
    if (currentLines.some((line) => line.toLowerCase() === text.toLowerCase())) return;
    if (currentLines.length >= MAX_LINES) return;
    setLines(field, [...currentLines, text]);
    markDirty();
  };

  const writeSummary = async () => {
    if (!complete || writing) return;
    summaryAbort.current?.abort();
    const controller = new AbortController();
    summaryAbort.current = controller;
    const snapshot = { ...composition };
    setWriting(true);
    setStreamingText("");
    setNotice(null);
    let text = "";
    try {
      const result = await onWriteSummary(snapshot, (chunk) => {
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
      return { text, source: result.source, at };
    } catch (error) {
      if (controller.signal.aborted) return null;
      setStreamingText("");
      setNotice({ tone: "error", text: error instanceof Error ? error.message : "The summary could not be written. Try again." });
      return null;
    } finally {
      if (summaryAbort.current === controller) summaryAbort.current = null;
      setWriting(false);
    }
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
    if (!complete || writing || submitting || summaryStreaming) return;
    const needsSummary = !summary || !current;
    suppressSave.current = true;
    setSubmitting(true);
    setSubmitPhase(needsSummary ? "summary" : "report");
    setNotice(null);
    try {
      let submission = input;
      if (needsSummary) {
        const generated = await writeSummary();
        if (!generated) {
          suppressSave.current = false;
          setSubmitPhase("idle");
          return;
        }
        submission = {
          ...input,
          summary: generated.text,
          summaryGeneratedAt: generated.at,
          summarySource: generated.source,
          summarySignature: eodCompositionSignature(composition),
        };
        setSubmitPhase("report");
      }
      const result = await onSubmit(submission, crypto.randomUUID());
      dirty.current = false;
      if (result === "queued") {
        setNotice({ tone: "info", text: "Queued on this device — your report will be sent when the connection returns." });
      }
    } catch (error) {
      suppressSave.current = false;
      setNotice({ tone: "error", text: error instanceof Error ? error.message : "The report could not be submitted." });
    } finally {
      setSubmitting(false);
      setSubmitPhase("idle");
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

  const reason = submitPhase === "summary"
    ? "Writing the summary before submitting."
    : submitPhase === "report"
      ? "Submitting your report…"
      : saveState === "saving"
        ? "Saving your draft…"
        : saveState === "queued"
          ? "Saved on this device; it will send when online."
          : saveState === "error"
            ? "Not saved. Your text is still here."
            : !complete
              ? "Each section needs at least one line."
              : mode === "writing"
                ? "Otto is writing the summary."
                : mode === "ready"
                  ? "Submit writes the summary first."
                  : !current
                    ? "Submit refreshes the summary first."
                    : "Submit when it reads true.";
  const submitLabel = submitting
    ? submitPhase === "summary"
      ? "Writing summary…"
      : "Submitting…"
    : "Submit for review";
  const saveLabel = saveState === "saving"
    ? "Saving…"
    : saveState === "queued"
      ? "Queued — will send when online"
      : saveState === "error"
        ? "Not saved — your text is still here"
        : "Saved just now";
  const summaryOwner = summarySource === "assembled"
    ? structured.summaryLead ? "Assembled from your entries and recorded activity" : "Assembled from your entries"
    : "Otto · written from your entries and recorded activity";
  const summaryStateLabel = mode === "empty"
    ? "Waiting on your entries"
    : mode === "ready"
      ? "Ready to write"
      : mode === "writing"
        ? "Otto is writing"
        : mode === "stale"
          ? "Out of date"
          : "Up to date";
  const openGroup = structured.evidence.find((group) => group.source === openSource) ?? null;

  return (
    <section className={`panel eod-composer eod-structured eod-structured-${mode}`} aria-label="End-of-day report">
      <header className="eod-desk-bar">
        <div className="eod-desk-day">
          <strong>{dayLabel === "today" ? "Today" : dayLabel}</strong>
          <span className="eod-desk-dot" aria-hidden />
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
        <aside className="eod-desk-rail" aria-label="Summary and attachments">
          <div className="eod-desk-rail-inner">
            <section className="eod-desk-summary" aria-labelledby="eod-structured-summary-title">
              <header>
                <h3 id="eod-structured-summary-title">Summary</h3>
                <span className="eod-desk-summary-state"><i aria-hidden /> {summaryStateLabel}</span>
              </header>
              <div className="eod-desk-summary-body" aria-live="polite" aria-busy={writing || summaryStreaming}>
                {mode === "empty" ? <p className="eod-desk-placeholder">Add one line to each section and Otto can write the opening paragraph.</p> : null}
                {mode === "ready" ? <p className="eod-desk-placeholder">All three sections are in. Write the opening paragraph when you’re ready.</p> : null}
                {mode !== "empty" && mode !== "ready" ? <p className="eod-desk-summary-text">
                  {writing || summaryStreaming ? (streamingText || "…") : summary}{writing || summaryStreaming ? <span className="eod-structured-cursor" aria-hidden /> : null}
                </p> : null}
              </div>
              <footer>
                {summary && !writing && !summaryStreaming ? <span className="eod-desk-summary-owner">{summaryOwner}</span> : null}
                {(mode === "ready" || mode === "stale" || mode === "done") && !locked ? <button type="button" className="eod-desk-summary-action" onClick={() => void writeSummary()} disabled={!complete}>
                  {mode === "stale" ? "Refresh summary" : mode === "done" ? "Rewrite" : "Write the summary"}
                </button> : null}
              </footer>
            </section>

            <section className="eod-desk-attached" aria-label="Attached to this report">
              <p className="eod-desk-attached-label">Attached</p>
              <details className="eod-desk-attach">
                <summary>
                  <span>Evidence</span>
                  <span className="eod-desk-attach-meta">{structured.evidence.length ? `${structured.evidence.length} ${structured.evidence.length === 1 ? "source" : "sources"}` : "None"}</span>
                  <ChevronDown size={11} aria-hidden />
                </summary>
                <div className="eod-desk-attach-body">
                  <p className="eod-desk-attach-note"><Lock size={10} aria-hidden /> Recorded evidence · Immutable · system-recorded</p>
                  {structured.evidence.length ? <>
                    <div className="eod-desk-sources" role="group" aria-label="Evidence sources">
                      {structured.evidence.map((group) => <button key={group.source} type="button" aria-expanded={openSource === group.source} onClick={() => setOpenSource((value) => value === group.source ? null : group.source)}>
                        {group.label} <b>{group.items.length}</b><ChevronDown size={11} aria-hidden />
                      </button>)}
                    </div>
                    {openGroup ? <div className="eod-desk-evidence-panel" aria-label={`${openGroup.label} evidence`}>
                      <header><strong>{openGroup.items.length} {openGroup.items.length === 1 ? "record" : "records"}</strong><span>Read-only · fixed to this report</span></header>
                      <ul>
                        {openGroup.items.map((item) => <li key={item.id}>
                          <div>
                            {item.url ? <a href={item.url} target="_blank" rel="noreferrer">{item.title} <ExternalLink size={10} aria-hidden /></a> : <strong>{item.title}</strong>}
                            {item.summary ? <p>{item.summary}</p> : null}
                            {item.meta ? <small>{item.meta}</small> : null}
                          </div>
                          {item.at ? <time dateTime={item.at}>{formatAt(item.at)}</time> : null}
                        </li>)}
                      </ul>
                    </div> : null}
                  </> : <p className="eod-desk-attach-note">No evidence was attached to this report.</p>}
                </div>
              </details>

              {screenshots ? <div className="eod-desk-attach-screens">{screenshots}</div> : null}

              {loomEnabled ? <details className="eod-desk-attach">
                <summary>
                  <span>Loom</span>
                  <span className="eod-desk-attach-meta">{loomUrl ? "Attached" : "None"}</span>
                  <ChevronDown size={11} aria-hidden />
                </summary>
                <div className="eod-desk-attach-body">
                  {loomUrl ? <div className="eod-desk-loom-card">
                    <Video size={15} aria-hidden />
                    <span><strong>Loom recording attached</strong><small>{loomUrl.replace(/^https:\/\/(?:www\.)?loom\.com\/share\//, "loom.com/share/")}</small></span>
                    <a href={loomUrl} target="_blank" rel="noreferrer">Open <ExternalLink size={10} aria-hidden /></a>
                    <button type="button" onClick={removeLoom} disabled={locked}>Remove</button>
                  </div> : <>
                    <p className="eod-desk-attach-note">Optional. A share link, not a download. Stored and linked; not analyzed by Otto.</p>
                    <div className="eod-desk-loom-input">
                      <input value={loomDraft} onChange={(event) => { setLoomDraft(event.target.value); setLoomError(false); }} placeholder="https://www.loom.com/share/…" aria-label="Loom share link (optional)" readOnly={locked} />
                      <button type="button" onClick={attachLoom} disabled={locked || !normalizeLoomShareUrl(loomDraft)}>Attach</button>
                    </div>
                    {loomError ? <p className="is-error">Use a loom.com share link.</p> : null}
                  </>}
                </div>
              </details> : null}
            </section>
          </div>
        </aside>

        <div className="eod-desk-page">
          <p className="eod-desk-provenance">Built from the recorded day. Edit anything that isn’t true.</p>
          {clockedOut ? <small className="eod-desk-clocked-out">Your shift was clocked out automatically when this draft was created.</small> : null}
          <div className="eod-desk-fields">
            {FIELDS.map((field) => {
              const meta = FIELD_META[field];
              const lines = linesFor(linesOf(field));
              const used = new Set(composition[field].map((line) => line.toLowerCase()));
              const suggestions = structured.suggestions[field];
              const isOpen = suggestOpen[field];
              return <section key={field} className="eod-desk-field" aria-labelledby={`eod-structured-${field}`}>
                <div className="eod-desk-field-head">
                  <h3 id={`eod-structured-${field}`}>{meta.title}</h3>
                  {suggestions.length ? <button type="button" className="eod-desk-suggest-toggle" aria-expanded={isOpen} onClick={() => setSuggestOpen((current) => ({ ...current, [field]: !current[field] }))} disabled={locked}>
                    <span>{meta.source}</span> <b>{suggestions.length}</b><ChevronDown size={11} aria-hidden />
                  </button> : null}
                </div>
                <div className="eod-desk-lines">
                  {lines.map((line, index) => <div key={index} className="eod-desk-line">
                    <span className="eod-desk-bullet" aria-hidden />
                    <input
                      value={line}
                      onChange={(event) => updateLine(field, index, event.target.value)}
                      readOnly={locked}
                      aria-label={`${meta.title} line ${index + 1}`}
                      maxLength={EOD_MAX_LINE_CHARS}
                      placeholder={index === 0 ? meta.placeholder : "Add another line…"}
                    />
                    <button type="button" className="eod-desk-line-remove" onClick={() => removeLine(field, index)} aria-label={`Delete ${meta.title} line ${index + 1}`} title="Delete this line" disabled={locked}>
                      <Trash2 size={13} aria-hidden />
                    </button>
                  </div>)}
                </div>
                <button type="button" className="eod-desk-add" onClick={() => addLine(field)} disabled={locked || composition[field].length >= MAX_LINES}>
                  <Plus size={12} aria-hidden /> Add a line
                </button>
                {suggestions.length && isOpen ? <SuggestionRail label={meta.source} suggestions={suggestions} used={used} disabled={locked || composition[field].length >= MAX_LINES} onAdd={(text) => addSuggestion(field, text)} /> : null}
              </section>;
            })}
          </div>
        </div>
      </div>

      {notice ? <p className={`eod-structured-notice is-${notice.tone}`} role="status">
        {notice.text}
        {notice.conflict && onReload ? <button type="button" className="eod-structured-reload" onClick={reloadReport}>Reload report</button> : null}
        {recoveryAvailable ? <button type="button" className="eod-structured-reload" onClick={restoreRecovery}>Restore my text</button> : null}
      </p> : null}

      <footer className="eod-structured-footer">
        <span className={`eod-structured-save is-${saveState}`}><i aria-hidden /> {saveLabel}</span>
        <span className="eod-structured-reason" id="eod-structured-reason">{reason}</span>
        <button type="button" className="eod-structured-submit" onClick={() => void submit()} disabled={!complete || writing || submitting || summaryStreaming} aria-describedby="eod-structured-reason">
          {submitLabel} <ArrowRight size={13} aria-hidden />
        </button>
      </footer>
    </section>
  );
}
