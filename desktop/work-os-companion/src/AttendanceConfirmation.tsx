import { useId } from "react";
import type { LateClockIn } from "./clockInTiming";

/** One decision about attendance: what will happen, a reason only when policy
 * needs one, and one signal action. */
export function AttendanceConfirmation({ title, description, confirmLabel, busy, reason, onCancel, onConfirm }: {
  title: string;
  description: string;
  confirmLabel: string;
  busy: boolean;
  reason?: { label: string; value: string; placeholder: string; onChange: (value: string) => void };
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const id = useId();
  return <div className="paper-sheet-backdrop">
    <section className="paper-sheet attendance-sheet" role="alertdialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-copy`} aria-busy={busy || undefined}>
      <div className="paper-sheet-body">
        <h2 id={`${id}-title`}>{title}</h2>
        <p id={`${id}-copy`}>{description}</p>
        {reason && <label className="attendance-sheet-reason">
          <span>{reason.label}</span>
          <textarea autoFocus required maxLength={1000} value={reason.value} placeholder={reason.placeholder} onChange={(event) => reason.onChange(event.target.value)} />
        </label>}
      </div>
      <footer className="paper-sheet-actions">
        <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
        <button type="button" className="primary" disabled={busy || (reason && !reason.value.trim())} onClick={onConfirm} autoFocus={!reason}>{confirmLabel}</button>
      </footer>
    </section>
  </div>;
}

function clockTime(value: string, timezone?: string) {
  const options = { hour: "numeric", minute: "2-digit" } as const;
  try {
    return new Intl.DateTimeFormat("en-US", { ...options, timeZone: timezone }).format(new Date(value));
  } catch {
    return new Intl.DateTimeFormat("en-US", options).format(new Date(value));
  }
}

/** Shown after a late clock-in has already gone through. It only tells the
 * employee; there is nothing to answer. */
export function LateClockInNotice({ late, timezone, onClose }: { late: LateClockIn; timezone?: string; onClose: () => void }) {
  const id = useId();
  return <div className="paper-sheet-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="paper-sheet attendance-sheet" role="alertdialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-copy`}>
      <div className="paper-sheet-body">
        <h2 id={`${id}-title`}>You clocked in late today</h2>
        <div id={`${id}-copy`}>
          {late.startsAt && <dl className="attendance-sheet-times">
            <div><dt>Shift started</dt><dd>{clockTime(late.startsAt, timezone)}</dd></div>
            <div><dt>You clocked in</dt><dd>{clockTime(late.clockedInAt, timezone)}</dd></div>
          </dl>}
          <p>You’re on the clock. The late start is noted on today’s attendance.</p>
        </div>
      </div>
      <footer className="paper-sheet-actions">
        <button type="button" className="primary" autoFocus onClick={onClose}>Got it</button>
      </footer>
    </section>
  </div>;
}
