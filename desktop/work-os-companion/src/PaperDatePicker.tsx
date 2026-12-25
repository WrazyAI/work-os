import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react";
import { createPortal } from "react-dom";
import { CalendarDays } from "lucide-react";
import { formatWorkOsDay, workOsToday } from "./dateFormat";
import { computeMenuPlacement } from "./menuPlacement";
import { calendarDayName, PaperCalendar, PaperRangeCalendar, type DatePreset, type DateSpan } from "./PaperCalendar";
import { Button } from "./ui/Button";
import "./paper-datepicker.css";

interface TriggerProps {
  id?: string;
  disabled?: boolean;
  align?: "left" | "right";
  ref?: Ref<HTMLButtonElement>;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

/** A button and the calendar it opens: under the button, or along the bottom of
 * a very narrow window. */
function CalendarPopover({ ref, id, disabled, align = "left", label, title, className, panelLabel, content, children, ...described }: TriggerProps & {
  label: string;
  title: string;
  className: string;
  panelLabel: string;
  content: ReactNode;
  children: (done: () => void) => ReactNode;
}) {
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [style, setStyle] = useState<CSSProperties>({ position: "fixed", top: -9999, left: -9999, visibility: "hidden" });

  const stopClosing = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
    setClosing(false);
  };
  const close = useCallback((restoreFocus: boolean) => {
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
    stopClosing();
    setOpen(false);
  }, []);
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!trigger || !panel?.isConnected) return;
    const narrow = window.innerWidth <= 560;
    setSheet(narrow);
    if (narrow) {
      setStyle({ position: "fixed", left: 12, right: 12, bottom: 12, top: "auto", transformOrigin: "bottom center", visibility: "visible" });
      return;
    }
    const { top, bottom, left, right } = trigger.getBoundingClientRect();
    const placement = computeMenuPlacement({
      trigger: { top, bottom, left, right },
      menu: { width: panel.offsetWidth, height: panel.offsetHeight },
      viewport: { width: window.innerWidth, height: window.innerHeight },
      prefer: align,
      gap: 8,
      margin: 10,
    });
    setStyle({ position: "fixed", top: placement.top, left: placement.left, transformOrigin: `${placement.placement === "up" ? "bottom" : "top"} ${placement.align}`, visibility: "visible" });
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    // A longer month or an extra line changes the panel's height.
    const size = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    if (panelRef.current) size?.observe(panelRef.current);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    const outside = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && !panelRef.current?.contains(target) && !triggerRef.current?.contains(target)) close(false);
    };
    // Escape is claimed here, so a dialog or finder around the calendar stays open.
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      if (closeTimer.current) return;
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) { close(true); return; }
      setClosing(true);
      closeTimer.current = setTimeout(() => close(true), 120);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      size?.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [close, open, place]);

  // The finder is a native modal dialog; a calendar outside it would be inert.
  const portalHost = open ? triggerRef.current?.closest("dialog") ?? document.body : null;
  return <>
    <button
      {...described}
      ref={(node) => {
        triggerRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      }}
      id={id}
      type="button"
      className={className}
      aria-label={label}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={open ? panelId : undefined}
      title={title}
      disabled={disabled}
      onClick={() => { if (open) close(true); else { stopClosing(); setOpen(true); } }}
    >{content}</button>
    {portalHost && createPortal(
      <div ref={panelRef} id={panelId} role="dialog" aria-label={panelLabel} className={`paper-datepicker${closing ? " is-closing" : ""}${sheet ? " is-sheet" : ""}`} style={style}>
        {children(() => close(true))}
      </div>,
      portalHost,
    )}
  </>;
}

/** One day. */
export function PaperDatePicker({ value, onChange, label, placeholder = "No date", spanFrom, min, max, today = workOsToday(), todayLabel = "Today", clearable = false, clearLabel = "Clear date", triggerClassName = "", triggerContent, showIcon = false, ...trigger }: TriggerProps & {
  /** YYYY-MM-DD, or an empty string. */
  value: string;
  onChange: (value: string) => void;
  /** Names the button and its calendar. */
  label: string;
  placeholder?: string;
  /** When the day ends a period, the period's first day, so the calendar shades it. */
  spanFrom?: string;
  min?: string;
  max?: string;
  /** The workday treated as today. */
  today?: string;
  todayLabel?: string;
  clearable?: boolean;
  clearLabel?: string;
  triggerClassName?: string;
  triggerContent?: ReactNode;
  showIcon?: boolean;
}) {
  const reachable = (!min || today >= min) && (!max || today <= max);
  return <CalendarPopover
    {...trigger}
    label={label}
    panelLabel={`${label} calendar`}
    title={calendarDayName(value) || label}
    className={`paper-date-trigger ${triggerClassName}`.trim()}
    content={<>{showIcon && <CalendarDays size={15} aria-hidden="true" />}<span className="paper-date-trigger-value">{triggerContent ?? (value ? formatWorkOsDay(value) : placeholder)}</span></>}
  >{(done) => <>
    <PaperCalendar from={spanFrom ?? value} to={value} min={min} max={max} today={today} label={label} autoFocus onPick={(day) => { onChange(day); done(); }} />
    <div className="paper-datepicker-foot">
      <Button className="paper-datepicker-today" disabled={!reachable} onClick={() => { onChange(today); done(); }}>{todayLabel}</Button>
      {clearable && value ? <Button kind="quiet" onClick={() => { onChange(""); done(); }}>{clearLabel}</Button> : null}
    </div>
  </>}</CalendarPopover>;
}

/** Two days. The button wears whatever its page's filters wear. */
export function PaperRangePicker({ from, to, onChange, label, title = label, panelLabel = label, className = "paper-date-trigger", children, min, max, today, presets, openEnded, clearLabel, ...trigger }: TriggerProps & DateSpan & {
  onChange: (span: DateSpan) => void;
  label: string;
  title?: string;
  panelLabel?: string;
  className?: string;
  /** What the button shows. */
  children: ReactNode;
  min?: string;
  max?: string;
  today?: string;
  presets?: readonly DatePreset[];
  openEnded?: boolean;
  clearLabel?: string;
}) {
  return <CalendarPopover {...trigger} label={label} title={title} panelLabel={panelLabel} className={className} content={children}>
    {(done) => <PaperRangeCalendar {...{ from, to, min, max, today, presets, openEnded, clearLabel }} label={panelLabel} autoFocus onChange={(span) => { onChange(span); done(); }} />}
  </CalendarPopover>;
}
