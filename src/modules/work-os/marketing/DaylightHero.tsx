"use client";

import { useEffect, useRef, useState } from "react";
import DaylightLandscape from "./DaylightLandscape";
import DaylightOtto from "./DaylightOtto";
import { useLandingMotion } from "./LandingMotion";
import styles from "./daylight-hero.module.css";

const TIMES = [
  {
    id: "morning",
    label: "Morning",
    clock: "09:00",
    kicker: "Morning · set the tone",
    title: "Pick your first task.",
    body: "Set a focus for the day and choose what to tackle first.",
  },
  {
    id: "afternoon",
    label: "Afternoon",
    clock: "14:00",
    kicker: "Afternoon · keep the thread",
    title: "Check your recap.",
    body: "Confirm what happened or add the context Otto missed.",
  },
  {
    id: "evening",
    label: "Evening",
    clock: "17:30",
    kicker: "Evening · close the loop",
    title: "Make the report yours.",
    body: "Review the draft, adjust the details and decide when to send it.",
  },
] as const;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export default function DaylightHero() {
  const [time, setTime] = useState(0);
  const { paused, reduced } = useLandingMotion();
  const print = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const node = print.current;
    if (!node) return;
    let visible = true;
    const sync = () => setInView(visible && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      sync();
    }, { threshold: 0.04 });
    observer.observe(node);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  useEffect(() => {
    const node = print.current;
    if (!node) return;
    const layers = ["sky", "clouds", "far", "mid", "front"] as const;
    const depth = { sky: 2.2, clouds: 4.2, far: 5.2, mid: 7.4, front: 10.5 } as const;
    const clear = () => {
      for (const layer of layers) {
        node.style.removeProperty(`--p-${layer}-x`);
        node.style.removeProperty(`--p-${layer}-y`);
      }
    };
    if (paused || reduced || !inView) {
      clear();
      return;
    }
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    if (!fine.matches) return;
    let frame = 0;
    let pointer: PointerEvent | null = null;
    let targetX = 0;
    let targetY = 0;
    let x = 0;
    let y = 0;

    const paint = () => {
      for (const layer of layers) {
        const strength = depth[layer];
        node.style.setProperty(`--p-${layer}-x`, `${(-x * strength).toFixed(2)}px`);
        node.style.setProperty(`--p-${layer}-y`, `${(-y * strength * 0.6).toFixed(2)}px`);
      }
    };
    const allowed = () => inView && !document.hidden && !paused && !reduced && fine.matches;
    const tick = () => {
      frame = 0;
      if (!allowed()) return;
      if (pointer) {
        const box = node.getBoundingClientRect();
        targetX = clamp((pointer.clientX - (box.left + box.width / 2)) / Math.max(box.width / 2, 1), -1, 1);
        targetY = clamp((pointer.clientY - (box.top + box.height / 2)) / Math.max(box.height / 2, 1), -1, 1);
        pointer = null;
      }
      x += (targetX - x) * 0.12;
      y += (targetY - y) * 0.12;
      paint();
      if (Math.abs(targetX - x) + Math.abs(targetY - y) > 0.01) frame = requestAnimationFrame(tick);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch" || !allowed()) return;
      pointer = event;
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const leave = () => {
      targetX = 0;
      targetY = 0;
      pointer = null;
      if (!frame) frame = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      cancelAnimationFrame(frame);
      clear();
    };
  }, [inView, paused, reduced]);

  const current = TIMES[time]!;
  const ambientPaused = paused || reduced || !inView;

  return (
    <section className={styles.hero} id="top" aria-labelledby="hero-title">
      <div className={styles.heroInner}>
        <div className={styles.copy}>
          <p className={styles.eyebrow} data-hero-intro>
            <span className={styles.eyebrowDot} aria-hidden="true" />
            Work OS / Desktop companion
          </p>
          <h1 id="hero-title" className={styles.title}>
            <span className={styles.titleLine}><span data-hero-line>A day</span></span>
            <span className={styles.titleLine}><span data-hero-line>with <em className={styles.ottoWord}>Otto.</em></span></span>
          </h1>
          <div className={styles.details} data-hero-details>
            <p className={styles.lede}>
              Plan your work, check in along the way and finish with a report you&rsquo;ve reviewed. Otto keeps you company on your desktop.
            </p>
            <div className={styles.actions}>
              <a className={styles.cta} href="/work-os/downloads">
                Get Work OS <span aria-hidden="true">↓</span>
              </a>
              <a className={styles.under} href="#inside-work-os">
                See inside <span aria-hidden="true">↘</span>
              </a>
            </div>
            <p className={styles.small}>Available for Windows and macOS · Your existing Wrazy account.</p>
          </div>
        </div>

        <div className={styles.clock} data-scroll-parallax data-scroll-from="1" data-scroll-to="-4">
          <div className={styles.printWrap}>
            <div
              ref={print}
              className={styles.print}
              data-time={current.id}
              data-hero-print
              data-ambient-paused={ambientPaused ? "true" : "false"}
            >
              <div className={styles.meta}>
                <span>Fig. 01 / My Day</span>
                <time>{current.clock}</time>
              </div>
              <DaylightLandscape />
              <div className={styles.otto}>
                <DaylightOtto mood={current.id} />
              </div>
              <div className={styles.caption} aria-live="polite" data-hero-caption>
                <div key={current.id} className={styles.captionInner}>
                  <span className={styles.captionKicker}>{current.kicker}</span>
                  <strong>{current.title}</strong>
                  <span className={styles.captionBody}>{current.body}</span>
                </div>
              </div>
            </div>
          </div>
          <div className={styles.controls} data-hero-control>
            <div className={styles.hours} role="group" aria-label="Time of day">
              {TIMES.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={index === time}
                  onClick={() => setTime(index)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <label className={styles.scrub}>
              <span>Scrub the day</span>
              <input
                type="range"
                min={0}
                max={2}
                step={1}
                value={time}
                onChange={(event) => setTime(Number(event.target.value))}
                aria-label="Scrub through the day"
                aria-valuetext={current.label}
              />
            </label>
          </div>
          <p className={styles.sceneNote}>
            <span>Fig. 01</span> · Printed in your browser · Sample day, local only
          </p>
        </div>
      </div>
    </section>
  );
}
