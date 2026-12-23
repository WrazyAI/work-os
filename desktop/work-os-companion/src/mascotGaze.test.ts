import { describe, expect, it } from "vitest";
import { mascotGaze } from "./mascotGaze";

const box = { left: 0, top: 0, width: 100, height: 100 };
describe("mascot gaze", () => {
  it("rests when the pointer is on his face or he has no size", () => {
    expect(mascotGaze({ x: 50, y: 38 }, box)).toEqual({ x: 0, y: 0, lean: 0 });
    expect(mascotGaze({ x: 9, y: 9 }, { ...box, width: 0 })).toEqual({ x: 0, y: 0, lean: 0 });
  });
  it("looks toward the pointer within a small reach", () => {
    expect(mascotGaze({ x: 5_000, y: 38 }, box)).toEqual({ x: 6, y: 0, lean: 3.5 });
    expect(mascotGaze({ x: 50, y: -5_000 }, box)).toEqual({ x: 0, y: -5, lean: 0 });
    const near = mascotGaze({ x: 60, y: 38 }, box);
    expect(near.x).toBeGreaterThan(0);
    expect(near.x).toBeLessThan(6);
  });
});
