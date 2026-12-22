"use client";

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from "react";
import Image from "next/image";
import shared from "./landing.module.css";
import styles from "./daylight-tour.module.css";

const SLIDES = [
  {
    id: "my-day",
    label: "My Day",
    eyebrow: "01 / Plan the day",
    title: "Start with the day in view.",
    description: "See your focus, your working time and the tasks in front of you on one calm Paper Trail desk.",
    src: "/site/work-os/daylight/my-day.webp",
    width: 1440,
    height: 900,
    alt: "Work OS Paper Trail My Day with on-shift status, today's focus card and sample tasks on desktop; demonstration data",
  },
  {
    id: "tasks",
    label: "Tasks",
    eyebrow: "02 / Open your list",
    title: "Pick the next move.",
    description: "The printed task ledger keeps today's focus and the lime Up next ticket beside your open work.",
    src: "/site/work-os/daylight/tasks.webp",
    width: 1440,
    height: 900,
    alt: "Work OS Paper Trail Tasks with a lime Up next ticket, cobalt focus card and sample task ledger; demonstration data",
  },
  {
    id: "task-details",
    label: "Task details",
    eyebrow: "03 / Look closer",
    title: "Open the work behind a task.",
    description: "Read the context, check subtasks and gather completion evidence before you decide a task is done.",
    src: "/site/work-os/daylight/task-details.webp",
    width: 1440,
    height: 900,
    alt: "Work OS Paper Trail task details drawer with subtasks, evidence and a mark complete action; demonstration data",
  },
  {
    id: "eod-review",
    label: "EOD review",
    eyebrow: "04 / Review the day",
    title: "Turn the day into a draft.",
    description: "Completed work, your notes and recorded context become an editable end-of-day report. You review every line before submitting.",
    src: "/site/work-os/daylight/eod-review.webp",
    width: 1440,
    height: 900,
    alt: "Work OS Paper Trail EOD review with a summary and completed, in-progress and next sections; demonstration data",
  },
  {
    id: "eod-report",
    label: "Finished report",
    eyebrow: "05 / Read the record",
    title: "A report that reads like a letter.",
    description: "The finished report gathers the summary, completed work, what is moving and the evidence behind it in one readable document.",
    src: "/site/work-os/daylight/eod-report.webp",
    width: 1440,
    height: 1330,
    alt: "Work OS Paper Trail finished end-of-day report with summary, completed today, in progress, next and recorded evidence; demonstration data",
  },
] as const;

export default function DaylightTour() {
  const [active, setActive] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const current = SLIDES[active]!;

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    const onClose = () => {
      setDialogOpen(false);
      openButton.current?.focus();
    };
    node.addEventListener("close", onClose);
    return () => node.removeEventListener("close", onClose);
  }, []);

  useEffect(() => {
    if (!dialogOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [dialogOpen]);

  function select(index: number) {
    const next = (index + SLIDES.length) % SLIDES.length;
    setActive(next);
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      select(active - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      select(active + 1);
    }
  }

  function openDialog() {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    setDialogOpen(true);
  }

  function closeDialog() {
    dialog.current?.close();
  }

  function onDialogClick(event: ReactMouseEvent<HTMLDialogElement>) {
    if (event.target === dialog.current) closeDialog();
  }

  return (
    <section id="inside-work-os" className={styles.tour} aria-labelledby="tour-title">
      <div className={shared.shell}>
        <header className={styles.head} data-motion-reveal>
          <p className={`${shared.eyebrow} ${styles.eyebrow}`}>
            <span className={`${shared.eyebrowDot} ${styles.orangeDot}`} aria-hidden="true" />
            05 / Inside Work OS
          </p>
          <h2 id="tour-title">Inside <em>Work OS.</em></h2>
          <p className={styles.intro}>
            A closer look at the real Paper Trail desktop app, captured with demonstration data. Pick a chapter, move with the arrows and enlarge any screen.
          </p>
        </header>

        <div className={styles.stage} onKeyDown={onKeyDown} data-tour>
          <div className={styles.chapters}>
            <ol className={styles.chapterList} aria-label="Product tour chapters">
              {SLIDES.map((slide, index) => (
                <li key={slide.id}>
                  <button
                    type="button"
                    className={styles.chapterButton}
                    aria-pressed={index === active}
                    onClick={() => select(index)}
                  >
                    <span className={styles.chapterNum} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                    <span>{slide.label}</span>
                  </button>
                </li>
              ))}
            </ol>

            <div className={styles.chapterDetail} aria-live="polite">
              <div key={current.id} className={styles.detailInner}>
                <span className={shared.mono}>{current.eyebrow}</span>
                <h3>{current.title}</h3>
                <p>{current.description}</p>
              </div>
            </div>

            <div className={styles.tourControls}>
              <button type="button" onClick={() => select(active - 1)} aria-label="Previous chapter">←</button>
              <output aria-live="polite">{String(active + 1).padStart(2, "0")} / {String(SLIDES.length).padStart(2, "0")}</output>
              <button type="button" onClick={() => select(active + 1)} aria-label="Next chapter">→</button>
            </div>
          </div>

          <div className={styles.screenWrap} data-scroll-parallax data-scroll-from="2" data-scroll-to="-3">
            <div className={styles.screen}>
              <button
                ref={openButton}
                type="button"
                className={styles.zoom}
                onClick={openDialog}
                aria-label={`Enlarge screenshot: ${current.title}`}
              >
                <span className={styles.screenImage} key={current.id}>
                  <Image
                    src={current.src}
                    alt={current.alt}
                    fill
                    sizes="(max-width: 900px) 100vw, 760px"
                    style={{ objectFit: "cover", objectPosition: "top center" }}
                  />
                </span>
                <span className={styles.expandLabel}>Expand <span aria-hidden="true">⤢</span></span>
              </button>
            </div>
            <div className={styles.captionRow}>
              <span>Actual Paper Trail desktop app · Demonstration data</span>
              <span aria-hidden="true">Fig. 02–06</span>
            </div>
          </div>
        </div>
      </div>

      <dialog
        ref={dialog}
        className={styles.lightbox}
        aria-label="Enlarged product screenshot"
        onClick={onDialogClick}
      >
        <div className={styles.lightboxPanel}>
          <header>
            <div>
              <span className={shared.mono}>{current.eyebrow}</span>
              <strong>{current.title}</strong>
            </div>
            <button ref={closeButton} type="button" onClick={closeDialog} aria-label="Close enlarged screenshot">×</button>
          </header>
          <div className={styles.lightboxImage}>
            <Image
              src={current.src}
              alt={current.alt}
              width={current.width}
              height={current.height}
              sizes="94vw"
            />
          </div>
          <footer>
            <p>{current.description}</p>
            <span>Demonstration data</span>
          </footer>
        </div>
      </dialog>
    </section>
  );
}
