import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CalendarDays, ChevronDown, Filter } from "lucide-react";
import { formatWorkOsFullDate } from "../dateFormat";
import { PaperDatePicker } from "../PaperDatePicker";
import { isoDaysAgo, todayIso } from "./data";
import { ExitMotion } from "./ExitMotion";
import { AdminButton } from "./ui";

const lastThirtyDays = () => ({ from: isoDaysAgo(30), to: todayIso() });

/** A From/To popup behind one button. It anchors under the button, clamps to
 * the viewport (and flips above when there is no room below), closes on Escape,
 * an outside press, or Done, and returns focus to the button. */
export function DateRangePopup({ from, to, onChange, className, label, title, content, dialogLabel, fromLabel, toLabel, max, presets, foot, initialOpen = false }: {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
  className: string;
  label: string;
  title: string;
  content: ReactNode;
  dialogLabel: string;
  fromLabel: string;
  toLabel: string;
  /** The last day the To calendar offers. */
  max?: string;
  presets?: ReactNode;
  /** Beside Done; `focusFirst` keeps focus inside when the control removes itself. */
  foot?: (focusFirst: () => void) => ReactNode;
  initialOpen?: boolean;
}) {
  const [open, setOpen] = useState(initialOpen);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  // A press that lands on another control keeps that control's focus; every
  // other close path returns focus to the range button.
  const keepFocus = useRef(false);

  useEffect(() => {
    if (!open) return;
    popupRef.current?.querySelector<HTMLElement>("button")?.focus();
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
      } else if (event instanceof PointerEvent) {
        const target = event.target;
        if (!(target instanceof Element) || wrapRef.current?.contains(target)) return;
        // The calendars open at the document root but belong to this popup.
        if (target.closest(".paper-datepicker")) return;
        const onOtherControl = !!target.closest("button, a, input, select, textarea, [tabindex]");
        keepFocus.current = onOtherControl;
        // Cancelling the pointer default stops the browser from blurring the
        // popup to the body, so the focus restore lands back on the button.
        if (!onOtherControl) event.preventDefault();
      } else {
        return;
      }
      setOpen(false);
    };
    window.addEventListener("keydown", close);
    window.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("keydown", close);
      window.removeEventListener("pointerdown", close);
      if (!keepFocus.current) buttonRef.current?.focus();
      keepFocus.current = false;
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const popup = popupRef.current;
    const wrap = wrapRef.current;
    if (!popup || !wrap) return;
    const place = () => {
      const rect = wrap.getBoundingClientRect();
      const margin = 12;
      const minLeft = margin - rect.left;
      const maxLeft = window.innerWidth - margin - rect.left - popup.offsetWidth;
      popup.style.left = `${Math.min(Math.max(minLeft, 0), maxLeft)}px`;
      const below = window.innerHeight - rect.bottom;
      const above = below < popup.offsetHeight + margin + 8 && rect.top > popup.offsetHeight + margin + 8;
      popup.style.top = above ? "auto" : `${rect.height + 8}px`;
      popup.style.bottom = above ? `${rect.height + 8}px` : "auto";
      popup.style.transformOrigin = `${Math.max(0, rect.width / 2 - parseFloat(popup.style.left))}px ${above ? "bottom" : "top"}`;
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);

  const focusFirst = () => popupRef.current?.querySelector<HTMLElement>("button")?.focus();
  return (
    <div
      className="admin-range"
      ref={wrapRef}
      // Inside the Filters sheet, Escape closes these dates and not the sheet.
      onKeyDown={(event) => { if (open && event.key === "Escape") { event.stopPropagation(); setOpen(false); } }}
    >
      <button
        ref={buttonRef}
        type="button"
        className={className}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        title={title}
        onClick={() => setOpen((current) => !current)}
      >
        {content}
      </button>
      {open ? (
        <div className="admin-range-popup" role="dialog" aria-label={dialogLabel} ref={popupRef}>
          {presets}
          <div className="db-range">
            <div><span aria-hidden>From</span><PaperDatePicker showIcon value={from} max={to} label={fromLabel} triggerClassName="dk-date" onChange={(next) => { if (next) onChange({ from: next, to }); }} /></div>
            <div><span aria-hidden>To</span><PaperDatePicker showIcon value={to} min={from} max={max} label={toLabel} triggerClassName="dk-date" onChange={(next) => { if (next) onChange({ from, to: next }); }} /></div>
          </div>
          <div className="db-range-foot">
            {foot?.(focusFirst)}
            <AdminButton variant="primary" onClick={() => setOpen(false)}>Done</AdminButton>
          </div>
          <ExitMotion layer=".admin-range-popup" duration={120} />
        </div>
      ) : null}
    </div>
  );
}

/** The queue's range filter: an icon-only filter-cone button beside the status
 * views, or a row that shows its dates inside the Filters sheet (`named`). The button names its range and wears an accent dot while a
 * range other than the 30-day default is applied. */
export function ReportRangeControl({ from, to, onChange, named = false, initialOpen = false }: {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
  named?: boolean;
  /** Render-test seam: mounts with the popup open, as if the button was pressed. */
  initialOpen?: boolean;
}) {
  const rangeLabel = `${formatWorkOsFullDate(from)} – ${formatWorkOsFullDate(to)}`;
  // Captured at mount, so a date rollover while the page stays open never
  // fakes an applied filter.
  const [standard, setStandard] = useState(lastThirtyDays);
  const isStandard = from === standard.from && to === standard.to;

  return (
    <DateRangePopup
      from={from}
      to={to}
      onChange={onChange}
      initialOpen={initialOpen}
      className={named ? `dk-picker${isStandard ? "" : " is-set"}` : `admin-range-button${isStandard ? "" : " is-active"}`}
      label={`Filter reports by date range: ${rangeLabel}`}
      title={rangeLabel}
      content={named ? <><CalendarDays size={15} aria-hidden /><span>{isStandard ? "Last 30 days" : rangeLabel}</span><ChevronDown size={15} aria-hidden /></> : <Filter size={16} aria-hidden />}
      dialogLabel="Report date range"
      fromLabel="Reports from date"
      toLabel="Reports to date"
      foot={(focusFirst) => isStandard ? null : <AdminButton variant="ghost" onClick={() => { focusFirst(); const fresh = lastThirtyDays(); setStandard(fresh); onChange(fresh); }}>Last 30 days</AdminButton>}
    />
  );
}
