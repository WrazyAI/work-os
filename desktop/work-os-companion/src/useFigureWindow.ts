import { useCallback, useEffect, useRef, useState } from "react";
import { currentMonitor, LogicalPosition, LogicalSize, type Window } from "@tauri-apps/api/window";
import {
  FIGURE,
  FIGURE_HEADROOM,
  figurePosition,
  keepOnScreen,
  placeBubble,
  screenBounds,
  snapToEdge,
  type BubblePlacement,
  type FigureAnchor,
  type Point,
  type Size,
} from "./bubbleWindow";

const headroom = () => document.documentElement.dataset.mascotSize === "small" ? FIGURE_HEADROOM.small : FIGURE_HEADROOM.regular;

async function readWindow(win: Window) {
  const [monitor, scaleFactor, outer] = await Promise.all([currentMonitor(), win.scaleFactor(), win.outerPosition()]);
  const position = outer.toLogical(scaleFactor);
  return { screen: monitor ? screenBounds(monitor) : null, current: { x: position.x, y: position.y } };
}

/** One owner for the floating window's size and position: the closed figure, a
 * bubble around it, and the open panel. The three used to size the window
 * separately, so one could resize it around a position another had moved. */
export function useFigureWindow({ win, expanded, panel, onMoving, onRest }: {
  win: Window | null;
  expanded: boolean;
  panel: Size;
  /** Fires on every native move while the companion is closed, with where the
   * window now is in CSS pixels. */
  onMoving: (position: Point) => void;
  /** The figure settled somewhere new after a drag. */
  onRest: (position: Point) => void;
}) {
  const anchor = useRef<FigureAnchor | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [bubbleHeight, setBubbleHeight] = useState(0);
  const [placement, setPlacement] = useState<BubblePlacement | null>(null);
  const [roomy, setRoomy] = useState(false);
  const [drags, setDrags] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);

  // Native calls run one at a time and in order, so opening the panel can
  // never interleave with a bubble that is still growing.
  const enqueue = useCallback((operation: () => Promise<void>) => {
    queue.current = queue.current.then(operation).catch(() => { /* the companion keeps its last size */ });
    return queue.current;
  }, []);

  /** Returns where the window really is, so a move the system refused is never
   * mistaken for a drag the next time the position is read. */
  const apply = useCallback(async (size: Size, position: Point): Promise<Point> => {
    if (!win) return position;
    // Neither failure may block the other: a companion stuck at panel size is
    // worse than one that is a few pixels off.
    const [, moved] = await Promise.allSettled([
      win.setSize(new LogicalSize(size.width, size.height)),
      win.setPosition(new LogicalPosition(position.x, position.y)),
    ]);
    return moved.status === "fulfilled" ? position : (await readWindow(win)).current;
  }, [win]);

  /** Attach to the element that holds whichever bubble is open. An empty slot
   * measures zero, which is what closes the window back around the figure. */
  const bubbleSlot = useCallback((node: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!node) { setBubbleHeight(0); return; }
    const measure = () => setBubbleHeight(Math.ceil(node.offsetHeight));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    observer.current = new ResizeObserver(measure);
    observer.current.observe(node);
  }, []);

  useEffect(() => {
    if (!win || expanded) return;
    let cancelled = false;
    void enqueue(async () => {
      if (cancelled || (!bubbleHeight && !anchor.current)) return;
      const { screen, current } = await readWindow(win);
      if (cancelled) return;
      const { resting } = figurePosition(anchor.current, current);
      if (!bubbleHeight || !screen) {
        setRoomy(false);
        await apply(FIGURE, resting);
        anchor.current = null;
        setPlacement(null);
        return;
      }
      const next = placeBubble(bubbleHeight, resting, screen, headroom());
      setPlacement(next);
      const applied = await apply(next.size, next.position);
      anchor.current = { resting: { x: next.position.x + next.figureX, y: next.side === "above" ? next.position.y + next.size.height - FIGURE.height : next.position.y }, applied };
      setRoomy(true);
    });
    return () => { cancelled = true; };
  }, [win, expanded, bubbleHeight, drags, enqueue, apply]);

  /** Open the panel over the figure, or close it back to where he stood (or to
   * where the panel was dragged). */
  const resizePanel = useCallback((open: boolean) => enqueue(async () => {
    if (!win) return;
    let seen: Awaited<ReturnType<typeof readWindow>>;
    try {
      seen = await readWindow(win);
    } catch {
      const size = open ? panel : FIGURE;
      await win.setSize(new LogicalSize(size.width, size.height));
      return;
    }
    const { resting, dragged } = figurePosition(anchor.current, seen.current);
    const size = open ? panel : FIGURE;
    const position = seen.screen ? keepOnScreen(resting, size, seen.screen) : resting;
    setPlacement(null);
    setRoomy(false);
    const applied = await apply(size, position);
    anchor.current = open ? { resting, applied } : null;
    if (!open && dragged) onRest(position);
  }), [apply, enqueue, onRest, panel, win]);

  useEffect(() => {
    if (!win || expanded) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unlisten = win.onMoved(({ payload }) => {
      const scale = window.devicePixelRatio || 1;
      onMoving({ x: payload.x / scale, y: payload.y / scale });
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void enqueue(async () => {
        const { screen, current } = await readWindow(win);
        const { resting, dragged } = figurePosition(anchor.current, current);
        // A move this window made itself leaves the figure where it was.
        if (anchor.current && !dragged) return;
        const settled = screen ? snapToEdge(resting, screen) : resting;
        if (anchor.current) {
          anchor.current = { resting: settled, applied: current };
          setDrags((count) => count + 1);
        } else if (settled.x !== current.x) {
          await win.setPosition(new LogicalPosition(settled.x, settled.y));
        }
        onRest(settled);
      }), 600);
    });
    return () => { unlisten.then((stop) => stop()).catch(() => { /* already gone */ }); if (timer) clearTimeout(timer); };
  }, [win, expanded, enqueue, onMoving, onRest]);

  return {
    bubbleSlot,
    bubbleOpen: bubbleHeight > 0,
    /** A bubble shows once its room exists; a browser has no window to wait for. */
    bubbleReady: bubbleHeight > 0 && (!win || roomy),
    placement,
    resizePanel,
  };
}
