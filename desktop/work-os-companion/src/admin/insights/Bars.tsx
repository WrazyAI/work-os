import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { stepIndex, swatch, useWidth } from "./parts";

export interface BarPart { id: string; tint: number; value: number }
export interface Bar {
  key: string;
  tick: string;
  /** The whole reading: dates, exact value, and what it counts. */
  label: string;
  /** Null when the figure is not available, which is not a zero. */
  total: number | null;
  text: string;
  parts: BarPart[];
  /** Recorded by people the page does not list. */
  unlisted?: number;
  /** The earlier period, printed without people. */
  earlier?: boolean;
}

/** Outlined stacked bars, one button each. Bars that do not fit scroll, and
 * the selected one is always brought into view. */
export function Bars({ bars, selected, onSelect, label, minWidth, paged = false }: {
  bars: readonly Bar[];
  selected: string;
  onSelect: (key: string) => void;
  label: string;
  minWidth: number;
  /** Name the bars in view and step through the rest. */
  paged?: boolean;
}) {
  const [track, width] = useWidth<HTMLDivElement>();
  const [first, setFirst] = useState(0);
  const plot = useRef<HTMLDivElement | null>(null);
  const position = Math.max(0, bars.findIndex((bar) => bar.key === selected));
  const peak = Math.max(1, ...bars.map((bar) => bar.total ?? 0));
  // Whole bars only: a clipped bar reads as a smaller value.
  const fits = Math.max(1, Math.min(bars.length, Math.floor(width / minWidth)));
  const step = width ? width / fits : minWidth;

  useLayoutEffect(() => {
    const node = track.current;
    if (!node || !width) return;
    const from = Math.round(node.scrollLeft / step);
    const offGrid = Math.abs(node.scrollLeft - from * step) > 1;
    if (position < from) node.scrollLeft = position * step;
    else if (position >= from + fits || offGrid) node.scrollLeft = Math.max(0, position - fits + 1) * step;
    setFirst(Math.round(node.scrollLeft / step));
  }, [fits, position, step, track, width]);

  const onKeyDown = (event: KeyboardEvent) => {
    const next = stepIndex(event, position, bars.length);
    if (next === null || next === position) return;
    onSelect(bars[next]!.key);
    plot.current?.querySelectorAll<HTMLElement>("button")[next]?.focus({ preventScroll: true });
  };

  const start = Math.min(first, bars.length - fits);
  const page = (by: number) => { if (track.current) track.current.scrollLeft = Math.max(0, start + by) * step; };
  return <>
  {paged && fits < bars.length ? <div className="sg-paging">
    <button type="button" aria-label="Earlier dates" disabled={start === 0} onClick={() => page(-fits)}><ChevronLeft size={16} aria-hidden /></button>
    <span aria-live="polite">{bars[start]!.tick} – {bars[start + fits - 1]!.tick}</span>
    <button type="button" aria-label="Later dates" disabled={start + fits >= bars.length} onClick={() => page(fits)}><ChevronRight size={16} aria-hidden /></button>
  </div> : null}
  <div className="sg-track" ref={track} onScroll={paged ? (event) => setFirst(Math.round(event.currentTarget.scrollLeft / step)) : undefined}>
    <div className="sg-plot" ref={plot} role="group" aria-label={label} style={{ width: bars.length * step || undefined }} onKeyDown={onKeyDown}>
      {bars.map((bar, index) => {
        const crowded = bar.parts.length > 10;
        return <button
          key={bar.key}
          type="button"
          aria-label={bar.label}
          aria-pressed={index === position}
          tabIndex={index === position ? 0 : -1}
          data-earlier={bar.earlier || undefined}
          onClick={() => onSelect(bar.key)}
        >
          <span className="sg-column">
            <span className="sg-stem" data-kind={bar.total === null ? "missing" : bar.total === 0 ? "zero" : undefined} data-crowded={crowded || undefined}
              style={{ height: bar.total ? `${Math.max(3, bar.total / peak * 100)}%` : undefined }}>
              <b>{bar.text}</b>
              {bar.total ? <span className="sg-stack">
                {bar.earlier ? <i className="sg-part is-earlier" style={{ flexGrow: 1 }} /> : <>
                  {bar.parts.map((part) => <i key={part.id} className="sg-part" data-person={part.id} {...swatch(part.tint)} style={{ flexGrow: part.value }} />)}
                  {bar.unlisted ? <i className="sg-part is-unlisted" style={{ flexGrow: bar.unlisted }} /> : null}
                </>}
              </span> : null}
            </span>
          </span>
          <span className="sg-tick">{bar.tick}</span>
        </button>;
      })}
    </div>
  </div>
  </>;
}
