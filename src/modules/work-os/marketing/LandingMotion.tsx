"use client";

import { createContext, useContext, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import styles from "./landing.module.css";

interface MotionContextValue {
  paused: boolean;
  reduced: boolean;
  toggle: () => void;
}

const MotionContext = createContext<MotionContextValue>({ paused: false, reduced: false, toggle: () => {} });
const serverMotion = () => false;
function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
function subscribeMotion(onChange: () => void) {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/** The visitor's pause choice follows them between public pages for this visit.
 * Storage can be unavailable, so the in-memory value is authoritative. */
const PAUSE_KEY = "work-os-site-motion";
const pauseListeners = new Set<() => void>();
let pauseChoice: boolean | null = null;
function pausedChoice(): boolean {
  if (pauseChoice === null) {
    try {
      pauseChoice = window.sessionStorage.getItem(PAUSE_KEY) === "paused";
    } catch {
      pauseChoice = false;
    }
  }
  return pauseChoice;
}
function subscribePause(onChange: () => void) {
  pauseListeners.add(onChange);
  return () => { pauseListeners.delete(onChange); };
}
function togglePause() {
  pauseChoice = !pausedChoice();
  try {
    window.sessionStorage.setItem(PAUSE_KEY, pauseChoice ? "paused" : "playing");
  } catch {
    // The choice still holds for pages opened from here.
  }
  pauseListeners.forEach((listener) => listener());
}

export function useLandingMotion() {
  return useContext(MotionContext);
}

/** Server-rendered content stays visible if animation code never arrives. */
export default function LandingMotion({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const paused = useSyncExternalStore(subscribePause, pausedChoice, serverMotion);
  const reduced = useSyncExternalStore(subscribeMotion, reducedMotion, serverMotion);

  useEffect(() => {
    const node = root.current;
    if (!node) return;
    let cancelled = false;
    let dispose: (() => void) | undefined;
    const started = performance.now();
    if (paused || reduced) {
      node.dataset.motionEntered = "true";
      return;
    }
    import("./landing-motion").then(({ startLandingMotion }) => {
      if (cancelled) return;
      // A late chunk must not pull already-read content off screen.
      if (performance.now() - started > 1500 || window.scrollY > 80) node.dataset.motionEntered = "true";
      dispose = startLandingMotion(node);
    }).catch(() => {
      if (!cancelled) node.dataset.motionEntered = "true";
    });
    return () => {
      cancelled = true;
      dispose?.();
      node.dataset.motionEntered = "true";
    };
  }, [paused, reduced]);

  return (
    <MotionContext.Provider value={{ paused, reduced, toggle: togglePause }}>
      <div
        ref={root}
        className={styles.page}
        data-landing
        data-motion-paused={paused || reduced ? "true" : "false"}
        data-motion-reduced={reduced ? "true" : "false"}
      >
        {children}
      </div>
    </MotionContext.Provider>
  );
}

function MotionIcon({ paused, reduced }: { paused: boolean; reduced: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      {reduced ? (
        <>
          <circle cx="8" cy="8" r="5.75" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M4.1 4.1 11.9 11.9" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </>
      ) : paused ? (
        <path d="M5 3.2 12.4 8 5 12.8Z" fill="currentColor" />
      ) : (
        <>
          <rect x="3.4" y="3" width="3.2" height="10" rx=".6" fill="currentColor" />
          <rect x="9.4" y="3" width="3.2" height="10" rx=".6" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

export function LandingMotionControl({ className }: { className?: string } = {}) {
  const { paused, reduced, toggle } = useLandingMotion();
  const label = reduced ? "Reduced motion is on" : paused ? "Resume motion" : "Pause motion";
  return (
    <button
      type="button"
      className={className}
      onClick={toggle}
      disabled={reduced}
      aria-label={label}
      title={label}
      data-motion-control
    >
      <MotionIcon paused={paused} reduced={reduced} />
      <span>{label}</span>
    </button>
  );
}
