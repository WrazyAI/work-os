"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import type { Tutorial } from "@/modules/work-os/tutorials";
import { formatTutorialDuration } from "@/modules/work-os/tutorial-duration";
import LessonCover from "./LessonCover";
import { lessonMatches, lessonParts, lessonsIn, MOMENTS, type MomentId } from "./lessons";
import SunArc from "./SunArc";
import styles from "./tutorials.module.css";

function Lesson({ tutorial }: { tutorial: Tutorial }) {
  const published = tutorial.status === "published";
  const inner = (
    <>
      <LessonCover tutorial={tutorial} />
      <span className={styles.lessonText}>
        <strong>{tutorial.title}</strong>
        <span className={styles.lessonSummary}>{tutorial.summary}</span>
        <span className={styles.lessonMeta}>
          {published ? `${formatTutorialDuration(tutorial.duration)} film, ${lessonParts(tutorial).length} parts` : "Film in production. Written steps are ready."}
        </span>
      </span>
    </>
  );
  return <Link className={styles.lessonCard} href={`/tutorials/${tutorial.slug}`}>{inner}</Link>;
}

/** The lessons laid out along a working day, with a filter and a search that
 * reads the written steps as well as the titles. */
export default function TutorialLibrary() {
  const [moment, setMoment] = useState<MomentId | "all">("all");
  const [query, setQuery] = useState("");
  const searchId = useId();
  const root = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const searching = query.trim().length > 0;

  const groups = MOMENTS
    .filter((entry) => moment === "all" || entry.id === moment)
    .map((entry) => ({ entry, lessons: lessonsIn(entry.id).filter((lesson) => lessonMatches(lesson.slug, query)) }))
    .filter((group) => group.lessons.length > 0);
  const count = groups.reduce((total, group) => total + group.lessons.length, 0);
  const filtered = searching || moment !== "all";

  /** A shorter list starts at its top, even from halfway down the page. */
  function show(next: { moment?: MomentId | "all"; query?: string }) {
    if (next.moment !== undefined) setMoment(next.moment);
    if (next.query !== undefined) setQuery(next.query);
    if (root.current && root.current.getBoundingClientRect().top < 0) root.current.scrollIntoView({ block: "start", behavior: "instant" });
  }

  return (
    <section ref={root} aria-label="All lessons">
      <div className={styles.finder}>
        <div className={styles.moments} role="group" aria-label="Show lessons for">
          <button type="button" aria-pressed={moment === "all"} onClick={() => show({ moment: "all" })}>All</button>
          {MOMENTS.map((entry) => (
            <button key={entry.id} type="button" aria-pressed={moment === entry.id} onClick={() => show({ moment: entry.id })}>
              {entry.filter}
            </button>
          ))}
        </div>
        <div className={styles.search}>
          <label htmlFor={searchId}>Find a lesson</label>
          <input
            ref={search}
            id={searchId}
            type="search"
            value={query}
            placeholder="Try “clock out”"
            autoComplete="off"
            onChange={(event) => show({ query: event.target.value })}
          />
        </div>
      </div>
      <p className={styles.count} role="status">
        {!filtered ? "" : count === 0 ? "No lessons found" : `${count} ${count === 1 ? "lesson" : "lessons"}`}
      </p>

      {groups.map(({ entry, lessons }) => (
        <section key={entry.id} className={styles.moment} data-moment={entry.id} aria-labelledby={`moment-${entry.id}`}>
          <header className={styles.momentHead}>
            <div className={styles.momentArc}><SunArc progress={entry.arc} /></div>
            <h2 id={`moment-${entry.id}`}>{entry.title}</h2>
            <p>{entry.blurb}</p>
          </header>
          <ul className={styles.lessons} data-count={lessons.length}>
            {lessons.map((lesson) => <li key={lesson.slug}><Lesson tutorial={lesson} /></li>)}
          </ul>
        </section>
      ))}

      {count === 0 ? (
        <div className={styles.none}>
          <p><strong>No lesson covers that{moment === "all" ? "" : " here"} yet.</strong> Try a shorter word, or look through all eleven.</p>
          <button type="button" onClick={() => { show({ moment: "all", query: "" }); search.current?.focus(); }}>Show all lessons</button>
        </div>
      ) : null}
    </section>
  );
}
