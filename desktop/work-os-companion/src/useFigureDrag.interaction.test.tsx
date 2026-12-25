// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DRAG_THRESHOLD_PX, useFigureDrag } from "./useFigureDrag";

const onPickUp = vi.fn();
const startDragging = vi.fn(async () => undefined as void);
const onOpen = vi.fn();
let root: ReturnType<typeof createRoot>;
let host: HTMLElement;

function Figure({ enabled = true }: { enabled?: boolean }) {
  const drag = useFigureDrag({ enabled, onPickUp, startDragging });
  return <button {...drag} onClick={onOpen}><span>Otto</span></button>;
}
const show = (enabled = true) => act(() => root.render(<Figure enabled={enabled} />));
const button = () => host.querySelector("button")!;
// Pressing lands on the art inside the button, as it does on the real figure.
const pointer = (type: string, x: number, init: PointerEventInit = {}) => act(() => {
  host.querySelector("span")!.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse", button: 0, buttons: 1, clientX: x, clientY: 50, ...init,
  }));
});
const click = (detail = 1) => act(() => {
  host.querySelector("span")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
});

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

it("opens on a click, even when the hand shakes a little", () => {
  show();
  pointer("pointerdown", 50);
  pointer("pointermove", 50 + DRAG_THRESHOLD_PX - 1);
  pointer("pointerup", 50 + DRAG_THRESHOLD_PX - 1, { buttons: 0 });
  click();
  expect(startDragging).not.toHaveBeenCalled();
  expect(onOpen).toHaveBeenCalledOnce();
});

it("carries the window once per drag and does not open afterwards", () => {
  show();
  button().focus();
  pointer("pointerdown", 50);
  pointer("pointermove", 50 + DRAG_THRESHOLD_PX);
  pointer("pointermove", 90);
  expect(onPickUp).toHaveBeenCalledOnce();
  expect(startDragging).toHaveBeenCalledOnce();
  expect(document.activeElement).not.toBe(button());
  click();
  expect(onOpen).not.toHaveBeenCalled();
});

it("opens on the next click when the system swallowed the end of the drag", () => {
  show();
  pointer("pointerdown", 50);
  pointer("pointermove", 80);
  pointer("pointerdown", 50);
  pointer("pointerup", 50, { buttons: 0 });
  click();
  expect(startDragging).toHaveBeenCalledOnce();
  expect(onOpen).toHaveBeenCalledOnce();
});

it("still opens from the keyboard straight after a drag", () => {
  show();
  pointer("pointerdown", 50);
  pointer("pointermove", 80);
  click(0);
  expect(onOpen).toHaveBeenCalledOnce();
});

it("ignores hovering, a lost release, other buttons, and touch", () => {
  show();
  pointer("pointermove", 90, { buttons: 0 });
  pointer("pointerdown", 50);
  pointer("pointermove", 90, { buttons: 0 });
  pointer("pointermove", 120);
  pointer("pointerdown", 50, { button: 2, buttons: 2 });
  pointer("pointermove", 90, { buttons: 2 });
  pointer("pointerdown", 50, { pointerType: "touch" });
  pointer("pointermove", 90, { pointerType: "touch" });
  expect(startDragging).not.toHaveBeenCalled();
});

it("only opens him in a browser, where there is no window to move", () => {
  show(false);
  pointer("pointerdown", 50);
  pointer("pointermove", 90);
  click();
  expect(startDragging).not.toHaveBeenCalled();
  expect(onOpen).toHaveBeenCalledOnce();
});
