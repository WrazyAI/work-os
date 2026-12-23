import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { PaperTrail, type TrailDeck } from "./PaperTrail";
import type { BootSurface } from "./bootSurface";
import { revealSplashWindow } from "./bootReveal";
import { scheduleStartupFrame } from "./bootTrace";

/** Exact stage copy for the loading phases; the apostrophe is U+2019
 * exactly as the boot screen has always used. */
export const BOOT_STAGE_COPY = {
  vault_loading: "Opening this device’s saved session",
  data_loading: "Reading your schedule and workday",
  admin_loading: "Opening your team’s workspace",
} as const;

type Stage = keyof typeof BOOT_STAGE_COPY;

/** A frame this soon after the last one was not held up by drawing the content. */
const PROMPT_FRAME_MS = 34;
/** The longest the lift waits for prompt frames, on a machine that has none. */
const LIFT_WAIT_LIMIT_MS = 400;

// Remember the last loading line through the lift. The first ready render
// mounts content immediately, even when the cards have barely appeared. The
// lift starts once that content is drawn and frames arrive on time again: drawing
// the dashboard while moving a full-window sheet is what made the exit stutter.
export function BootOverlay({
  surface,
  hold = false,
  children,
}: {
  /** `admin_loading`: administration is chosen and its code is still arriving. */
  surface: Exclude<BootSurface, "vault_failed"> | "admin_loading";
  /** The page is ready and mounted, but what plays over it is still arriving.
   *  The caller bounds this (welcome/useWelcome.ts). */
  hold?: boolean;
  children?: ReactNode;
}) {
  const loading = surface === "vault_loading" || surface === "data_loading" || surface === "admin_loading";
  const current = loading ? surface : null;
  const [stage, setStage] = useState<Stage | null>(current);
  // A launch into administration keeps the launch cards it opened with; a
  // switch from the employee workspace deals administration's own.
  const [deck, setDeck] = useState<TrailDeck>(current === "admin_loading" ? "admin" : "launch");
  if (current && current !== stage) {
    if (!stage || current !== "admin_loading") setDeck(current === "admin_loading" ? "admin" : "launch");
    setStage(current);
  }
  const ready = !loading && stage !== null;
  const [painted, setPainted] = useState(false);
  if (loading && painted) setPainted(false);
  const exiting = ready && painted && !hold;

  useLayoutEffect(revealSplashWindow, []);

  useEffect(() => {
    if (!loading) return scheduleStartupFrame("content_frame");
  }, [loading]);

  useEffect(() => {
    if (!ready) return;
    let previous: number | null = null;
    let prompt = 0;
    const watch = (now: number) => {
      prompt = previous !== null && now - previous <= PROMPT_FRAME_MS ? prompt + 1 : 0;
      previous = now;
      if (prompt === 2) setPainted(true);
      else frame = window.requestAnimationFrame(watch);
    };
    let frame = window.requestAnimationFrame(watch);
    // Also covers a hidden webview, which may not run frames at all.
    const fallback = window.setTimeout(() => setPainted(true), LIFT_WAIT_LIMIT_MS);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(fallback);
    };
  }, [ready]);

  useEffect(() => {
    if (!exiting) return;
    // Cleanup only, in case the webview suppresses animationend.
    const fallback = window.setTimeout(() => setStage(null), 650);
    return () => window.clearTimeout(fallback);
  }, [exiting]);

  useEffect(() => {
    if (!loading && !stage) return scheduleStartupFrame("overlay_exit");
  }, [loading, stage]);

  return (
    <>
      {!loading && children}
      {stage && (
        <PaperTrail
          stage={BOOT_STAGE_COPY[stage]}
          deck={deck}
          ready={ready}
          exiting={exiting}
          onFinish={() => setStage(null)}
        />
      )}
    </>
  );
}
