import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Drawer } from "./ui";
import { Button } from "../ui/Button";

/** Windows too narrow for a page's filters in one line. The styles that go
 * with it use the same width (docket.css, admin.css). */
export const COMPACT_ADMIN = "(max-width: 899px)";

export function useCompactAdmin() {
  const [compact, setCompact] = useState(() => typeof window !== "undefined" && window.matchMedia?.(COMPACT_ADMIN)?.matches === true);
  useEffect(() => {
    const media = window.matchMedia?.(COMPACT_ADMIN);
    if (!media) return;
    const update = () => setCompact(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return compact;
}

const FOCUSABLE = "button:not(:disabled), input:not(:disabled), select:not(:disabled)";
const InSheet = createContext(false);

/** A page's filters. With room they sit in its toolbar as they are; below 900px
 * they wait behind one Filters button that says how many are applied. Search
 * stays on the page, so it is not counted here. */
export function FilterSheet({ compact, count, onClear, children }: {
  compact: boolean;
  count: number;
  onClear: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const inline = useRef<HTMLSpanElement>(null);
  const done = useRef<HTMLSpanElement>(null);
  // Widening the window puts the controls back in the toolbar. The sheet and its
  // button are both gone by then, so focus goes to the first control.
  useEffect(() => {
    if (compact) return;
    const first = inline.current?.nextElementSibling;
    (first?.matches(FOCUSABLE) ? first as HTMLElement : first?.querySelector<HTMLElement>(FOCUSABLE))?.focus();
    setOpen(false);
  }, [compact]);
  if (!compact) return <>{open ? <span ref={inline} hidden /> : null}{children}</>;
  return (
    <>
      <button type="button" className={`dk-picker dk-filter-button${count ? " is-set" : ""}`} aria-haspopup="dialog" aria-expanded={open}
        aria-label={count ? `Filters, ${count} applied` : "Filters"} onClick={() => setOpen(true)}>
        <SlidersHorizontal size={16} aria-hidden /><span>Filters</span>{count ? <b aria-hidden>{count}</b> : null}
      </button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Filters"
        width={400}
        backdropClassName="dk-panel"
        footer={<>
          {count ? <Button kind="quiet" onClick={() => {
            // This button leaves with the last filter; focus stays in the sheet.
            done.current?.querySelector("button")?.focus();
            onClear();
          }}>Clear filters</Button> : null}
          <span ref={done}><Button kind="primary" onClick={() => setOpen(false)}>Done</Button></span>
        </>}
      >
        <InSheet.Provider value><div className="dk-filters">{children}</div></InSheet.Provider>
      </Drawer>
    </>
  );
}

/** One filter. The sheet has room to name it; the toolbar shows it alone. */
export function FilterField({ label, children }: { label: string; children: ReactNode }) {
  const inSheet = useContext(InSheet);
  return inSheet ? <div className="dk-filter-field"><span aria-hidden>{label}</span>{children}</div> : <>{children}</>;
}
