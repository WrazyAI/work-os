import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatWorkOsDay, formatWorkOsRange, shiftWorkOsDate } from "./dateFormat";
import { Filters } from "./ui/Choice";
import { Button, IconButton } from "./ui/Button";
import "./paper-datepicker.css";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export interface DateSpan { from: string; to: string }
export interface DatePreset extends DateSpan { label: string }

const isDay = (value?: string | null): value is string => !!value && shiftWorkOsDate(value) === value;
const yearOf = (day: string) => Number(day.slice(0, 4));
const monthOf = (day: string) => Number(day.slice(5, 7)) - 1;
/** Monday is 0. */
const weekdayOf = (day: string) => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;

export function localToday() {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12)).toISOString().slice(0, 10);
}

/** The same day in another month, or that month's last day when it is shorter. */
export function shiftCalendarMonth(day: string, months: number) {
  const next = new Date(Date.UTC(yearOf(day), monthOf(day) + months + 1, 0, 12));
  next.setUTCDate(Math.min(Number(day.slice(8, 10)), next.getUTCDate()));
  return next.toISOString().slice(0, 10);
}

/** "Thursday, December 24, 2026": the full name of a day, for screen readers. */
export const calendarDayName = (day: string) => isDay(day) ? `${WEEKDAYS[weekdayOf(day)]}, ${MONTHS[monthOf(day)]} ${Number(day.slice(8, 10))}, ${yearOf(day)}` : "";

const within = (day: string, { from, to }: DateSpan) => !!(from || to) && (!from || day >= from) && (!to || day <= to);

/** The one month grid. Arrow keys move by day and week, Home and End by week,
 * PageUp and PageDown by month (with Shift, by year); a move past the first or
 * last allowed day stops on it. */
export function PaperCalendar({ from, to, min, max, today, startAt, label, autoFocus = false, onPick, onReach }: DateSpan & {
  min?: string;
  max?: string;
  today: string;
  /** The day the calendar opens on when nothing is chosen, or a better one than `to`. */
  startAt?: string;
  /** Names the grid of days. */
  label: string;
  autoFocus?: boolean;
  onPick: (day: string) => void;
  /** The day under the pointer or the keyboard, for previewing a span. */
  onReach?: (day: string) => void;
}) {
  const clamp = (day: string) => min && day < min ? min : max && day > max ? max : day;
  const [cursor, setCursor] = useState(() => clamp([startAt, to, from, today].find(isDay) ?? localToday()));
  const grid = useRef<HTMLDivElement>(null);
  const focusCursor = useRef(autoFocus);
  const year = yearOf(cursor);
  const month = monthOf(cursor);
  const first = `${cursor.slice(0, 8)}01`;
  const lead = weekdayOf(first);
  const days = Array.from({ length: new Date(Date.UTC(year, month + 1, 0, 12)).getUTCDate() }, (_, index) => shiftWorkOsDate(first, index));
  const atStart = !!min && first <= min;
  const atEnd = !!max && days.at(-1)! >= max;
  const years = { from: Math.min(year, min ? yearOf(min) : yearOf(today) - 10), to: Math.max(year, max ? yearOf(max) : yearOf(today) + 5) };

  const focusNow = () => grid.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus({ preventScroll: true });
  // The popover is still hidden on its first frame, so opening waits for the next.
  useEffect(() => {
    if (!autoFocus) return;
    focusCursor.current = false;
    const frame = requestAnimationFrame(focusNow);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on opening
  }, []);
  useLayoutEffect(() => {
    if (!focusCursor.current) return;
    focusCursor.current = false;
    focusNow();
  }, [cursor]);

  const show = (months: number) => setCursor(clamp(shiftCalendarMonth(cursor, months)));
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekdayOf(cursor), End: 6 - weekdayOf(cursor) };
    const months = event.key === "PageUp" ? -1 : event.key === "PageDown" ? 1 : 0;
    if (!months && !Object.hasOwn(steps, event.key)) return;
    event.preventDefault();
    const next = clamp(months ? shiftCalendarMonth(cursor, months * (event.shiftKey ? 12 : 1)) : shiftWorkOsDate(cursor, steps[event.key]));
    if (next === cursor) return;
    focusCursor.current = true;
    setCursor(next);
  };

  return <div className="paper-calendar">
    <div className="paper-datepicker-head">
      <IconButton quiet icon={ChevronLeft} label="Previous month" aria-disabled={atStart || undefined} onClick={() => { if (!atStart) show(-1); }} />
      <div className="paper-datepicker-title">
        <select aria-label="Month" value={month} onChange={(event) => show(Number(event.target.value) - month)}>
          {MONTHS.map((name, index) => <option key={name} value={index}>{name}</option>)}
        </select>
        <select aria-label="Year" value={year} onChange={(event) => show((Number(event.target.value) - year) * 12)}>
          {Array.from({ length: years.to - years.from + 1 }, (_, index) => years.from + index).map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </div>
      <IconButton quiet icon={ChevronRight} label="Next month" aria-disabled={atEnd || undefined} onClick={() => { if (!atEnd) show(1); }} />
    </div>
    <div className="paper-datepicker-weekdays" aria-hidden="true">{WEEKDAYS.map((name) => <span key={name}>{name.slice(0, 2)}</span>)}</div>
    <div ref={grid} className="paper-datepicker-grid" role="group" aria-label={`${label}, ${MONTHS[month]} ${year}`} onKeyDown={move}>
      {Array.from({ length: lead }, (_, index) => <span key={index} aria-hidden="true" />)}
      {days.map((day) => {
        const end = day === from || day === to;
        const inside = from !== to && within(day, { from, to });
        const unavailable = clamp(day) !== day;
        return <button
          key={day}
          type="button"
          className="paper-datepicker-day"
          data-date={day}
          data-in-span={inside || undefined}
          data-first={day === from || undefined}
          data-last={day === to || undefined}
          aria-label={`${calendarDayName(day)}${end ? ", selected" : ""}${day === today ? ", today" : ""}${unavailable ? ", unavailable" : ""}`}
          aria-pressed={end}
          aria-current={day === today ? "date" : undefined}
          disabled={unavailable}
          tabIndex={day === cursor ? 0 : -1}
          onClick={() => { setCursor(day); onPick(day); }}
          onFocus={() => onReach?.(day)}
          onMouseOver={() => onReach?.(day)}
        >{Number(day.slice(8, 10))}</button>;
      })}
    </div>
  </div>;
}

