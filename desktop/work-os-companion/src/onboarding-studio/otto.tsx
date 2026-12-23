import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { StudioOtto } from "../StudioOtto";
import type { MascotPose } from "../mascotTypes";

/**
 * Otto for the onboarding studies: the approved Studio Otto rig, posed through
 * its own groups. Gestures only rotate parts the rig already owns, and props sit
 * in the same 160 x 180 space, so he stays the same character everywhere.
 */
export type OttoGesture = "still" | "wave" | "hold" | "nod" | "apart";

export function Otto({ pose = "idle", gesture = "still", prop, className = "", style, label = "", watch = true }: {
  pose?: MascotPose; gesture?: OttoGesture; prop?: "loupe" | "lantern" | "knife"; className?: string; style?: CSSProperties; label?: string; watch?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  // He looks at the field being answered, and otherwise follows the pointer.
  useEffect(() => {
    if (!watch || matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduced") return;
    let frame = 0;
    const look = (x: number, y: number) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = ref.current?.getBoundingClientRect();
        if (!box?.width) return;
        const dx = x - (box.left + box.width / 2), dy = y - (box.top + box.height * 0.36);
        const reach = Math.hypot(dx, dy) || 1, pull = Math.min(1, reach / 260);
        ref.current!.style.setProperty("--mascot-look-x", `${((dx / reach) * 7 * pull).toFixed(2)}px`);
        ref.current!.style.setProperty("--mascot-look-y", `${((dy / reach) * 6 * pull).toFixed(2)}px`);
      });
    };
    const onPointer = (event: PointerEvent) => {
      if (document.activeElement?.matches("input, textarea")) return;
      look(event.clientX, event.clientY);
    };
    const onFocus = (event: FocusEvent) => {
      const box = (event.target as Element | null)?.getBoundingClientRect?.();
      if (box) look(box.left + Math.min(box.width / 2, 160), box.top + box.height / 2);
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("focusin", onFocus);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("pointermove", onPointer); window.removeEventListener("focusin", onFocus); };
  }, [watch]);

  return <span ref={ref} className={`otto ${className}`} data-gesture={prop && gesture === "still" ? "hold" : gesture} style={style} role={label ? "img" : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true}>
    <StudioOtto pose={pose} ariaLabel={label || "Otto"} />
    {prop && <svg className="otto-prop" viewBox="0 0 160 180" aria-hidden="true"><g>{PROPS[prop]}</g></svg>}
  </span>;
}

/** Drawn at the resting right hand (115, 145); the group turns with the arm. */
const PROPS: Record<string, ReactNode> = {
  loupe: <g transform="translate(115 145) rotate(-94)">
    <path d="M0 -4V22" stroke="var(--prop, #191b16)" strokeWidth="7" strokeLinecap="round" />
    <circle cx="0" cy="42" r="21" fill="#f3f1e9" fillOpacity=".35" stroke="var(--prop, #191b16)" strokeWidth="6" />
    <path d="M-10 34a13 13 0 0 1 9-6" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" />
  </g>,
  lantern: <g transform="translate(115 145) rotate(64)">
    <path d="M-9 14Q0 -10 9 14" fill="none" stroke="#191b16" strokeWidth="3" />
    <path d="M-12 14H12L15 44H-15Z" fill="#ffd9a8" stroke="#191b16" strokeWidth="3.5" strokeLinejoin="round" />
    <path d="M-16 45H16" stroke="#191b16" strokeWidth="5" strokeLinecap="round" />
    <path className="otto-flame" d="M0 20q8 9 0 18q-8 -9 0 -18Z" fill="#ff643a" />
  </g>,
  knife: <g transform="translate(115 145) rotate(40)">
    <path d="M0 -8V24" stroke="#ff643a" strokeWidth="8" strokeLinecap="round" />
    <path d="M-4 27H4V38L-4 46Z" fill="#dfe3dc" stroke="#191b16" strokeWidth="2" strokeLinejoin="round" />
  </g>,
};
