/**
 * Where everything on the administrator's desk is at a given moment. Each scene
 * is a function of time and the window's size, so it can be hurried, skipped or
 * resized midway and still be right.
 */
export interface Box { x: number; y: number; w: number; h: number }
export interface Desk { w: number; h: number; narrow: boolean; folder: Box; unit: number; otto: number }

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const mix = (a: Box, b: Box, t: number): Box => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) });
const span = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
export const smooth = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const out = (t: number) => 1 - (1 - t) ** 3;
const drop = (t: number) => t * t;
const over = (t: number, c = 1.5) => 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
/** A knock that dies away, starting at `at`. */
const knock = (t: number, at: number, size: number) => (t < at ? 0 : size * Math.exp(-(t - at) / 110) * Math.cos((t - at) / 46));

/** The folder's print, in its own units. */
export const PRINT = { w: 308, h: 237 };
/** Where Otto looks out from behind it, eyes clear of the paper. */
export const PEEK = { x: 64, y: 100 };
/** The front of the folder. Whatever is dropped in goes behind this. */
export const FLAP = [[44, 77], [113, 77], [126, 89], [246, 89], [247, 99], [283, 99], [291, 108], [290, 118], [259, 207], [52, 209]] as const;

/** How wide a page lying on the desk is, and how much is left above it when it lies at the foot. */
export const pageWidth = (w: number) => Math.round(clamp(w * 0.46, 420, 620));
export const above = (h: number) => Math.round(clamp(h * 0.3, 130, 280));

export function desk(w: number, h: number, page = false): Desk {
  const narrow = w < 780;
  if (page) {
    // The folder has what the page leaves it.
    const room = narrow ? { w, h: above(h) } : { w: w - pageWidth(w), h }, width = narrow ? Math.min(w * 0.46, room.h * 1.06) : Math.min(room.w * 0.86, h * 0.74, 640), high = (width * PRINT.h) / PRINT.w;
    return { w, h, narrow, folder: { x: (room.w - width) / 2, y: narrow ? room.h - high - 8 : h * 0.54 - high / 2, w: width, h: high }, unit: width / PRINT.w, otto: width * 0.33 };
  }
  const width = narrow ? Math.min(w * 0.48, h * 0.62) : Math.min(w * 0.47, h * 0.84, 680), high = (width * PRINT.h) / PRINT.w;
  // A narrow window has room for the folder beside the foot of the words, not under them.
  const x = narrow ? w - width - 12 : w * 0.705 - width / 2, y = narrow ? h - high - Math.max(40, h * 0.07) : Math.min(h * 0.62 - high / 2, h - high - 24);
  return { w, h, narrow, folder: { x, y, w: width, h: high }, unit: width / PRINT.w, otto: width * 0.33 };
}

