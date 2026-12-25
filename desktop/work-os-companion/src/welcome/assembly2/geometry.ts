/** Where My Day keeps things, and how the board is seen. Orthographic, so a part
 *  can face the reader and still land exactly in its cut-out. */
export interface Rect { x: number; y: number; w: number; h: number }
export type PartId = "you" | "work" | "week" | "privacy";
export const PART_IDS: PartId[] = ["you", "work", "week", "privacy"];
export type Point = [number, number];

/** The sidebar, folded, in the app's own places. Rows in its footer are measured
 *  up from the bottom of the window. Short windows get the tighter set. */
export const RAIL = { w: 68 };
const ROOMY = { mark: 17.5, tall: 42, rule: 259 as number | null, line: 72, rows: { chat: 61, day: 115, tasks: 161, eod: 207, insights: 270 }, foot: { bell: 168, settings: 122, person: 56 } };
const TIGHT: typeof ROOMY = { mark: 12.5, tall: 40, rule: null, line: 55, rows: { chat: 52, day: 97, tasks: 138, eod: 179, insights: 220 }, foot: { bell: 141, settings: 100, person: 45 } };

/** A value measured from the page at a few window widths. */
const across = (width: number, points: Point[]) => {
  const next = points.findIndex(([at]) => at >= width);
  if (next <= 0) return points[next === 0 ? 0 : points.length - 1]![1];
  const [a, from] = points[next - 1]!, [b, to] = points[next]!;
  return Math.round(from + ((to - from) * (width - a)) / (b - a));
};
/** The Medium text size (accessibility.css), which My Day's type follows. */
const MEDIUM = 1.15;
export const mediumText = () => Number(getComputedStyle(document.documentElement).getPropertyValue("--text-scale")) > 1;
/** Where the focus card starts below the top of its column, and how tall it is.
 *  The steps are where the text above it wraps. */
const FOCUS: Record<"small" | "medium", { on: Point[]; off: Point[]; h: Point[] }> = {
  small: {
    on: [[1000, 229], [1200, 232], [1440, 237], [1600, 238]],
    off: [[919, 337], [920, 319], [1029, 319], [1030, 300], [1169, 302], [1170, 284], [1280, 286], [1440, 289], [1600, 291]],
    h: [[1200, 178], [1280, 174], [1366, 174], [1440, 190], [1600, 193]],
  },
  medium: {
    on: [[1000, 234], [1100, 235], [1200, 238], [1280, 240], [1440, 244], [1600, 246]],
    off: [[934, 407], [935, 364], [989, 364], [990, 343], [1104, 344], [1105, 322], [1195, 325], [1280, 327], [1440, 331], [1600, 332]],
    h: [[1004, 207], [1005, 182], [1204, 182], [1205, 174], [1280, 174], [1366, 191], [1440, 196], [1600, 199]],
  },
};
/** My Day's real layout, which scales with the window and the text size.
 *  Measured from the page between 900 and 1920 wide. The board is always drawn at the size of the
 *  window, so it becomes the page unchanged. */
