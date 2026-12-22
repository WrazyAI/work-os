import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Rows opt in by carrying their label here; the rail reads it only while its
 * text is hidden. */
const HINT = "[data-rail-hint]";

/**
 * The compact rail's labels, drawn outside the rail.
 *
 * The rail scrolls when the window is short, and a scrolling container clips
 * anything positioned past its edge, so a label inside the row cannot be
 * reached exactly when it is needed. One label is rendered in the document body
 * instead, follows its row while the rail scrolls, and hides once the row has
 * scrolled out of view. Pointer hover and keyboard focus share it. The row's
 * accessible name already says the same thing, so assistive technology skips it.
 */
export function useRailTooltip(enabled: boolean) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const shown = enabled ? anchor : null;

  useLayoutEffect(() => {
    if (!shown) return;
    const rail = shown.closest("aside") ?? shown;
    const place = () => {
      const tip = tipRef.current;
      if (!tip) return;
      const row = shown.getBoundingClientRect();
      const bounds = rail.getBoundingClientRect();
      const middle = row.top + row.height / 2;
      const scroller = shown.closest<HTMLElement>("[data-rail-scroll]")?.getBoundingClientRect() ?? bounds;
      tip.style.top = `${middle}px`;
      tip.style.left = `${bounds.right + 7}px`;
      tip.hidden = !shown.isConnected || middle < scroller.top || middle > scroller.bottom;
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [shown]);

  useEffect(() => {
    if (!shown) return;
    // Dismissable without moving the pointer or focus. The key is not consumed:
    // whatever layer is open still gets its own Escape.
    const dismiss = (event: KeyboardEvent) => { if (event.key === "Escape") setAnchor(null); };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [shown]);

  const hide = useCallback(() => setAnchor(null), []);
  const find = (target: EventTarget | null) => target instanceof Element ? target.closest<HTMLElement>(HINT) : null;
  const handlers = {
    onPointerOver: (event: PointerEvent<HTMLElement>) => { if (event.pointerType !== "touch") setAnchor(find(event.target)); },
    onPointerLeave: hide,
    onPointerDown: hide,
    onFocus: (event: FocusEvent<HTMLElement>) => { if (event.target.matches(":focus-visible")) setAnchor(find(event.target)); },
    onBlur: hide,
  };
  const label = shown?.dataset.railHint;
  const tooltip: ReactNode = shown && label && typeof document !== "undefined"
    ? createPortal(<div ref={tipRef} className="rail-tooltip" aria-hidden="true">{label}</div>, document.body)
    : null;
  return { handlers, tooltip };
}
