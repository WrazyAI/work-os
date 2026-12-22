import DaylightClosing from "./DaylightClosing";
import DaylightDemo from "./DaylightDemo";
import DaylightFilms from "./DaylightFilms";
import DaylightHero from "./DaylightHero";
import DaylightTour from "./DaylightTour";
import LandingMotion from "./LandingMotion";
import { SiteHeader } from "./SiteChrome";
import { WORK_OS_SITE } from "./site";
import styles from "./landing.module.css";

const DAYLIGHT_NAV = [
  { label: "Product tour", href: "#inside-work-os" },
  { label: "Tutorials", href: WORK_OS_SITE.tutorials },
  { label: "Downloads", href: WORK_OS_SITE.downloads },
] as const;

export default function LandingPage() {
  return (
    <LandingMotion>
      <SiteHeader current="/work-os" tone="daylight" items={DAYLIGHT_NAV} />
      <main id="main" className={styles.main}>
        <DaylightHero />
        <DaylightDemo />
        <DaylightTour />
        <DaylightFilms />
        <DaylightClosing />
      </main>
    </LandingMotion>
  );
}
