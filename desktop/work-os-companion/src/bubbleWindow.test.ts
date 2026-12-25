import { describe, expect, it } from "vitest";
import {
  BUBBLE_WINDOW_WIDTH,
  FIGURE,
  FIGURE_HEADROOM,
  figurePosition,
  keepOnScreen,
  placeBubble,
  screenBounds,
  snapToEdge,
  type BubblePlacement,
  type Point,
  type ScreenBounds,
} from "./bubbleWindow";

const laptop: ScreenBounds = { x: 0, y: 0, width: 1440, height: 900 };
/** Left of and above the primary monitor. */
const second: ScreenBounds = { x: -1920, y: -200, width: 1920, height: 1080 };

/** Where the figure box ends up on screen, given the placed window. */
const figureOnScreen = (placed: BubblePlacement): Point => ({
  x: placed.position.x + placed.figureX,
  y: placed.side === "above" ? placed.position.y + placed.size.height - FIGURE.height : placed.position.y,
});
const inside = (placed: BubblePlacement, screen: ScreenBounds) => {
  expect(placed.position.x).toBeGreaterThanOrEqual(screen.x);
  expect(placed.position.y).toBeGreaterThanOrEqual(screen.y);
  expect(placed.position.x + placed.size.width).toBeLessThanOrEqual(screen.x + screen.width);
  expect(placed.position.y + placed.size.height).toBeLessThanOrEqual(screen.y + screen.height);
};

describe("the window while Otto speaks", () => {
  it("never moves Otto, wherever he stands and however long the message is", () => {
    for (const screen of [laptop, second]) {
      for (const at of [{ x: 0, y: 0 }, { x: 600, y: 4 }, { x: 600, y: 400 }, { x: screen.width - 200, y: screen.height - 276 }, { x: 0, y: screen.height - 276 }]) {
        const figure = { x: screen.x + at.x, y: screen.y + at.y };
        for (const height of [40, 130, 320, 2_000]) {
          const placed = placeBubble(height, figure, screen);
          expect(figureOnScreen(placed)).toEqual(figure);
          inside(placed, screen);
        }
      }
    }
  });

  it("opens above him, and below only when the top of the screen is in the way", () => {
    expect(placeBubble(200, { x: 600, y: 500 }, laptop).side).toBe("above");
    expect(placeBubble(200, { x: 600, y: 10 }, laptop).side).toBe("below");
  });

  it("limits a message taller than the screen instead of clipping it", () => {
    const placed = placeBubble(2_000, { x: 600, y: 500 }, laptop);
    expect(placed.position.y).toBe(0);
    expect(placed.maxHeight).toBe(500 + FIGURE_HEADROOM.regular - 6);
    // Measured again at that limit, the window settles instead of oscillating.
    expect(placeBubble(placed.maxHeight, { x: 600, y: 500 }, laptop)).toEqual(placed);
  });

  it("keeps the figure's own width on a monitor too narrow for a bubble", () => {
    const placed = placeBubble(200, { x: 10, y: 300 }, { x: 0, y: 0, width: 320, height: 700 });
    expect(placed.size.width).toBe(FIGURE.width);
    expect(placeBubble(200, { x: 600, y: 300 }, laptop).size.width).toBe(BUBBLE_WINDOW_WIDTH);
  });
});

describe("where Otto was left", () => {
  it("reads a scaled monitor in the same units as the window", () => {
    expect(screenBounds({ size: { width: 2880, height: 1620 }, position: { x: -2880, y: -300 }, scaleFactor: 1.5 }))
      .toEqual({ x: -1920, y: -200, width: 1920, height: 1080 });
  });

  it("keeps and snaps him on the monitor he is on, not the primary one", () => {
    expect(keepOnScreen({ x: -700, y: 300 }, FIGURE, second)).toEqual({ x: -700, y: 300 });
    expect(keepOnScreen({ x: -90, y: 300 }, FIGURE, second)).toEqual({ x: -200, y: 300 });
    expect(snapToEdge({ x: -1905, y: 300 }, second)).toEqual({ x: -1920, y: 300 });
    expect(snapToEdge({ x: -215, y: 300 }, second)).toEqual({ x: -200, y: 300 });
    expect(snapToEdge({ x: -900, y: 300 }, second)).toEqual({ x: -900, y: 300 });
  });

  it("carries him along when an open bubble is dragged, and ignores its own moves", () => {
    const anchor = { resting: { x: 600, y: 500 }, applied: { x: 540, y: 380 } };
    expect(figurePosition(anchor, { x: 541, y: 380 })).toEqual({ resting: { x: 600, y: 500 }, dragged: false });
    expect(figurePosition(anchor, { x: 640, y: 330 })).toEqual({ resting: { x: 700, y: 450 }, dragged: true });
    expect(figurePosition(null, { x: 12, y: 34 })).toEqual({ resting: { x: 12, y: 34 }, dragged: false });
  });
});
