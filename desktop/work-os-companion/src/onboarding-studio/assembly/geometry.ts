/** Where things sit on the board, and how the board is seen. Orthographic, so a
 *  part can turn to face the reader and still land exactly in its cut-out. */
export interface Rect { x: number; y: number; w: number; h: number }
export type PartId = "you" | "work" | "week" | "privacy";
export const PART_IDS: PartId[] = ["you", "work", "week", "privacy"];

/** My Day's real layout at a given window width (measured from the page). */
export function layout(width: number, height: number) {
  const wide = width >= 1200;
  const top = wide ? 103 : 95, mainX = wide ? 124 : 108, rightW = wide ? 316 : 250, edge = wide ? 56 : 40;
  const rightX = width - edge - rightW, mainW = rightX - (wide ? 33 : 23) - mainX;
  return {
    top, mainX, mainW, rightX, rightW, width, height,
    focus: { x: rightX, y: top + 296, w: rightW, h: wide ? 190 : 177 } as Rect,
    parts: {
      you: { x: rightX + rightW - 340, y: 47 - 95, w: 340, h: 190 },
      work: { x: mainX, y: top, w: mainW, h: 199 },
      week: { x: rightX, y: top, w: rightW, h: 278 },
      privacy: { x: mainX, y: top + 224, w: mainW, h: 262 },
    } as Record<PartId, Rect>,
  };
}
export type Layout = ReturnType<typeof layout>;
/** The name tag ends up as the small avatar in the corner of the page. */
export const YOU_DOCK = { scale: 0.32 };

export interface View { cx: number; cy: number; k: number; tilt: number; spin: number }
const rad = (degrees: number) => (degrees * Math.PI) / 180;
type V3 = [number, number, number];

/** Board point (relative to its middle) to stage pixels. */
export function project(view: View, [x, y, z]: V3): [number, number] {
  const a = rad(-view.spin), b = rad(view.tilt);
  const x1 = x * Math.cos(a) - y * Math.sin(a), y1 = x * Math.sin(a) + y * Math.cos(a);
  return [view.cx + view.k * x1, view.cy + view.k * (y1 * Math.cos(b) - z * Math.sin(b))];
}
/** Stage pixels plus depth back to a board point. */
export function unproject(view: View, sx: number, sy: number, depth: number): V3 {
  const a = rad(view.spin), b = rad(-view.tilt);
  const x = (sx - view.cx) / view.k, y = (sy - view.cy) / view.k, z = depth / view.k;
  const y1 = y * Math.cos(b) - z * Math.sin(b), z1 = y * Math.sin(b) + z * Math.cos(b);
  return [x * Math.cos(a) - y1 * Math.sin(a), x * Math.sin(a) + y1 * Math.cos(a), z1];
}
