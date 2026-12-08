"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import type { PayrollDayResult } from "@wrazy/work-os-shared/payroll/contracts";
import { payrollFullDate } from "@wrazy/work-os-shared/payroll/dates";
import { formatMinutes } from "../data";
import { chartReadoutPlacement } from "../charts";

/** ObsidianUI's signature pay-report chrome, rebuilt on the companion's own
 * chart and material primitives. The amount rolls when a decision changes the
 * payable total, the day strip borrows Status Bars' hover/focus readout, and
 * the report tabs borrow the Dashboard Shell's sliding active state. */

function useAnimatedMinutes(value: number) {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    // Start from what is actually on screen, not the previous target, so a
    // second decision during the roll continues smoothly instead of jumping.
    const from = shownRef.current;
    if (from === value) return;
    if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      shownRef.current = value;
      setShown(value);
      return;
    }
    const started = performance.now();
    const duration = 520;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(from + (value - from) * eased);
      shownRef.current = next;
      setShown(next);
      if (progress < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [value]);

  return shown;
}

export function PayrollAmount({ minutes }: { minutes: number }) {
  const shown = useAnimatedMinutes(minutes);
  return <span className="payroll-amount">
    <span aria-hidden="true">{formatMinutes(shown)}</span>
    <span className="sr-only">{formatMinutes(minutes)}</span>
  </span>;
}

const SEGMENTS = [
  { key: "payable", field: null, label: "Payable", color: "var(--chart-1)" },
  { key: "break", field: "break", label: "Unpaid break", color: "var(--chart-3)" },
  { key: "inactivity", field: "inactivity", label: "Inactivity", color: "var(--chart-2)" },
  { key: "held", field: "held", label: "Held", color: "var(--warning)" },
  { key: "outside", field: "outside", label: "Outside", color: "var(--chart-8)" },
  { key: "manual", field: "manualExcluded", label: "Manual", color: "var(--chart-7)" },
] as const;

type DaySegment = { key: string; label: string; color: string; minutes: number };

function daySegments(day: PayrollDayResult): DaySegment[] {
  return SEGMENTS.map((segment) => ({
    ...segment,
    minutes: segment.field ? day.minutes[segment.field] : day.minutes.recommended,
  })).filter((segment) => segment.minutes > 0);
}

function recordedMinutes(day: PayrollDayResult) {
  return Math.max(day.minutes.recorded, daySegments(day).reduce((sum, segment) => sum + segment.minutes, 0));
}

function weekdayShort(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
}

function longDate(date: string) {
  return payrollFullDate(date);
}

/** The daily pay strip. The plot is one keyboard target; the arrow keys walk
 * the days, the readout follows pointer and focus, and every exact value also
 * lives in the visually hidden list after the chart. */
