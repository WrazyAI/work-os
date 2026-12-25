import { useCallback, useEffect, useRef, useState } from "react";
import type { BootSurface } from "../bootSurface";

/** This computer has opened a workspace, so signing in again isn't a beginning. */
const KNOWN = "work-os.known.v1";
const known = () => { try { return localStorage.getItem(KNOWN) !== null; } catch { return false; } };

/**
 * Whether first run is up. It starts wherever someone has to sign in or set up,
 * or where Administration is new to them (`desk`),
 * and stays through the loading in between until it ends by itself. Nothing else
 * can do either job, so nothing here gives up on it: FirstRun.tsx recovers by
 * itself. `take` is the debugger's: each one starts it over, and leaves no trace
 * of this computer having been set up.
 */
export function useFirstRunGate({ surface, available, desk = false, take = 0 }: { surface: BootSurface; available: boolean; desk?: boolean; take?: number }) {
  const [on, setOn] = useState(false);
  const wanted = surface === "connect" || surface === "onboarding" || desk, allowed = available && surface !== "vault_failed";
  // Decided while rendering, so an empty page isn't drawn first.
  const [shown, setShown] = useState(take), again = take !== shown;
  if (again) setShown(take);
  const up = allowed && ((on && !again) || wanted);
  if (up !== on) setOn(up);

  useEffect(() => { if (!take && (surface === "workspace" || surface === "admin")) { try { localStorage.setItem(KNOWN, "1"); } catch { /* it only changes a sentence */ } } }, [surface, take]);
  const [before, setBefore] = useState(known), wasUp = useRef(up);
  useEffect(() => { if (up && !wasUp.current) setBefore(known()); wasUp.current = up; }, [up]);

  return { up, known: before, end: useCallback(() => setOn(false), []) };
}
