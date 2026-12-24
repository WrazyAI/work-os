import { useCallback, useEffect, useRef, useState } from "react";
import type { BootSurface } from "../bootSurface";
import { SCENE_LIMIT_MS } from "./useWelcome";

export const firstRunScene = () => import("./FirstRun");
/** This computer has opened a workspace, so signing in again isn't a beginning. */
const KNOWN = "work-os.known.v1";
const known = () => { try { return localStorage.getItem(KNOWN) !== null; } catch { return false; } };

/**
 * Whether the first-run scene is up. It starts wherever someone has to sign in or
 * set up, and stays through the loading in between until it ends by itself. If it
 * can't be drawn, the plain screens are used for the rest of the launch: setup
 * must never depend on an animation. `take` is the debugger's: each one starts
 * the scene over, and leaves no trace of this computer having been set up.
 */
export function useFirstRunGate({ surface, available, take = 0 }: { surface: BootSurface; available: boolean; take?: number }) {
  const [on, setOn] = useState(false), [ready, setReady] = useState(false), [broken, setBroken] = useState(false);
  const wanted = surface === "connect" || surface === "onboarding", allowed = available && !broken && surface !== "vault_failed";
  // Decided while rendering, so the plain screen isn't drawn first.
  const [shown, setShown] = useState(take), again = take !== shown;
  if (again) setShown(take);
  const up = allowed && ((on && !again) || wanted);
  if (up !== on) setOn(up);

  const loaded = useRef(false);
  useEffect(() => {
    if (!up || loaded.current) return;
    let gone = false;
    const late = window.setTimeout(() => { if (!loaded.current) setBroken(true); }, SCENE_LIMIT_MS);
    void firstRunScene().then(() => { loaded.current = true; if (!gone) setReady(true); }, () => { if (!gone) setBroken(true); });
    return () => { gone = true; window.clearTimeout(late); };
  }, [up]);
  useEffect(() => { if (!take && (surface === "workspace" || surface === "admin")) { try { localStorage.setItem(KNOWN, "1"); } catch { /* it only changes a sentence */ } } }, [surface, take]);
  const [before, setBefore] = useState(known), wasUp = useRef(up);
  useEffect(() => { if (up && !wasUp.current) setBefore(known()); wasUp.current = up; }, [up]);

  return { up, playing: up && ready, holding: up && !ready, known: before, end: useCallback(() => setOn(false), []), fail: useCallback(() => setBroken(true), []) };
}
