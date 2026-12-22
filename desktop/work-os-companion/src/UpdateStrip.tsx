import { useEffect, useLayoutEffect, useRef } from "react";
import { AlertTriangle, ArrowDownToLine } from "lucide-react";
import { UPDATE_TAB_ID } from "./AppMenuBar";
import { FadeArc } from "./LoadingUi";
import type { UpdateNotice } from "./updateNotice";

const STRIP_HEIGHT_VAR = "--update-strip-height";

/** The update notice, in layout flow under the title bar. It takes real space
 * instead of floating, so nothing in the app can sit on top of it. */
export function UpdateStrip({ notice, reopened, onInstall, onDownload, onLater }: {
  notice: UpdateNotice | null;
  /** Rises each time the title-bar tab reopens the strip, which then takes
   * focus. A strip that returns by itself never does. */
  reopened: number;
  onInstall: () => void;
  onDownload: () => void;
  onLater: () => void;
}) {
  const strip = notice?.kind === "strip" ? notice : null;
  const slotRef = useRef<HTMLDivElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const shown = strip !== null;

  // Full-height rails and drawers subtract this, whatever the text size or
  // the number of lines the copy wraps to.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const slot = slotRef.current;
    if (!shown || !slot) return;
    const measure = () => root.style.setProperty(STRIP_HEIGHT_VAR, `${Math.ceil(slot.getBoundingClientRect().height)}px`);
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(slot);
    return () => {
      observer?.disconnect();
      root.style.removeProperty(STRIP_HEIGHT_VAR);
    };
  }, [shown]);

  useEffect(() => {
    if (reopened > 0) sectionRef.current?.focus();
  }, [reopened]);

  const troubled = strip?.state === "failed" || strip?.state === "install_failed";
  const later = () => {
    onLater();
    window.requestAnimationFrame(() => document.getElementById(UPDATE_TAB_ID)?.focus());
  };

  return <div className="update-strip-slot" ref={slotRef}>
    {/* Mounted before there is anything to say, so screen readers announce it. */}
    <span className="update-strip-announcement" role="status">{strip && strip.state !== "downloading" ? strip.title : ""}</span>
    {strip && <section
      ref={sectionRef}
      className={`update-strip${troubled ? " is-troubled" : ""}`}
      data-state={strip.state}
      aria-label="App update"
      tabIndex={-1}
    >
      <span className="update-strip-mark" aria-hidden="true">
        {troubled ? <AlertTriangle size={17} /> : strip.state === "installing" ? <FadeArc size={17} /> : <ArrowDownToLine size={17} />}
      </span>
      <div className="update-strip-copy">
        <strong>{strip.title}</strong>
        <span>{strip.message}</span>
      </div>
      {strip.progress && strip.progress.percent !== null && <div
        className="update-strip-progress"
        role="progressbar"
        aria-label="Download progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={strip.progress.percent}
        aria-valuetext={strip.progress.valueText}
      ><i style={{ width: `${strip.progress.percent}%` }} /></div>}
      {(strip.primary || strip.canSnooze) && <div className="update-strip-actions">
        {strip.canSnooze && <button type="button" className="update-strip-later" onClick={later}>Later</button>}
        {strip.primary && <button type="button" className="update-strip-primary" onClick={strip.primary.action === "install" ? onInstall : onDownload}>{strip.primary.label}</button>}
      </div>}
    </section>}
  </div>;
}