/** A box the print is fitted into, the way the page's own picture is. */
export function fitted(box: Box): Box {
  const k = Math.min(box.w / PRINT.w, box.h / PRINT.h), w = PRINT.w * k, h = PRINT.h * k;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/** When things happen, for the sounds and the words. */
export const BEATS = { grey: 260, fold: 1240, crease: 1600, land: 1830, filed: 2070, choose: 2250, sheet: 2560, seal: 2860, end: 3300 };

export function filing(t: number, d: Desk) {
  const { folder: f, unit: u, w, h } = d, lifted = smooth(span(t, 380, 1050)), side = smooth(span(t, 860, 1290)), foot = smooth(span(t, 1190, 1630)), move = smooth(span(t, 620, 1640));
  const small = Math.min((f.w * 0.5) / (w / 2), (f.w * 0.32) / (h / 2)), scale = lerp(1, small, 0.4 * lifted + 0.6 * smooth(span(t, 860, 1640)));
  const pieceH = (h / 2) * small, above = f.y + 34 * u - pieceH / 2, dip = knock(t, BEATS.land, 9 * u), into = drop(span(t, 1870, BEATS.filed));
  // Folded in quarters, what is left is the page's top left one.
  const centre = { x: lerp(w / 2, f.x + 150 * u, move), y: lerp(lerp(h / 2, above, move), f.y + 156 * u, into) + (into ? 0 : dip) };
  const page = { x: centre.x + (side * scale * w) / 4, y: centre.y + (foot * scale * h) / 4, scale, turn: lerp(0, -3, lifted) * (1 - into) + 4 * into, side, foot, grey: span(t, 0, BEATS.grey), lifted, gone: t > 2420 };

  const enter = over(span(t, 680, 1220)), hit = knock(t, BEATS.filed, 0.085) + knock(t, BEATS.seal, 0.035);
  const folder = { y: lerp(h - f.y + 40, 0, enter), squash: 1 - hit };

  // Otto rides the page down, goes under, and comes up behind the folder.
  const size = d.otto, tall = (size * 173) / 160, top = centre.y - pieceH / 2;
  const fall = drop(span(t, 1500, BEATS.land)), under = smooth(span(t, 2230, 2420)), peek = over(span(t, BEATS.seal, 3230), 1.9), behind = t >= 2420;
  const ride = t < BEATS.filed ? lerp(-20, top + 5 * u, fall) : lerp(top + 5 * u, f.y + 203 * u + tall * 0.02, under);
  const otto = { behind, x: behind ? f.x + PEEK.x * u : f.x + 152 * u, feet: behind ? lerp(f.y + 200 * u + tall * 0.1, f.y + PEEK.y * u, peek) : ride, size, shown: t > 1480 };

  const sheet = 150 * (1 - over(span(t, BEATS.sheet - 200, BEATS.sheet + 140))), stamp = span(t, BEATS.seal - 170, BEATS.seal);
  return { page, folder, otto, sheet: t < BEATS.sheet - 200 ? 150 : sheet, seal: { size: lerp(2.3, 1, out(stamp)), ink: clamp(stamp * 2.5) } };
}

/** A new desk is laid down, and an empty folder on it. */
export const ARRIVING = { floor: 460, choose: 760, end: 1300 };
export function arriving(t: number, d: Desk) {
  const top = lerp(d.h, 0, out(span(t, 0, ARRIVING.floor))), enter = over(span(t, 300, 820)), peek = over(span(t, 900, ARRIVING.end - 80), 1.9);
  return { floor: { x: 0, y: top, w: d.w, h: d.h - top }, folder: { ...d.folder, y: lerp(d.h + 40, d.folder.y, enter) }, squash: 1 - knock(t, 720, 0.07), under: 1 - peek };
}
/** Between two pages: the folder goes to its new place, and its paper comes up by what was done. */
export const TURNING = { end: 720 };
export const paper = (done: number) => (done <= 0 ? 150 : 96 * (1 - clamp(done)));
export function turning(t: number, d: Desk, from: Box, was: number, now: number) {
  const up = over(span(t, 260, 620), now > was ? 1.5 : 0);
  return { folder: mix(from, d.folder, smooth(span(t, 0, 460))), squash: 1 - (now > was ? knock(t, 560, 0.05) : 0), sheet: Math.max(0, paper(lerp(was, now, up))), seal: now >= 1 ? out(span(t, 540, 660)) : 0 };
}

/** The desk draws in until it is the card at the top of Overview. */
export const OPENING = { set: 640, end: 860 };
export function opening(t: number, d: Desk, card: Box, print: Box, team: Box) {
  const e = smooth(span(t, 40, OPENING.set)), slide = out(span(t, 230, OPENING.set + 20));
  return { floor: mix({ x: 0, y: 0, w: d.w, h: d.h }, card, e), round: lerp(0, 18, e), folder: mix(d.folder, print, e), team: { ...team, x: lerp(d.w + 30, team.x, slide) }, warm: e, veil: 1 - span(t, OPENING.set, OPENING.end), under: smooth(span(t, 0, 200)) };
}

/** Or the page is laid on the desk, small, and the folder goes into it. */
export const LAYING = { end: 760 };
export function placed(d: Desk) {
  if (d.narrow) { const k = Math.min(0.62, (d.w - 32) / d.w, (d.h * 0.33) / d.h); return { x: (d.w - d.w * k) / 2, y: 20, k }; }
  const left = clamp(d.w * 0.37, 340, 520), k = Math.min(0.68, (d.w - left - 44) / d.w, (d.h - 96) / d.h);
  return { x: left + (d.w - left - d.w * k) / 2, y: (d.h - d.h * k) / 2, k };
}
export function laying(t: number, d: Desk, print: Box) {
  const at = placed(d), e = over(span(t, 60, 640), 0.7), spot = { x: at.x + print.x * at.k, y: at.y + print.y * at.k, w: print.w * at.k, h: print.h * at.k };
  return { page: { x: at.x, y: lerp(d.h + 30, at.y, e), k: at.k }, folder: mix(d.folder, { ...spot, y: spot.y }, smooth(span(t, 140, 680))), veil: 1 - span(t, 680, LAYING.end), under: smooth(span(t, 0, 200)) };
}
/** From the desk to the whole window. */
export const GROWING = { end: 620 };
export function growing(t: number, d: Desk) {
  const at = placed(d), e = smooth(span(t, 0, GROWING.end));
  return { x: lerp(at.x, 0, e), y: lerp(at.y, 0, e), k: lerp(at.k, 1, e) };
}
