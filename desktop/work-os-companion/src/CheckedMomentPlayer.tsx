import { useRef, useState } from "react";
import { DotLottieReact, setWasmUrl } from "@lottiefiles/dotlottie-react";
import type { DotLottie } from "@lottiefiles/dotlottie-web";

/** The player resolves its wasm from a CDN by default; this app must work
 * offline, so the player serves the bundled copy. `public/dotlottie-player.wasm`
 * is the renderer from @lottiefiles/dotlottie-web 0.80.0 — refresh both
 * together when the package updates. Set once, before any player mounts. */
setWasmUrl("/dotlottie-player.wasm");

function reducedMotionPreferred(): boolean {
  return typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The source animation fades its check out over the final frames, so its
 * literal last frame is empty. The confirmation holds the completed state —
 * the fully drawn check — instead of the faded tail. */
const HOLD_FRAME = 50;

/**
 * The Lottie player behind `CheckedMoment`. It lives in its own chunk so the
 * player and its wasm load only when a confirmation actually mounts. It plays
 * exactly once and stops on the last frame; under reduced motion the final
 * frame is rendered statically.
 */
export default function CheckedMomentPlayer({ classes }: { classes: string }) {
  // Read before the first render (this component only mounts client-side), so
  // autoplay is right from the start, as it was when the parent read it.
  const [reduced] = useState(reducedMotionPreferred);
  const [complete, setComplete] = useState(false);
  const bound = useRef<DotLottie | null>(null);

  /** Hold the completed check: the source fades the art out over its final
   * frames, so the confirmation parks on the fully drawn state. */
  const holdLastFrame = (instance: DotLottie) => {
    instance.setFrame(Math.min(HOLD_FRAME, Math.max(0, instance.totalFrames - 1)));
    setComplete(true);
  };

  return <span
    className={classes}
    data-lottie={complete ? "complete" : "playing"}
    data-reduced-motion={reduced ? "true" : "false"}
    aria-hidden="true"
  >
    <DotLottieReact
      className="checked-moment-canvas"
      src="/checked.lottie"
      autoplay={!reduced}
      loop={false}
      dotLottieRefCallback={(instance: DotLottie | null) => {
        if (!instance || bound.current === instance) return;
        bound.current = instance;
        instance.addEventListener("load", () => { if (reducedMotionPreferred()) holdLastFrame(instance); });
        instance.addEventListener("complete", () => holdLastFrame(instance));
      }}
    />
  </span>;
}
