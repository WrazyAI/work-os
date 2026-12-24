import type { MascotMoment, MascotPose } from "./mascotTypes";

/** Long enough for the wave to finish and the arm to settle. */
export const EDGE_MOMENT_MS = 2_800;
/** Movement has stopped for this long: he is back on his feet. */
export const LIFT_LAND_MS = 400;
/** A drag that started but never moved the window. */
const LIFT_ARM_MS = 1_500;

export interface ShiftObservation {
  /** Organization and person. Empty until the workday belongs to someone. */
  scope: string;
  /** Loaded and connected; anything else is a new baseline, never an edge. */
  ready: boolean;
  open: boolean;
}

/** A shift that opens or closes while he is watching. Restored state, a
 * reconnect, and a change of person only set the baseline. */
export function shiftEdge(previous: ShiftObservation | null, next: ShiftObservation): "greet" | "farewell" | null {
  if (!previous?.ready || !next.ready || !next.scope || previous.scope !== next.scope || previous.open === next.open) return null;
  return next.open ? "greet" : "farewell";
}

const BUSY_POSES: ReadonlySet<MascotPose> = new Set(["think", "celebrate", "recover"]);

/** One gesture at a time, above the resolved pose and never instead of it. A
 * moment that loses to real activity is dropped rather than queued. A shift
 * wave leads a waiting ask for its one beat: opening or closing a shift usually
 * raises that ask, and its bubble and badge stay on screen meanwhile. */
export function resolveMascotMoment(input: { lifted: boolean; pose: MascotPose; edge: "greet" | "farewell" | null; recap: boolean }): MascotMoment | null {
  if (input.lifted) return "lift";
  if (BUSY_POSES.has(input.pose)) return null;
  if (input.edge) return input.edge;
  return input.recap && (input.pose === "idle" || input.pose === "focus") ? "recap" : null;
}

/** The native drag swallows pointer-up, so a lift is a drag of him
 * followed by window movement, and ends when that movement stops. Landing
 * disarms it: the edge snap and other programmatic moves never pick him up. */
export function createLiftController(onChange: (lifted: boolean) => void) {
  let armed = false;
  let lifted = false;
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const release = () => {
    clearTimeout(timer);
    armed = false;
    if (!lifted) return;
    lifted = false;
    if (!disposed) onChange(false);
  };
  const releaseAfter = (delay: number) => { clearTimeout(timer); timer = setTimeout(release, delay); };
  return {
    arm() {
      if (disposed) return;
      armed = true;
      releaseAfter(LIFT_ARM_MS);
    },
    moved() {
      if (disposed || !armed) return false;
      if (!lifted) { lifted = true; onChange(true); }
      releaseAfter(LIFT_LAND_MS);
      return true;
    },
    dispose() { disposed = true; release(); },
  };
}
