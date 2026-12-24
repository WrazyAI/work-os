import { useEffect, useState, type RefObject } from "react";
import { ArrowDown } from "lucide-react";
import { isThreadNearBottom } from "./core";

/** A way back to the end of a thread, shown only while the reader is away from
 * it. It sits in the composer's own box, just above the field, so it never
 * covers the last line of the conversation. */
export function JumpToLatest({ thread }: { thread: RefObject<HTMLElement | null> }) {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const el = thread.current;
    if (!el) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      setAway(!isThreadNearBottom({ clientHeight: el.clientHeight, scrollTop: el.scrollTop, scrollHeight: el.scrollHeight, thresholdPx: 72 }));
    };
    const queue = () => { frame ||= requestAnimationFrame(read); };
    queue();
    el.addEventListener("scroll", queue, { passive: true });
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(queue);
    const watch = () => {
      sizes?.disconnect();
      sizes?.observe(el);
      for (const child of el.children) sizes?.observe(child);
      queue();
    };
    watch();
    const turns = typeof MutationObserver === "undefined" ? null : new MutationObserver(watch);
    turns?.observe(el, { childList: true });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", queue);
      sizes?.disconnect();
      turns?.disconnect();
    };
  }, [thread]);
  if (!away) return null;
  return (
    <button
      type="button"
      className="otto-jump"
      aria-label="Jump to latest"
      title="Jump to latest"
      onClick={() => {
        const el = thread.current;
        if (!el) return;
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el.scrollTo({ top: el.scrollHeight, behavior: still ? "instant" : "smooth" });
      }}
    >
      <ArrowDown aria-hidden="true" />
    </button>
  );
}