/** Two days on one calendar: quick ranges on top, the span shaded between its
 * ends, and nothing applied until the second day. */
export function PaperRangeCalendar({ from, to, min, max, today = localToday(), presets = [], openEnded = false, clearLabel, label, autoFocus = false, onChange, onStart }: DateSpan & {
  min?: string;
  max?: string;
  today?: string;
  presets?: readonly DatePreset[];
  /** Lets a filter keep one side open: "Dec 10 and later". */
  openEnded?: boolean;
  /** Names the button that removes the dates. Leave out when there must be some. */
  clearLabel?: string;
  label: string;
  autoFocus?: boolean;
  onChange: (span: DateSpan) => void;
  /** A form shows its own dates and reads them before the second day comes, so it
   * hears about the first. */
  onStart?: (day: string) => void;
}) {
  const [start, setStart] = useState("");
  const [reached, setReached] = useState("");
  // A quick range moves the month too.
  const [jump, setJump] = useState({ count: 0, day: "" });
  const between = (one: string, other: string): DateSpan => one <= other ? { from: one, to: other } : { from: other, to: one };
  const shown = start ? between(start, reached || start) : { from, to };
  const apply = (span: DateSpan) => { setStart(""); setReached(""); onChange(span); };
  const pick = (day: string) => {
    if (start) { apply(between(start, day)); return; }
    setStart(day);
    setReached(day);
    onStart?.(day);
  };
  const active = presets.find((preset) => !start && preset.from === from && preset.to === to)?.label ?? "";
  return <div className="paper-range">
    {presets.length > 0 && <Filters label="Quick ranges" items={presets.map((preset) => ({ id: preset.label, label: preset.label }))} value={active} onChange={(id) => {
      const { from: first, to: last } = presets.find((preset) => preset.label === id)!;
      setJump((value) => ({ count: value.count + 1, day: last }));
      apply({ from: first, to: last });
    }} />}
    <PaperCalendar key={jump.count} {...shown} startAt={jump.day || undefined} min={min} max={max} today={today} label={label} autoFocus={autoFocus && !jump.count} onPick={pick} onReach={start ? setReached : undefined} />
    <div className="paper-datepicker-foot">
      <p role="status">{start ? `${formatWorkOsDay(start)} – choose the last day` : onStart ? "" : from || to ? formatWorkOsRange(from, to) : "Choose the first day"}</p>
      {!start && clearLabel && (from || to) ? <Button kind="quiet" onClick={() => apply({ from: "", to: "" })}>{clearLabel}</Button> : null}
      {start && openEnded ? <div>
        <Button onClick={() => apply({ from: "", to: start })}>{`${formatWorkOsDay(start)} and earlier`}</Button>
        <Button onClick={() => apply({ from: start, to: "" })}>{`${formatWorkOsDay(start)} and later`}</Button>
      </div> : null}
    </div>
  </div>;
}
