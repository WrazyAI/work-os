/** Where My Day keeps things, and how the board is seen. Orthographic, so a part
 *  can face the reader and still land exactly in its cut-out. */
export interface Rect { x: number; y: number; w: number; h: number }
export type PartId = "you" | "work" | "week" | "privacy";
export const PART_IDS: PartId[] = ["you", "work", "week", "privacy"];
export type Point = [number, number];

/** My Day's real layout, measured from the page at 1000 and 1440 wide. The board
 *  is always drawn at the size of the window, so it becomes the page unchanged. */
export function layout(width: number, height: number, onShift: boolean) {
  const wide = width >= 1200;
  const top = wide ? 103 : 95, mainX = wide ? 124 : 108, rightW = wide ? 316 : 250, edge = wide ? 56 : 40;
  const rightX = width - edge - rightW, mainW = rightX - (wide ? 33 : 23) - mainX;
  const focus = { x: rightX, y: top + (onShift ? (wide ? 201 : 193) : wide ? 289 : 300), w: rightW, h: wide ? 190 : 178 };
  return {
    width, height, top, mainX, mainW, rightX, rightW, focus,
    list: { x: mainX, y: top + 227, w: mainW, h: 125 },
    parts: {
      // The tag is drawn large and docks small, with its circle on the page's avatar.
      you: { x: rightX + rightW - 89 - 170, y: (wide ? 50 : 47) - 52, w: 340, h: 104 },
      work: { x: mainX, y: top, w: mainW, h: 199 },
      week: { x: rightX, y: top, w: rightW, h: focus.y - top - 18 },
      // Recaps arrive in Otto's corner, so that is the cut-out this part fills.
      privacy: { x: width - 340 - (wide ? 12 : 0), y: height - (wide ? 88 : 76), w: 328, h: 64 },
    } as Record<PartId, Rect>,
    /** The paper each part brings with it. Together they cover the drawing. */
    sheets: {
      you: { x: 0, y: 0, w: width, h: top - 14 },
      work: { x: 0, y: top - 14, w: rightX - 11, h: height - top + 14 },
      week: { x: rightX - 11, y: top - 14, w: width - rightX + 11, h: focus.y + focus.h + 20 - top + 14 },
      privacy: { x: rightX - 11, y: focus.y + focus.h + 20, w: width - rightX + 11, h: height - focus.y - focus.h - 20 },
    } as Record<PartId, Rect>,
  };
}
export type Layout = ReturnType<typeof layout>;
export const DOCK = { you: 178 / 340, work: 1, week: 1, privacy: 1 } as Record<PartId, number>;

export const hole = (rects: Layout, id: PartId): Rect => {
  const r = rects.parts[id], s = DOCK[id];
  return { x: r.x + (r.w * (1 - s)) / 2, y: r.y + (r.h * (1 - s)) / 2, w: r.w * s, h: r.h * s };
};
/** Middle of a rectangle, measured from the middle of the board. */
export const middle = (rects: Layout, r: Rect): Point => [r.x + r.w / 2 - rects.width / 2, r.y + r.h / 2 - rects.height / 2];

export interface View { cx: number; cy: number; k: number; tilt: number; spin: number }
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Board point, from its middle, to stage pixels. */
export function project(view: View, x: number, y: number, z = 0): Point {
  const a = rad(-view.spin), b = rad(view.tilt);
  const x1 = x * Math.cos(a) - y * Math.sin(a), y1 = x * Math.sin(a) + y * Math.cos(a);
  return [view.cx + view.k * x1, view.cy + view.k * (y1 * Math.cos(b) - z * Math.sin(b))];
}
/** Stage pixels at a depth toward the reader, back to a board point. */
export function unproject(view: View, sx: number, sy: number, depth: number): [number, number, number] {
  const a = rad(view.spin), b = rad(-view.tilt);
  const x = (sx - view.cx) / view.k, y = (sy - view.cy) / view.k, z = depth / view.k;
  const y1 = y * Math.cos(b) - z * Math.sin(b), z1 = y * Math.sin(b) + z * Math.cos(b);
  return [x * Math.cos(a) - y1 * Math.sin(a), x * Math.sin(a) + y1 * Math.cos(a), z1];
}
/** The spot on the table under a stage pixel. */
export function ground(view: View, sx: number, sy: number): Point {
  const a = rad(view.spin), x = (sx - view.cx) / view.k, y = (sy - view.cy) / view.k / Math.cos(rad(view.tilt));
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
}
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

