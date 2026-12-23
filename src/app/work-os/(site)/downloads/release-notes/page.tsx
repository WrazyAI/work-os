import type { Metadata } from "next";
import Link from "next/link";
import { getReleaseCatalog } from "@/lib/work-os-release-catalog";
import ReleaseLog from "@/modules/work-os/marketing/ReleaseLog";
import { RELEASE_NOTES_PATH } from "@/modules/work-os/marketing/site-pages";
import SitePage from "@/modules/work-os/marketing/SitePage";
import page from "@/modules/work-os/marketing/site-page.module.css";
import styles from "@/modules/work-os/marketing/release-log.module.css";

const description = "What changed in recent releases of the Work OS desktop companion.";

export const metadata: Metadata = {
  title: "Work OS release notes",
  description,
  alternates: { canonical: RELEASE_NOTES_PATH },
  openGraph: {
    title: "Work OS release notes",
    description,
    url: RELEASE_NOTES_PATH,
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Work OS by Wrazy" }],
  },
  robots: { index: false, follow: false },
};

export const revalidate = 300;

export default async function ReleaseNotesPage() {
  const catalog = await getReleaseCatalog();
  return (
    <SitePage current="/downloads" sunX={760}>
      <div className={page.shell}>
        <header className={styles.head}>
          <p><Link className={page.crumbs} href="/downloads"><span aria-hidden="true">← </span>All downloads</Link></p>
          <h1 className={page.title}>
            <span className={page.line}><span data-hero-line>What changed,</span></span>{" "}
            <span className={page.line}><span data-hero-line><em>release by release.</em></span></span>
          </h1>
          <p className={page.lede} data-hero-details>Stable updates reach everyone. Nightly builds get the same work a few days earlier, for testing.</p>
        </header>
        {catalog?.entries.length ? (
          <ReleaseLog entries={catalog.entries} current={catalog.files.stable.windows?.version ?? null} />
        ) : (
          <p className={styles.unavailable} role="status">
            The release notes aren’t loading right now. Try again in a few minutes. Work OS also shows what changed after each update.
          </p>
        )}
      </div>
    </SitePage>
  );
}
