// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { glideRail } from "./sidebarMotion";

type Call = { element: Element; frames: Keyframe[]; animation: { playState: string; startTime: unknown; cancel: () => void } };
let calls: Call[];
let reduced = false;
let width = 222;

beforeEach(() => {
  calls = [];
  reduced = false;
  width = 222;
  window.matchMedia = ((query: string) => ({ matches: reduced && query.includes("reduce") })) as unknown as typeof window.matchMedia;
  Object.defineProperty(document, "timeline", { configurable: true, value: { currentTime: 40 } });
  Element.prototype.animate = function (this: Element, frames: Keyframe[]) {
    const animation = { playState: "running", startTime: null as unknown, cancel: vi.fn() };
    calls.push({ element: this, frames, animation });
    return animation as unknown as Animation;
  } as typeof Element.prototype.animate;
  document.body.innerHTML = `<div class="workspace"><aside class="sidebar-nav" style="--sidebar-collapsed-width: 68px; --sidebar-expanded-width: 222px"></aside><main class="stage"><header></header><section></section><div class="dock" style="position: fixed"></div></main></div>`;
});
afterEach(() => { document.body.innerHTML = ""; });

const rail = () => {
  const element = document.querySelector<HTMLElement>(".sidebar-nav")!;
  element.getBoundingClientRect = () => ({ width }) as DOMRect;
  return element;
};

describe("rail glide", () => {
  it("moves the page with the rail's edge and leaves the pinned launcher alone", () => {
    glideRail(rail(), false, []);
    expect(calls.map(({ element }) => element.tagName)).toEqual(["ASIDE", "HEADER", "SECTION"]);
    expect(calls[0]!.frames).toEqual([{ width: "68px" }, { width: "222px" }]);
    expect(calls[1]!.frames).toEqual([{ transform: "translateX(-154px)" }, { transform: "none" }]);
    expect(calls.map(({ animation }) => animation.startTime)).toEqual([40, 40, 40]);
  });

  it("turns around from where an interrupted glide had reached", () => {
    const element = rail();
    const running = { playState: "running", cancel: () => { width = 68; } } as unknown as Animation;
    width = 140;
    glideRail(element, true, [running]);
    expect(calls[0]!.frames).toEqual([{ width: "140px" }, { width: "68px" }]);
    expect(calls[1]!.frames[0]).toEqual({ transform: "translateX(72px)" });
  });

  it("is instant when the system asks for reduced motion", () => {
    reduced = true;
    expect(glideRail(rail(), false, [])).toEqual([]);
    expect(calls).toEqual([]);
  });
});
