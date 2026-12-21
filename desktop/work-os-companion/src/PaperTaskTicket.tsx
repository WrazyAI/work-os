import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Pin, PinOff } from "lucide-react";
import { formatWorkOsDate } from "./dateFormat";
import { taskCheckboxEnabled } from "./taskActions";
import type { TaskRow } from "./taskWorkspace";

export function PaperTaskTicket({ queue, current, pinned, select, togglePin, open, complete, today, add }: {
  queue: TaskRow[]; current?: TaskRow; pinned: boolean; select: (task: TaskRow) => void;
  togglePin: () => void; open: (task: TaskRow) => void; complete: (task: TaskRow) => void;
  today: string; add: () => void;
}) {
  const index = current ? queue.indexOf(current) : -1;
  const step = (by: number) => select(queue[(index + by + queue.length) % queue.length]);
  const due = String(current?.due_date ?? "").slice(0, 10);
  return <section className="paper-ticket" aria-label="Up next">
    <header><Check size={20} strokeWidth={3.5} aria-hidden/>Up next
      {current && <button onClick={togglePin} aria-pressed={pinned} title={pinned ? "Unpin task" : "Pin task"} aria-label={pinned ? "Unpin task" : "Pin task"}>
        {pinned ? <PinOff size={16}/> : <Pin size={16}/>} {pinned ? "Pinned" : "Pin"}
      </button>}
    </header>
    <div className="paper-ticket-line" aria-live="polite">
      {current ? <>
        <button className="paper-tick" aria-label={"Complete " + current.title} disabled={!taskCheckboxEnabled(current)} onClick={() => complete(current)}><Check size={17}/></button>
        <button key={current.id} className="paper-title" onClick={() => open(current)}>{current.title}<ArrowUpRight size={20}/></button>
      </> : <button className="paper-title" onClick={add}>Add a task to your day <ArrowUpRight size={20}/></button>}
    </div>
    <footer><i aria-hidden/>
      <span>{current ? due ? due === today ? "Due today" : (due < today ? "Overdue · " : "Due ") + formatWorkOsDate(due) : "No due date" : "No open tasks on the plan"}</span>
      {queue.length > 1 && <div>
        <button aria-label="Previous task" onClick={() => step(-1)}><ChevronLeft size={17}/></button>
        <span>{index + 1} / {queue.length}</span>
        <button aria-label="Next task" onClick={() => step(1)}><ChevronRight size={17}/></button>
      </div>}
    </footer>
  </section>;
}
