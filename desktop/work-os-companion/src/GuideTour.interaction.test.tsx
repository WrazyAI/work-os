// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import GuideTour from "./GuideTour";
import PageGuide from "./PageGuide";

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

const steps = () => [...host.querySelectorAll<HTMLButtonElement>(".guide-steps button")];
const pressed = () => steps().findIndex((step) => step.getAttribute("aria-pressed") === "true");
const guide = () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  act(() => root.render(<PageGuide view="day" autoOpen onClose={() => undefined} onDisableAutoOpen={() => undefined} />));
};
const fire = (name: string) => act(() => { host.querySelector("video")!.dispatchEvent(new Event(name)); });

it("plays on to the next step when a clip ends, and stops after the last", () => {
  guide();
  for (const expected of [1, 2, 2]) { fire("ended"); expect(pressed()).toBe(expected); }
});

it("plays a step again when it is chosen while showing", () => {
  guide();
  play.mockClear();
  act(() => steps()[0]!.click());
  expect(pressed()).toBe(0);
  expect(play).toHaveBeenCalledOnce();
});

it("moves between steps with the arrow keys and ignores the pointer passing over", () => {
  guide();
  const key = (name: string) => act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: name })); });
  key("ArrowRight");
  expect(pressed()).toBe(1);
  act(() => { steps()[2]!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })); });
  expect(pressed()).toBe(1);
  key("ArrowLeft");
  key("ArrowLeft");
  expect(pressed()).toBe(0);
});

it("starts each page of the tour at its first step, playing", () => {
  open(false);
  act(() => steps()[1]!.click());
  play.mockClear();
  act(() => [...host.querySelectorAll<HTMLButtonElement>(".guide-tour-rail button")][1]!.click());
  expect(host.querySelector("h2")!.textContent).toBe("How Tasks works");
  expect(pressed()).toBe(0);
  expect(play).toHaveBeenCalled();
});
