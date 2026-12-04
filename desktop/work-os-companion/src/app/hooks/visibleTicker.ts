import { useEffect, useState } from "react";

export type VisibleTickerDeps = {
  intervalMs: number;
  isHidden: () => boolean;
  onTick: () => void;
  setInterval: (fn: () => void, ms: number) => number;
  clearInterval: (id: number) => void;
  onVisibilityChange: (fn: () => void) => () => void;
};

/** A UI clock that runs only while its window is visible. The main window keeps
 * background-timer throttling disabled (voice needs it), so a hidden window
 * would otherwise re-render the whole workspace every interval for nobody.
 * Showing the window again refreshes the clock at once. */
export function startVisibleTicker(deps: VisibleTickerDeps): () => void {
  let timer: number | null = null;
  const stop = () => {
    if (timer === null) return;
    deps.clearInterval(timer);
    timer = null;
  };
  const start = () => {
    if (timer === null) timer = deps.setInterval(deps.onTick, deps.intervalMs);
  };
  const sync = () => {
    if (deps.isHidden()) { stop(); return; }
    if (timer === null) { deps.onTick(); start(); }
  };
  if (!deps.isHidden()) start();
  const unsubscribe = deps.onVisibilityChange(sync);
  return () => { stop(); unsubscribe(); };
}

/** The current time, refreshed every `intervalMs` while the document is
 * visible and immediately when it becomes visible again. */
export function useVisibleNow(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => startVisibleTicker({
    intervalMs,
    isHidden: () => document.visibilityState === "hidden",
    onTick: () => setNow(new Date()),
    setInterval: (fn, ms) => window.setInterval(fn, ms),
    clearInterval: (id) => window.clearInterval(id),
    onVisibilityChange: (fn) => {
      document.addEventListener("visibilitychange", fn);
      return () => document.removeEventListener("visibilitychange", fn);
    },
  }), [intervalMs]);
  return now;
}
