import { useCallback, useEffect, useRef, useState } from "react";
import type { BootSurface } from "../bootSurface";
import { SCENE_LIMIT_MS } from "./useWelcome";

export const firstRunScene = () => import("./FirstRun");
/** This computer has opened a workspace, so signing in again isn't a beginning. */
const KNOWN = "work-os.known.v1";
/** How long setup may take to arrive before the page says it has not. */
export const SETUP_LIMIT_MS = 15_000;
const known = () => { try { return localStorage.getItem(KNOWN) !== null; } catch { return false; } };

/**
 * Whether the first-run scene is up. It starts wherever someone has to sign in or
 * set up, and stays through the loading in between until it ends by itself. It is
 * the only setup, so a slow computer is waited for much longer there than at
 * sign-in, where the plain sheet can take over. If it can't be drawn, or is later
 * than that, the page says so (SetupUnavailable.tsx). `take` is the debugger's: each one starts
 * the scene over, and leaves no trace of this computer having been set up.
 */
export function useFirstRunGate({ surface, available, take = 0 }: { surface: BootSurface; available: boolean; take?: number }) {
  const [on, setOn] = useState(false), [ready, setReady] = useState(false), [broken, setBroken] = useState(false), [late, setLate] = useState<"" | "sign-in" | "setup">("");
  const wanted = surface === "connect" || surface === "onboarding", signingIn = surface === "connect";
  // Once the sheet is up for signing in it stays; setup still starts if it arrives late.
  const tooLate = signingIn ? late !== "" : late === "setup" && !ready;
  const allowed = available && !broken && !tooLate && surface !== "vault_failed";
  // Decided while rendering, so the plain screen isn't drawn first.
  const [shown, setShown] = useState(take), again = take !== shown;
  if (again) setShown(take);
  const up = allowed && ((on && !again) || wanted);
  if (up !== on) setOn(up);

  const loaded = useRef(false);
  useEffect(() => {
    if (!up || loaded.current) return;
    void firstRunScene().then(() => { loaded.current = true; setReady(true); }, () => setBroken(true));
  }, [up]);
  useEffect(() => {
    if (!up || ready) return;
    const id = window.setTimeout(() => setLate(signingIn ? "sign-in" : "setup"), signingIn ? SCENE_LIMIT_MS : SETUP_LIMIT_MS);
    return () => window.clearTimeout(id);
  }, [up, ready, signingIn]);
  useEffect(() => { if (!take && (surface === "workspace" || surface === "admin")) { try { localStorage.setItem(KNOWN, "1"); } catch { /* it only changes a sentence */ } } }, [surface, take]);
  const [before, setBefore] = useState(known), wasUp = useRef(up);
  useEffect(() => { if (up && !wasUp.current) setBefore(known()); wasUp.current = up; }, [up]);

  return { up, playing: up && ready, holding: up && !ready, known: before, end: useCallback(() => setOn(false), []), fail: useCallback(() => setBroken(true), []) };
}
