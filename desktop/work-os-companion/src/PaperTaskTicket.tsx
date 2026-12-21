import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Pin, PinOff } from "lucide-react";
import { formatWorkOsDate } from "./dateFormat";
import { FadeArc } from "./LoadingUi";
import { MASCOT } from "./mascot";
import { taskCheckboxA11y, taskCheckboxEnabled, taskDueDateSeed } from "./taskActions";
import { safeTaskText, type TaskRow } from "./taskWorkspace";

export type PaperTicketSource = "pin" | "otto" | "plan";

/** The Up next ticket on Tasks. The queue mirrors the same open work and the
 * same pin/Otto selection the My Day dashboard reads; picking a different
 * ticket in the queue is only a view of that queue, never a task write. */
export function PaperTaskTicket({ queue, current, pinned, source = "plan", reason, status = "ready", flight = null, busy = false, canPin = true, select, togglePin, open, complete, add, onDismiss, onRetry, today }: {
  queue: TaskRow[];
  current?: TaskRow;
  pinned: boolean;
  source?: PaperTicketSource;
  reason?: string;
  status?: "ready" | "loading" | "error";
  flight?: "completing" | "leaving" | null;
  busy?: boolean;
  canPin?: boolean;
  select: (task: TaskRow) => void;
  togglePin: () => void;
  open: (task: TaskRow) => void;
  complete: (task: TaskRow) => void;
  add: () => void;
  onDismiss?: () => void;
  onRetry?: () => void;
  today: string;
}) {
  const index = current ? queue.findIndex((task) => String(task.id) === String(current.id)) : -1;
  const step = (by: number) => {
    if (!queue.length || index < 0) return;
    select(queue[(index + by + queue.length) % queue.length]);
  };
  const due = taskDueDateSeed(current?.due_date);
  const title = current ? safeTaskText(current.title, "Untitled task") : "";
  const dueLabel = !current
    ? "No open tasks on the plan"
    : !due
      ? "No due date"
      : due === today
        ? "Due today"
        : due < today
          ? `Overdue · ${formatWorkOsDate(due)}`
          : `Due ${formatWorkOsDate(due)}`;
  const showReason = Boolean(current && source === "otto");
  const tickLabel = current ? taskCheckboxA11y(current, flight === "completing", title) : null;
  return <section className="paper-ticket" aria-label="Up next" aria-busy={status === "loading" || undefined} data-source={current ? source : undefined}>
    <header>
      <span className="paper-ticket-kicker"><Check size={19} strokeWidth={3.4} aria-hidden="true" />Up next</span>
      {current && canPin && <button
        type="button"
        className={`paper-ticket-pin${pinned ? " is-pinned" : ""}`}
        onClick={togglePin}
        aria-pressed={pinned}
        aria-label={pinned ? "Unpin task" : "Pin task"}
        title={pinned ? "Unpin from Up next" : "Pin to Up next"}
      >{pinned ? <PinOff size={15} aria-hidden="true" /> : <Pin size={15} aria-hidden="true" />}<span>{pinned ? "Pinned" : "Pin"}</span></button>}
    </header>
    <div className="paper-ticket-line" aria-live="polite">
      {current ? <>
        <button
          type="button"
          className={`paper-tick${flight === "completing" ? " is-completing" : ""}`}
          disabled={busy || !!flight || !taskCheckboxEnabled(current)}
          aria-busy={flight === "completing" || undefined}
          {...tickLabel}
          onClick={() => complete(current)}
        >{flight === "completing" ? <FadeArc size={14} /> : <Check size={16} strokeWidth={3} aria-hidden="true" />}</button>
        <button key={String(current.id)} type="button" className="paper-title" onClick={() => open(current)}>
          <span>{title}</span>
          <ArrowUpRight size={19} aria-hidden="true" />
        </button>
      </> : status === "loading" ? <p className="paper-ticket-status">Loading Up next…</p>
        : status === "error" ? <p className="paper-ticket-status" role="status">Couldn’t load Up next.{onRetry && <button type="button" className="paper-ticket-retry" onClick={onRetry}>Retry</button>}</p>
          : <button type="button" className="paper-title paper-title-empty" onClick={add}>
            <span>Add a task to your day</span>
            <ArrowUpRight size={19} aria-hidden="true" />
          </button>}
    </div>
    {showReason && <div className="paper-ticket-reason">
      <span><strong>Suggested by {MASCOT.name}</strong>{reason ? ` · ${reason}` : ""}</span>
      {onDismiss && <button type="button" onClick={onDismiss}>Dismiss</button>}
    </div>}
    <footer>
      <i className="paper-barcode" aria-hidden="true" />
      <span className="paper-ticket-due">{dueLabel}</span>
      {queue.length > 1 && current && <div className="paper-ticket-nav">
        {queue.length <= 10 && <span className="paper-ticket-ticks" aria-hidden="true">{queue.map((task) => <i key={String(task.id)} className={String(task.id) === String(current.id) ? "is-current" : ""} />)}</span>}
        <button type="button" aria-label="Previous task" onClick={() => step(-1)}><ChevronLeft size={17} aria-hidden="true" /></button>
        <span aria-label={`Task ${Math.max(1, index + 1)} of ${queue.length}`}>{Math.max(1, index + 1)} / {queue.length}</span>
        <button type="button" aria-label="Next task" onClick={() => step(1)}><ChevronRight size={17} aria-hidden="true" /></button>
      </div>}
    </footer>
  </section>;
}
