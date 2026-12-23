import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { dayLabel } from "./reviewModel";

/** The report days in the current view, newest first. Choosing one narrows the
 * reports already on screen, so it never waits for the network. */
export function ReportDays({ days, total, value, current, onChange }: {
  days: Array<{ day: string; count: number }>;
  /** Null until the first answer. */
  total: number | null;
  /** The chosen day, or null for all of them. */
  value: string | null;
  /** The open report's day, marked so the strip and the reader agree. */
  current: string | null;
  onChange: (day: string | null) => void;
}) {
  const strip = useRef<HTMLDivElement | null>(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  const marked = value ?? current;

  useLayoutEffect(() => {
    const node = strip.current;
    if (!node) return;
    const measure = () => setEdges((previous) => {
      const next = { start: node.scrollLeft > 2, end: node.scrollLeft + node.clientWidth < node.scrollWidth - 2 };
      return next.start === previous.start && next.end === previous.end ? previous : next;
    });
    measure();
    node.addEventListener("scroll", measure, { passive: true });
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(node);
    return () => { node.removeEventListener("scroll", measure); observer?.disconnect(); };
  }, [days]);

  // Bring a day into the strip without moving the page itself.
  const bringIn = (chip: HTMLElement | null | undefined) => {
    const node = strip.current;
    if (!node || !chip) return;
    const room = 48;
    const left = chip.offsetLeft - room;
    const right = chip.offsetLeft + chip.offsetWidth + room;
    if (left < node.scrollLeft) node.scrollLeft = Math.max(0, left);
    else if (right > node.scrollLeft + node.clientWidth) node.scrollLeft = right - node.clientWidth;
  };
  useLayoutEffect(() => {
    bringIn(strip.current?.querySelector<HTMLElement>(marked === null ? "button" : `[data-day="${marked}"]`));
  }, [days, marked]);

  const choices = [null, ...days.map((entry) => entry.day)];
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const last = choices.length - 1;
    const target = ({ ArrowLeft: Math.max(0, index - 1), ArrowRight: Math.min(last, index + 1), Home: 0, End: last } as Record<string, number>)[event.key];
    if (target === undefined) return;
    event.preventDefault();
    if (target === index) return;
    onChange(choices[target]!);
    const chip = strip.current?.querySelectorAll<HTMLElement>("button")[target];
    chip?.focus({ preventScroll: true });
    // Choosing All days keeps the open report, so nothing else would scroll to it.
    bringIn(chip);
  };
  const page = (direction: 1 | -1) => {
    const node = strip.current;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node?.scrollBy({ left: direction * node.clientWidth * 0.75, behavior: still ? "auto" : "smooth" });
  };
  return (
    <div className="db-days" data-start={edges.start || undefined} data-end={edges.end || undefined}>
      <div className="db-days-strip" role="group" aria-label="Report day" ref={strip}>
        <button type="button" aria-pressed={value === null} tabIndex={value === null ? 0 : -1} onClick={() => onChange(null)} onKeyDown={(event) => onKeyDown(event, 0)}>All days{total === null ? null : <> <b>{total}</b></>}</button>
        {days.map(({ day, count }, index) => (
          <button key={day} type="button" data-day={day} data-open={current === day || undefined} aria-pressed={value === day} tabIndex={value === day ? 0 : -1} onClick={() => onChange(day)} onKeyDown={(event) => onKeyDown(event, index + 1)}>{dayLabel(day)} <b>{count}</b></button>
        ))}
      </div>
      {/* Pointer shortcuts only: the arrow keys already reach every day. */}
      {edges.start ? <button type="button" className="db-days-more is-start" tabIndex={-1} aria-hidden="true" onClick={() => page(-1)}><ChevronLeft size={17} /></button> : null}
      {edges.end ? <button type="button" className="db-days-more is-end" tabIndex={-1} aria-hidden="true" onClick={() => page(1)}><ChevronRight size={17} /></button> : null}
    </div>
  );
}
