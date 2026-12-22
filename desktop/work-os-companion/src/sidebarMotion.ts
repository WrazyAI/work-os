/** The rail unfolds and the page rides its edge. The page column takes its new
 * width at once; what moves is a transform, so nothing reflows per frame. */
const OPEN_MS = 420;
const CLOSE_MS = 300;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Glide from the rail's last width to the one it has just been given. Pass the
 * animations still running so a quick second toggle turns around mid-way.
 * Returns the new ones; empty when there is nothing to animate. */
export function glideRail(rail: HTMLElement, collapsed: boolean, running: Animation[]): Animation[] {
  const interrupted = running.some((animation) => animation.playState === "running");
  const from = interrupted
    ? rail.getBoundingClientRect().width
    : Number.parseFloat(getComputedStyle(rail).getPropertyValue(collapsed ? "--sidebar-expanded-width" : "--sidebar-collapsed-width"));
  for (const animation of running) animation.cancel();
  if (typeof rail.animate !== "function" || reducedMotion()) return [];
  const to = rail.getBoundingClientRect().width;
  if (!Number.isFinite(from) || Math.abs(from - to) < 1) return [];

  const timing: KeyframeAnimationOptions = { duration: collapsed ? CLOSE_MS : OPEN_MS, easing: EASE };
  const next = [rail.animate([{ width: `${from}px` }, { width: `${to}px` }], timing)];
  const stage = rail.parentElement?.querySelector<HTMLElement>(":scope > .stage");
  for (const child of stage?.children ?? []) {
    // Otto's launcher is pinned to the window, not to the page.
    if (getComputedStyle(child).position === "fixed") continue;
    next.push(child.animate([{ transform: `translateX(${from - to}px)` }, { transform: "none" }], timing));
  }
  // One start time, or a slow frame lets the page trail the rail's edge.
  const now = document.timeline.currentTime;
  for (const animation of next) animation.startTime = now;
  return next;
}
