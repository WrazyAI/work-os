import { useEffect, useState, type ReactNode } from "react";
import { PaperTrail } from "./PaperTrail";
import type { BootSurface } from "./bootSurface";
import { scheduleStartupFrame } from "./bootTrace";

/** Exact stage copy for the two loading phases; the apostrophe is U+2019
 * exactly as the boot screen has always used. */
export const BOOT_STAGE_COPY = {
  vault_loading: "Opening this device’s saved session",
  data_loading: "Reading your schedule and workday",
} as const;

type Stage = keyof typeof BOOT_STAGE_COPY;

// Remember the last loading line through the lift. The first ready render
// mounts content immediately, even when the cards have barely appeared.
export function BootOverlay({
  surface,
  children,
}: {
  surface: Exclude<BootSurface, "vault_failed">;
  children?: ReactNode;
}) {
  const loading = surface === "vault_loading" || surface === "data_loading";
  const current = loading ? surface : null;
  const [stage, setStage] = useState<Stage | null>(current);
  if (current && current !== stage) setStage(current);
  const exiting = !loading && stage !== null;

  useEffect(() => {
    if (!loading) return scheduleStartupFrame("content_frame");
  }, [loading]);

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
          exiting={exiting}
          onFinish={() => setStage(null)}
        />
      )}
    </>
  );
}
