import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { formatWorkOsLetterDate } from "./dateFormat";
import { computeMenuPlacement } from "./menuPlacement";
import "./styles/eod-letter.css";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

type Parts = { year: number; month: number; day: number };

function parseIso(value?: string | null): Parts | null {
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

function shiftMonth(parts: Parts, delta: number): Parts {
  const first = new Date(Date.UTC(parts.year, parts.month + delta, 1, 12));
  const year = first.getUTCFullYear();
  const month = first.getUTCMonth();
  const lastDay = new Date(Date.UTC(year, month + 1, 0, 12)).getUTCDate();
  return { year, month, day: Math.min(parts.day, lastDay) };
}

function localToday() {
  const now = new Date();
  return toIso(now.getFullYear(), now.getMonth(), now.getDate());
}

function mondayFirst(year: number, month: number, day: number) {
  return (new Date(Date.UTC(year, month, day, 12)).getUTCDay() + 6) % 7;
}

function fullLabel(iso: string) {
  const parts = parseIso(iso);
  if (!parts) return formatWorkOsLetterDate(iso);
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" }).format(new Date(Date.UTC(parts.year, parts.month, parts.day, 12)));
  return `${weekday}, ${MONTHS[parts.month]} ${parts.day}, ${parts.year}`;
}

export function EodDateJump({
  value,
  today = localToday(),
  min = "2020-01-01",
  max,
  label = "Report date",
  onChange,
}: {
  value: string;
  today?: string;
  min?: string;
  max?: string;
  label?: string;
  onChange: (date: string) => void;
}) {
  const uid = useId().replace(/:/g, "");
  const panelId = `${uid}-panel`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState<CSSProperties>({});
  const [sheet, setSheet] = useState(false);
  const maxDate = max ?? today;
  const selected = parseIso(value);
  const [view, setView] = useState(() => {
    const base = selected ?? parseIso(today) ?? { year: 2026, month: 8, day: 14 };
    return { year: base.year, month: base.month };
  });
  const [focusDate, setFocusDate] = useState<string>("");

  const allowed = useCallback((iso: string) => iso >= min && iso <= maxDate, [min, maxDate]);

  const monthGrid = useMemo(() => {
    const leading = mondayFirst(view.year, view.month, 1);
    const total = new Date(Date.UTC(view.year, view.month + 1, 0, 12)).getUTCDate();
    const cells: Array<{ iso: string; day: number } | null> = Array.from({ length: leading }, () => null);
    for (let day = 1; day <= total; day += 1) cells.push({ iso: toIso(view.year, view.month, day), day });
    while (cells.length % 7 !== 0) cells.push(null);
    while (cells.length < 42) cells.push(null);
    return cells;
  }, [view]);

  const prevDisabled = toIso(view.year, view.month, 1) <= min;
  const nextDisabled = toIso(view.year, view.month + 1, 1) > maxDate;
  const isInVisibleMonth = (iso: string) => {
    const parts = parseIso(iso);
    return Boolean(parts && parts.year === view.year && parts.month === view.month);
  };

  const computePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!trigger || !panel || !panel.isConnected) return;
    if (window.innerWidth <= 560) {
      setSheet(true);
      setStyle({ position: "fixed", left: 12, right: 12, bottom: 12, top: "auto" });
      return;
    }
    setSheet(false);
    const rect = trigger.getBoundingClientRect();
    const placement = computeMenuPlacement({
      trigger: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right },
      menu: { width: panel.offsetWidth, height: panel.offsetHeight },
      viewport: { width: window.innerWidth, height: window.innerHeight },
      prefer: "left",
      gap: 8,
      margin: 10,
    });
    setStyle({ position: "fixed", top: placement.top, left: placement.left });
  }, []);

  const close = useCallback((restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!open) return;
    const base = selected ?? parseIso(today) ?? { year: 2026, month: 8, day: 14 };
    setView({ year: base.year, month: base.month });
    const initialFocus = selected && allowed(value) ? value : allowed(today) ? today : "";
    setFocusDate(initialFocus);
    const frame = window.requestAnimationFrame(() => {
      computePosition();
      if (initialFocus) panelRef.current?.querySelector<HTMLButtonElement>(`[data-date="${initialFocus}"]`)?.focus({ preventScroll: true });
    });
    window.addEventListener("resize", computePosition);
    window.addEventListener("scroll", computePosition, true);
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null;
      if (!target) return;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close(false);
    };
    const onDocumentKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onDocumentKey);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", computePosition);
      window.removeEventListener("scroll", computePosition, true);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onDocumentKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opening owns the measured popover lifecycle
  }, [open]);

  useEffect(() => {
    if (open) computePosition();
  }, [open, view, computePosition]);

  const moveFocus = (iso: string) => {
    const next = parseIso(iso);
    if (!next) return;
    const sameMonth = next.year === view.year && next.month === view.month;
    if (sameMonth) {
      const target = panelRef.current?.querySelector<HTMLButtonElement>(`[data-date="${iso}"]`);
      if (target) {
        setFocusDate(iso);
        target.focus({ preventScroll: true });
        return;
      }
    }
    setView({ year: next.year, month: next.month });
    setFocusDate(iso);
    window.requestAnimationFrame(() => {
      panelRef.current?.querySelector<HTMLButtonElement>(`[data-date="${iso}"]`)?.focus({ preventScroll: true });
    });
  };

  const focusableDate = () => {
    const preferred = [focusDate, value, today].find((iso) => Boolean(iso) && allowed(iso) && isInVisibleMonth(iso));
    if (preferred) return preferred;
    return monthGrid.find((cell) => cell && allowed(cell.iso))?.iso ?? "";
  };
  const tabStop = focusableDate();

  const changeMonth = (delta: number) => {
    setView((current) => {
      const next = shiftMonth({ ...current, day: 1 }, delta);
      return { year: next.year, month: next.month };
    });
    setFocusDate("");
  };

  const onPanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") return;
    const targetDate = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>("[data-date]")?.dataset.date : null;
    const current = targetDate && allowed(targetDate) ? targetDate : focusableDate();
    if (!current) return;
    const parts = parseIso(current);
    if (!parts) return;
    let next: string | null = null;
    if (event.key === "ArrowLeft") next = shiftIso(current, -1);
    else if (event.key === "ArrowRight") next = shiftIso(current, 1);
    else if (event.key === "ArrowUp") next = shiftIso(current, -7);
    else if (event.key === "ArrowDown") next = shiftIso(current, 7);
    else if (event.key === "PageUp") next = toIso(shiftMonth(parts, -1).year, shiftMonth(parts, -1).month, Math.min(parts.day, new Date(Date.UTC(parts.year, parts.month, 0, 12)).getUTCDate()));
    else if (event.key === "PageDown") next = toIso(shiftMonth(parts, 1).year, shiftMonth(parts, 1).month, Math.min(parts.day, new Date(Date.UTC(parts.year, parts.month + 2, 0, 12)).getUTCDate()));
    else if (event.key === "Home") next = shiftIso(current, -mondayFirst(parts.year, parts.month, parts.day));
    else if (event.key === "End") next = shiftIso(current, 6 - mondayFirst(parts.year, parts.month, parts.day));
    else if (event.key === "Enter" || event.key === " ") {
      // The month and Today buttons keep their own Enter and Space behaviour.
      if (targetDate && allowed(targetDate)) {
        event.preventDefault();
        onChange(targetDate);
        close();
      }
      return;
    }
    if (!next || !allowed(next)) return;
    event.preventDefault();
    moveFocus(next);
  };

  const pick = (iso: string) => {
    if (!allowed(iso)) return;
    onChange(iso);
    close();
  };

  const selectedLabel = value ? formatWorkOsLetterDate(value) : "Choose a date";
  return <div className={`eod-date-jump${open ? " is-open" : ""}`}>
    <button
      ref={triggerRef}
      type="button"
      className="eod-date-jump-trigger"
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={panelId}
      aria-label={`${label}: ${selectedLabel}`}
      onClick={() => setOpen((current) => !current)}
    >
      <CalendarDays size={15} aria-hidden />
      <span className="eod-date-jump-value">{selectedLabel}</span>
      <ChevronRight size={14} aria-hidden className="eod-date-jump-chevron" />
    </button>
    {open ? <div
      ref={panelRef}
      id={panelId}
      className={`eod-date-jump-panel${sheet ? " is-sheet" : ""}`}
      role="dialog"
      aria-label={label}
      style={style}
      onKeyDown={onPanelKeyDown}
    >
      <header className="eod-date-jump-head">
        <button type="button" className="eod-date-jump-nav" aria-label="Previous month" disabled={prevDisabled}
          onClick={() => changeMonth(-1)}>
          <ChevronLeft size={16} aria-hidden />
        </button>
        <strong className="eod-date-jump-title" aria-live="polite">{MONTHS[view.month]} {view.year}</strong>
        <button type="button" className="eod-date-jump-nav" aria-label="Next month" disabled={nextDisabled}
          onClick={() => changeMonth(1)}>
          <ChevronRight size={16} aria-hidden />
        </button>
      </header>
      <div className="eod-date-jump-weekdays" aria-hidden>{WEEKDAYS.map((day) => <span key={day}>{day}</span>)}</div>
      <div className="eod-date-jump-grid" role="group">
        {monthGrid.map((cell, index) => {
          if (!cell) return <span key={`blank-${index}`} className="eod-date-jump-blank" aria-hidden />;
          const enabled = allowed(cell.iso);
          const isSelected = cell.iso === value;
          const isToday = cell.iso === today;
          return <button
            key={cell.iso}
            type="button"
            className={`eod-date-jump-day${isSelected ? " is-selected" : ""}${isToday ? " is-today" : ""}`}
            data-date={cell.iso}
            disabled={!enabled}
            aria-pressed={isSelected}
            aria-current={isToday ? "date" : undefined}
            aria-label={fullLabel(cell.iso)}
            tabIndex={cell.iso === tabStop ? 0 : -1}
            onClick={() => pick(cell.iso)}
          >
            {cell.day}
          </button>;
        })}
      </div>
      <footer className="eod-date-jump-foot">
        <span>{maxDate === today ? "Future dates are unavailable." : null}</span>
        {allowed(today) ? <button type="button" className="eod-date-jump-today" onClick={() => pick(today)}>Today</button> : null}
      </footer>
    </div> : null}
  </div>;
}
