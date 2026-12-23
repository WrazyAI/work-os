import type { Metadata } from "next";
import Link from "next/link";
import { getReleaseCatalog } from "@/lib/work-os-release-catalog";
import { checksumsHref, downloadGuidePath } from "@/modules/work-os/marketing/download-guides";
import DownloadChooser from "@/modules/work-os/marketing/DownloadChooser";
import DownloadLink from "@/modules/work-os/marketing/DownloadLink";
import MoonMark from "@/modules/work-os/marketing/MoonMark";
import { formatFileSize, formatReleaseDate } from "@/modules/work-os/marketing/release-info";
import { RELEASE_NOTES_PATH } from "@/modules/work-os/marketing/site-pages";
import PlatformMark from "@/modules/work-os/marketing/PlatformMark";
import SitePage from "@/modules/work-os/marketing/SitePage";
import WarningMark from "@/modules/work-os/marketing/WarningMark";
import page from "@/modules/work-os/marketing/site-page.module.css";
import styles from "@/modules/work-os/marketing/downloads.module.css";

const description = "Download the Work OS desktop companion for Windows or macOS. Keep your workday, plans and end-of-day updates together.";

export const metadata: Metadata = {
  title: "Download Work OS by Wrazy",
  description,
  alternates: { canonical: "/downloads" },
  openGraph: {
    title: "Download Work OS by Wrazy",
    description,
    url: "/downloads",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Work OS by Wrazy" }],
  },
  twitter: {
    title: "Download Work OS by Wrazy",
    description,
    card: "summary_large_image",
    images: ["/opengraph-image"],
  },
  robots: { index: false, follow: false },
};

/** Versions and sizes follow the published releases without a redeploy. */
export const revalidate = 300;

const NOTES_ON_PAGE = 5;

