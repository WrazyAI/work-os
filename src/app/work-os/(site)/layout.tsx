import type { Metadata } from "next";
import type { ReactNode } from "react";
import { WORK_OS_PUBLIC_ORIGIN } from "@/modules/work-os/marketing/site";
import styles from "@/modules/work-os/marketing/site.module.css";

const siteUrl = WORK_OS_PUBLIC_ORIGIN;
const imageUrl = "/opengraph-image";
const siteDescription =
  "Meet Work OS by Wrazy: a desktop companion that keeps your plan, check-ins and end-of-day report together. Plan your work, review recaps and finish with a report you’ve checked.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Work OS by Wrazy — A day with Otto",
  description: siteDescription,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "Wrazy HQ",
    title: "Work OS by Wrazy — A day with Otto",
    description: siteDescription,
    url: "/",
    images: [{ url: imageUrl, width: 1200, height: 630, alt: "Work OS by Wrazy — A day with Otto" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Work OS by Wrazy — A day with Otto",
    description: siteDescription,
    images: [imageUrl],
  },
  robots: { index: false, follow: false },
  icons: {
    icon: [{ url: "/site/work-os/work-os-mark.png", type: "image/png" }],
  },
};

/** The public Work OS site owns its own materials. It is intentionally not
 * wrapped by the Wrazy HQ dashboard shell (see src/components/Shell.tsx). */
export default function WorkOsSiteLayout({ children }: { children: ReactNode }) {
  return <div className={styles.shell} data-work-os-site>{children}</div>;
}
