import { useRef } from "react";
import type { KeyboardEvent } from "react";

export type PayrollReportSection = { id: string; label: string; count?: number };

/** The sections of one audit. Each tab is its own view, so only one panel is
 * mounted at a time; roving keyboard focus stays on the tab row. */
export function PayrollReportTabs({ items, active, onChange }: {
  items: PayrollReportSection[]; active: string; onChange: (id: string) => void;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeIndex = Math.max(0, items.findIndex((item) => item.id === active));
  const select = (index: number) => {
    const item = items[index];
    if (!item) return;
    onChange(item.id);
    refs.current[index]?.focus();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") { event.preventDefault(); select((activeIndex + 1) % items.length); }
    else if (event.key === "ArrowLeft") { event.preventDefault(); select((activeIndex - 1 + items.length) % items.length); }
    else if (event.key === "Home") { event.preventDefault(); select(0); }
    else if (event.key === "End") { event.preventDefault(); select(items.length - 1); }
  };

  return <div id="payroll-report-tabs" className="pr-tabs" role="tablist" aria-label="Payroll report views" onKeyDown={onKeyDown}>
    {items.map((item, index) => <button
      key={item.id}
      ref={(node) => { refs.current[index] = node; }}
      type="button"
      role="tab"
      id={`${item.id}-tab`}
      aria-controls={item.id}
      aria-selected={active === item.id}
      tabIndex={active === item.id ? 0 : -1}
      onClick={() => onChange(item.id)}
    >
      {item.label}
      {typeof item.count === "number" ? <small>{item.count}</small> : null}
    </button>)}
  </div>;
}
