import { useLayoutEffect, useRef } from "react";
import { juicePath, TUBE, type JuiceSlosh } from "./juiceSlosh";

/** Shift time under Otto's feet: a tube that fills with juice across the
 * scheduled day. Without a schedule there is no level to show, only the time.
 * Decorative here; his button's name already says it in words. */
export function ShiftTube({ label, progress, slosh }: {
  label: string;
  /** 0–100, or null when the day has no fixed end. */
  progress: number | null;
  slosh?: JuiceSlosh;
}) {
  const front = useRef<SVGPathElement>(null);
  const back = useRef<SVGPathElement>(null);
  // Frames write the two paths directly; the companion does not re-render.
  useLayoutEffect(() => {
    if (progress === null) return;
    const draw = (tilt: number) => {
      front.current?.setAttribute("d", juicePath(progress, tilt));
      back.current?.setAttribute("d", juicePath(progress, 3 - tilt * 0.6));
    };
    draw(0);
    return slosh?.subscribe(draw);
  }, [progress, slosh]);
  return <span className="avatar-day-time" data-progress={progress ?? undefined} aria-hidden="true">
    {progress !== null && <svg className="avatar-day-time-juice" viewBox={`0 0 ${TUBE.width} ${TUBE.height}`} preserveAspectRatio="none" focusable="false">
      <path ref={back} className="avatar-day-time-juice-back" />
      <path ref={front} className="avatar-day-time-juice-front" />
    </svg>}
    <span className="avatar-day-time-label">{label}</span>
  </span>;
}
