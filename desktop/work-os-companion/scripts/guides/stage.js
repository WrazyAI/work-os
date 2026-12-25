/*
 * Runs inside the filmed page. It owns two things: a drawn pointer (the real one
 * is never in a capture) and the page's animation clock. The app's own motion is
 * kept: every CSS transition and animation is held and moved on by exactly one
 * film frame at a time, so it plays at its true speed however long a frame takes.
 */
(() => {
  const POINTER = "M5.2 2.1 L5.2 19.4 L9.6 15.3 L12.5 21.6 L15.8 20 L12.9 13.9 L18.6 13.4 Z";
  const held = new WeakMap();
  let pointer;
  const mount = () => {
    const style = document.createElement("style");
    style.textContent = `.ui-notice:has(.lucide-bug) { display: none !important; } * { cursor: none !important; caret-color: currentColor; }
      #stage-pointer { position: fixed; inset: 0 auto auto 0; width: 0; height: 0; margin: 0; padding: 0; border: 0; overflow: visible; background: none; pointer-events: none; }
      #stage-pointer * { position: absolute; left: 0; top: 0; }
      #stage-pointer svg { width: 34px; height: 34px; margin: -3px 0 0 -7px; transform-origin: 7px 3px; filter: drop-shadow(0 2px 4px rgba(20, 22, 12, .32)); }
      #stage-pointer i { width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; background: #191b15; opacity: 0; }`;
    document.head.append(style);
    pointer = document.createElement("div");
    pointer.id = "stage-pointer";
    pointer.setAttribute("popover", "manual");
    pointer.setAttribute("aria-hidden", "true");
    pointer.innerHTML = `<i></i><svg viewBox="0 0 24 24"><path d="${POINTER}" fill="#191b15" stroke="#fffef7" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
    document.body.append(pointer);
    pointer.showPopover();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true }); else mount();

  const each = (work) => { for (const animation of document.getAnimations()) if (animation.playState !== "finished" && animation.playState !== "idle") work(animation); };
  const hold = () => each((animation) => {
    if (held.has(animation)) return;
    held.set(animation, 0);
    animation.pause();
    animation.currentTime = 0;
  });
  window.__stage = {
    /** Move every running animation on by one frame, then hold any that just began. */
    advance(ms) {
      each((animation) => {
        if (!held.has(animation)) return;
        const at = held.get(animation) + ms;
        held.set(animation, at);
        const end = animation.effect?.getComputedTiming().endTime ?? 0;
        if (Number.isFinite(end) && at >= end) { try { animation.finish(); } catch { animation.cancel(); } } else animation.currentTime = at;
      });
      hold();
    },
    /** Let React commit what the clock just released. */
    settle: () => new Promise((done) => { const channel = new MessageChannel(); channel.port1.onmessage = () => { const next = new MessageChannel(); next.port1.onmessage = () => done(); next.port2.postMessage(0); }; channel.port2.postMessage(0); }),
    draw({ x, y, zoom, press, visible }) {
      if (!pointer) return;
      pointer.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${1 / zoom})`;
      pointer.style.opacity = visible;
      const [ring, arrow] = pointer.children;
      const t = press === null ? 1 : Math.min(1, press / 380);
      ring.style.opacity = String(0.22 * (1 - t));
      ring.style.transform = `scale(${0.35 + 0.65 * (1 - (1 - t) ** 3)})`;
      arrow.style.transform = `scale(${press !== null && press < 110 ? 0.86 : 1})`;
    },
  };
})();
