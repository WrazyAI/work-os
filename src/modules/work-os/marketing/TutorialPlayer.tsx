"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Tutorial } from "@/modules/work-os/tutorials";
import { formatChapterTime, formatTutorialDuration } from "@/modules/work-os/tutorial-duration";
import { seekTutorialChapter } from "@/modules/work-os/tutorial-chapters";
import { lessonParts } from "./lessons";
import SunArc from "./SunArc";
import styles from "./tutorial-player.module.css";

/** Make everything outside `node` unreachable and return a way back. Only
 * elements this call changed are restored. */
function isolate(node: HTMLElement): () => void {
  const changed: HTMLElement[] = [];
  for (let child: HTMLElement = node; child.parentElement && child !== document.body; child = child.parentElement) {
    for (const sibling of Array.from(child.parentElement.children)) {
      if (sibling === child || !(sibling instanceof HTMLElement) || sibling.inert || /^(SCRIPT|STYLE)$/.test(sibling.tagName)) continue;
      sibling.inert = true;
      changed.push(sibling);
    }
  }
  return () => { for (const element of changed) element.inert = false; };
}

/** The film with its own timed parts beside it. The list follows playback and
 * can move it; nothing here ever starts playback. */
export default function TutorialPlayer({ tutorial, next }: { tutorial: Tutorial; next: Pick<Tutorial, "slug" | "title"> | null }) {
  const player = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const [announcement, setAnnouncement] = useState("");
  const [time, setTime] = useState(0);
  const [started, setStarted] = useState(false);
  const [ended, setEnded] = useState(false);
  const [dark, setDark] = useState(false);

  const parts = lessonParts(tutorial);
  const total = tutorial.duration ?? 0;
  let active = -1;
  for (const [index, part] of parts.entries()) if (time + 0.05 >= part.start) active = index;
  const current = started ? Math.max(0, active) : -1;

  useEffect(() => {
    const node = stage.current;
    if (!dark || !node) return;
    const restore = isolate(node);
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const leave = (event: KeyboardEvent) => {
      // Escape belongs to native full screen first.
      if (event.key === "Escape" && !document.fullscreenElement) setDark(false);
    };
    document.addEventListener("keydown", leave);
    return () => {
      restore();
      document.documentElement.style.overflow = overflow;
      document.removeEventListener("keydown", leave);
    };
  }, [dark]);

  useEffect(() => {
    // Keep the current part in view inside the list only, never the page.
    // The list is hidden while the lights are down, so catch up afterwards.
    const box = list.current;
    const row = box?.children[current] as HTMLElement | undefined;
    if (!box || !row || box.scrollHeight <= box.clientHeight) return;
    box.scrollTop = row.offsetTop - box.offsetTop - (box.clientHeight - row.offsetHeight) / 2;
  }, [current, dark]);

  if (!tutorial.video || !tutorial.poster || !tutorial.captions) return null;

  return (
    <div className={styles.stage} ref={stage} data-dark={dark ? "true" : undefined}>
      <figure className={styles.figure}>
        <div className={styles.screen}>
          <video
            ref={player}
            controls
            playsInline
            preload="none"
            poster={tutorial.poster}
            aria-label={`${tutorial.title} walkthrough`}
            onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
            onSeeked={(event) => { setTime(event.currentTarget.currentTime); setStarted(true); setEnded(event.currentTarget.ended); }}
            onPlay={() => { setStarted(true); setEnded(false); }}
            onEnded={() => { setEnded(true); setAnnouncement(next ? `That’s the lesson. Up next: ${next.title}.` : "That’s the last lesson."); }}
          >
            <source src={tutorial.video} type="video/mp4" />
            <track kind="captions" src={tutorial.captions} srcLang="en" label="English" />
            Your browser cannot play this film. The written steps below cover all of it.
          </video>
        </div>
        <nav className={styles.panel} aria-label="Parts of this film">
          <div className={styles.dial}>
            <SunArc progress={total ? Math.min(1, time / total) : 0} marks={total ? parts.map((part) => part.start / total) : []} />
            <p><strong>{formatChapterTime(time)}</strong> of {formatChapterTime(total)}</p>
          </div>
          <ol ref={list}>
            {parts.map((chapter, index) => (
              <li key={chapter.start} data-current={index === current ? "true" : undefined}>
                <button type="button" aria-current={index === current ? "step" : undefined} onClick={() => {
                  if (!player.current) return;
                  seekTutorialChapter(player.current, chapter.start);
                  setEnded(false);
                  // Keyboard focus stays on the chosen part so the rest of the
                  // list is one Tab away; the live region confirms the seek.
                  setAnnouncement(`Starting part ${index + 1}, ${chapter.title}`);
                }}>
                  <span className={styles.time}>{formatChapterTime(chapter.start)}</span>
                  <span>
                    <strong>{chapter.title}</strong>
                    {chapter.detail ? <small>{chapter.detail}</small> : null}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          {next ? (
            <Link className={styles.upNext} href={`/tutorials/${next.slug}`} data-ready={ended ? "true" : undefined}>
              <span>Up next</span>
              <strong>{next.title}</strong>
              <i aria-hidden="true">→</i>
            </Link>
          ) : null}
        </nav>
        <p className={styles.srOnly} aria-live="polite">{announcement}</p>
        <figcaption>
          <span>{formatTutorialDuration(tutorial.duration)} with captions. The real desktop app, with made-up data.</span>
          <button type="button" aria-pressed={dark} onClick={() => setDark((value) => !value)}>
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
              {dark
                ? <g fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="10" cy="10" r="3.6" /><path d="M10 1.5v3M10 15.5v3M1.5 10h3M15.5 10h3M4 4l2.1 2.1M13.9 13.9 16 16M16 4l-2.1 2.1M6.1 13.9 4 16" /></g>
                : <path d="M15.8 12.6A6.7 6.7 0 0 1 7.4 4.2a6.7 6.7 0 1 0 8.4 8.4Z" fill="none" stroke="currentColor" strokeWidth="1.6" />}
            </svg>
            {dark ? "Lights up" : "Lights down"}
          </button>
        </figcaption>
      </figure>
    </div>
  );
}
