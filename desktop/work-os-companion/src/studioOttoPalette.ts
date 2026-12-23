import type { MascotPose } from "./mascotTypes";

export const STUDIO_PALETTES = {
  neutral: { phosphor: "#f2f7f1", accent: "#cbd9d3" },
  working: { phosphor: "#ffd466", accent: "#ffd466" },
  ready: { phosphor: "#9df2b8", accent: "#9df2b8" },
  blocked: { phosphor: "#ff9483", accent: "#ff9483" },
} as const;

export type StudioPalette = keyof typeof STUDIO_PALETTES;

/** Agent activity alone colours his face. A late start is a clock badge, never
 * a red expression: it is a fact about the day, not a failure to scold. */
export function studioOttoPalette(pose: MascotPose): StudioPalette {
  if (pose === "recover") return "blocked";
  if (pose === "celebrate") return "ready";
  if (pose === "think" || pose === "alert") return "working";
  return "neutral";
}
