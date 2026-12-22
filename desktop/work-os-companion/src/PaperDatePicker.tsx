import { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { formatWorkOsFullDate } from "./dateFormat";
import { computeMenuPlacement } from "./menuPlacement";
import "./paper-datepicker.css";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

type DateParts = { year: number; month: number; day: number };

function parseDate(value?: string | null): DateParts | null {
  if (!value) return null;
  const match = DATE_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month, day, 12));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month || probe.getUTCDate() !== day) return null;
  return { year, month, day };
}

function toIso(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month, day, 12)).toISOString().slice(0, 10);
}

function shiftIso(iso: string, days: number) {
  return new Date(Date.parse(`${iso}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function shiftMonthIso(iso: string, months: number) {
  const parts = parseDate(iso);
  if (!parts) return iso;
  const first = new Date(Date.UTC(parts.year, parts.month + months, 1, 12));
  const year = first.getUTCFullYear();
  const month = first.getUTCMonth();
  const lastDay = new Date(Date.UTC(year, month + 1, 0, 12)).getUTCDate();
  return toIso(year, month, Math.min(parts.day, lastDay));
}

function localToday() {
  const now = new Date();
  return toIso(now.getFullYear(), now.getMonth(), now.getDate());
}

function weekdayIndexMondayFirst(year: number, month: number, day: number) {
  return (new Date(Date.UTC(year, month, day, 12)).getUTCDay() + 6) % 7;
}

function fullDateLabel(iso: string) {
  const parts = parseDate(iso);
  if (!parts) return formatWorkOsFullDate(iso);
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" }).format(new Date(Date.UTC(parts.year, parts.month, parts.day, 12)));
  return `${weekday}, ${MONTHS[parts.month]} ${parts.day}, ${parts.year}`;
}

function monthLabel(year: number, month: number) {
  return `${MONTHS[month]} ${year}`;
}

export type PaperDatePickerProps = {
  /** Selected calendar date as YYYY-MM-DD, or an empty string. */
  value: string;
  onChange: (value: string) => void;
  /** Accessible name for the trigger and its calendar dialog. */
  label: string;
  placeholder?: string;
  min?: string;
  max?: string;
  /** The workday treated as "today" for the current-day treatment and Today action. */
  today?: string;
  disabled?: boolean;
  clearable?: boolean;
  clearLabel?: string;
  className?: string;
  triggerClassName?: string;
  triggerContent?: ReactNode;
  showIcon?: boolean;
  align?: "left" | "right";
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

function CalendarIcon() {
  return <CalendarDays size={15} aria-hidden="true" />;
}

/** One calendar popover shared by the Tasks date navigator, the finder's range
 *  filters and the task editor. It uses real date buttons so keyboard users
 *  move through days with arrows (weeks with up/down, months with PageUp/Down)
 *  and every disabled date explains itself through the calendar month range. */
export const PaperDatePicker = forwardRef<HTMLButtonElement, PaperDatePickerProps>(function PaperDatePicker({
  value, onChange, label, placeholder = "No date", min, max, today, disabled = false, clearable = false,
  clearLabel = "Clear date", className = "", triggerClassName = "", triggerContent, showIcon = false, align = "left", id,
  "aria-describedby": describedBy, "aria-invalid": invalid,
}, ref) {
  const uid = useId();
  const panelId = `${uid}-calendar`;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [style, setStyle] = useState<CSSProperties>({ position: "fixed", top: -9999, left: -9999, visibility: "hidden" });
  const [sheet, setSheet] = useState(false);
  const effectiveToday = today ?? localToday();
  const selectedParts = parseDate(value);
  const [view, setView] = useState(() => {
    const base = selectedParts ?? parseDate(effectiveToday) ?? { year: 2026, month: 7, day: 21 };
    return { year: base.year, month: base.month };
  });
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);

  useImperativeHandle(ref, () => triggerRef.current as HTMLButtonElement);

  const allowed = useCallback((iso: string) => (!min || iso >= min) && (!max || iso <= max), [min, max]);

  const firstOfMonth = (year: number, month: number) => toIso(year, month, 1);
  const lastOfMonth = (year: number, month: number) => toIso(year, month, new Date(Date.UTC(year, month + 1, 0, 12)).getUTCDate());
  const prevMonthDisabled = Boolean(min && lastOfMonth(view.year, view.month) && shiftMonthToEnd(view.year, view.month, -1) < String(min));
  const nextMonthDisabled = Boolean(max && firstOfMonth(view.year, view.month) && shiftMonthToStart(view.year, view.month, 1) > String(max));

  function shiftMonthToEnd(year: number, month: number, delta: number) {
    const first = new Date(Date.UTC(year, month + delta, 1, 12));
    const end = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0, 12));
    return end.toISOString().slice(0, 10);
  }
  function shiftMonthToStart(year: number, month: number, delta: number) {
    const first = new Date(Date.UTC(year, month + delta, 1, 12));
    return first.toISOString().slice(0, 10);
  }

  const cells = useMemo(() => {
    const leading = weekdayIndexMondayFirst(view.year, view.month, 1);
    const total = new Date(Date.UTC(view.year, view.month + 1, 0, 12)).getUTCDate();
    const list: Array<{ iso: string; day: number } | null> = Array.from({ length: leading }, () => null);
    for (let day = 1; day <= total; day += 1) list.push({ iso: toIso(view.year, view.month, day), day });
    while (list.length % 7 !== 0) list.push(null);
    while (list.length < 42) list.push(null);
    return list;
  }, [view]);

  const tabIso = useMemo(() => {
    if (selectedParts && selectedParts.year === view.year && selectedParts.month === view.month) return value;
    const todayParts = parseDate(effectiveToday);
    if (todayParts && todayParts.year === view.year && todayParts.month === view.month && allowed(effectiveToday)) return effectiveToday;
    for (const cell of cells) {
      if (cell && allowed(cell.iso)) return cell.iso;
    }
    return "";
  }, [allowed, cells, effectiveToday, selectedParts, value, view]);

  const computePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!trigger || !panel || !panel.isConnected) return;
    const narrow = window.innerWidth <= 560;
    setSheet(narrow);
    if (narrow) {
      setStyle({ position: "fixed", left: 12, right: 12, bottom: 12, top: "auto", transformOrigin: "bottom center", visibility: "visible" });
      return;
    }
    const triggerBox = trigger.getBoundingClientRect();
    const placement = computeMenuPlacement({
      trigger: { top: triggerBox.top, bottom: triggerBox.bottom, left: triggerBox.left, right: triggerBox.right },
      menu: { width: panel.offsetWidth, height: panel.offsetHeight },
      viewport: { width: window.innerWidth, height: window.innerHeight },
      prefer: align === "left" ? "left" : "right",
      gap: 8,
      margin: 10,
    });
    setStyle({
      position: "fixed",
      top: placement.top,
      left: placement.left,
      transformOrigin: `${placement.placement === "up" ? "bottom" : "top"} ${placement.align === "left" ? "left" : "right"}`,
      visibility: "visible",
    });
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    const base = parseDate(value) ?? parseDate(effectiveToday) ?? { year: 2026, month: 7, day: 21 };
    setView({ year: base.year, month: base.month });
    setPendingFocus(parseDate(value) ? value : null);
    let frame = 0;
    let frames = 0;
    const tick = () => {
      computePosition();
      frames += 1;
      if (frames < 8) frame = window.requestAnimationFrame(tick);
    };
    computePosition();
    frame = window.requestAnimationFrame(tick);
    window.addEventListener("resize", computePosition);
    window.addEventListener("scroll", computePosition, true);
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null;
      if (!target) return;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      closePicker(false);
    };
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target instanceof Node ? event.target : null;
      if (!target) return;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      closePicker(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", computePosition);
      window.removeEventListener("scroll", computePosition, true);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("focusin", onFocusIn);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opening owns the lifecycle of the measured popover
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const target = pendingFocus ?? tabIso;
    const frame = window.requestAnimationFrame(() => {
      const selector = target ? `[data-date="${target}"]` : '[data-day="true"]:not(:disabled)';
      const button = panelRef.current?.querySelector<HTMLButtonElement>(selector);
      if (button && !panelRef.current?.contains(document.activeElement)) button.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, pendingFocus, tabIso, view]);

  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);

  const restoreTriggerFocus = useCallback(() => {
    triggerRef.current?.focus({ preventScroll: true });
  }, []);

  const closePicker = useCallback((restore: boolean) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (restore) restoreTriggerFocus();
    setOpen(false);
    setClosing(false);
    setPendingFocus(null);
  }, [restoreTriggerFocus]);

  const dismissWithMotion = useCallback(() => {
    if (closeTimer.current) return;
    const reduced = typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) { closePicker(true); return; }
    setClosing(true);
    closeTimer.current = setTimeout(() => { closeTimer.current = null; closePicker(true); }, 120);
  }, [closePicker]);

  const openPicker = () => {
    if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; }
    setClosing(false);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    // Escape closes the calendar even before its opening focus frame lands, and
    // claims the key so an enclosing modal or finder never dismisses with it.
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      dismissWithMotion();
    };
    document.addEventListener("keydown", onEscape, true);
    return () => document.removeEventListener("keydown", onEscape, true);
  }, [dismissWithMotion, open]);

  const selectDate = (iso: string) => {
    if (!allowed(iso)) return;
    onChange(iso);
    closePicker(true);
  };

  const moveFocus = (target: string) => {
    const parts = parseDate(target);
    if (!parts) return;
    let clamped = target;
    if (min && clamped < min) clamped = min;
    if (max && clamped > max) clamped = max;
    if (!allowed(clamped)) return;
    const nextParts = parseDate(clamped);
    if (!nextParts) return;
    if (nextParts.year !== view.year || nextParts.month !== view.month) {
      setView({ year: nextParts.year, month: nextParts.month });
      setPendingFocus(clamped);
      return;
    }
    setPendingFocus(null);
    panelRef.current?.querySelector<HTMLButtonElement>(`[data-date="${clamped}"]`)?.focus({ preventScroll: true });
  };

  const onPanelKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      dismissWithMotion();
      return;
    }
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || active.dataset.date === undefined) return;
    const current = active.dataset.date;
    if (!current) return;
    let target: string | null = null;
    const parts = parseDate(current);
    if (!parts) return;
    const weekStart = shiftIso(current, -weekdayIndexMondayFirst(parts.year, parts.month, parts.day));
    switch (event.key) {
      case "ArrowLeft": target = shiftIso(current, -1); break;
      case "ArrowRight": target = shiftIso(current, 1); break;
      case "ArrowUp": target = shiftIso(current, -7); break;
      case "ArrowDown": target = shiftIso(current, 7); break;
      case "Home": target = weekStart; break;
      case "End": target = shiftIso(weekStart, 6); break;
      case "PageUp": target = shiftMonthIso(current, event.shiftKey ? -12 : -1); break;
      case "PageDown": target = shiftMonthIso(current, event.shiftKey ? 12 : 1); break;
      default: return;
    }
    event.preventDefault();
    moveFocus(target);
  };

  const changeView = (year: number, month: number) => {
    setView({ year, month });
    setPendingFocus(null);
  };

  const shiftView = (delta: number) => {
    const next = new Date(Date.UTC(view.year, view.month + delta, 1, 12));
    changeView(next.getUTCFullYear(), next.getUTCMonth());
  };

  const displayValue = value ? triggerContent ?? formatWorkOsFullDate(value) : triggerContent ?? placeholder;
  const describedByIds = [describedBy].filter(Boolean).join(" ") || undefined;
  // A finder opens inside a native modal dialog (the top layer). Rendering the
  // calendar into that same dialog keeps it above the modal scrim and inside
  // its inertness boundary; everywhere else it portals to the document body.
  const portalHost = typeof document === "undefined" ? null : (triggerRef.current?.closest("dialog") ?? document.body);

  return <>
    <button
      ref={(node) => {
        triggerRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) (ref as { current: HTMLButtonElement | null }).current = node;
      }}
      id={id}
      type="button"
      className={`paper-date-trigger${triggerClassName ? ` ${triggerClassName}` : ""}`}
      aria-label={label}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={open ? panelId : undefined}
      aria-describedby={describedByIds}
      aria-invalid={invalid || undefined}
      title={value ? fullDateLabel(value) : label}
      disabled={disabled}
      onClick={() => { if (open) closePicker(true); else openPicker(); }}
    >
      {showIcon && <CalendarIcon />}
      <span className="paper-date-trigger-value">{displayValue}</span>
    </button>
    {open && portalHost && createPortal(
      <div
        ref={panelRef}
        id={panelId}
        role="dialog"
        aria-label={`${label} calendar`}
        className={`paper-datepicker${closing ? " is-closing" : ""}${sheet ? " is-sheet" : ""}${className ? ` ${className}` : ""}`}
        style={style}
        onKeyDown={onPanelKeyDown}
      >
        <header className="paper-datepicker-head">
          <button type="button" className="paper-datepicker-nav" aria-label="Previous month" disabled={prevMonthDisabled} onClick={() => shiftView(-1)}><ChevronLeft size={17} aria-hidden="true" /></button>
          <div className="paper-datepicker-title">
            <select aria-label="Month" value={view.month} onChange={(event) => changeView(view.year, Number(event.target.value))}>
              {MONTHS.map((month, index) => <option key={month} value={index}>{month}</option>)}
            </select>
            <select aria-label="Year" value={view.year} onChange={(event) => changeView(Number(event.target.value), view.month)}>
              {Array.from({ length: 131 }, (_, index) => 1970 + index).map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
          </div>
          <button type="button" className="paper-datepicker-nav" aria-label="Next month" disabled={nextMonthDisabled} onClick={() => shiftView(1)}><ChevronRight size={17} aria-hidden="true" /></button>
        </header>
        <div className="paper-datepicker-weekdays" aria-hidden="true">
          {WEEKDAYS.map((day) => <span key={day}>{day.slice(0, 1)}</span>)}
        </div>
        <div className="paper-datepicker-grid" role="group" aria-label={`${monthLabel(view.year, view.month)} days`}>
          {cells.map((cell, index) => {
            if (!cell) return <span key={`blank-${index}`} className="paper-datepicker-blank" aria-hidden="true" />;
            const isSelected = value === cell.iso;
            const isToday = cell.iso === effectiveToday;
            const isDisabled = !allowed(cell.iso);
            const labelText = `${fullDateLabel(cell.iso)}${isSelected ? ", selected" : ""}${isToday ? ", today" : ""}${isDisabled ? ", unavailable" : ""}`;
            return <button
              key={cell.iso}
              type="button"
              className={`paper-datepicker-day${isSelected ? " is-selected" : ""}${isToday ? " is-today" : ""}`}
              data-day="true"
              data-date={cell.iso}
              aria-label={labelText}
              aria-pressed={isSelected}
              aria-current={isToday ? "date" : undefined}
              disabled={isDisabled}
              tabIndex={cell.iso === tabIso ? 0 : -1}
              onClick={() => selectDate(cell.iso)}
            >{cell.day}</button>;
          })}
        </div>
        <footer className="paper-datepicker-foot">
          <button type="button" className="paper-datepicker-today" disabled={!allowed(effectiveToday)} onClick={() => selectDate(effectiveToday)}>Today</button>
          {clearable && value ? <button type="button" className="paper-datepicker-clear" onClick={() => { onChange(""); closePicker(true); }}>{clearLabel}</button> : null}
        </footer>
      </div>,
      portalHost,
    )}
  </>;
});
