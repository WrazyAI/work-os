"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { publishedTutorials, type Tutorial } from "@/modules/work-os/tutorials";
import { formatChapterTime, formatTutorialDuration } from "@/modules/work-os/tutorial-duration";
import { seekTutorialChapter } from "@/modules/work-os/tutorial-chapters";
import shared from "./landing.module.css";
import styles from "./daylight-films.module.css";

const FILMS = publishedTutorials();
const DEFAULT_SLUG = "otto-extended";

export default function DaylightFilms() {
  const [activeSlug, setActiveSlug] = useState(() => FILMS.find((film) => film.slug === DEFAULT_SLUG)?.slug ?? FILMS[0]?.slug ?? "");
  const [activeChapter, setActiveChapter] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const active = FILMS.find((film) => film.slug === activeSlug) ?? FILMS[0];

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const button = list.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
    if (!button) return;
    const listRect = list.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    const target = list.scrollTop + (buttonRect.top - listRect.top)
      - (list.clientHeight - buttonRect.height) / 2;
    list.scrollTop = Math.max(0, Math.min(target, list.scrollHeight - list.clientHeight));
  }, [activeSlug]);

  if (!active) return null;

  const chapters = active.chapters ?? [];
  const selectedIndex = FILMS.findIndex((film) => film.slug === active.slug);
  const hasMedia = Boolean(active.video && active.poster && active.captions);

  function selectFilm(slug: Tutorial["slug"]) {
    if (slug === activeSlug) return;
    setActiveSlug(slug);
    setActiveChapter(0);
    setAnnouncement("");
  }

  function jumpToChapter(start: number, index: number, title: string) {
    const player = video.current;
    if (!player) return;
    seekTutorialChapter(player, start);
    setActiveChapter(index);
    setAnnouncement(`Starting part ${String(index + 1).padStart(2, "0")}, ${title}.`);
  }

  function followPlayback() {
    const player = video.current;
    if (!player || !chapters.length) return;
    const at = player.currentTime + 0.05;
    let next = 0;
    for (let index = 0; index < chapters.length; index += 1) {
      if (at >= chapters[index]!.start) next = index;
    }
    setActiveChapter((previous) => (previous === next ? previous : next));
  }

  return (
    <section className={styles.films} id="learn-the-product" aria-labelledby="films-title">
      <div className={shared.shell}>
        <header className={styles.head} data-motion-reveal>
          <p className={`${shared.eyebrow} ${styles.eyebrow}`}>
            <span className={`${shared.eyebrowDot} ${styles.cobaltDot}`} aria-hidden="true" />
            06 / Learn the product
          </p>
          <h2 id="films-title">See the clicks. <em>Get on with it.</em></h2>
          <p className={styles.intro}>
            Short lessons from the actual desktop app. Pick the workflow you need, watch the part that matters and head back to your day.
          </p>
        </header>

        <div className={styles.grid} data-motion-reveal>
          <article className={styles.feature} aria-label="Featured tutorial film">
            <div className={styles.videoFrame}>
              {hasMedia ? (
                <video
                  key={active.slug}
                  ref={video}
                  controls
                  playsInline
                  preload="none"
                  poster={active.poster ?? undefined}
                  aria-label={`${active.title} walkthrough`}
                  onTimeUpdate={followPlayback}
                >
                  <source src={active.video ?? undefined} type="video/mp4" />
                  <track kind="captions" src={active.captions ?? undefined} srcLang="en" label="English" />
                  Your browser cannot play this film. The written steps on the lesson page cover every step.
                </video>
              ) : (
                <div className={styles.videoFallback}>
                  <span className={shared.mono}>Film coming soon</span>
                  <p>{active.summary}</p>
                </div>
              )}
              <span className={styles.filmStamp}>
                <span className={shared.mono}>Demonstration data</span>
                <span className={shared.mono}>{formatTutorialDuration(active.duration)}</span>
              </span>
            </div>

            <div className={styles.featureBody}>
              <div className={styles.featureHead}>
                <div>
                  <span className={`${shared.mono} ${styles.featureKicker}`}>
                    {selectedIndex === 0 ? "Now showing" : `Lesson ${String(selectedIndex + 1).padStart(2, "0")}`} / {formatTutorialDuration(active.duration)}
                  </span>
                  <h3>{active.title}</h3>
                </div>
                <Link className={styles.lessonLink} href={`/work-os/tutorials/${active.slug}`}>
                  Open the lesson <span aria-hidden="true">↗</span>
                </Link>
              </div>
              <p className={styles.summary}>{active.summary}</p>

              {chapters.length ? (
                <div className={styles.chapterBlock}>
                  <div className={styles.chapterHead}>
                    <span className={shared.mono}>Parts of this film</span>
                    <span className={shared.mono}>{chapters.length} chapters</span>
                  </div>
                  <ol className={styles.chapterList}>
                    {chapters.map((chapter, index) => (
                      <li key={chapter.start}>
                        <button
                          type="button"
                          aria-current={index === activeChapter ? "true" : undefined}
                          onClick={() => jumpToChapter(chapter.start, index, chapter.title)}
                        >
                          <span>{String(index + 1).padStart(2, "0")}</span>
                          <strong>{chapter.title}</strong>
                          <time>{formatChapterTime(chapter.start)}</time>
                        </button>
                      </li>
                    ))}
                  </ol>
                  <p className={styles.chapterStatus} aria-live="polite">{announcement}</p>
                </div>
              ) : null}

              <p className={styles.platformNote}>{active.platformNote}</p>
            </div>
          </article>

          <aside className={styles.library} aria-label="Tutorial film library">
            <header>
              <span className={shared.mono}>The field guide</span>
              <span className={shared.mono}>{FILMS.length} lessons</span>
            </header>
            <ol ref={listRef} className={styles.lessonList}>
              {FILMS.map((film, index) => (
                <li key={film.slug}>
                  <button
                    type="button"
                    className={styles.lessonButton}
                    aria-pressed={film.slug === active.slug}
                    onClick={() => selectFilm(film.slug)}
                  >
                    <span className={styles.lessonNum} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                    <span className={styles.lessonCopy}>
                      <strong>{film.title}</strong>
                      <small>
                        {formatTutorialDuration(film.duration)}
                        {film.chapters?.length ? ` · ${film.chapters.length} parts` : " · Short film"}
                      </small>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            <footer>
              <Link href="/work-os/tutorials">Browse all lessons <span aria-hidden="true">↗</span></Link>
              <span>Captions included</span>
            </footer>
          </aside>
        </div>
      </div>
    </section>
  );
}
