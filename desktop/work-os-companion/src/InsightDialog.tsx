import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useModalScrollLock } from "./modalScrollLock";

/** Press Insights modal surface: a fixed header above one inset scroll region.
 * Focus stays inside while open, Escape/backdrop/close dismiss, and focus
 * returns to the trigger that opened it. */
export function InsightDialog({
  open,
  onClose,
  title,
  eyebrow,
  size = "medium",
  children,
  resetKey,
  layerClass = "press-insights",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  size?: "medium" | "wide";
  children: ReactNode;
  resetKey?: string | number;
  /** The page scope that styles this portal, for pages other than Insights. */
  layerClass?: string;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useModalScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const frame = window.requestAnimationFrame(() => {
      if (!dialog.contains(document.activeElement)) dialog.focus();
    });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
      )).filter((node) => {
        // A closed disclosure hides everything but its own summary row.
        const closed = node.closest("details:not([open])");
        return !node.hidden && node.getAttribute("aria-hidden") !== "true" && (!closed || (node.tagName === "SUMMARY" && node.parentElement === closed));
      });
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKey, true);
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const scroll = scrollRef.current;
    if (scroll) scroll.scrollTop = 0;
    const dialog = dialogRef.current;
    if (dialog && !dialog.contains(document.activeElement)) dialog.focus();
  }, [open, resetKey]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className={`${layerClass} ip-modal-layer`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current();
      }}
    >
      <div
        ref={dialogRef}
        className={`ip-modal ip-modal-${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="ip-modal-head">
          <div className="ip-modal-title">
            {eyebrow ? <p className="ip-modal-eyebrow">{eyebrow}</p> : null}
            <h2 id={titleId}>{title}</h2>
          </div>
          <button
            type="button"
            className="ip-icon-button ip-modal-close"
            aria-label="Close"
            title="Close"
            onClick={() => onCloseRef.current()}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div
          ref={scrollRef}
          className="ip-modal-scroll"
          role="region"
          aria-label={`${title} content`}
          tabIndex={0}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
