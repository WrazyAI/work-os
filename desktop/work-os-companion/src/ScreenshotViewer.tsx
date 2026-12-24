import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { ScreenshotImage, type PreviewResolver } from "./ScreenshotImage";
import { useModalScrollLock } from "./modalScrollLock";

/** One captured screen as every screenshot surface shows it. */
export interface ScreenshotFrame {
  key: string;
  /** Null once the image is gone: its details stay readable. */
  summaryId: string | null;
  time: string;
  app: string | null;
  summary: string | null;
}

/** The server's middle size is 720px wide; anything larger needs the original. */
const PREVIEW_WIDTH = 720;

function keepFocusInside(event: ReactKeyboardEvent<HTMLDivElement>) {
  if (event.key !== "Tab") return;
  const buttons = event.currentTarget.querySelectorAll<HTMLElement>("button, [tabindex='0']");
  const first = buttons[0];
  const last = buttons[buttons.length - 1];
  if (!first || !last) return;
  if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}

/** The one screenshot preview: a sheet with the picture, when it was taken, the
 * app and what it shows. Styled by screenshots.css, which both windows load. */
export function ScreenshotViewer({ frames, index, onIndex, onClose, resolveSrc, portalTarget }: {
  frames: ScreenshotFrame[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  resolveSrc?: PreviewResolver;
  /** Inside a native dialog the preview must stay in its top layer instead of
   * being portaled into the inert document behind it. */
  portalTarget?: HTMLElement;
}) {
  const titleId = useId();
  const [ratio, setRatio] = useState(16 / 9);
  const [size] = useState<"preview" | "full">(() => (window.innerWidth > PREVIEW_WIDTH ? "full" : "preview"));
  const frame = frames[index];
  const notesRef = useRef<HTMLElement | null>(null);
  const [notesScroll, setNotesScroll] = useState(false);
  useModalScrollLock(true);

  const step = useCallback((by: number) => {
    const next = index + by;
    if (next >= 0 && next < frames.length) onIndex(next);
  }, [frames.length, index, onIndex]);

  useEffect(() => {
    const close = (event: Event) => {
      event.preventDefault();
      // Escape closes the preview only, never the window or panel behind it.
      event.stopPropagation();
      onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      // A native dialog owns Escape through its cancel event. Closing from
      // keydown too would remove this guard before the dialog's default runs.
      if (event.key === "Escape") { if (!portalTarget) close(event); return; }
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      step(event.key === "ArrowLeft" ? -1 : 1);
    };
    document.addEventListener("keydown", onKey);
    portalTarget?.addEventListener("cancel", close);
    return () => {
      document.removeEventListener("keydown", onKey);
      portalTarget?.removeEventListener("cancel", close);
    };
  }, [onClose, portalTarget, step]);

  // A description too long for the sheet needs a stop, or the keyboard can't scroll it.
  useEffect(() => {
    const notes = notesRef.current;
    if (!notes) return;
    const check = () => setNotesScroll(notes.scrollHeight > notes.clientHeight + 1);
    notes.scrollTop = 0;
    check();
    // The sheet narrows or widens to fit each picture, which rewraps the text.
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(check);
    observer.observe(notes);
    return () => observer.disconnect();
  }, [frame?.key]);

  if (!frame) return null;
  const measure = (width: number, height: number) => { if (width > 0 && height > 0) setRatio(width / height); };
  return createPortal(
    <div
      className="shot-viewer"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onKeyDown={keepFocusInside}
      onPointerDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <figure className="shot-viewer-sheet" style={{ "--shot-ratio": ratio } as CSSProperties}>
        <header className="shot-viewer-head">
          <div className="shot-viewer-title" id={titleId} aria-live="polite">
            <span className="sr-only">Screenshot </span>
            <time>{frame.time}</time>
            {frame.app ? <span className="shot-viewer-app">{frame.app}</span> : null}
          </div>
          {frames.length > 1 ? <div className="shot-viewer-steps">
            <span className="shot-viewer-count">{index + 1} of {frames.length}</span>
            {/* aria-disabled, not disabled: the button keeps focus at either end. */}
            <button type="button" aria-label="Previous screenshot" aria-disabled={index === 0} onClick={() => step(-1)}><ChevronLeft size={18} aria-hidden="true" /></button>
            <button type="button" aria-label="Next screenshot" aria-disabled={index === frames.length - 1} onClick={() => step(1)}><ChevronRight size={18} aria-hidden="true" /></button>
          </div> : null}
          <button type="button" className="shot-viewer-close" aria-label="Close screenshot" autoFocus onClick={onClose}><X size={18} aria-hidden="true" /></button>
        </header>
        <div className="shot-viewer-stage">
          {frame.summaryId ? <>
            {/* The strip already has the small copy, so it holds the place while the sharp one arrives. */}
            <ScreenshotImage key={`${frame.key}-thumb`} summaryId={frame.summaryId} size="thumb" srcOverride={resolveSrc?.(frame.summaryId, "thumb")} alt="" className="shot-viewer-placeholder" unavailableLabel="" onMeasure={measure} />
            <ScreenshotImage
              key={frame.key}
              summaryId={frame.summaryId}
              size={size}
              srcOverride={resolveSrc?.(frame.summaryId, size)}
              alt={`Screenshot captured at ${frame.time}${frame.app ? ` in ${frame.app}` : ""}`}
              className="shot-viewer-image"
              unavailableLabel="This screenshot couldn’t be loaded."
              onMeasure={measure}
            />
          </> : <p className="shot-viewer-gone">This screenshot has expired. Its description is kept.</p>}
        </div>
        <figcaption className="shot-viewer-notes" ref={notesRef} tabIndex={notesScroll ? 0 : undefined}>{frame.summary || "No description was saved for this screenshot."}</figcaption>
      </figure>
    </div>,
    portalTarget ?? document.body,
  );
}

/** A sideways strip of screenshots: picture and time only. Opening one shows
 * its details in the viewer. */
export function ScreenshotReel({ frames, resolveSrc, label = "Screenshots" }: { frames: ScreenshotFrame[]; resolveSrc?: PreviewResolver; label?: string }) {
  const listRef = useRef<HTMLUListElement | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [more, setMore] = useState({ before: false, after: false });
  const openIndex = openKey === null ? -1 : frames.findIndex((frame) => frame.key === openKey);

  const measure = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const before = list.scrollLeft > 2;
    const after = list.scrollLeft + list.clientWidth < list.scrollWidth - 2;
    setMore((current) => (current.before === before && current.after === after ? current : { before, after }));
  }, []);
  useEffect(() => {
    measure();
    const list = listRef.current;
    if (!list || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, [frames.length, measure]);

  const page = (direction: -1 | 1) => {
    const list = listRef.current;
    if (!list) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    list.scrollBy({ left: direction * list.clientWidth * 0.8, behavior: still ? "auto" : "smooth" });
  };
  // Focus returns to the shot last looked at, which also brings it into view.
  const close = useCallback(() => {
    setOpenKey(null);
    listRef.current?.querySelectorAll<HTMLButtonElement>(".shot-tile")[openIndex]?.focus();
  }, [openIndex]);

  return <div className={`shot-reel-frame${more.before ? " has-before" : ""}${more.after ? " has-after" : ""}`}>
    <ul className="shot-reel" ref={listRef} onScroll={measure} aria-label={label}>
      {frames.map((frame) => <li key={frame.key}>
        <button type="button" className="shot-tile" aria-haspopup="dialog" aria-label={`Open screenshot, ${frame.time}${frame.app ? `, ${frame.app}` : ""}`} onClick={() => setOpenKey(frame.key)}>
          {frame.summaryId
            ? <ScreenshotImage summaryId={frame.summaryId} size="thumb" srcOverride={resolveSrc?.(frame.summaryId, "thumb")} alt="" className="shot-tile-image" />
            : <span className="shot-tile-image is-gone">Expired</span>}
          <time>{frame.time}</time>
        </button>
      </li>)}
    </ul>
    <span className="shot-reel-edge is-before" aria-hidden="true" />
    <span className="shot-reel-edge is-after" aria-hidden="true" />
    {/* For a mouse without sideways scrolling. Tab already walks the shots. */}
    {more.before ? <button type="button" tabIndex={-1} className="shot-reel-page is-before" aria-label="Earlier screenshots" onClick={() => page(-1)}><ChevronLeft size={16} aria-hidden="true" /></button> : null}
    {more.after ? <button type="button" tabIndex={-1} className="shot-reel-page is-after" aria-label="Later screenshots" onClick={() => page(1)}><ChevronRight size={16} aria-hidden="true" /></button> : null}
    {openIndex >= 0 ? <ScreenshotViewer frames={frames} index={openIndex} onIndex={(next) => setOpenKey(frames[next]?.key ?? null)} onClose={close} resolveSrc={resolveSrc} /> : null}
  </div>;
}
