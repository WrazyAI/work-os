import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { ScreenshotImage, type PreviewResolver } from "./ScreenshotImage";
import { ScreenshotViewer } from "./ScreenshotViewer";
import type { EodScreenshotGallery, EodScreenshotHour, EodScreenshotItem } from "./types";
import { useModalScrollLock } from "./modalScrollLock";
import { formatWorkOsTime } from "./dateFormat";

const altLabel = (item: EodScreenshotItem) => `Screenshot captured at ${formatWorkOsTime(item.capturedAt)}${item.visibleApp ? ` in ${item.visibleApp}` : ""}`;

function keepScreenshotFocus(event: ReactKeyboardEvent<HTMLDivElement>) {
  if (event.key !== "Tab") return;
  const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
  const first = buttons[0];
  const last = buttons[buttons.length - 1];
  if (!first || !last) return;
  if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}

export function EodScreenshotPanel({ context, gallery, limit = 7, resolveSrc, portalTarget }: {
  context: { processed: number; hours: EodScreenshotHour[] } | null;
  gallery: EodScreenshotGallery | null;
  limit?: number;
  resolveSrc?: PreviewResolver;
  /** Inside a native dialog, previews must stay in its top layer instead of
   * being portaled into the inert document behind it. */
  portalTarget?: HTMLElement;
}) {
  const viewable = gallery?.viewable ?? [];
  const recent = viewable.slice(-limit);
  const moreCount = Math.max(0, viewable.length - recent.length);
  const processed = gallery?.processed ?? context?.processed ?? 0;
  const [gridOpen, setGridOpen] = useState(false);
  const [lightbox, setLightbox] = useState<EodScreenshotItem | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  useModalScrollLock(gridOpen);

  const openLightbox = useCallback((item: EodScreenshotItem, trigger?: HTMLElement | null) => {
    restoreFocusRef.current = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setGridOpen(false);
    setLightbox(item);
  }, []);
  const closeLightbox = useCallback(() => {
    setLightbox(null);
    restoreFocusRef.current?.focus?.();
  }, []);

  // The preview handles its own keys; this covers the all-screenshots panel.
  useEffect(() => {
    if (!gridOpen) return;
    const closeGrid = (event: Event) => {
      event.preventDefault();
      setGridOpen(false);
      restoreFocusRef.current?.focus();
    };
    // Inside the native Evidence dialog, cancel owns Escape. Closing from
    // keydown too could remove this guard before the dialog's default runs.
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !portalTarget) closeGrid(event); };
    document.addEventListener("keydown", onKey);
    portalTarget?.addEventListener("cancel", closeGrid);
    return () => {
      document.removeEventListener("keydown", onKey);
      portalTarget?.removeEventListener("cancel", closeGrid);
    };
  }, [gridOpen, portalTarget]);

  const hours = (gallery?.hours?.length ? gallery.hours : context?.hours) ?? [];
  const bySummaryId = new Map(viewable.map((item) => [item.summaryId, item]));
  const lightboxIndex = lightbox ? viewable.findIndex((item) => item.summaryId === lightbox.summaryId) : -1;
  const frames = useMemo(() => viewable.map((item) => ({ key: item.summaryId, summaryId: item.summaryId, time: formatWorkOsTime(item.capturedAt), app: item.visibleApp || null, summary: item.summary || null })), [viewable]);
  const hasCounts = !!gallery && (gallery.excludedSensitive > 0 || gallery.excludedPolicy > 0 || gallery.unavailable > 0);

  return <>
    {hours.length > 0 && <ul className="eod-shot-rows">{hours.map((hour) => {
      const frame = hour.summaryId ? bySummaryId.get(hour.summaryId) : undefined;
      const copy = <span className="eod-shot-row-copy">
        <time>{hour.label}</time>
        <span>{hour.summary || `${hour.frameCount} frame${hour.frameCount === 1 ? "" : "s"} analyzed.`}{hour.frameCount > 1 ? ` · ${hour.frameCount} frames` : ""}</span>
      </span>;
      const thumb = hour.summaryId ? <ScreenshotImage summaryId={hour.summaryId} size="thumb" srcOverride={resolveSrc?.(hour.summaryId, "thumb")} alt={`Activity from ${hour.label}`} className="eod-shot-thumb" /> : null;
      return <li key={hour.hourStart}>
        {frame
          ? <button type="button" className="eod-shot-row" onClick={(event) => openLightbox(frame, event.currentTarget)}>{thumb}{copy}</button>
          : <span className={`eod-shot-hour-row${thumb ? "" : " no-thumb"}`}>{thumb}{copy}</span>}
      </li>;
    })}</ul>}
    {recent.length > 0 && <div className="eod-shot-carousel" role="group" aria-label="Recent screenshots">
      {recent.map((item) => <button key={item.summaryId} type="button" className="eod-shot-tile" onClick={(event) => openLightbox(item, event.currentTarget)}>
        <ScreenshotImage summaryId={item.summaryId} size="thumb" srcOverride={resolveSrc?.(item.summaryId, "thumb")} alt={altLabel(item)} className="eod-shot-tile-image" />
        <time>{formatWorkOsTime(item.capturedAt)}</time>
      </button>)}
      {moreCount > 0 && <button type="button" className="eod-shot-tile eod-shot-more" onClick={(event) => { restoreFocusRef.current = event.currentTarget; setGridOpen(true); }}>
        <strong>+{moreCount}</strong><span>more</span>
      </button>}
    </div>}
    <small className="eod-shot-breakdown">
      {processed} analyzed
      {gallery && gallery.pending > 0 ? ` · ${gallery.pending} still analyzing` : ""}
      {gallery && gallery.excludedSensitive > 0 ? ` · ${gallery.excludedSensitive} flagged as sensitive (images deleted)` : ""}
      {gallery && gallery.excludedPolicy > 0 ? ` · ${gallery.excludedPolicy} excluded by your exclusions` : ""}
      {gallery && gallery.unavailable > 0 ? ` · ${gallery.unavailable} unavailable` : ""}
    </small>
    {gridOpen && createPortal(
      <div className="eod-shot-modal" role="dialog" aria-modal="true" aria-label="All screenshots for this day" onKeyDown={keepScreenshotFocus} onPointerDown={(event) => { if (event.target === event.currentTarget) { setGridOpen(false); restoreFocusRef.current?.focus?.(); } }}>
        <div className="eod-shot-modal-panel">
          <header>
            <strong>{viewable.length} screenshot{viewable.length === 1 ? "" : "s"} this day</strong>
            <button type="button" className="icon" aria-label="Close screenshots" autoFocus onClick={() => { setGridOpen(false); restoreFocusRef.current?.focus?.(); }}><X size={16} /></button>
          </header>
          <div className="eod-shot-grid">
            {viewable.map((item) => <button key={item.summaryId} type="button" className="eod-shot-grid-item" onClick={() => openLightbox(item, restoreFocusRef.current)}>
              <ScreenshotImage summaryId={item.summaryId} size="thumb" srcOverride={resolveSrc?.(item.summaryId, "thumb")} alt={altLabel(item)} className="eod-shot-grid-image" />
              <span><time>{formatWorkOsTime(item.capturedAt)}</time>{item.visibleApp ? <small>{item.visibleApp}</small> : null}</span>
            </button>)}
          </div>
        </div>
      </div>,
      portalTarget ?? document.body,
    )}
    {lightboxIndex >= 0 ? <ScreenshotViewer frames={frames} index={lightboxIndex} onIndex={(next) => setLightbox(viewable[next] ?? lightbox)} onClose={closeLightbox} resolveSrc={resolveSrc} portalTarget={portalTarget} /> : null}
  </>;
}
