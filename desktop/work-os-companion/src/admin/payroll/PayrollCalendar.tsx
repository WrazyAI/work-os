import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { payrollFullDate } from "@wrazy/work-os-shared/payroll/dates";
import { addPayrollDays, currentPayrollWindowForDate, payrollStandardWindow } from "@wrazy/work-os-shared/payroll/window";

const utc = (day: string) => new Date(day + "T12:00:00Z");
const monthStart = (day: string) => day.slice(0, 7) + "-01";
const weekday = (day: string) => (utc(day).getUTCDay() + 6) % 7;
const shortDate = (day: string) => utc(day).toLocaleDateString("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
});

export function shiftMonth(day: string, step: number) {
  const next = utc(monthStart(day));
  next.setUTCMonth(next.getUTCMonth() + step + 1);
  next.setUTCDate(0);
  next.setUTCDate(Math.min(Number(day.slice(-2)), next.getUTCDate()));
  return next.toISOString().slice(0, 10);
}

type Props = {
  today: string; from: string; through: string; limited?: boolean;
  update: (start: string, end: string) => void;
};

/** One calendar for a range with two explicit ends. The pressed end is the one
 * the next day fills; choosing a start before the end hands over to the end. */
export function PayrollCalendar({ today, from, through, update, limited }: Props) {
  const [endpoint, setEndpoint] = useState<"From" | "Through">("From");
  const [cursor, setCursor] = useState(from || through || today);
  const grid = useRef<HTMLDivElement>(null);
  const focusDay = useRef(false);
  const start = monthStart(cursor);
  const month = utc(start).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  const first = addPayrollDays(start, -weekday(start));
  const current = currentPayrollWindowForDate(today);
  const previous = payrollStandardWindow(current.from);
  const dates = Array.from({ length: 42 }, (_, index) => addPayrollDays(first, index));
  const clamp = (day: string) => limited && day > today ? today : day;

  useLayoutEffect(() => {
    if (!focusDay.current) return;
    focusDay.current = false;
    grid.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
  }, [cursor]);

  function pick(day: string) {
    setCursor(day);
    if (endpoint === "From") {
      update(day, through && through < day ? "" : through);
      setEndpoint("Through");
    } else if (from && day < from) {
      update(day, from);
      setEndpoint("From");
    } else {
      update(from, day);
      setEndpoint("From");
    }
  }

  function move(event: KeyboardEvent<HTMLDivElement>) {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7,
      Home: -weekday(cursor), End: 6 - weekday(cursor) };
    const jump = event.key === "PageUp" ? -1 : event.key === "PageDown" ? 1 : 0;
    if (!jump && !Object.hasOwn(steps, event.key)) return;
    event.preventDefault();
    const day = clamp(jump ? shiftMonth(cursor, jump * (event.shiftKey ? 12 : 1)) : addPayrollDays(cursor, steps[event.key]));
    if (day === cursor) return;
    focusDay.current = true;
    setCursor(day);
  }

  return <div className="pr-calendar">
    <div className="pr-cal-ends" role="group" aria-label="Choose date to edit">
      {(["From", "Through"] as const).map(label => {
        const value = label === "From" ? from : through;
        const placeholder = limited ? "Select date" : label === "From" ? "Any start" : "Any end";
        return <button type="button" key={label} aria-pressed={endpoint === label} onClick={() => {
          setEndpoint(label);
          setCursor(value || cursor);
        }}>
          <span>{label}</span><CalendarDays size={15} aria-hidden/>
          <b>{value ? shortDate(value) : placeholder}</b>
        </button>;
      })}
    </div>
    <div className="pr-cal-month">
      <button type="button" aria-label="Previous month" onClick={() => setCursor(shiftMonth(cursor, -1))}><ChevronLeft size={17} aria-hidden/></button>
      <b aria-live="polite">{month}</b>
      <button type="button" aria-label="Next month" aria-disabled={limited && start >= monthStart(today) || undefined}
        onClick={() => { if (!limited || start < monthStart(today)) setCursor(clamp(shiftMonth(cursor, 1))); }}>
        <ChevronRight size={17} aria-hidden/>
      </button>
    </div>
    <div ref={grid} className="pr-cal-days" role="group" aria-label={month + ", selecting " + endpoint} onKeyDown={move}>
      {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map(day => <span aria-hidden key={day}>{day}</span>)}
      {dates.map(day => {
        const selected = day === from || day === through;
        const inside = !!from && !!through && day >= from && day <= through;
        const outside = monthStart(day) !== start;
        if (outside) return <span key={day} aria-hidden/>;
        return <button type="button" key={day} tabIndex={cursor === day ? 0 : -1}
          aria-label={payrollFullDate(day)} aria-pressed={selected} aria-current={day === today ? "date" : undefined}
          data-range={inside || undefined} data-start={day === from || undefined} data-end={day === through || undefined}
          disabled={limited && day > today} onClick={() => pick(day)}>{Number(day.slice(-2))}</button>;
      })}
    </div>
    <div className="pr-cal-quick">
      {([["Last pay period", previous], ["Current period", current]] as const).map(([label, period]) =>
        <button type="button" key={label} onClick={() => {
          update(period.from, period.through);
          setCursor(period.from);
          setEndpoint("From");
        }}>{label}</button>)}
    </div>
    <span className="sr-only" role="status">{endpoint === "From" ? "Choosing start date." : "Choosing end date."}
      {from && " From " + payrollFullDate(from)}{through && " through " + payrollFullDate(through)}</span>
  </div>;
}
