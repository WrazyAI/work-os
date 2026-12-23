import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { adjacentTutorials, tutorialBySlug, TUTORIALS } from "@/modules/work-os/tutorials";
import LessonCover from "@/modules/work-os/marketing/LessonCover";
import { lessonsIn, momentOf, inOtherVersions } from "@/modules/work-os/marketing/lessons";
import SitePage from "@/modules/work-os/marketing/SitePage";
import TutorialPlayer from "@/modules/work-os/marketing/TutorialPlayer";
import page from "@/modules/work-os/marketing/site-page.module.css";
import styles from "@/modules/work-os/marketing/tutorials.module.css";

export function generateStaticParams() {
  return TUTORIALS.map((tutorial) => ({ slug: tutorial.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const tutorial = tutorialBySlug((await params).slug);
  if (!tutorial) return { title: "Tutorial not found" };
  return {
    title: `${tutorial.title} — Work OS`,
    description: tutorial.summary,
    alternates: { canonical: `/tutorials/${tutorial.slug}` },
    robots: { index: false, follow: false },
  };
}

export default async function TutorialPage({ params }: { params: Promise<{ slug: string }> }) {
  const tutorial = tutorialBySlug((await params).slug);
  if (!tutorial) notFound();
  const published = tutorial.status === "published";
  const { previous, next } = adjacentTutorials(tutorial.slug);
  const moment = momentOf(tutorial.slug);
  const changes = inOtherVersions(tutorial.slug);

  return (
    <SitePage current="/tutorials" sunX={860}>
      <div className={page.shell}>
        <p className={styles.crumbLine}><Link className={page.crumbs} href="/tutorials"><span aria-hidden="true">← </span>All tutorials</Link></p>
        <header className={styles.lessonHead}>
          <h1 data-hero-intro>{tutorial.title}</h1>
          <p data-hero-details>{tutorial.summary}</p>
        </header>

        {published ? (
          <TutorialPlayer key={tutorial.slug} tutorial={tutorial} next={next ? { slug: next.slug, title: next.title } : null} />
        ) : (
          <div className={styles.pendingPanel} role="status">
            <strong>This film is in production.</strong>
            <p>The written steps below are ready now. The video will appear here once it is recorded and verified.</p>
          </div>
        )}

        <div className={styles.written}>
          <section aria-labelledby="steps-title">
            <h2 id="steps-title" className={page.heading}>Now <em>you try.</em></h2>
            <ol className={styles.steps}>
              {tutorial.steps.map((step) => <li key={step}>{step}</li>)}
            </ol>
          </section>
          <aside className={styles.margin} aria-label="About this lesson">
            <div className={styles.filmed}>
              <h3>If your app looks different</h3>
              {changes.length ? (
                <>
                  <ul>{changes.map((change) => <li key={change}>{change}</li>)}</ul>
                  <p>The film shows the newest app, so some screens may look different in yours.</p>
                </>
              ) : (
                <p>The film shows the newest app. The steps are the same in yours.</p>
              )}
            </div>
            <div className={styles.platformNote}>
              <h3>Good to know</h3>
              <p>{tutorial.platformNote}</p>
            </div>
          </aside>
        </div>

        <nav className={styles.onward} aria-label="More tutorials">
          {next ? (
            <Link className={styles.next} href={`/tutorials/${next.slug}`} aria-label={`Next tutorial: ${next.title}`}>
              <span className={styles.nextText}>
                <span>Next</span>
                <strong>{next.title}</strong>
                <span className={styles.nextSummary}>{next.summary}</span>
              </span>
              <span className={styles.nextCover}><LessonCover tutorial={next} /></span>
            </Link>
          ) : (
            <Link className={styles.next} href="/downloads">
              <span className={styles.nextText}>
                <span>That’s all eleven</span>
                <strong>Take Otto with you</strong>
                <span className={styles.nextSummary}>Get Work OS for Windows or macOS.</span>
              </span>
              <span className={styles.nextCover}><LessonCover tutorial={TUTORIALS[0]} /></span>
            </Link>
          )}
          <div className={styles.elsewhere}>
            {previous ? (
              <Link href={`/tutorials/${previous.slug}`} aria-label={`Previous tutorial: ${previous.title}`}>
                <span>Previous</span>
                <strong>{previous.title}</strong>
              </Link>
            ) : null}
            {lessonsIn(moment.id).filter((lesson) => ![tutorial.slug, previous?.slug, next?.slug].includes(lesson.slug)).map((lesson) => (
              <Link key={lesson.slug} href={`/tutorials/${lesson.slug}`}>
                <span>Also {moment.title.toLowerCase()}</span>
                <strong>{lesson.title}</strong>
              </Link>
            ))}
            {tutorial.slug !== "otto-extended" && next?.slug !== "otto-extended" ? (
              <Link href="/tutorials/otto-extended">
                <span>The whole day</span>
                <strong>A workday with Otto</strong>
              </Link>
            ) : null}
          </div>
        </nav>
      </div>
    </SitePage>
  );
}
