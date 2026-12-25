import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { PayrollFinding, PayrollReview } from "@wrazy/work-os-shared/payroll/contracts";
import { payrollCorrectionOptions, type PayrollCorrectionCode } from "@wrazy/work-os-shared/payroll/corrections";
import { payrollFullDate } from "@wrazy/work-os-shared/payroll/dates";
import { statusLabel } from "../data";
import { AdminButton, Notice } from "../ui";
import { desktopPayroll } from "./api";
import { PayrollPanel } from "./parts";
import { PayrollSources } from "./PayrollSources";

export const FINDING_LABELS: Record<PayrollFinding["kind"], string> = {
  inactivity: "Inactivity",
  break: "Unpaid break",
  outside_window: "Outside schedule",
  unverified_gap: "Unverified coverage",
  low_evidence: "Low evidence",
  activity_during_break: "Activity during break",
  break_mismatch: "Conflicting break records",
  possible_work: "Possible work",
  manual_adjustment: "Manual adjustment",
  no_work: "No recorded work",
  no_schedule: "Schedule correction",
  no_session: "Missing session",
  timezone_changed: "Time zone changed",
  source_conflict: "Source conflict",
};

export type FindingAction = "payable" | "excluded" | "acknowledged" | "corrected";

const FRAME_REASON = "Reviewing payroll evidence";

/** Load a finding's linked frames once and keep their object URLs alive for the
 * lifetime of the drawer that opened them. */