export function PayrollDayChart({ days, timezone }: { days: PayrollDayResult[]; timezone: string }) {
  const [active, setActive] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const plotRef = useRef<HTMLDivElement>(null);
  const hintId = useId();
  // A refetch of the same revision must never leave the readout pointing past
  // the end of a shorter day list.
  useEffect(() => {
    if (active !== null && active >= days.length) setActive(days.length ? days.length - 1 : null);
  }, [active, days.length]);
  const max = useMemo(() => {
    const highest = Math.max(1, ...days.map(recordedMinutes));
    return Math.max(60, Math.ceil(highest / 60) * 60);
  }, [days]);
  const ticks = useMemo(() => {
    const values = [max, Math.round(max / 2), 0];
    return values.filter((value, index) => values.indexOf(value) === index);
  }, [max]);

  const describe = (day: PayrollDayResult) => {
    const parts = daySegments(day)
      .filter((segment) => segment.key !== "payable")
      .map((segment) => `${segment.label} ${formatMinutes(segment.minutes)}`);
    return `${longDate(day.date)}: ${formatMinutes(day.minutes.recommended)} payable of ${formatMinutes(day.minutes.recorded)} recorded.${parts.length ? ` ${parts.join(", ")}.` : ""}`;
  };

  const focusDay = (index: number, announce = true) => {
    const day = days[index];
    if (!day) return;
    setActive(index);
    if (announce) setAnnouncement(describe(day));
  };

  const move = (direction: 1 | -1) => {
    if (!days.length) return;
    const current = active ?? (direction === 1 ? -1 : days.length);
    focusDay(Math.min(days.length - 1, Math.max(0, current + direction)));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      setActive(null);
      setAnnouncement("");
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      focusDay(0);
      return;
    }
    if (event.key === "End") {
      event.preventDefault();
      focusDay(days.length - 1);
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      move(event.key === "ArrowRight" ? 1 : -1);
    }
  };

  const readout = active === null ? null : (() => {
    const day = days[active];
    if (!day) return null;
    const segments = daySegments(day);
    const placement = chartReadoutPlacement(active, days.length);
    return {
      ...placement,
      title: longDate(day.date),
      rows: [
        { label: "Payable", value: formatMinutes(day.minutes.recommended), swatch: "var(--chart-1)" },
        { label: "Recorded", value: formatMinutes(day.minutes.recorded) },
        ...segments.filter((segment) => segment.key !== "payable").map((segment) => ({
          label: segment.label,
          value: formatMinutes(segment.minutes),
          swatch: segment.color,
        })),
      ],
      detail: timezone,
    };
  })();

  if (!days.length) return <p className="payroll-report-empty-line">No daily hours were saved for this period.</p>;

  return <figure className="payroll-day-chart admin-chart">
    <figcaption className="payroll-day-chart-head">
      <span className="payroll-label">Daily hours</span>
      <span className="payroll-day-chart-hint" id={hintId}>Recorded time, split by payable and excluded. Hover or focus a day for exact minutes.</span>
    </figcaption>
    <div className="payroll-day-chart-layout">
      <div className="payroll-day-axis" aria-hidden="true">
        {ticks.map((tick) => <span key={tick} style={{ bottom: `${(tick / max) * 100}%` }}>{formatMinutes(tick)}</span>)}
      </div>
      <div
        ref={plotRef}
        className="payroll-day-plot"
        role="group"
        aria-label={`Daily hours for ${longDate(days[0].date)} to ${longDate(days[days.length - 1].date)}`}
        aria-describedby={hintId}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible") && active === null) focusDay(days.length - 1);
        }}
        onBlur={() => { setActive(null); setAnnouncement(""); }}
        onPointerDown={(event) => {
          if (event.pointerType === "mouse") return;
          const rect = event.currentTarget.getBoundingClientRect();
          const index = Math.min(days.length - 1, Math.max(0, Math.floor(((event.clientX - rect.left) / rect.width) * days.length)));
          focusDay(index, false);
        }}
        onPointerMove={(event) => {
          if (event.pointerType !== "mouse") return;
          const rect = event.currentTarget.getBoundingClientRect();
          const index = Math.min(days.length - 1, Math.max(0, Math.floor(((event.clientX - rect.left) / rect.width) * days.length)));
          if (index !== active) focusDay(index, false);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== "mouse") return;
          // Keyboard focus owns the selection; leaving with the pointer must
          // not erase the day an arrow-key reader landed on.
          if (document.activeElement === event.currentTarget) return;
          setActive(null);
          setAnnouncement("");
        }}
      >
        <div className="payroll-day-grid" aria-hidden="true">
          {ticks.map((tick) => <i key={tick} style={{ bottom: `${(tick / max) * 100}%` }} />)}
        </div>
        <div className="payroll-day-bars">
          {days.map((day, index) => {
            const segments = daySegments(day);
            const height = `${Math.max(2, (recordedMinutes(day) / max) * 100)}%`;
            return <div className="payroll-day-column" key={day.date} data-active={active === index || undefined}>
              <div className="payroll-day-bar" style={{ height }} aria-hidden="true">
                {segments.map((segment) => <i key={segment.key} style={{ height: `${(segment.minutes / Math.max(1, recordedMinutes(day))) * 100}%`, background: segment.color }} />)}
              </div>
              <span className="payroll-day-tick">
                <b>{weekdayShort(day.date)}</b>
                <small>{day.date.slice(-2)}</small>
              </span>
            </div>;
          })}
        </div>
        {readout ? <div className={`admin-chart-readout${readout.edge ? ` edge-${readout.edge}` : ""}`} style={readout.edge === "end" ? { right: 0, maxWidth: readout.maxWidth } : { left: `${readout.left}%`, maxWidth: readout.maxWidth }} aria-hidden="true">
          <strong>{readout.title}</strong>
          {readout.rows.map((row) => <span key={row.label}>
            {row.swatch ? <i style={{ background: row.swatch }} /> : null}
            <span className="admin-chart-readout-label">{row.label}</span>
            <b>{row.value}</b>
          </span>)}
          <small>{readout.detail}</small>
        </div> : null}
      </div>
    </div>
    <p className="sr-only" aria-live="polite">{announcement}</p>
    <ul className="sr-only">
      {days.map((day) => <li key={day.date}>{describe(day)}</li>)}
    </ul>
  </figure>;
}

export type PayrollReportSection = { id: string; label: string; count?: number };

/** Dashboard-shell tabs, scoped to a long report: a sliding active pill that
 * follows the section in view, with plain anchor links underneath. */
export function PayrollReportTabs({ items }: { items: PayrollReportSection[] }) {
  const [active, setActive] = useState(items[0]?.id ?? "");
  const key = items.map((item) => item.id).join("|");

  useEffect(() => {
    const sections = items.map((item) => document.getElementById(item.id)).filter((section): section is HTMLElement => Boolean(section));
    if (!sections.length) return;
    // The installed desktop shell scrolls `.window-chrome-content`; the browser
    // preview scrolls the document. Use the real container when it is active.
    const shell = document.querySelector<HTMLElement>(".window-chrome-content");
    const scroller = shell && shell.scrollHeight > shell.clientHeight ? shell : null;
    const target: HTMLElement | Window = scroller ?? window;
    let frame = 0;
    const update = () => {
      frame = 0;
      const viewportTop = scroller ? scroller.getBoundingClientRect().top : 0;
      const line = 150;
      let next = sections[0].id;
      for (const section of sections) {
        const top = section.getBoundingClientRect().top - viewportTop;
        if (top <= line) next = section.id;
      }
      // A short final section may never reach the reading line. At the end of
      // the report its tab must still win over the section above it.
      const atEnd = scroller
        ? scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4
        : window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      setActive(atEnd ? sections[sections.length - 1].id : next);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    target.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      target.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
    // The key is the stable identity of the section list; the items array is rebuilt each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return <nav className="payroll-report-tabs" aria-label="Payroll report sections">
    {items.map((item) => <a
      key={item.id}
      href={`#${item.id}`}
      aria-current={active === item.id ? "location" : undefined}
      onClick={() => setActive(item.id)}
    >
      {item.label}
      {typeof item.count === "number" ? <small>{item.count}</small> : null}
    </a>)}
  </nav>;
}
