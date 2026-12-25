import { expect, it } from "vitest";
import { PART_IDS, hole, layout } from "./geometry";

it("gives every part paper that covers it, at any window and text size", () => {
  for (const width of [900, 934, 1005, 1280, 1920]) for (const height of [640, 760, 860, 1080]) for (const onShift of [true, false]) for (const medium of [true, false]) {
    const rects = layout(width, height, onShift, medium), at = [width, height, onShift, medium].join();
    for (const id of PART_IDS) expect([at, id, rects.sheets[id].w > 0 && rects.sheets[id].h > 0]).toEqual([at, id, true]);
    const paper = rects.sheets.privacy, part = hole(rects, "privacy");
    expect([at, paper.y <= part.y && paper.y + paper.h >= part.y + part.h]).toEqual([at, true]);
  }
});
