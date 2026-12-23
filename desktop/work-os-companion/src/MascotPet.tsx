import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { MASCOT } from "./mascot";
import { deriveMascotVisualState, type MascotAgentActivity, type MascotWorkdayState } from "./mascotState";
import { useMascotRuntimeSnapshot } from "./mascotRuntimeStore";
import { cx } from "./chat/cx";
import { useAttentionSequence } from "./attentionSequence";
import { createMascotAttireController } from "./mascotAttire";
import { useWinterSeason } from "./winter/season";
import { mascotGaze } from "./mascotGaze";
import type { MascotAttireTransition, MascotMode, MascotMoment } from "./mascotTypes";
import "./mascot-runtime.css";

export interface MascotPetProps {
  agent?: MascotAgentActivity;
  workday?: MascotWorkdayState;
  className?: string;
  artClassName?: string;
  style?: CSSProperties;
  /** Labs opt out of the application runtime so each sample is independent. */
  isolated?: boolean;
  reducedMotion?: boolean;
  replayKey?: number;
  /** Otto is reading aloud: the mouth moves, everything else stays put. */
  speaking?: boolean;
  mode?: MascotMode;
  /** Only the still-mounted collapsed orb (and explicit lab replay) opts in. */
  animateAttire?: boolean;
  /** Quiet life at rest: breathing, a glance, and a gaze that follows the
   * pointer across this window. Only the floating companion opts in. */
  ambient?: boolean;
  moment?: MascotMoment | null;
}

const motionQuery = "(prefers-reduced-motion: reduce)";
const osReducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(motionQuery).matches;
const serverReducedMotion = () => false;
const subscribeMotion = (onChange: () => void) => {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => undefined;
  const query = window.matchMedia(motionQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const documentHidden = () => document.hidden;
const subscribeHidden = (onChange: () => void) => {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
};

function applyGaze(node: HTMLElement, point: { x: number; y: number } | null) {
  const gaze = point ? mascotGaze(point, node.getBoundingClientRect()) : { x: 0, y: 0, lean: 0 };
  node.style.setProperty("--mascot-look-x", `${gaze.x}px`);
  node.style.setProperty("--mascot-look-y", `${gaze.y}px`);
  node.style.setProperty("--mascot-lean", `${gaze.lean}deg`);
}

/** All live full-size surfaces consume one resolved presentation per window.
 * The isolated path also keeps server rendering and fixture tests deterministic. */
export function MascotPet({ agent = "idle", workday = "active", className, artClassName, style,
  isolated = false, reducedMotion = false, replayKey = 0, speaking = false,
  mode = "employee", animateAttire = false, ambient = false, moment = null }: MascotPetProps) {
  const snapshot = useMascotRuntimeSnapshot();
  const winter = useWinterSeason();
  const runtime = isolated ? null : snapshot;
  const visual = runtime ?? deriveMascotVisualState({ agent, workday });
  const osReduced = useSyncExternalStore(subscribeMotion, osReducedMotion, serverReducedMotion);
  const reduced = reducedMotion || runtime?.reducedMotion === true || osReduced;
  const replay = runtime?.replay ?? replayKey;
  const [initialMode] = useState(mode);
  const controller = useRef<ReturnType<typeof createMascotAttireController> | null>(null);
  const [attire, setAttire] = useState<{ mode: MascotMode; transition: MascotAttireTransition; replay: number } | null>(null);
  const onAttireChange = useEffectEvent((transition: MascotAttireTransition) => setAttire({ mode, transition, replay }));
  useLayoutEffect(() => {
    const current = createMascotAttireController(initialMode, (transition) => onAttireChange(transition));
    controller.current = current;
    return () => { current.dispose(); controller.current = null; };
  }, [initialMode]);
  useLayoutEffect(() => { controller.current?.update(mode, animateAttire, reduced); }, [mode, animateAttire, reduced]);
  // A pose replay can remount the SVG; it must never replay an accessory flourish.
  const attireTransition = animateAttire && !reduced && attire?.mode === mode && attire.replay === replay ? attire.transition : null;
  const attention = useAttentionSequence(visual.pose === "alert", reduced, replayKey);
  const Pet = MASCOT.Pet;
  const figure = useRef<HTMLSpanElement>(null);
  const alive = ambient && !reduced;
  const hidden = useSyncExternalStore(subscribeHidden, documentHidden, serverReducedMotion);
  useEffect(() => {
    if (!alive) return;
    const node = figure.current;
    if (!node) return;
    let frame = 0;
    const follow = (event: PointerEvent) => {
      const point = { x: event.clientX, y: event.clientY };
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => applyGaze(node, point));
    };
    const rest = () => { cancelAnimationFrame(frame); applyGaze(node, null); };
    window.addEventListener("pointermove", follow, { passive: true });
    document.documentElement.addEventListener("pointerleave", rest);
    return () => {
      window.removeEventListener("pointermove", follow);
      document.documentElement.removeEventListener("pointerleave", rest);
      rest();
    };
  }, [alive]);
  const updateGaze = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (!reduced && !ambient) applyGaze(event.currentTarget, { x: event.clientX, y: event.clientY });
  };
  const resetGaze = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (!ambient) applyGaze(event.currentTarget, null);
  };
  return <span ref={figure} className={cx("mascot-pet", className)} data-motion="renderer"
    data-activity={visual.activity} data-workday={visual.workday}
    data-source={runtime?.source ?? "isolated"} data-reduced-motion={reduced ? "true" : "false"}
    data-ambient={alive ? "true" : undefined} data-hidden={alive && hidden ? "true" : undefined}
    data-attention-playing={attention.playing ? "true" : undefined}
    data-attention-cycle={attention.playing ? attention.cycle : undefined}
    data-attention={visual.attention ? "true" : "false"} data-transient={visual.transient ? "true" : "false"}
    aria-hidden="true" onPointerMove={updateGaze} onPointerLeave={resetGaze}>
    <Pet key={replay} pose={visual.pose} tone={visual.tone} crop="full" speaking={speaking} moment={moment} mode={mode} attireTransition={attireTransition} winter={winter}
      className={cx("mascot-pet-art", artClassName)} style={style}
      ariaLabel={`${MASCOT.name}, ${MASCOT.role}, ${visual.label}`} />
  </span>;
}

/** Visible status, not a replacement for the platform's operational notices. */
export function MascotStatus({ fallback }: { fallback: string }) {
  const state = useMascotRuntimeSnapshot();
  return <span className="mascot-live-label">{state ? `${state.source === "scenario" ? "Preview: " : ""}${state.label}` : fallback}</span>;
}