export default async function DownloadsPage() {
  const catalog = await getReleaseCatalog();
  const stable = catalog?.files.stable ?? null;
  const nightly = catalog?.files.nightly ?? null;
  const latest = catalog?.entries.find((entry) => entry.channel === "stable") ?? null;
  const notes = latest?.sections.flatMap((section) => section.notes) ?? [];
  // A Mac Nightly only exists when a batch needs one; otherwise the same
  // button serves the newest Mac build, which is Stable.
  const macNightlyIsStable = nightly?.macos?.channel === "stable";

  return (
    <SitePage
      current="/downloads"
      sunX={930}
      night={(
        <section className={`${page.shell} ${styles.nightly}`} aria-labelledby="developer-builds-title">
          <div className={styles.nightlyCopy}>
            <h2 id="developer-builds-title" className={page.heading}>Developer builds (Nightly)</h2>
            <p>
              Nightly gets new work before it is promoted to Stable, so parts of it can break. If you use Work OS to run your workday, stay on Stable.
            </p>
            <div className={styles.nightlyActions}>
              <DownloadLink className={styles.nightlyButton} platform="windows" channel="nightly">
                <span><PlatformMark platform="windows" />Download Nightly for Windows</span>
                {nightly?.windows ? <small>{nightly.windows.version} · {formatReleaseDate(nightly.windows.publishedAt)}</small> : null}
              </DownloadLink>
              <DownloadLink className={styles.nightlyButton} platform="macos" channel="nightly">
                <span><PlatformMark platform="macos" />Download Nightly for macOS</span>
                {nightly?.macos ? <small>{nightly.macos.version}{macNightlyIsStable ? " · same as Stable" : ` · ${formatReleaseDate(nightly.macos.publishedAt)}`}</small> : null}
              </DownloadLink>
            </div>
            <p className={styles.nightlyNote}>
              {macNightlyIsStable
                ? "There is no newer Nightly for Mac right now, so that button gives you the current Stable build. "
                : "Nightly ships for Windows first. A Mac build is added when a change needs one. "}
              To keep getting Nightly updates after you install, open <strong>Settings → General → Release channel</strong> and choose <strong>Nightly</strong>.
            </p>
          </div>
          <MoonMark />
        </section>
      )}
    >
      <section className={`${page.shell} ${styles.hero}`} aria-labelledby="downloads-title">
        <div className={styles.intro}>
          <h1 id="downloads-title" className={page.display}>
            <span className={page.line}><span data-hero-line>Get</span></span>{" "}
            <span className={page.line}><span data-hero-line><em>Work OS.</em></span></span>
          </h1>
          <div className={styles.introCopy} data-hero-details>
            <p className={page.lede}>One app on your desktop for your plan, your check-ins and your end-of-day report. Otto comes with it.</p>
            <Link className={page.link} href="/tutorials/getting-set-up">First time? Watch how to set it up <span aria-hidden="true">→</span></Link>
          </div>
        </div>
        <div data-hero-print>
          <DownloadChooser files={stable} />
        </div>
        <aside className={styles.warning} aria-label="Installation warning" data-hero-control>
          <WarningMark size={30} />
          <p><strong>Expect a security warning.</strong> This internal build is unsigned, so Windows, macOS or your antivirus may pause or block it. The install guide opens with your download and shows what is safe to allow.</p>
          <span className={styles.warningLinks}>
            <Link href={downloadGuidePath("windows")}><PlatformMark platform="windows" />Windows guide</Link>
            <Link href={downloadGuidePath("macos")}><PlatformMark platform="macos" />macOS guide</Link>
          </span>
        </aside>
      </section>

      <section className={`${page.shell} ${styles.after}`} aria-labelledby="after-title">
        <h2 id="after-title" className={page.heading}>Then it’s <em>three small steps.</em></h2>
        <ol className={styles.steps}>
          <li data-motion-reveal>
            <h3>The guide opens</h3>
            <p>Your download starts and the install guide for that computer opens beside it. Read the warning at the top first.</p>
          </li>
          <li data-motion-reveal>
            <h3>You check the file</h3>
            <p>The guide compares your installer with the published checksum, then walks you through each security prompt.</p>
          </li>
          <li data-motion-reveal>
            <h3>You sign in</h3>
            <p>Sign in through your browser and approve the computer. Otto is on your desktop from then on.</p>
          </li>
        </ol>
      </section>

      <section className={`${page.shell} ${styles.compare}`} aria-labelledby="compare-title">
        <h2 id="compare-title" className={page.heading}>Windows and macOS, <em>side by side.</em></h2>
        <div className={styles.tableFrame} data-motion-reveal>
          <table className={styles.table}>
            <thead>
              <tr><td /><th scope="col"><PlatformMark platform="windows" />Windows</th><th scope="col"><PlatformMark platform="macos" />macOS</th></tr>
            </thead>
            <tbody>
              <tr><th scope="row">Runs on</th><td>64-bit Windows</td><td>macOS 12 or newer, Intel and Apple silicon</td></tr>
              {stable?.windows && stable.macos ? (
                <>
                  <tr><th scope="row">Stable version</th><td>{stable.windows.version}</td><td>{stable.macos.version}</td></tr>
                  <tr><th scope="row">Released</th><td>{formatReleaseDate(stable.windows.publishedAt)}</td><td>{formatReleaseDate(stable.macos.publishedAt)}</td></tr>
                </>
              ) : null}
              <tr>
                <th scope="row">Installer</th>
                <td>.exe{stable?.windows ? `, ${formatFileSize(stable.windows.bytes)}` : ""}</td>
                <td>.dmg{stable?.macos ? `, ${formatFileSize(stable.macos.bytes)}` : ""}</td>
              </tr>
              <tr><th scope="row">Clocking in</th><td>From Work OS itself</td><td>From the Worktivity app for Mac</td></tr>
              <tr>
                <th scope="row">Install guide</th>
                <td><Link href={downloadGuidePath("windows")}>Install on Windows</Link></td>
                <td><Link href={downloadGuidePath("macos")}>Install on macOS</Link></td>
              </tr>
              <tr>
                <th scope="row">Checksums</th>
                <td><a href={checksumsHref("windows")}>SHA-256 for Windows</a></td>
                <td><a href={checksumsHref("macos")}>SHA-256 for macOS</a></td>
              </tr>
              <tr>
                <th scope="row">Get it</th>
                <td><DownloadLink platform="windows">Download the .exe</DownloadLink></td>
                <td><DownloadLink platform="macos">Download the .dmg</DownloadLink></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className={`${page.shell} ${styles.news}`} aria-labelledby="news-title">
        <div>
          <h2 id="news-title" className={page.heading}>
            {latest ? <>What’s new in <em>{latest.version}</em></> : <>What’s <em>new</em></>}
          </h2>
          <Link className={page.cta} href={RELEASE_NOTES_PATH}>All release notes <span aria-hidden="true">→</span></Link>
        </div>
        <div className={styles.letter} data-motion-reveal>
          {latest && notes.length ? (
            <>
              <p className={styles.letterHead}><span>Stable {latest.version}</span><span>{formatReleaseDate(latest.publishedAt)}</span></p>
              <ul>{notes.slice(0, NOTES_ON_PAGE).map((note) => <li key={note}>{note}</li>)}</ul>
              {notes.length > NOTES_ON_PAGE ? <p className={styles.letterMore}>And {notes.length - NOTES_ON_PAGE} more in the release notes.</p> : null}
            </>
          ) : (
            <p className={styles.letterEmpty}>Release details aren’t loading right now. The download still gives you the newest Stable build, and Work OS shows what changed after each update.</p>
          )}
        </div>
      </section>
    </SitePage>
  );
}
