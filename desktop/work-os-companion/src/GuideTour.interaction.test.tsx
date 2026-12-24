// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import GuideTour from "./GuideTour";

let host: HTMLDivElement;
let root: Root;
let play: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue(undefined);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const open = (reduced: boolean) => {
  vi.stubGlobal("matchMedia", () => ({ matches: reduced, addEventListener() {}, removeEventListener() {} }));
  act(() => root.render(<GuideTour onNavigate={() => undefined} onClose={() => undefined} />));
};

it("plays the tour's film by itself", () => {
  open(false);
  expect(play).toHaveBeenCalled();
});

it("plays nothing under reduced motion until the person asks", () => {
  open(true);
  expect(play).not.toHaveBeenCalled();
  const button = host.querySelector<HTMLButtonElement>(".guide-film-play")!;
  expect(button.textContent).toContain("Play this step");
  act(() => button.click());
  expect(play).toHaveBeenCalledOnce();
});