function usePayrollFrameUrls(record: PayrollReview, finding: PayrollFinding) {
  const [urls, setUrls] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const live = useRef<string[]>([]);
  const generation = useRef(0);
  const api = desktopPayroll(record.scope.organizationId);
  const summaries = finding.frameSummaryIds ?? [];

  const replace = (next: string[]) => {
    live.current.forEach((url) => URL.revokeObjectURL(url));
    live.current = next;
    setUrls(next);
  };
  const load = async (value: string, request = generation.current) => {
    if (!summaries.length) return;
    const trimmed = value.trim();
    if (!trimmed || busy) return;
    setBusy(true); setError(null);
    const next: string[] = [];
    try {
      for (const summaryId of summaries) {
        const url = URL.createObjectURL(await api.previewFrame(record.id, finding.key, summaryId, trimmed));
        if (request !== generation.current) {
          URL.revokeObjectURL(url);
          next.forEach((created) => URL.revokeObjectURL(created));
          return;
        }
        next.push(url);
      }
      if (request !== generation.current) {
        next.forEach((url) => URL.revokeObjectURL(url));
        return;
      }
      replace(next);
    } catch (issue) {
      next.forEach((url) => URL.revokeObjectURL(url));
      if (request !== generation.current) return;
      replace([]);
      setError((issue as Error).message);
    } finally {
      if (request === generation.current) setBusy(false);
    }
  };
  useEffect(() => {
    const request = generation.current + 1;
    generation.current = request;
    void load(FRAME_REASON, request);
    return () => {
      generation.current += 1;
      live.current.forEach((url) => URL.revokeObjectURL(url));
      live.current = [];
    };
    // The finding key identifies one immutable evidence set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finding.key, record.id]);
  return { urls, busy, error, load };
}

function PayrollFrameGallery({ urls, busy, error }: { urls: string[]; busy: boolean; error: string | null }) {
  const [index, setIndex] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (index >= urls.length) setIndex(0); }, [index, urls.length]);
  useEffect(() => {
    if (!fullscreen) return;
    const opener = openRef.current;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.stopPropagation(); setFullscreen(false); }
      // The viewer covers the panel, so Tab must not reach the controls under it.
      if (event.key === "Tab") {
        const stops = [...document.querySelectorAll<HTMLButtonElement>(".pr-frame-fullscreen button")];
        const at = stops.indexOf(document.activeElement as HTMLButtonElement);
        event.preventDefault();
        event.stopPropagation();
        stops[(at + (event.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
      }
      if (event.key === "ArrowRight" && urls.length > 1) setIndex((current) => (current + 1) % urls.length);
      if (event.key === "ArrowLeft" && urls.length > 1) setIndex((current) => (current - 1 + urls.length) % urls.length);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      opener?.focus({ preventScroll: true });
    };
  }, [fullscreen, urls.length]);
  const step = (direction: 1 | -1) => setIndex((current) => (current + direction + urls.length) % urls.length);

  return <>
    <div
      className="pr-frame-stage"
      tabIndex={urls.length > 1 ? 0 : undefined}
      aria-label={urls.length > 1 ? "Screenshots. Use the arrow keys to move between them." : undefined}
      onKeyDown={(event) => {
        // The fullscreen viewer owns arrows while it is open; handling them
        // here too would advance two frames per press.
        if (fullscreen) return;
        if (event.key === "ArrowRight" && urls.length > 1) { event.preventDefault(); step(1); }
        if (event.key === "ArrowLeft" && urls.length > 1) { event.preventDefault(); step(-1); }
      }}
    >
      {urls.length
        ? <button ref={openRef} type="button" className="pr-frame-open" onClick={() => setFullscreen(true)} aria-label="Open screenshot full screen">
          <img src={urls[index]} alt={`Screenshot ${index + 1} of ${urls.length}`} />
        </button>
        : <p className="pr-frame-state">{busy ? "Opening screenshots…" : error ? "Screenshots could not be opened." : "No screenshots linked."}</p>}
      {urls.length > 1 ? <>
        <button type="button" className="pr-frame-nav prev" aria-label="Previous screenshot" onClick={() => step(-1)}><ChevronLeft size={18} aria-hidden /></button>
        <button type="button" className="pr-frame-nav next" aria-label="Next screenshot" onClick={() => step(1)}><ChevronRight size={18} aria-hidden /></button>
        <span className="pr-frame-counter">{index + 1} / {urls.length}</span>
      </> : null}
    </div>
    {urls.length > 1 ? <div className="pr-frame-thumbs" aria-label="Screenshots">
      {urls.map((url, thumb) => <button key={url} type="button" className={`pr-frame-thumb${thumb === index ? " is-current" : ""}`} aria-label={`Show screenshot ${thumb + 1}`} aria-pressed={thumb === index} onClick={() => setIndex(thumb)}><img src={url} alt="" /></button>)}
    </div> : null}
    {fullscreen && urls.length && typeof document !== "undefined" ? createPortal(
      <div className="pr-frame-fullscreen" role="dialog" aria-modal="true" aria-label="Screenshot full screen" onClick={() => setFullscreen(false)}>
        <button ref={closeRef} type="button" className="pr-frame-close" aria-label="Close full screen" onClick={() => setFullscreen(false)}><X size={20} aria-hidden /></button>
        <img src={urls[index]} alt={`Screenshot ${index + 1} of ${urls.length} full screen`} onClick={(event) => event.stopPropagation()} />
        {urls.length > 1 ? <>
          <button type="button" className="pr-frame-nav prev" aria-label="Previous screenshot" onClick={(event) => { event.stopPropagation(); step(-1); }}><ChevronLeft size={18} aria-hidden /></button>
          <button type="button" className="pr-frame-nav next" aria-label="Next screenshot" onClick={(event) => { event.stopPropagation(); step(1); }}><ChevronRight size={18} aria-hidden /></button>
          <span className="pr-frame-counter">{index + 1} / {urls.length}</span>
        </> : null}
      </div>, document.body) : null}
  </>;
}

export function PayrollFrameDialog({ record, finding, onClose }: { record: PayrollReview; finding: PayrollFinding; onClose: () => void }) {
  const [reason, setReason] = useState(FRAME_REASON);
  const { urls, busy, error, load } = usePayrollFrameUrls(record, finding);
  const summaries = finding.frameSummaryIds ?? [];
  return <PayrollPanel open width={640} onClose={onClose} title={`Evidence · ${FINDING_LABELS[finding.kind]}`}
    footer={<div className="dk-foot"><AdminButton onClick={onClose} disabled={busy}>Close</AdminButton></div>}>
    <div className="pr-stack">
      <p className="pr-note">{payrollFullDate(finding.date)} · {summaries.length} same-day {summaries.length === 1 ? "screenshot" : "screenshots"}. Representative evidence, not a complete gallery; access is logged.</p>
      <PayrollFrameGallery urls={urls} busy={busy} error={error} />
      <label className="pr-field"><span>Access reason</span><input value={reason} maxLength={500} disabled={busy} onChange={(event) => setReason(event.target.value)} placeholder="Why are you reviewing this evidence?" /></label>
      <div><AdminButton onClick={() => void load(reason)} disabled={busy || !reason.trim()}>{busy ? "Opening…" : "Reload with this reason"}</AdminButton></div>
      {error ? <Notice tone="err">{error}</Notice> : null}
    </div>
  </PayrollPanel>;
}

export type FindingResolution = {
  id: string; label: string; detail: string; cta: string;
  action: FindingAction; correction?: PayrollCorrectionCode;
};

/** The bounded choices a reviewer can record for one finding. The drawer shows
 * the consequence of each choice instead of putting two or three buttons on
 * every row in the queue. */
export function findingResolutions(finding: PayrollFinding): FindingResolution[] {
  if (finding.requiredAction === "correct") {
    return payrollCorrectionOptions(finding.kind).map((option) => ({
      id: option.code,
      label: option.label,
      detail: option.detail,
      cta: option.code === "keep_recorded" ? "Keep recorded time" : option.code === "exclude_day" ? "Exclude day" : "Mark as leave",
      action: "corrected",
      correction: option.code,
    }));
  }
  if (finding.requiredAction === "acknowledge" && finding.minutes === 0 && finding.durationMs === 0) {
    return [{
      id: "acknowledged", label: "Acknowledge this finding",
      detail: "Records that you reviewed it. It does not change payable time.",
      cta: "Acknowledge", action: "acknowledged",
    }];
  }
  return [
    {
      id: "payable", label: "Keep this time payable",
      detail: "Approves the interval and leaves it in the recommended payable total.",
      cta: "Approve time", action: "payable",
    },
    {
      id: "excluded", label: "Exclude this time from pay",
      detail: "Rejects the interval and removes it from the recommended payable total.",
      cta: "Exclude time", action: "excluded",
    },
  ];
}

export function PayrollFindingDrawer({ record, finding, meta, canDecide, readOnlyNote, busy, error, onClose, onResolve }: {
  record: PayrollReview; finding: PayrollFinding; meta: string; canDecide: boolean; readOnlyNote: string;
  busy: boolean; error: string | null; onClose: () => void;
  onResolve: (action: FindingAction, correction?: PayrollCorrectionCode) => void;
}) {
  const options = findingResolutions(finding);
  const [selected, setSelected] = useState(options[0]?.id ?? "");
  const choice = options.find((option) => option.id === selected) ?? options[0];
  const summaries = finding.frameSummaryIds ?? [];
  const frames = usePayrollFrameUrls(record, finding);

  return <PayrollPanel
    open
    onClose={onClose}
    title={`Review · ${FINDING_LABELS[finding.kind]}`}
    width={640}
    footer={<div className="dk-foot">
      <AdminButton onClick={onClose} disabled={busy}>Close</AdminButton>
      <AdminButton variant="primary" disabled={!canDecide || busy || !choice} onClick={() => choice && onResolve(choice.action, choice.correction)}>
        {busy ? "Saving…" : choice?.cta ?? "Apply"}
      </AdminButton>
    </div>}
  >
    <div className="pr-stack">
      <div className="pr-review-meta">
        <span className="pr-tag" data-tone={finding.requiredAction === "correct" ? "err" : "warn"}>{statusLabel(finding.status)}</span>
        <span>{meta}</span>
      </div>
      <p className="pr-review-reason">{finding.reason}</p>

      {summaries.length ? <section className="pr-frames" aria-labelledby="payroll-frames-title">
        <div className="pr-frames-head">
          <h3 id="payroll-frames-title">Screenshots</h3>
          <span>{summaries.length} same-day {summaries.length === 1 ? "screenshot" : "screenshots"}</span>
        </div>
        <PayrollFrameGallery urls={frames.urls} busy={frames.busy} error={frames.error} />
        <p className="pr-note">Representative evidence, not a complete gallery. Opening screenshots is recorded.</p>
      </section> : null}

      <PayrollSources organizationId={record.scope.organizationId} reviewId={record.id} citations={finding.citations} labels={record.sourceLabels} />

      <fieldset className="pr-choices">
        <legend>{finding.requiredAction === "correct" ? "Choose a correction" : "Choose a resolution"}</legend>
        {options.map((option) => <label key={option.id} className="pr-choice" data-selected={choice?.id === option.id || undefined}>
          <input
            type="radio"
            name={`resolution-${finding.key}`}
            value={option.id}
            checked={choice?.id === option.id}
            disabled={!canDecide || busy}
            onChange={() => setSelected(option.id)}
          />
          <span><b>{option.label}</b><small>{option.detail}</small></span>
        </label>)}
      </fieldset>

      {!canDecide ? <Notice tone="warn">{readOnlyNote}</Notice> : null}
      {error ? <Notice tone="err">{error}</Notice> : null}
    </div>
  </PayrollPanel>;
}