/** Every position the director needs for one step at one window size. */
export interface Plan { w: number; h: number; mat: number; matH: number; narrow: boolean; rects: Layout; view: View; otto: Record<PartId | "connect" | "ready", { x: number; y: number; size: number }>; face: Record<PartId, number>; pile: Record<PartId, { x: number; y: number; r: number; s: number }>; upright: View }

export function plan(step: string, w: number, h: number, sheet: number, onShift: boolean): Plan {
  const narrow = w < 760, setup = PART_IDS.includes(step as PartId);
  const mat = setup && !narrow ? w - sheet : w, matH = setup && narrow ? Math.round(clamp(h * 0.4, 190, 330)) : h;
  const rects = layout(Math.max(w, 900), clamp(h, 640, 1100), onShift);
  const span = (rects.width + rects.height) * Math.SQRT1_2;
  const flat = (width: number, cx: number, cy: number, tall = h): View => ({ cx, cy, k: Math.min(width / span, tall / (span * 0.588)), tilt: 54, spin: 45 });
  const view = setup ? (narrow ? flat(mat * 0.9, mat / 2, matH * 0.8, matH * 1.1) : flat(mat * 0.93, mat * 0.485, h * 0.725, h * 0.52))
    : step === "ready" || step === "myday" ? (narrow ? flat(w * 1.12, w * 0.5, h * 0.7, h * 0.5) : flat(w * 0.8, w * 0.56, h * 0.65, h * 0.62))
    : narrow ? flat(w * 1.5, w * 0.6, h * 0.8) : flat(w * 0.98, w * 0.6, h * 0.69, h * 0.78);
  // Otto stands where he does not cover the cut-out he is working on.
  const size = narrow ? clamp(matH * 0.24, 46, 78) : clamp(Math.min(mat * (step === "privacy" ? 0.36 : 0.27), h * 0.175), 74, 170);
  const feet = narrow ? matH * 0.88 : h * 0.6, at = (x: number, y = feet) => ({ x: mat * x, y, size });
  const headroom = feet - size * 0.988 - (narrow ? 18 : Math.max(34, h * 0.055));
  const want = narrow ? { you: 230, work: 340, week: 190, privacy: 250 } : { you: clamp(mat * 0.6, 390, 520), work: clamp(mat * 0.8, 540, 740), week: clamp(mat * 0.5, 330, 390), privacy: 440 };
  const tall = { you: 104, work: 199, week: rects.parts.week.h, privacy: 208 };
  const face = Object.fromEntries(PART_IDS.map((id) => [id, Math.min(Math.min(want[id], mat - (narrow ? 28 : 72)) / rects.parts[id].w, headroom / tall[id])])) as Record<PartId, number>;
  const stand = (id: PartId, x: number) => { const half = (rects.parts[id].w * face[id]) / 2 + (narrow ? 10 : 20), edge = mat - (narrow ? 0 : 16); return clamp(mat * x, Math.min(half, edge / 2), Math.max(edge - half, edge / 2)) / mat; };
  const spot = (sx: number, sy: number, r: number, s: number) => { const [x, y] = ground(view, mat * sx, matH * sy); return { x, y, r, s }; };
  return {
    w, h, mat, matH, narrow, rects, view, face,
    otto: { you: at(stand("you", 0.36)), work: at(stand("work", 0.6)), week: at(stand("week", 0.3)), privacy: at(stand("privacy", 0.42)),
      connect: narrow ? { x: w * 0.66, y: h * 0.74, size: clamp(h * 0.14, 70, 118) } : { x: w * 0.7, y: h * 0.5, size: clamp(Math.min(w * 0.17, h * 0.2), 90, 210) },
      ready: narrow ? { x: w * 0.8, y: h * 0.93, size: 92 } : { x: w * 0.85, y: h * 0.93, size: clamp(h * 0.17, 90, 170) } },
    pile: { you: spot(0.12, 0.9, -24, 0.7), work: spot(0.13, 0.93, 18, 0.62), week: spot(0.9, 0.91, -14, 0.7), privacy: spot(0.86, 0.985, 27, 0.7) },
    upright: { cx: w / 2, cy: h * 0.545, k: Math.min((w * 0.72) / rects.width, (h * 0.7) / rects.height), tilt: 0, spin: 0 },
  };
}