export function layout(width: number, height: number, onShift: boolean, medium = false) {
  const page = width - RAIL.w, type = clamp(width * 0.032, 32, 50) * (medium ? MEDIUM : 1), line = type * 1.1, head = Math.max(43, line);
  const edge = Math.round(Math.max(Math.min(width * 0.04, height * 0.07, 56), (page - 1260) / 2));
  const top = Math.round(52 + head), mainX = RAIL.w + edge, rightW = Math.round(Math.min(width * 0.25, 316));
  const rightX = width - edge - rightW, mainW = rightX - Math.round(Math.min(width * 0.023, 36)) - mainX;
  const at = FOCUS[medium ? "medium" : "small"];
  const focus = { x: rightX, y: top + across(width, at[onShift ? "on" : "off"]), w: rightW, h: across(width, at.h) };
  // --launcher-inset, and the window sizes that change it, in chat/conversation.css.
  const corner = width < 900 || height < 760 ? 12 : 24;
  // The last sheet starts under the focus card, or in a short window over it: it always covers its own part.
  const foot = Math.min(focus.y + focus.h + 20, height - 74 - corner);
  return {
    width, height, top, mainX, mainW, rightX, rightW, focus, onShift, rail: height <= 785 ? TIGHT : ROOMY,
    title: { x: mainX, y: 26 + (head - line) * 0.4, size: type },
    list: { x: mainX, y: top + 227, w: mainW, h: 125 },
    parts: {
      // The tag is drawn large and docks small, with its circle on the page's avatar.
      you: { x: rightX + rightW - 89 - 170, y: 25 + head / 2 - 52, w: 340, h: 104 },
      work: { x: mainX, y: top, w: mainW, h: 199 },
      week: { x: rightX, y: top, w: rightW, h: focus.y - top - 18 },
      // Recaps arrive in Otto's corner, so that is the cut-out this part fills.
      privacy: { x: width - 328 - corner, y: height - 62 - corner, w: 328, h: 62 },
    } as Record<PartId, Rect>,
    /** The paper each part brings with it. With the sidebar, which comes with the
     *  name tag, they cover the drawing. */
    sheets: {
      you: { x: RAIL.w, y: 0, w: page, h: top - 14 },
      work: { x: RAIL.w, y: top - 14, w: rightX - 11 - RAIL.w, h: height - top + 14 },
      week: { x: rightX - 11, y: top - 14, w: width - rightX + 11, h: foot - top + 14 },
      privacy: { x: rightX - 11, y: foot, w: width - rightX + 11, h: height - foot },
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

export function plan(step: string, w: number, h: number, sheet: number, onShift: boolean, medium = false): Plan {
  const narrow = w < 760, setup = PART_IDS.includes(step as PartId) || step === "review";
  const mat = setup && !narrow ? w - sheet : w, matH = setup && narrow ? Math.round(clamp(h * 0.4, 190, 330)) : h;
  const rects = layout(Math.max(w, 900), clamp(h, 640, 1100), onShift, medium);
  const span = (rects.width + rects.height) * Math.SQRT1_2;
  const flat = (width: number, cx: number, cy: number, tall = h): View => ({ cx, cy, k: Math.min(width / span, tall / (span * 0.588)), tilt: 54, spin: 45 });
  // The finished board leaves room under its near corner for the whole Lift tab.
  const tabbed = (board: View): View => ({ ...board, cy: Math.min(board.cy, h - 78 - board.k * span * 0.294) });
  const view = step === "review" ? (narrow ? flat(mat * 0.96, mat / 2, matH * 0.56, matH * 1.02) : flat(mat * 0.96, mat * 0.49, h * 0.5, h * 0.62))
    : setup ? (narrow ? flat(mat * 0.9, mat / 2, matH * 0.8, matH * 1.1) : flat(mat * 0.93, mat * 0.485, h * 0.725, h * 0.52))
    : step === "ready" || step === "myday" ? tabbed(narrow ? flat(w * 1.12, w * 0.5, h * 0.7, h * 0.5) : flat(w * 0.8, w * 0.56, h * 0.65, h * 0.62))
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
      ready: step === "review" ? (narrow ? { x: mat * 0.87, y: matH * 0.97, size: 62 } : { x: mat * 0.8, y: h * 0.94, size: clamp(h * 0.16, 84, 150) }) : narrow ? { x: w * 0.8, y: h * 0.93, size: 92 } : { x: w * 0.85, y: h * 0.93, size: clamp(h * 0.17, 90, 170) } },
    pile: { you: spot(0.12, 0.9, -24, 0.7), work: spot(0.13, 0.93, 18, 0.62), week: spot(0.9, 0.91, -14, 0.7), privacy: spot(0.86, 0.985, 27, 0.7) },
    upright: { cx: w / 2, cy: h * 0.545, k: Math.min((w * 0.72) / rects.width, (h * 0.7) / rects.height), tilt: 0, spin: 0 },
  };
}
