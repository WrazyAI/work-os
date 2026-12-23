/** The deepest a drift ever gets, in CSS pixels. */
export const DRIFT_MAX = 8;
/** Seconds from bare to full. */
export const DRIFT_FILL_SECONDS = 20 * 60;
/** Distance between two height samples. */
export const DRIFT_STEP = 3;
/** A drift is first seen as a light dusting, never as bare panel. */
const FIRST_DUSTING = .16;
const BRUSH_RADIUS = 17;

export interface SnowDrift {
  width: number;
  /** Height at every step along the edge. */
  height: Float32Array;
  /** The uneven outline this drift grows toward. */
  full: Float32Array;
}

/** A stable number from a panel's name, so each panel keeps its own outline. */
export function driftSeed(name: string): number {
  let hash = 2166136261;
  for (let index = 0; index < name.length; index += 1) hash = Math.imul(hash ^ name.charCodeAt(index), 16777619);
  return (hash >>> 0) / 4294967296 * 1000;
}

function outline(width: number, seed: number): Float32Array {
  const full = new Float32Array(Math.max(2, Math.ceil(width / DRIFT_STEP) + 1));
  for (let index = 0; index < full.length; index += 1) {
    const x = index * DRIFT_STEP;
    const swell = Math.sin(x / 61 + seed) * .5 + Math.sin(x / 27 + seed * 1.7) * .3 + Math.sin(x / 143 + seed * .6) * .45;
    const taper = Math.min(1, Math.min(x, width - x) / 26);
    full[index] = DRIFT_MAX * Math.min(1, Math.max(.34, .68 + swell * .36)) * Math.sqrt(Math.max(0, taper));
  }
  return full;
}

export function createDrift(width: number, seed: number): SnowDrift {
  const full = outline(width, seed);
  return { width, full, height: full.map((value) => value * FIRST_DUSTING) };
}

/** Snow that fell for `seconds`. Returns whether anything is left to fill. */
export function growDrift(drift: SnowDrift, seconds: number): boolean {
  const share = Math.max(0, seconds) / DRIFT_FILL_SECONDS;
  let changed = false;
  for (let index = 0; index < drift.height.length; index += 1) {
    if (drift.height[index] >= drift.full[index]) continue;
    drift.height[index] = Math.min(drift.full[index], drift.height[index] + drift.full[index] * share);
    changed = true;
  }
  return changed;
}

/** One flake lands: a tiny bump that can never pass the full outline. */
export function landOnDrift(drift: SnowDrift, x: number, size: number): void {
  const centre = Math.round(x / DRIFT_STEP);
  for (let offset = -2; offset <= 2; offset += 1) {
    const index = centre + offset;
    if (index < 0 || index >= drift.height.length) continue;
    drift.height[index] = Math.max(drift.height[index], Math.min(drift.full[index], drift.height[index] + size * .12 * (3 - Math.abs(offset)) / 3));
  }
}

/** Clears the stretch the pointer moved across and returns the snow removed. */
export function brushDrift(drift: SnowDrift, from: number, to: number): number {
  const left = Math.min(from, to);
  const right = Math.max(from, to);
  let removed = 0;
  const first = Math.max(0, Math.floor((left - BRUSH_RADIUS) / DRIFT_STEP));
  const last = Math.min(drift.height.length - 1, Math.ceil((right + BRUSH_RADIUS) / DRIFT_STEP));
  for (let index = first; index <= last; index += 1) {
    const x = index * DRIFT_STEP;
    const distance = Math.max(0, left - x, x - right) / BRUSH_RADIUS;
    if (distance >= 1) continue;
    const kept = drift.height[index] * distance * distance * (3 - 2 * distance);
    removed += drift.height[index] - kept;
    drift.height[index] = kept;
  }
  return removed;
}

/** The panel changed width: keep each stretch's depth, relative to its outline. */
export function resizeDrift(drift: SnowDrift, width: number, seed: number): SnowDrift {
  if (Math.abs(width - drift.width) < 1) return drift;
  const full = outline(width, seed);
  const height = full.map((value, index) => {
    const source = Math.min(drift.height.length - 1, Math.round(index / (full.length - 1) * (drift.height.length - 1)));
    return drift.full[source] > 0 ? value * drift.height[source] / drift.full[source] : value * FIRST_DUSTING;
  });
  return { width, full, height };
}

/** The stretch of a pointer move that is inside a band of the page, or null when
 * it never enters it. A steep swipe clears only where it crosses the snow. */
export function crossing(from: { x: number; y: number }, to: { x: number; y: number }, top: number, bottom: number): [number, number] | null {
  if (Math.max(from.y, to.y) < top || Math.min(from.y, to.y) > bottom) return null;
  const rise = to.y - from.y;
  if (rise === 0) return [from.x, to.x];
  const at = (y: number) => from.x + (to.x - from.x) * Math.min(1, Math.max(0, (y - from.y) / rise));
  return rise > 0 ? [at(top), at(bottom)] : [at(bottom), at(top)];
}
