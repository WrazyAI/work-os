// @vitest-environment happy-dom
import { useRef, useState } from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useModalFocusTrap } from "./app/hooks/useModalFocusTrap";

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { callback(16); return 1; });
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function Harness() {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useModalFocusTrap({ modalOpen: open, taskFinderOpen: false, dismissTopLayer: () => setOpen(false) });
  return <>
    <button type="button" onClick={() => setOpen(true)}>Add task</button>
    {open && <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="New task">
      <input autoFocus aria-label="Task title" />
      <button type="button" onClick={() => setOpen(false)}>Close task</button>
    </div>}
  </>;
}

it("restores focus to the invoking control after an autoFocus dialog closes", () => {
  act(() => root.render(<Harness />));
  const opener = host.querySelector<HTMLButtonElement>("button")!;
  opener.focus();
  act(() => opener.click());
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Task title");
  act(() => host.querySelector<HTMLButtonElement>('[role="dialog"] button')!.click());
  expect(host.querySelector('[role="dialog"]')).toBeNull();
  expect(document.activeElement).toBe(opener);
});
