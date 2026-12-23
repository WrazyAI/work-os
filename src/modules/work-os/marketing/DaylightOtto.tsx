"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useLandingMotion } from "./LandingMotion";
import type { DaylightTime } from "./daylight-demo";
import styles from "./daylight-otto.module.css";

const GREETINGS: Record<DaylightTime, string> = {
  morning: "Morning! Shall we pick a first task?",
  afternoon: "Still with you. One check-in at a time.",
  evening: "Good work today. Let's wrap it up.",
};

let ottoMarkupCache: Promise<string> | null = null;
function loadOttoMarkup(): Promise<string> {
  if (!ottoMarkupCache) {
    ottoMarkupCache = fetch("/site/work-os/studio-otto.svg")
      .then((response) => {
        if (!response.ok) throw new Error("Otto artwork unavailable");
        return response.text();
      })
      .catch((error: unknown) => {
        ottoMarkupCache = null;
        throw error;
      });
  }
  return ottoMarkupCache;
}

function prepareMarkup(markup: string): SVGSVGElement | null {
  const parsed = new DOMParser().parseFromString(markup, "image/svg+xml");
  const svg = parsed.querySelector("svg.studio-otto") as SVGSVGElement | null;
  if (!svg || parsed.querySelector("parsererror")) return null;
  svg.removeAttribute("data-static");
  svg.removeAttribute("aria-label");
  svg.removeAttribute("role");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");

  const head = svg.querySelector(".studio-head");
  if (head) {
    const look = document.createElementNS("http://www.w3.org/2000/svg", "g");
    look.classList.add("site-head-look");
    head.replaceWith(look);
    look.append(head);
  }

  const face = svg.querySelector(".studio-face");
  if (face && !face.querySelector(".site-ready-face")) {
    const happy = document.createElementNS("http://www.w3.org/2000/svg", "g");
    happy.classList.add("site-ready-face");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M48 62q9-15 18 0M94 62q9-15 18 0M69 77q11 13 22 0");
    happy.append(path);
    face.append(happy);
  }
  return svg;
}

