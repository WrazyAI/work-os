import { useLayoutEffect, useRef } from "react";

const EASE = "cubic-bezier(0.4, 0, 1, 1)";
const STILL = "(prefers-reduced-motion: reduce)";

/** Closing motion for a popover, dialog or panel.
 *
 * Placed inside the layer, it leaves a silent copy behind when the layer
 * unmounts and fades that out. The real layer is already gone by then: focus is
 * back on its opener, the page takes clicks and keys at once, and reopening
 * never waits for a timer. The copy is inert and hidden from assistive tech. */
export function ExitMotion({ layer, duration = 140 }: { layer: string; duration?: number }) {
  const mark = useRef<HTMLSpanElement | null>(null);
  useLayoutEffect(() => {
    const node = mark.current?.closest<HTMLElement>(layer);
    if (!node) return;
    return () => {
      if (typeof node.animate !== "function" || window.matchMedia(STILL).matches) return;
      const copy = node.cloneNode(true) as HTMLElement;
      const scrolls = Array.from(node.querySelectorAll<HTMLElement>("*"), (element) => element.scrollTop);
      const fields = Array.from(node.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea"));
      copy.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea").forEach((field, index) => { field.value = fields[index]!.value; });
      for (const element of [copy, ...copy.querySelectorAll<HTMLElement>("[id], [role]")]) {
        element.removeAttribute("id");
        element.removeAttribute("role");
      }
      copy.inert = true;
      copy.setAttribute("aria-hidden", "true");
      copy.dataset.leaving = "";
      const panel = copy.querySelector<HTMLElement>(".admin-drawer");
      // The copy starts where the layer was, not at its entrance.
      copy.style.animation = "none";
      if (panel) panel.style.animation = "none";
      const host = node.parentElement;
      queueMicrotask(() => {
        // React's development remount runs this cleanup without closing anything.
        if (node.isConnected || !host?.isConnected) return;
        host.append(copy);
        copy.querySelectorAll<HTMLElement>("*").forEach((element, index) => { if (scrolls[index]) element.scrollTop = scrolls[index]; });
        const timing: KeyframeAnimationOptions = { duration, easing: EASE, fill: "forwards" };
        panel?.animate({ transform: ["none", copy.classList.contains("dk-confirm") ? "scale(0.98)" : "translateX(14px)"] }, timing);
        const fade = copy.animate({ opacity: [1, 0] }, timing);
        fade.onfinish = fade.oncancel = () => copy.remove();
      });
    };
  }, [duration, layer]);
  return <span ref={mark} hidden />;
}
