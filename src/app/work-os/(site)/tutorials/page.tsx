import type { Metadata } from "next";
import Link from "next/link";
import { tutorialBySlug } from "@/modules/work-os/tutorials";
import { formatTutorialDuration } from "@/modules/work-os/tutorial-duration";
import LessonCover from "@/modules/work-os/marketing/LessonCover";
import SitePage from "@/modules/work-os/marketing/SitePage";
import TutorialLibrary from "@/modules/work-os/marketing/TutorialLibrary";
import page from "@/modules/work-os/marketing/site-page.module.css";
import styles from "@/modules/work-os/marketing/tutorials.module.css";

export const metadata: Metadata = {
  title: "Work OS tutorials",
  description: "Task-specific walkthroughs and one extended look at the Work OS desktop companion.",
  alternates: { canonical: "/tutorials" },
  openGraph: {
    title: "Work OS tutorials",
    description: "Task-specific walkthroughs and one extended look at the Work OS desktop companion.",
    url: "/tutorials",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Work OS by Wrazy" }],
  },
  robots: { index: false, follow: false },
};

export default function TutorialsPage() {
  const first = tutorialBySlug("getting-set-up");
  return (
    <SitePage current="/tutorials" sunX={700}>
      <div className={page.shell}>
        <header className={styles.hero}>
          <div className={styles.heroCopy}>
            <h1 className={page.display}>
              <span className={page.line}><span data-hero-line>See it. Do it.</span></span>{" "}
              <span className={page.line}><span data-hero-line><em>Back to work.</em></span></span>
            </h1>
            <p className={page.lede} data-hero-details>
              Eleven lessons filmed in the real app: ten that take under a minute each, and one extended look at a whole day. Every one has written steps too.
            </p>
          </div>
          {first ? (
            <Link className={styles.start} href={`/tutorials/${first.slug}`} data-hero-print>
              <span className={styles.startCover}><LessonCover tutorial={first} eager /></span>
              <span className={styles.startText}>
                <span>New to Work OS? Start here.</span>
                <strong>{first.title}</strong>
                <span className={styles.startMeta}>Watch, {formatTutorialDuration(first.duration)} <i aria-hidden="true">→</i></span>
              </span>
            </Link>
          ) : null}
        </header>
        <TutorialLibrary />
      </div>
    </SitePage>
  );
}