export default function DaylightOtto({
  mood = "morning",
  interactive = true,
  celebrateSignal,
  greeting,
  className,
  label = "Say hello to Otto, the Work OS companion",
}: {
  mood?: DaylightTime;
  interactive?: boolean;
  celebrateSignal?: number;
  /** What he says when greeted, for pages that are not a time of day. */
  greeting?: string;
  className?: string;
  label?: string;
}) {
  const { paused, reduced } = useLandingMotion();
  const host = useRef<HTMLDivElement>(null);
  const pet = useRef<HTMLButtonElement>(null);
  const art = useRef<HTMLSpanElement>(null);
  const [ready, setReady] = useState(false);
  const [suspended, setSuspended] = useState(false);
  const [state, setState] = useState<"idle" | "celebrate">("idle");
  const [bubble, setBubble] = useState("");
  const celebrateTimer = useRef<number | null>(null);
  const bubbleTimer = useRef<number | null>(null);
  const lastSignal = useRef(celebrateSignal ?? 0);

  useEffect(() => {
    let cancelled = false;
    loadOttoMarkup()
      .then((markup) => {
        if (cancelled || !art.current) return;
        const svg = prepareMarkup(markup);
        if (!svg) return;
        art.current.replaceChildren(document.importNode(svg, true));
        setReady(true);
      })
      .catch(() => {
        /* The static configured image remains visible. */
      });
    return () => { cancelled = true; };
  }, []);

  const triggerCelebrate = useCallback((greet = false) => {
    setState("celebrate");
    if (celebrateTimer.current) window.clearTimeout(celebrateTimer.current);
    celebrateTimer.current = window.setTimeout(() => {
      setState("idle");
      celebrateTimer.current = null;
    }, 2800);
    if (greet) {
      setBubble(greeting ?? GREETINGS[mood]);
      if (bubbleTimer.current) window.clearTimeout(bubbleTimer.current);
      bubbleTimer.current = window.setTimeout(() => {
        setBubble("");
        bubbleTimer.current = null;
      }, 2400);
    }
  }, [greeting, mood]);

  useEffect(() => {
    if (celebrateSignal === undefined) return;
    const previous = lastSignal.current;
    lastSignal.current = celebrateSignal;
    if (celebrateSignal <= previous) return;
    triggerCelebrate();
  }, [celebrateSignal, triggerCelebrate]);

  useEffect(() => {
    const node = host.current;
    if (!node) return;
    let visible = true;
    let hidden = document.hidden;
    const sync = () => {
      const next = !visible || hidden;
      setSuspended((previous) => (previous === next ? previous : next));
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      sync();
    }, { threshold: 0.1 });
    observer.observe(node);
    const onVisibility = () => {
      hidden = document.hidden;
      sync();
    };
    document.addEventListener("visibilitychange", onVisibility);
    sync();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => () => {
    if (celebrateTimer.current) window.clearTimeout(celebrateTimer.current);
    if (bubbleTimer.current) window.clearTimeout(bubbleTimer.current);
  }, []);

  useEffect(() => {
    const node = pet.current;
    if (!node || !ready || !interactive || reduced || paused || suspended || state !== "idle") return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    if (!fine.matches) return;
    let frame = 0;
    let targetX = 0;
    let targetY = 0;
    let x = 0;
    let y = 0;
    let pointer: PointerEvent | null = null;
    let visible = true;

    const paint = () => {
      node.style.setProperty("--look-x", `${x.toFixed(3)}px`);
      node.style.setProperty("--look-y", `${y.toFixed(3)}px`);
      node.style.setProperty("--head-turn", `${(x * 0.32).toFixed(3)}deg`);
      node.style.setProperty("--head-nod", `${(y * 0.12).toFixed(3)}px`);
    };
    const allowed = () => visible && !document.hidden && !paused && !reduced && fine.matches && state === "idle";
    const tick = () => {
      frame = 0;
      if (!allowed()) return;
      if (pointer) {
        const box = node.getBoundingClientRect();
        const cx = box.left + box.width / 2;
        const eyeY = box.top + box.height * 0.32;
        targetX = Math.max(-1, Math.min(1, (pointer.clientX - cx) / Math.max(innerWidth * 0.32, 200))) * 5.5;
        targetY = Math.max(-1, Math.min(1, (pointer.clientY - eyeY) / Math.max(innerHeight * 0.35, 200))) * 3.5;
        pointer = null;
      }
      x += (targetX - x) * 0.16;
      y += (targetY - y) * 0.16;
      paint();
      if (Math.abs(targetX - x) + Math.abs(targetY - y) > 0.015) frame = requestAnimationFrame(tick);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch" || !allowed()) return;
      pointer = event;
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const away = () => {
      targetX = 0;
      targetY = 0;
      pointer = null;
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      if (!visible) {
        cancelAnimationFrame(frame);
        frame = 0;
        targetX = 0;
        targetY = 0;
        x = 0;
        y = 0;
        paint();
      }
    }, { threshold: 0.15 });
    observer.observe(node);
    document.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", away, { passive: true });
    return () => {
      observer.disconnect();
      document.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", away);
      cancelAnimationFrame(frame);
      node.style.removeProperty("--look-x");
      node.style.removeProperty("--look-y");
      node.style.removeProperty("--head-turn");
      node.style.removeProperty("--head-nod");
    };
  }, [interactive, paused, ready, reduced, state, suspended]);

  const artContent = (
    <span ref={art} className={styles.art} aria-hidden="true">
      <Image src="/site/work-os/studio-otto.svg" alt="" width={160} height={180} unoptimized />
    </span>
  );

  return (
    <div
      ref={host}
      className={`${styles.wrap} ${className ?? ""}`}
      data-mood={mood}
      data-state={state}
      data-ready={ready ? "true" : "false"}
      data-paused={paused || suspended ? "true" : "false"}
      data-reduced={reduced ? "true" : "false"}
      data-suspended={suspended ? "true" : "false"}
    >
      {interactive ? (
        <button
          ref={pet}
          type="button"
          className={styles.pet}
          onClick={() => triggerCelebrate(true)}
          aria-label={label}
        >
          {artContent}
        </button>
      ) : (
        <div className={styles.staticPet} aria-hidden="true">
          {artContent}
        </div>
      )}
      {interactive ? (
        <span className={styles.bubble} aria-live="polite">
          {bubble}
        </span>
      ) : null}
    </div>
  );
}
