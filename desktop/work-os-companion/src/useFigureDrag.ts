import { useRef, type MouseEvent, type PointerEvent } from "react";

/** Steadier than a click, small enough that he follows the hand at once. */
export const DRAG_THRESHOLD_PX = 4;

/** Otto is his own handle: press and move carries the window, a plain click
 * still opens him. The handlers go on his button.
 *
 * The system takes the mouse over once a drag starts, so the release may never
 * arrive here, and neither may the click. Every press therefore starts clean,
 * and only a click that does follow a drag is dropped. */
export function useFigureDrag({ enabled, onPickUp, startDragging }: {
  /** False in a browser, where there is no window to move. */
  enabled: boolean;
  onPickUp: () => void;
  startDragging: () => Promise<void>;
}) {
  const press = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const dragged = useRef(false);
  const release = () => { press.current = null; };
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      dragged.current = false;
      press.current = null;
      // The system cannot carry a window from a finger; a tap still opens him.
      if (!enabled || event.button !== 0 || event.pointerType === "touch") return;
      press.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
      // A fast flick can leave him before the first move is reported.
      event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const start = press.current;
      if (!start || start.pointerId !== event.pointerId) return;
      if (!(event.buttons & 1)) { press.current = null; return; }
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < DRAG_THRESHOLD_PX) return;
      press.current = null;
      dragged.current = true;
      const figure = event.currentTarget;
      if (figure.hasPointerCapture?.(event.pointerId)) figure.releasePointerCapture(event.pointerId);
      // The press focused him; left alone, that keeps the hide control showing.
      figure.blur();
      onPickUp();
      void startDragging().catch(() => undefined);
    },
    onPointerUp: release,
    onPointerCancel: release,
    onClickCapture(event: MouseEvent<HTMLElement>) {
      // Enter, Space, and assistive technology report no pointer clicks.
      if (!dragged.current || event.detail === 0) return;
      dragged.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
