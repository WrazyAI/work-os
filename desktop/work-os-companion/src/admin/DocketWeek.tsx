import { useRef, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight, List } from "lucide-react";
import { DatePrint } from "./DocketArt";
import { shiftDay, weekDays } from "./docketDates";
import { Button, IconButton } from "../ui/Button";
import { ViewSwitch } from "../ui/Choice";
import { formatWorkOsDay, formatWorkOsWeekday, formatWorkOsRange } from "../dateFormat";

export type DocketLayout = "list" | "calendar";

export function LayoutSwitch({ layout, onChange }: { layout: DocketLayout; onChange: (layout: DocketLayout) => void }) {
  return (
    <ViewSwitch label="Layout" items={[{ id: "list", label: "List" }, { id: "calendar", label: "Calendar" }]} value={layout} onChange={onChange} />
  );
}

export type DayCount = { total: number; /** How many of them are overdue. */ alert?: number };

const MAX_DOTS = 4;

function Load({ count }: { count: DayCount | undefined }) {
  if (!count?.total) return <span className="dk-dots" aria-hidden="true" />;
  // Up to four records are drawn one dot each. Past that the figure is
  // written out: nobody should have to count dots to read a workload.
  const dots = count.total > MAX_DOTS ? 1 : count.total;
  return (
    <span className="dk-dots" aria-hidden="true">
      {Array.from({ length: dots }, (_, index) => <i key={index} className={index < (count.alert ?? 0) ? "is-alert" : undefined} />)}
      {count.total > MAX_DOTS ? <em>{count.total}</em> : null}
    </span>
  );
}

/** One Monday-to-Sunday week. Counts are the whole scope's, supplied by the
 * caller; null means they are not known, and the days then claim nothing. */
export function WeekCalendar({ title, unit, start, today, day, counts, loading, onStart, onPick, onToday }: {
  title: string;
  unit: readonly [singular: string, plural: string];
  start: string;
  today: string;
  day: string;
  counts: ReadonlyMap<string, DayCount> | null;
  loading: boolean;
  onStart: (direction: -1 | 1) => void;
  /** An empty day clears the selection and returns to the whole week. */
  onPick: (day: string) => void;
  onToday: () => void;
}) {
  const daysRef = useRef<HTMLDivElement>(null);
  const days = weekDays(start);
  const shown = day || (days.includes(today) ? today : start);
  const total = counts ? days.reduce((sum, date) => sum + (counts.get(date)?.total ?? 0), 0) : null;

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(daysRef.current?.querySelectorAll("button") ?? []);
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "ArrowRight" ? index + 1 : event.key === "ArrowLeft" ? index - 1
      : event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : -1;
    if (index < 0 || !buttons[next]) return;
    event.preventDefault();
    buttons[next].focus();
  };

  return (
    <section className="dk-week" data-sheet="cobalt" aria-label={title} aria-busy={loading}>
      <div className="dk-week-title">
        <DatePrint day={shown} />
        <div>
          <p>{title}</p>
          <h2 aria-live="polite">{formatWorkOsRange(start, shiftDay(start, 6))}</h2>
          <div className="dk-week-nav">
            <IconButton icon={ChevronLeft} label="Previous week" onClick={() => onStart(-1)} />
            <Button kind="quiet" onClick={onToday}>Today</Button>
            <IconButton icon={ChevronRight} label="Next week" onClick={() => onStart(1)} />
            <span>{total === null ? (loading ? "Counting…" : "Counts unavailable") : `${total} ${total === 1 ? unit[0] : unit[1]}`}</span>
          </div>
        </div>
      </div>
      {/* Arrow keys only move focus between the seven day buttons. */}
      <div className="dk-days" role="group" aria-label="Days" ref={daysRef} onKeyDown={move}>
        {days.map((date) => {
          const count = counts?.get(date);
          const amount = count?.total ?? 0;
          const spoken = [
            formatWorkOsDay(date, { weekday: "long" }),
            date === today ? "today" : null,
            counts ? `${amount} ${amount === 1 ? unit[0] : unit[1]}` : null,
            count?.alert ? `${count.alert} overdue` : null,
          ].filter(Boolean).join(", ");
          return (
            <button
              key={date}
              type="button"
              aria-pressed={day === date}
              aria-current={date === today ? "date" : undefined}
              aria-label={spoken}
              onClick={() => onPick(day === date ? "" : date)}
            >
              <span aria-hidden="true">{formatWorkOsWeekday(date, "short")}</span>
              <b aria-hidden="true">{Number(date.slice(-2))}</b>
              <Load count={count} />
            </button>
          );
        })}
      </div>
    </section>
  );
}
