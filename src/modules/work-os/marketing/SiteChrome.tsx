import Link from "next/link";
import Image from "next/image";
import { LandingMotionControl } from "./LandingMotion";
import { WORK_OS_SITE } from "./site";
import { RELEASE_NOTES_PATH } from "./site-pages";
import PlatformMark from "./PlatformMark";
import styles from "./site.module.css";

type NavItem = { readonly label: string; readonly href: string };

export function SiteHeader({
  current,
  items = WORK_OS_SITE.nav,
}: {
  current: string;
  items?: readonly NavItem[];
}) {
  return (
    <>
      <a className={styles.skip} href="#main">Skip to content</a>
      <header className={styles.header} data-site-header>
        <Link className={styles.brand} href={WORK_OS_SITE.home} aria-label="Work OS by Wrazy — home">
          <Image className={styles.mark} src="/site/work-os/work-os-mark.png" alt="" width={34} height={34} loading="eager" unoptimized />
          <span>{WORK_OS_SITE.product}</span>
          <span className={styles.byline}>{WORK_OS_SITE.byline}</span>
        </Link>
        <nav className={styles.nav} aria-label="Work OS site">
          {items.map((item) => (
            <Link key={item.href} href={item.href} aria-current={item.href === current ? "page" : undefined}>
              {item.label}
            </Link>
          ))}
        </nav>
        <div className={styles.actions}>
          <LandingMotionControl className={styles.motionControl} />
          <a className={styles.workspace} href={WORK_OS_SITE.workspace}>
            Open workspace <span aria-hidden="true">↗</span>
          </a>
        </div>
      </header>
    </>
  );
}

/** The dusk footer. In-page landing anchors are rooted so they also work from
 * every other public page. */
export function SiteFooter() {
  return (
    <footer className={styles.footer} data-daylight-footer>
      <div className={styles.footerTop}>
        <div className={styles.footerBrand}>
          <Link className={styles.footerMark} href={WORK_OS_SITE.home}>
            <Image src="/site/work-os/work-os-mark.png" alt="" width={36} height={36} unoptimized />
            <span>Work OS <small>by Wrazy</small></span>
          </Link>
          <p>A calmer workday, from the first plan to the final report. Made for the Wrazy workday.</p>
        </div>
        <nav className={styles.footerNav} aria-label="Footer">
          <div>
            <span>Explore</span>
            <Link href="/#top">A day with Otto</Link>
            <Link href="/#start-with-a-plan">Start with a plan</Link>
            <Link href="/#inside-work-os">Inside Work OS</Link>
            <Link href={WORK_OS_SITE.downloads}>Downloads</Link>
            <Link href={RELEASE_NOTES_PATH}>Release notes</Link>
          </div>
          <div>
            <span>Learn</span>
            <Link href={WORK_OS_SITE.tutorials}>Tutorials</Link>
            <Link href="/tutorials/getting-set-up">Getting set up</Link>
            <Link href="/downloads/thank-you/windows"><PlatformMark platform="windows" />Install on Windows</Link>
            <Link href="/downloads/thank-you/macos"><PlatformMark platform="macos" />Install on macOS</Link>
            <a href={WORK_OS_SITE.workspace}>Open workspace ↗</a>
          </div>
          <div>
            <span>Wrazy</span>
            <a href={WORK_OS_SITE.privacy}>Privacy</a>
            <a href={WORK_OS_SITE.terms}>Terms</a>
            <a href={WORK_OS_SITE.wrazyhq.href}>Wrazy HQ ↗</a>
            <a href="mailto:info@wrazyhq.com">Support</a>
          </div>
        </nav>
      </div>
      <div className={styles.footerBottom}>
        <span>© {new Date().getFullYear()} Wrazy HQ. Work OS is a Wrazy product.</span>
        <span>Windows &amp; macOS · Stable and Nightly builds</span>
      </div>
    </footer>
  );
}
