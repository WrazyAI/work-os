import { describe, expect, it } from "vitest";
import { computeMenuPlacement } from "./menuPlacement";

const viewport = { width: 1440, height: 900 };

describe("computeMenuPlacement", () => {
  it("opens below a trigger in the middle of the viewport", () => {
    const result = computeMenuPlacement({
      trigger: { top: 400, bottom: 430, left: 1000, right: 1030 },
      menu: { width: 196, height: 180 },
      viewport,
    });
    expect(result.placement).toBe("down");
    expect(result.top).toBe(436);
  });

  it("flips above when there is no room below", () => {
    const result = computeMenuPlacement({
      trigger: { top: 820, bottom: 850, left: 1000, right: 1030 },
      menu: { width: 196, height: 180 },
      viewport,
    });
    expect(result.placement).toBe("up");
    expect(result.top).toBe(634);
  });

  it("prefers below when both sides are tight and below fits", () => {
    const result = computeMenuPlacement({
      trigger: { top: 440, bottom: 470, left: 1000, right: 1030 },
      menu: { width: 196, height: 420 },
      viewport,
    });
    expect(result.placement).toBe("down");
    expect(result.top).toBe(472);
    expect(result.top + 420).toBeLessThanOrEqual(viewport.height);
  });

  it("uses the roomier side when the menu fits neither side", () => {
    const result = computeMenuPlacement({
      trigger: { top: 500, bottom: 530, left: 1000, right: 1030 },
      menu: { width: 196, height: 600 },
      viewport,
    });
    expect(result.placement).toBe("up");
    expect(result.top).toBe(8);
  });

  it("clamps horizontally to the viewport edge", () => {
    const result = computeMenuPlacement({
      trigger: { top: 100, bottom: 130, left: 20, right: 50 },
      menu: { width: 300, height: 160 },
      viewport,
    });
    expect(result.left).toBeGreaterThanOrEqual(8);
    expect(result.left + 300).toBeLessThanOrEqual(viewport.width - 8);
  });

  it("clamps an oversized menu inside the viewport", () => {
    const result = computeMenuPlacement({
      trigger: { top: 100, bottom: 130, left: 100, right: 130 },
      menu: { width: 240, height: 850 },
      viewport,
    });
    expect(result.top).toBe(42);
    expect(result.top + 850).toBeLessThanOrEqual(viewport.height);
  });

  it("aligns right when the trigger sits at the right edge", () => {
    const result = computeMenuPlacement({
      trigger: { top: 100, bottom: 130, left: 1380, right: 1410 },
      menu: { width: 196, height: 160 },
      viewport,
    });
    expect(result.align).toBe("right");
    expect(result.left).toBe(1410 - 196);
  });

  it("lines up with the trigger's leading edge when asked to", () => {
    const trigger = { top: 180, bottom: 210, left: 1000, right: 1080 };
    const menu = { width: 216, height: 80 };
    expect(computeMenuPlacement({ trigger, menu, viewport, prefer: "left" })).toMatchObject({ align: "left", left: 1000 });
    expect(computeMenuPlacement({ trigger, menu, viewport })).toMatchObject({ align: "right", left: 864 });
    // With no room on that side it falls back instead of leaving the window.
    expect(computeMenuPlacement({ trigger: { ...trigger, left: 1340, right: 1420 }, menu, viewport, prefer: "left" })).toMatchObject({ align: "right", left: 1204 });
  });
});
