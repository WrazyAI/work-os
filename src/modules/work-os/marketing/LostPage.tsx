import Link from "next/link";
import DaylightOtto from "./DaylightOtto";
import SitePage from "./SitePage";
import page from "./site-page.module.css";
import styles from "./lost.module.css";

const PATHS = [
  { href: "/", title: "Back to the start", note: "A day with Otto" },
  { href: "/downloads", title: "Get Work OS", note: "Windows and macOS" },
  { href: "/tutorials", title: "Learn how it works", note: "Eleven lessons" },
] as const;

/** For any address the public site doesn't have. */
export default function LostPage() {
  return (
    <SitePage current="" sunX={600}>
      <div className={`${page.shell} ${styles.lost}`}>
        <div className={styles.copy}>
          <h1 className={page.display}>
            <span className={page.line}><span data-hero-line>Wrong</span></span>{" "}
            <span className={page.line}><span data-hero-line><em>turn.</em></span></span>
          </h1>
          <p className={page.lede} data-hero-details>This page doesn’t exist, or it has moved. These ones do.</p>
        </div>
        <div className={styles.otto} data-hero-print>
          <DaylightOtto mood="evening" greeting="Not here either. Try one of these." label="Say hello to Otto" />
        </div>
        <nav className={styles.paths} aria-label="Places to go" data-hero-control>
          {PATHS.map((path) => (
            <Link key={path.href} href={path.href}>
              <strong>{path.title}</strong>
              <span>{path.note}</span>
              <i aria-hidden="true">→</i>
            </Link>
          ))}
        </nav>
      </div>
    </SitePage>
  );
}
