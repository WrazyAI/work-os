/** Public Work OS employee site: one source for navigation, sections and the
 * recurring provenance line. Server-safe; no browser imports. */
import { DOWNLOAD_GUIDES } from "./download-guides";

/** Public marketing site origin. The Work OS app keeps its authenticated
 * workspace and APIs on WORK_OS_APP_ORIGIN. */
export const WORK_OS_PUBLIC_ORIGIN = "https://work-os.wrazyhq.com";
export const WORK_OS_APP_ORIGIN = "https://app.wrazyhq.com";

export const WORK_OS_PUBLIC_HOSTS = ["work-os.wrazyhq.com", "work-os.localhost"] as const;
export const WORK_OS_APP_HOSTS = ["app.wrazyhq.com", "app.wrazyos.com"] as const;

export const WORK_OS_SITE = {
  product: "Work OS",
  byline: "by Wrazy",
  provenance: "Actual desktop app · Demonstration data",
  home: "/",
  downloads: "/downloads",
  tutorials: "/tutorials",
  workspace: `${WORK_OS_APP_ORIGIN}/work-os/workspace`,
  privacy: `${WORK_OS_APP_ORIGIN}/privacy`,
  terms: `${WORK_OS_APP_ORIGIN}/terms`,
  nav: [
    { label: "Overview", href: "/" },
    { label: "Tutorials", href: "/tutorials" },
    { label: "Downloads", href: "/downloads" },
  ],
  wrazyhq: { label: "Wrazy HQ", href: `${WORK_OS_APP_ORIGIN}/` },
} as const;

export type WorkOsSite = typeof WORK_OS_SITE;

/** Compatibility aliases for links and bookmarks created before the site moved
 * from /work-os/welcome to the /work-os root. The pages redirect; these paths
 * still have to be public so an anonymous visitor reaches that redirect. */
export const WORK_OS_LEGACY_SITE = {
  home: "/work-os/welcome",
  downloads: "/work-os/welcome/downloads",
  tutorials: "/work-os/welcome/tutorials",
} as const;

const LEGACY_APP_HOME = "/work-os";
const LEGACY_APP_DOWNLOADS = "/work-os/downloads";
const LEGACY_APP_RELEASE_NOTES = `${LEGACY_APP_DOWNLOADS}/release-notes`;
const LEGACY_APP_TUTORIALS = "/work-os/tutorials";
const LEGACY_APP_OPENGRAPH = "/work-os/opengraph-image";
/** Internal page that answers unknown public addresses with a real 404. */
export const PUBLIC_SITE_LOST = "/work-os/lost";
const TUTORIAL_SLUG = /^[a-z0-9][a-z0-9-]{1,63}$/;

function normalizeSitePath(pathname: string): string {
  if (!pathname) return "/";
  return pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
}

/**
 * Map a legacy public Work OS path on the app origin to its clean path on the
 * public subdomain. Returns null for workspace, auth, API and adjacent routes
 * so they never cross the public-site boundary.
 */
export function publicSitePathForLegacyAppPath(pathname: string | null | undefined): string | null {
  if (!pathname) return null;
  const candidate = normalizeSitePath(pathname);
  if (candidate === LEGACY_APP_HOME || candidate === WORK_OS_LEGACY_SITE.home) return "/";
  if (candidate === LEGACY_APP_OPENGRAPH) return "/opengraph-image";
  if (candidate === LEGACY_APP_DOWNLOADS || candidate === WORK_OS_LEGACY_SITE.downloads) return "/downloads";
  if (candidate === LEGACY_APP_RELEASE_NOTES) return "/downloads/release-notes";
  if (candidate === LEGACY_APP_TUTORIALS || candidate === WORK_OS_LEGACY_SITE.tutorials) return "/tutorials";

  for (const guide of DOWNLOAD_GUIDES) {
    if (candidate === `${LEGACY_APP_DOWNLOADS}/thank-you/${guide.platform}`) {
      return `/downloads/thank-you/${guide.platform}`;
    }
  }

  for (const base of [LEGACY_APP_TUTORIALS, WORK_OS_LEGACY_SITE.tutorials]) {
    const prefix = `${base}/`;
    if (!candidate.startsWith(prefix)) continue;
    const slug = candidate.slice(prefix.length);
    if (TUTORIAL_SLUG.test(slug)) return `/tutorials/${slug}`;
  }
  return null;
}

/**
 * Map a clean public-subdomain path to the internal Next route group path.
 * Download API routes (`/downloads/work-os/...`) and static assets are not
 * rewritten; they pass through to their own handlers.
 */
export function publicSiteRewriteTarget(pathname: string | null | undefined): string | null {
  if (!pathname) return null;
  const candidate = normalizeSitePath(pathname);
  if (candidate === "/") return LEGACY_APP_HOME;
  if (candidate === "/opengraph-image") return LEGACY_APP_OPENGRAPH;
  if (candidate === "/downloads") return LEGACY_APP_DOWNLOADS;
  if (candidate === "/downloads/release-notes") return LEGACY_APP_RELEASE_NOTES;
  if (candidate === "/tutorials") return LEGACY_APP_TUTORIALS;
  if (DOWNLOAD_GUIDES.some((guide) => candidate === `/downloads/thank-you/${guide.platform}`)) return `${LEGACY_APP_HOME}${candidate}`;
  if (candidate.startsWith("/tutorials/")) {
    const slug = candidate.slice("/tutorials/".length);
    if (TUTORIAL_SLUG.test(slug)) return `${LEGACY_APP_HOME}${candidate}`;
  }
  return null;
}

/**
 * True only for the legacy/internal public Work OS site paths under
 * `/work-os`. The workspace dispatcher lives at `/work-os/workspace`, so the
 * prefix alone can never be public. Keep this exact: opening the legacy prefix
 * publicly would expose `/work-os/today`, `/work-os/review` and every adjacent
 * account surface.
 */
export function isWorkOsSitePath(pathname: string | null | undefined): boolean {
  return publicSitePathForLegacyAppPath(pathname) !== null;
}
