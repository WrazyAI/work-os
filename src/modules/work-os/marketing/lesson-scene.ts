import type { MomentId } from "./lessons";

/** One landscape, five times of day. Shared by the live covers and the script
 * that prints the film posters, so the two always match. */
export const SCENE = { width: 1440, height: 900 } as const;

/** Where the film still sits on the plate. */
export const STILL = { x: 180, y: 150, width: 1080, height: 675, radius: 24 } as const;

export interface ScenePalette {
  readonly sky: string;
  readonly far: string;
  readonly near: string;
  readonly line: string;
  readonly light: string;
  readonly moon: boolean;
}

export const SCENE_PALETTES: Readonly<Record<MomentId, ScenePalette>> = {
  setup: { sky: "#d8ecb0", far: "#a9c56f", near: "#23281a", line: "#5d6f37", light: "#ff643a", moon: false },
  morning: { sky: "#ffe0a3", far: "#e0a45f", near: "#2a2419", line: "#8a6638", light: "#ff6337", moon: false },
  midday: { sky: "#b8ceff", far: "#8aa5ea", near: "#1b2440", line: "#5670b8", light: "#fff6ce", moon: false },
  evening: { sky: "#393886", far: "#5653a6", near: "#17163a", line: "#8d88d8", light: "#fff6d6", moon: true },
  whole: { sky: "#ff8c67", far: "#c9553a", near: "#2b1712", line: "#8a3823", light: "#fff3cf", moon: false },
};

export const SCENE_PATHS = {
  far: "M0 560 150 446 268 524 420 398 566 540 742 452 906 556 1064 416 1216 528 1330 458 1440 520V900H0Z",
  near: "M0 676Q330 588 700 646T1440 606V900H0Z",
  contours: Array.from({ length: 11 }, (_, index) => `M0 ${698 + index * 20}Q330 ${610 + index * 20} 700 ${668 + index * 20}T1440 ${628 + index * 20}`),
} as const;

/** The sun crosses the plate behind the still, so it shows at the edges. */
export function lightAt(progress: number): { x: number; y: number } {
  const at = Math.max(0, Math.min(1, progress));
  return { x: Math.round(90 + at * 1260), y: Math.round(500 - Math.sin(Math.PI * at) * 370) };
}
