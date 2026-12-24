/** The juice in Otto's shift tube: where its edge sits, and how it swings when
 * he is carried. Time only fills it; movement only tilts it. */

/** The tube's drawing box. It stretches to the pill, so only ratios matter. */
export const TUBE = { width: 124, height: 20 };
/** The edge never swings further than this, so the level stays readable. */
const MAX_TILT = 15;
/** The juice leans a little even at rest, so it reads as liquid and not a bar. */
const REST_LEAN = 2;
/** Moves further apart than this belong to separate swings. */
const SWING_GAP_MS = 250;

/** The juice up to `progress` (0–100), its edge leaning by `tilt`. */
export function juicePath(progress: number, tilt: number): string {
  const level = Math.min(100, Math.max(0, progress)) / 100;
  if (level === 0) return "";
  if (level === 1) return `M0 0H${TUBE.width}V${TUBE.height}H0Z`;
  const edge = level * TUBE.width;
  const lean = REST_LEAN + Math.min(MAX_TILT, Math.max(-MAX_TILT, tilt));
  const at = (x: number) => Math.round(Math.max(0, x) * 10) / 10;
  return `M0 0H${at(edge + lean)}C${at(edge + lean * 0.2 + 4)} 6 ${at(edge - lean * 0.2 - 4)} 14 ${at(edge - lean)} ${TUBE.height}H0Z`;
}

export interface JuiceSlosh {
  /** Where the window is now, in CSS pixels, while someone is carrying him. */
  carry(position: { x: number; y: number }): void;
  subscribe(listener: (tilt: number) => void): () => void;
}

const prefersStill = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

/** A damped spring pushed by the hand. It draws frames only while the juice is
 * moving, so a tube nobody touches costs nothing. */
export function createJuiceSlosh(): JuiceSlosh {
  const listeners = new Set<(tilt: number) => void>();
  let tilt = 0;
  let speed = 0;
  let frame = 0;
  let previousFrame = 0;
  let last: { x: number; y: number; at: number } | null = null;
  const emit = () => listeners.forEach((listener) => listener(tilt));
  const settle = () => { cancelAnimationFrame(frame); frame = 0; tilt = 0; speed = 0; };
  const step = (now: number) => {
    // Turned on mid-swing, reduced motion stops it at once.
    if (prefersStill()) { settle(); emit(); return; }
    // A hidden or stalled window must not come back with one enormous step.
    const seconds = Math.min(0.032, Math.max(0, now - previousFrame) / 1000);
    previousFrame = now;
    speed += (-190 * tilt - 5.5 * speed) * seconds;
    tilt += speed * seconds;
    if (Math.abs(tilt) > MAX_TILT) { tilt = Math.sign(tilt) * MAX_TILT; speed = 0; }
    if (Math.abs(tilt) < 0.1 && Math.abs(speed) < 1.5) settle();
    else frame = requestAnimationFrame(step);
    emit();
  };
  return {
    carry({ x, y }) {
      const now = performance.now();
      const from = last && now - last.at < SWING_GAP_MS ? last : null;
      last = { x, y, at: now };
      if (!from || !listeners.size || prefersStill()) return;
      // Juice lags the hand sideways; lifting or lowering only stirs it.
      speed += -(x - from.x) * 9 + (y - from.y) * 3;
      if (frame || !speed) return;
      previousFrame = now;
      frame = requestAnimationFrame(step);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); if (!listeners.size) settle(); };
    },
  };
}
