import { useEffect, useRef, useState } from "react";
import { createLiftController, EDGE_MOMENT_MS, resolveMascotMoment, shiftEdge, type ShiftObservation } from "./mascotMoments";
import type { MascotMoment, MascotPose } from "./mascotTypes";

/** Whether the employee is carrying Otto. `armLift` marks the start of a drag
 * and `windowMoved` goes on the native move event; both keep a stable identity.
 * `windowMoved` answers whether that move was the employee's. */
export function useMascotLift() {
  const [lifted, setLifted] = useState(false);
  const controller = useRef<ReturnType<typeof createLiftController> | null>(null);
  useEffect(() => {
    const lift = createLiftController(setLifted);
    controller.current = lift;
    return () => { lift.dispose(); controller.current = null; };
  }, []);
  const [actions] = useState(() => ({
    armLift: () => controller.current?.arm(),
    windowMoved: () => controller.current?.moved() ?? false,
  }));
  return { lifted, ...actions };
}

/** Presentation only: reads facts the companion already has, sends nothing. */
export function useMascotMoment({ shift, lifted, pose, recap }: {
  shift: ShiftObservation; lifted: boolean; pose: MascotPose; recap: boolean;
}): MascotMoment | null {
  const [edge, setEdge] = useState<"greet" | "farewell" | null>(null);
  const previous = useRef<ShiftObservation | null>(null);
  const { scope, ready, open } = shift;
  useEffect(() => {
    const next = { scope, ready, open };
    const found = shiftEdge(previous.current, next);
    previous.current = next;
    setEdge(found);
    if (!found) return;
    const timer = window.setTimeout(() => setEdge(null), EDGE_MOMENT_MS);
    return () => window.clearTimeout(timer);
  }, [scope, ready, open]);
  return resolveMascotMoment({ lifted, pose, edge, recap });
}
