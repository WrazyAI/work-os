import { lazy, Suspense, useEffect, useState } from "react";
import "./checked-moment.css";

/** The Lottie player and its wasm load only when a confirmation mounts. */
const CheckedMomentPlayer = lazy(() => import("./CheckedMomentPlayer"));

/**
 * The submission confirmation animation. It plays exactly once and stops on
 * the last frame — it never loops. Under reduced motion the final frame is
 * rendered statically, and the decorative art stays hidden from assistive
 * technology; the confirmation copy carries the meaning.
 */
export function CheckedMoment({ className }: { className?: string }) {
  // The player mounts client-side only: static renders and unit tests keep
  // plain markup, and the wasm player never runs outside a browser.
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  const classes = ["checked-moment", className].filter(Boolean).join(" ");
  const pending = <span className={`${classes} is-pending`} data-lottie="pending" aria-hidden="true" />;
  if (!mounted) return pending;
  return <Suspense fallback={pending}><CheckedMomentPlayer classes={classes} /></Suspense>;
}
