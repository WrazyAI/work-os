import { unstable_cache } from "next/cache";
import {
  parseReleaseNotes,
  type ReleaseCatalog,
  type ReleaseEntry,
  type ReleaseFile,
} from "../modules/work-os/marketing/release-info";
import {
  canonicalInternalVersion,
  compareInternalReleaseVersions,
  findAsset,
  findRelease,
  listApprovedInternalReleases,
  ReleaseDownloadError,
  tagChannelAndRawVersion,
  type GitHubRelease,
  type ReleaseChannel,
} from "./work-os-release-download";
import { publicInstallerAsset, type PublicInstallerPlatform } from "./work-os-installers";

const PLATFORMS = { windows: "windows-x86_64", macos: "darwin-universal" } as const satisfies Record<string, PublicInstallerPlatform>;
type Platform = keyof typeof PLATFORMS;

/** The file a download button would serve, chosen by the same release and
 * asset rules as the download route itself. Null when there is none. */
function currentFile(releases: GitHubRelease[], platform: Platform, channel: ReleaseChannel): ReleaseFile | null {
  const assetName = publicInstallerAsset(PLATFORMS[platform], channel);
  try {
    const release = findRelease(releases, undefined, channel === "nightly" ? assetName : undefined, channel);
    const asset = findAsset(release, assetName, channel);
    const tag = tagChannelAndRawVersion(release.tag_name);
    if (!tag) return null;
    return { version: tag.rawVersion, channel: tag.channel, publishedAt: release.published_at ?? null, bytes: asset.size };
  } catch (error) {
    if (error instanceof ReleaseDownloadError) return null;
    throw error;
  }
}

function carries(release: GitHubRelease, platform: Platform, channel: ReleaseChannel): boolean {
  try {
    findAsset(release, publicInstallerAsset(PLATFORMS[platform], channel), channel);
    return true;
  } catch {
    return false;
  }
}

/** One entry per version, newest first. A version promoted to Stable is listed
 * once, as Stable, even when only its Nightly carried the written notes.
 * Versions without notes anywhere are left out. */
function logEntries(releases: GitHubRelease[]): ReleaseEntry[] {
  const byVersion = new Map<string, ReleaseEntry>();
  for (const release of releases) {
    const tag = tagChannelAndRawVersion(release.tag_name);
    if (!tag) continue;
    const key = canonicalInternalVersion(tag.rawVersion);
    const known = byVersion.get(key);
    const written = parseReleaseNotes(release.body, tag.rawVersion);
    if (known && (known.channel === "stable" || tag.channel !== "stable")) {
      if (known.sections.length === 0) byVersion.set(key, { ...known, sections: written });
      continue;
    }
    const sections = written.length ? written : known?.sections ?? [];
    byVersion.set(key, {
      version: tag.rawVersion,
      channel: tag.channel,
      publishedAt: release.published_at ?? null,
      platforms: (Object.keys(PLATFORMS) as Platform[]).filter((platform) => carries(release, platform, tag.channel)),
      sections,
    });
  }
  return [...byVersion.values()].filter((entry) => entry.sections.length > 0).sort((left, right) => compareInternalReleaseVersions(right.version, left.version) ?? 0);
}

export async function readReleaseCatalog(
  token = process.env.WORK_OS_RELEASE_GITHUB_TOKEN,
  fetchImpl: typeof fetch = fetch,
): Promise<ReleaseCatalog> {
  // The Nightly listing is every published build; Stable is a subset of it.
  const all = await listApprovedInternalReleases(token, fetchImpl, "nightly");
  const stable = all.filter((release) => tagChannelAndRawVersion(release.tag_name)?.channel === "stable");
  return {
    files: {
      stable: { windows: currentFile(stable, "windows", "stable"), macos: currentFile(stable, "macos", "stable") },
      nightly: { windows: currentFile(all, "windows", "nightly"), macos: currentFile(all, "macos", "nightly") },
    },
    entries: logEntries(all),
  };
}

const boundedFetch: typeof fetch = (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(8000) });

const cachedCatalog = unstable_cache(
  () => readReleaseCatalog(undefined, boundedFetch),
  ["work-os-public-release-catalog-v1"],
  { revalidate: 300 },
);

/** Release details decorate the download pages; they never gate them. When the
 * catalogue is unreachable the pages render without versions and the download
 * route still resolves the newest build itself. */
export async function getReleaseCatalog(): Promise<ReleaseCatalog | null> {
  try {
    return await cachedCatalog();
  } catch (error) {
    console.warn("[work-os-site] release catalogue unavailable:", error instanceof Error ? error.message : "unknown error");
    return null;
  }
}
