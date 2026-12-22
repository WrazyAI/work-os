import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

function parseDateOnly(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function shiftDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function startOfMonth(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1, 12));
}

function shiftMonths(date: Date, months: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1, 12));
}

function mondayIndex(date: Date): number {
  return (date.getUTCDay() + 6) % 7;
}

function formatFullDate(value: string): string {
  const date = parseDateOnly(value);
  if (!date) return value;
  return new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date);
}

function formatMonthYear(date: Date): string {
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}

/** Clean Press calendar popover for choosing the period end date. Keyboard
 * arrows move by day/week, Home/End by week, PageUp/PageDown by month; Escape
 * returns to the trigger; future dates past maxDate stay disabled, and paging
 * past it lands on it. Tabbing out closes the calendar. */
export function InsightDatePicker({
  value,
  maxDate,
  onSelect,
  label,
  disabled = false,
}: {
  value: string;
  maxDate?: string | null;
  onSelect: (date: string) => void;
  label: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const parsedValue = parseDateOnly(value);
  const [month, setMonth] = useState<Date>(() => startOfMonth(parsedValue ?? new Date()));
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const pendingFocusRef = useRef<string | null>(null);
  const focusOnOpenRef = useRef(false);
  const headingId = useId();
  const maxIso = parseDateOnly(maxDate) ? maxDate! : null;

  const close = (restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) window.requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) close(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const days = useMemo(() => {
    const first = startOfMonth(month);
    const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0, 12)).getUTCDate();
    const leading = mondayIndex(first);
    const cells: Array<Date | null> = [];
    for (let index = 0; index < leading; index += 1) cells.push(null);
    for (let day = 1; day <= count; day += 1) {
      cells.push(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), day, 12)));
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [month]);

  const monthKey = `${month.getUTCFullYear()}-${String(month.getUTCMonth() + 1).padStart(2, "0")}`;
  const selectedInMonth = value.startsWith(monthKey);
  const firstEnabled = days.find((day) => day && (!maxIso || toIsoDate(day) <= maxIso));
  const nextMonth = shiftMonths(month, 1);
  const nextMonthDisabled = Boolean(maxIso && toIsoDate(nextMonth) > maxIso);

  useEffect(() => {
    if (!open) return;
    if (!focusOnOpenRef.current && !pendingFocusRef.current) return;
    const target = pendingFocusRef.current ?? (selectedInMonth ? value : firstEnabled ? toIsoDate(firstEnabled) : null);
    pendingFocusRef.current = null;
    focusOnOpenRef.current = false;
    if (!target) return;
    const frame = window.requestAnimationFrame(() => {
      const button = gridRef.current?.querySelector<HTMLButtonElement>(`button[data-calendar-date="${target}"]`);
      if (button && !button.disabled) button.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, month, selectedInMonth, value, firstEnabled]);

  const openCalendar = () => {
    if (disabled) return;
    focusOnOpenRef.current = true;
    setMonth(startOfMonth(parsedValue ?? new Date()));
    setOpen(true);
  };

  const choose = (date: string) => {
    if (maxIso && date > maxIso) return;
    onSelect(date);
    close();
  };

  const onGridKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") return;
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>("button[data-calendar-date]");
    if (!target) return;
    const current = parseDateOnly(target.dataset.calendarDate);
    if (!current) return;
    let next: Date | null = null;
    switch (event.key) {
      case "ArrowLeft": next = shiftDays(current, -1); break;
      case "ArrowRight": next = shiftDays(current, 1); break;
      case "ArrowUp": next = shiftDays(current, -7); break;
      case "ArrowDown": next = shiftDays(current, 7); break;
      case "Home": next = shiftDays(current, -mondayIndex(current)); break;
      case "End": next = shiftDays(current, 6 - mondayIndex(current)); break;
      case "PageUp": next = shiftMonths(startOfMonth(current), -1); next.setUTCDate(Math.min(current.getUTCDate(), new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0, 12)).getUTCDate())); break;
      case "PageDown": next = shiftMonths(startOfMonth(current), 1); next.setUTCDate(Math.min(current.getUTCDate(), new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0, 12)).getUTCDate())); break;
      default: return;
    }
    event.preventDefault();
    if (!next) return;
    let iso = toIsoDate(next);
    if (maxIso && iso > maxIso) {
      const latest = parseDateOnly(maxIso);
      if (event.key !== "PageDown" || !latest || target.dataset.calendarDate === maxIso) return;
      next = latest;
      iso = maxIso;
    }
    const nextMonthKey = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}`;
    if (nextMonthKey !== monthKey) {
      pendingFocusRef.current = iso;
      setMonth(startOfMonth(next));
    } else {
      gridRef.current?.querySelector<HTMLButtonElement>(`button[data-calendar-date="${iso}"]`)?.focus();
    }
  };

  return (
    <div
      className="ip-datepicker"
      ref={wrapperRef}
      onBlur={(event) => {
        // No related target means the window lost focus or a dead area was pressed.
        if (open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="ip-period-label"
        aria-label={`Choose period end date: ${label}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => (open ? close() : openCalendar())}
      >
        <span>{label}</span>
      </button>
      {open ? (
        <div className="ip-calendar" role="dialog" aria-modal="false" aria-labelledby={headingId}>
          <div className="ip-calendar-head">
            <button type="button" className="ip-calendar-nav" aria-label="Previous month" onClick={() => setMonth(shiftMonths(month, -1))}>
              <ChevronLeft size={17} aria-hidden="true" />
            </button>
            <strong id={headingId}>{formatMonthYear(month)}</strong>
            <button type="button" className="ip-calendar-nav" aria-label="Next month" aria-disabled={nextMonthDisabled || undefined} onClick={() => { if (!nextMonthDisabled) setMonth(shiftMonths(month, 1)); }}>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
          <div className="ip-calendar-weekdays" aria-hidden="true">
            {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
          </div>
          <div className="ip-calendar-grid" ref={gridRef} onKeyDown={onGridKeyDown}>
            {days.map((day, index) => {
              if (!day) return <span key={`blank-${index}`} className="ip-calendar-blank" aria-hidden="true" />;
              const iso = toIsoDate(day);
              const disabledDay = Boolean(maxIso && iso > maxIso);
              const selected = iso === value;
              const tabbable = selected || (!selectedInMonth && iso === (firstEnabled ? toIsoDate(firstEnabled) : ""));
              return (
                <button
                  key={iso}
                  type="button"
                  className={`ip-calendar-day${selected ? " is-selected" : ""}`}
                  data-calendar-date={iso}
                  disabled={disabledDay}
                  tabIndex={tabbable ? 0 : -1}
                  aria-label={`${formatFullDate(iso)}${selected ? ", selected" : ""}${disabledDay ? ", unavailable" : ""}`}
                  aria-pressed={selected}
                  onClick={() => choose(iso)}
                >
                  {day.getUTCDate()}
                </button>
              );
            })}
          </div>
          <div className="ip-calendar-foot">
            <span>{formatFullDate(value)}</span>
            {maxIso && maxIso !== value ? <button type="button" className="ip-calendar-latest" onClick={() => choose(maxIso)}>Latest day</button> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
