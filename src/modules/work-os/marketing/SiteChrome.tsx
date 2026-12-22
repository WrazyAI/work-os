import Link from "next/link";
import Image from "next/image";
import { LandingMotionControl } from "./LandingMotion";
import { WORK_OS_SITE } from "./site";
import styles from "./site.module.css";

type ChromeTone = "light" | "dark" | "daylight";
type NavItem = { readonly label: string; readonly href: string };

export function SiteHeader({
  current,
  tone = "light",
  items = WORK_OS_SITE.nav,
}: {
  current: string;
  tone?: ChromeTone;
  items?: readonly NavItem[];
}) {
  const daylight = tone === "daylight";
  return (
    <>
      <a className={styles.skip} href="#main">Skip to content</a>
      <header
        className={`${styles.header} ${tone === "dark" ? styles.darkHeader : ""} ${daylight ? styles.daylightHeader : ""}`}
        data-site-header={tone}
      >
        <Link className={styles.brand} href={WORK_OS_SITE.home} aria-label="Work OS by Wrazy — home">
          <Image className={styles.mark} src="/site/work-os/work-os-mark.png" alt="" width={34} height={34} unoptimized />
          <span>{WORK_OS_SITE.product}</span>
          <span className={styles.byline}>{WORK_OS_SITE.byline}</span>
        </Link>
        {daylight ? (
          <>
            <nav className={styles.daylightNav} aria-label="Work OS site">
              {items.map((item) => (
                <Link key={item.href} href={item.href} aria-current={item.href === current ? "page" : undefined}>
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className={styles.daylightActions}>
              <LandingMotionControl className={styles.motionControl} />
              <a className={styles.workspace} href={WORK_OS_SITE.workspace}>
                Open workspace <span aria-hidden="true">↗</span>
              </a>
            </div>
          </>
        ) : (
          <nav className={styles.nav} aria-label="Work OS site">
            {items.map((item) => (
              <Link key={item.href} href={item.href} aria-current={item.href === current ? "page" : undefined}>
                {item.label}
              </Link>
            ))}
            <a className={styles.workspace} href={WORK_OS_SITE.workspace}>
              Open workspace <span aria-hidden="true">↗</span>
            </a>
            <a className={styles.back} href={WORK_OS_SITE.wrazyhq.href}>Wrazy HQ ↗</a>
          </nav>
        )}
      </header>
    </>
  );
}

export function SiteFooter({ tone = "light" }: { tone?: ChromeTone } = {}) {
  if (tone === "daylight") {
    return (
      <footer className={styles.daylightFooter} data-daylight-footer>
        <div className={styles.daylightFooterTop}>
          <div className={styles.daylightFooterBrand}>
            <Link className={styles.daylightFooterMark} href={WORK_OS_SITE.home}>
              <Image src="/site/work-os/work-os-mark.png" alt="" width={36} height={36} unoptimized />
              <span>Work OS <small>by Wrazy</small></span>
            </Link>
            <p>A calmer workday, from the first plan to the final report. Made for the Wrazy workday.</p>
          </div>
          <nav className={styles.daylightFooterNav} aria-label="Footer">
            <div>
              <span>Explore</span>
              <a href="#top">A day with Otto</a>
              <a href="#start-with-a-plan">Start with a plan</a>
              <a href="#inside-work-os">Inside Work OS</a>
              <Link href={WORK_OS_SITE.downloads}>Downloads</Link>
            </div>
            <div>
              <span>Learn</span>
              <Link href={WORK_OS_SITE.tutorials}>Tutorials</Link>
              <Link href="/tutorials/getting-set-up">Getting set up</Link>
              <Link href={WORK_OS_SITE.downloads}>Install help</Link>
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
        <div className={styles.daylightFooterBottom}>
          <span>© {new Date().getFullYear()} Wrazy HQ. Work OS is a Wrazy product.</span>
          <span>Windows &amp; macOS · Stable and Nightly builds</span>
        </div>
      </footer>
    );
  }
  return (
    <footer className={`${styles.footer} ${tone === "dark" ? styles.darkFooter : ""}`}>
      <span>Work OS. Made for the Wrazy workday.</span>
      <div className={styles.footerLinks}>
        <a href={WORK_OS_SITE.workspace}>Open your workspace</a>
        <a href={WORK_OS_SITE.privacy}>Privacy</a>
        <a href={WORK_OS_SITE.terms}>Terms</a>
        <a href={WORK_OS_SITE.wrazyhq.href}>Back to Wrazy HQ ↗</a>
      </div>
    </footer>
  );
}
