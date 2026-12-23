import { describe, expect, it } from "vitest";
import { BEATS, FLAP, OPENING, desk, filing, fitted, growing, laying, opening, placed, GROWING, LAYING } from "./score";

const WINDOWS = [[1280, 816], [1680, 966], [1000, 700], [760, 1100], [420, 780]] as const;
const card = { x: 118, y: 158, w: 710, h: 354 }, print = { x: 505, y: 250, w: 296, h: 228 }, team = { x: 846, y: 158, w: 380, h: 354 };

describe.each(WINDOWS)("the desk at %i by %i", (w, h) => {
  const d = desk(w, h);

  it("starts on the old page exactly as it was", () => {
    expect(filing(0, d).page).toMatchObject({ x: w / 2, y: h / 2, scale: 1, side: 0, foot: 0, lifted: 0 });
    expect(filing(0, d).otto.shown).toBe(false);
  });

  it("hides the filed page behind the front of the folder, inside the window", () => {
    const { page } = filing(BEATS.filed, d), u = d.unit;
    const box = { left: page.x - (page.scale * w) / 2, right: page.x, top: page.y - (page.scale * h) / 2, bottom: page.y };
    expect(box.top).toBeGreaterThanOrEqual(d.folder.y + 89 * u);
    expect(box.bottom).toBeLessThanOrEqual(d.folder.y + 209 * u);
    expect(box.left).toBeGreaterThan(d.folder.x + FLAP[0][0] * u);
    expect(box.right).toBeLessThan(d.folder.x + 262 * u);
    expect(d.folder.x).toBeGreaterThanOrEqual(0);
    expect(d.folder.y).toBeGreaterThan(0);
    expect(d.folder.y + d.folder.h).toBeLessThanOrEqual(h);
  });

  it("comes to rest", () => {
    const end = filing(BEATS.end, d);
    expect(end.sheet).toBeCloseTo(0); expect(end.seal).toEqual({ size: 1, ink: 1 });
    expect(end.folder.y).toBeCloseTo(0); expect(end.folder.squash).toBeCloseTo(1, 2);
    expect(end.otto.behind).toBe(true); expect(end.page.gone).toBe(true);
  });

  it("ends exactly on the page's own card and picture", () => {
    const end = opening(OPENING.end, d, card, print, team);
    expect([end.floor, end.folder, end.team, end.veil]).toEqual([card, print, team, 0]);
    expect(growing(GROWING.end, d)).toEqual({ x: 0, y: 0, k: 1 });
    const { x, y, k } = placed(d), laid = laying(LAYING.end, d, print);
    expect(laid.page.x).toBeCloseTo(x); expect(laid.page.y).toBeCloseTo(y); expect(laid.page.k).toBe(k); expect(laid.folder.w).toBeCloseTo(print.w * k);
    expect(x).toBeGreaterThanOrEqual(0); expect(x + w * k).toBeLessThanOrEqual(w);
  });
});

it("fits the picture in its space the way the page does", () => {
  expect(fitted({ x: 0, y: 0, w: 616, h: 237 })).toEqual({ x: 154, y: 0, w: 308, h: 237 });
});
