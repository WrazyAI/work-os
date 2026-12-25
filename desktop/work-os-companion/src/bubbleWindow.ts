/**
 * Where the floating window goes when Otto says something.
 *
 * The person places Otto; everything else follows him. The closed companion is
 * a fixed figure box, and a speech bubble borrows room around it: above when
 * the screen has it, below when he stands near the top. The window may be
 * pulled back from a screen edge, but the figure inside it never moves, so the
 * bubble's tail always finds him.
 *
 * Every coordinate here is logical and global, so a second monitor (which may
 * sit at negative coordinates) works like the first.
 */

export interface Point { x: number; y: number }
export interface Size { width: number; height: number }
export type ScreenBounds = Point & Size;

/** The closed companion: the figure, its controls, and the elapsed pill. */
export const FIGURE: Size = { width: 200, height: 276 };
/** The window while a bubble is open, shadow margins included. */
export const BUBBLE_WINDOW_WIDTH = 320;
/** Space around the bubble for its shadow. */
export const BUBBLE_MARGIN = 6;
/** How far into the figure box a bubble may reach before it meets Otto. The
 * small mascot scales toward its centre, which leaves more room overhead. */
export const FIGURE_HEADROOM = { regular: 62, small: 86 } as const;
/** Where a bubble below the figure starts: just under the elapsed pill. */
export const FIGURE_FOOT = 264;
/** Rounding between physical and logical pixels never reads as a drag. */
const DRAG_TOLERANCE = 2;
const EDGE_SNAP = 28;

export interface BubblePlacement {
  side: "above" | "below";
  size: Size;
  position: Point;
  /** The figure box's left edge inside the window. */
  figureX: number;
  /** The tallest the bubble may be on this screen; beyond it, it scrolls. */
  maxHeight: number;
}

/** The figure's own position, and the window position last set around it. */
export interface FigureAnchor { resting: Point; applied: Point }

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));

export function screenBounds(monitor: { size: Size; position: Point; scaleFactor: number }): ScreenBounds {
  const scale = monitor.scaleFactor || 1;
  return {
    x: monitor.position.x / scale,
    y: monitor.position.y / scale,
    width: monitor.size.width / scale,
    height: monitor.size.height / scale,
  };
}

/** Keep a box of this size fully on the screen. */
export function keepOnScreen(position: Point, size: Size, screen: ScreenBounds): Point {
  return {
    x: clamp(position.x, screen.x, screen.x + screen.width - size.width),
    y: clamp(position.y, screen.y, screen.y + screen.height - size.height),
  };
}

export function snapToEdge(position: Point, screen: ScreenBounds): Point {
  const right = screen.x + screen.width - FIGURE.width;
  if (position.x < screen.x + EDGE_SNAP) return { x: screen.x, y: position.y };
  if (position.x > right - EDGE_SNAP) return { x: right, y: position.y };
  return position;
}

/** Where the figure stands now. A window that is not where it was last put has
 * been dragged, and the figure travelled with it. */
export function figurePosition(anchor: FigureAnchor | null, current: Point): { resting: Point; dragged: boolean } {
  if (!anchor) return { resting: current, dragged: false };
  const dx = current.x - anchor.applied.x;
  const dy = current.y - anchor.applied.y;
  if (Math.abs(dx) <= DRAG_TOLERANCE && Math.abs(dy) <= DRAG_TOLERANCE) return { resting: anchor.resting, dragged: false };
  return { resting: { x: anchor.resting.x + dx, y: anchor.resting.y + dy }, dragged: true };
}

export function placeBubble(bubbleHeight: number, figure: Point, screen: ScreenBounds, headroom: number = FIGURE_HEADROOM.regular): BubblePlacement {
  const resting = keepOnScreen(figure, FIGURE, screen);
  const width = screen.width >= BUBBLE_WINDOW_WIDTH + 24 ? BUBBLE_WINDOW_WIDTH : FIGURE.width;
  const x = clamp(resting.x - (width - FIGURE.width) / 2, screen.x, screen.x + screen.width - width);
  const figureX = resting.x - x;
  const spaceAbove = resting.y - screen.y;
  const spaceBelow = screen.y + screen.height - (resting.y + FIGURE.height);
  const wantsAbove = Math.max(0, Math.ceil(bubbleHeight + BUBBLE_MARGIN - headroom));
  if (wantsAbove <= spaceAbove || spaceAbove >= spaceBelow) {
    const extra = Math.min(wantsAbove, spaceAbove);
    return {
      side: "above",
      size: { width, height: FIGURE.height + extra },
      position: { x, y: resting.y - extra },
      figureX,
      maxHeight: Math.floor(spaceAbove + headroom - BUBBLE_MARGIN),
    };
  }
  const wantsBelow = Math.max(0, Math.ceil(FIGURE_FOOT + bubbleHeight + BUBBLE_MARGIN * 2 - FIGURE.height));
  const extra = Math.min(wantsBelow, spaceBelow);
  return {
    side: "below",
    size: { width, height: FIGURE.height + extra },
    position: { x, y: resting.y },
    figureX,
    maxHeight: Math.floor(spaceBelow + FIGURE.height - FIGURE_FOOT - BUBBLE_MARGIN * 2),
  };
}
