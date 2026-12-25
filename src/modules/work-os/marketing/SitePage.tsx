import type { ReactNode } from "react";
import DuskRidge from "./DuskRidge";
import LandingMotion from "./LandingMotion";
import { SiteFooter, SiteHeader } from "./SiteChrome";
import { SUBPAGE_NAV } from "./site-pages";
import styles from "./site-page.module.css";

/** Shared frame for every public page after the landing: the Daylight header
 * and motion control on paper, then the ridge where the day ends and the dusk
 * footer begins. `night` is content that belongs below the ridge. */
export default function SitePage({
  current,
  children,
  night,
  sunX,
}: {
  current: string;
  children: ReactNode;
  night?: ReactNode;
  sunX?: number;
}) {
  return (
    <LandingMotion>
      <SiteHeader current={current} items={SUBPAGE_NAV} />
      <main id="main" className={styles.main}>
        {children}
        <div className={styles.horizon} data-night={night ? "true" : undefined}>
          <DuskRidge sunX={sunX} />
          {night ? <div className={styles.night}>{night}</div> : null}
        </div>
      </main>
      <div className={styles.dusk}>
        <SiteFooter />
      </div>
    </LandingMotion>
  );
}
