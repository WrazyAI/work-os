/** What the public pages may say about a published build. Browser-safe: the
 * release token, asset URLs and drafts never reach these types. */
import type { DownloadChannel, DownloadGuidePlatform } from "./download-guides";

export interface ReleaseFile {
  readonly version: string;
  readonly channel: DownloadChannel;
  readonly publishedAt: string | null;
  readonly bytes: number;
}

export interface ReleaseSection {
  readonly version: string;
  readonly notes: readonly string[];
}

export interface ReleaseEntry {
  readonly version: string;
  readonly channel: DownloadChannel;
  readonly publishedAt: string | null;
  readonly platforms: readonly DownloadGuidePlatform[];
  /** A Stable release can carry several versions that were Nightly first. */
  readonly sections: readonly ReleaseSection[];
}

export interface ReleaseCatalog {
  readonly files: Readonly<Record<DownloadChannel, Readonly<Record<DownloadGuidePlatform, ReleaseFile | null>>>>;
  readonly entries: readonly ReleaseEntry[];
}

/** Release notes are written in Markdown and shown as plain text. */
function plain(value: string): string {
  return value
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** Read the employee-facing "What's new" part of a release body. Build and
 * signing boilerplate above it is described on the pages themselves. */
export function parseReleaseNotes(body: string | null | undefined, version: string): ReleaseSection[] {
  const lines = (body ?? "").replace(/\r\n?/g, "\n").split("\n");
  const start = lines.findIndex((line) => /^##\s+what[’']s new\b/i.test(line));
  if (start === -1) return [];

  const sections: { version: string; notes: string[] }[] = [];
  let current = { version, notes: [] as string[] };
  let open = false;
  for (const line of lines.slice(start + 1)) {
    if (/^##\s/.test(line)) break;
    const heading = line.match(/^###\s+v?(\d+\.\d+\.\d+)/);
    if (heading) {
      if (current.notes.length) sections.push(current);
      current = { version: heading[1], notes: [] };
      open = false;
      continue;
    }
    const bullet = line.match(/^\s*[-*]\s+(.*)$/);
    if (bullet) {
      current.notes.push(bullet[1]);
      open = true;
    } else if (!line.trim()) {
      open = false;
    } else if (open && !/^#/.test(line)) {
      current.notes[current.notes.length - 1] += ` ${line.trim()}`;
    }
  }
  if (current.notes.length) sections.push(current);
  return sections.map((section) => ({ version: section.version, notes: section.notes.map(plain).filter(Boolean) }));
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Release dates are fixed facts, so they never depend on the reader's locale
 * or time zone. */
export function formatReleaseDate(value: string | null | undefined): string | null {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const month = MONTHS[Number(match[2]) - 1];
  return month ? `${Number(match[3])} ${month} ${match[1]}` : null;
}

export function formatFileSize(bytes: number): string | null {
  if (!Number.isFinite(bytes) || bytes <= 0) return null;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}
