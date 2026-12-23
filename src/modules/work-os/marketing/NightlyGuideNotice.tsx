"use client";

import Link from "next/link";
import {
  checksumsHref,
  DOWNLOAD_GUIDES,
  downloadGuidePath,
  downloadHref,
  type DownloadGuidePlatform,
} from "./download-guides";
import { useGuideChannel } from "./guide-channel";
import PlatformMark from "./PlatformMark";
import styles from "./download-guide.module.css";

export function ChannelDownloadAgainLink({ platform, defaultHref }: { platform: DownloadGuidePlatform; defaultHref: string }) {
  const isNightly = useGuideChannel() === "nightly";
  return <a href={isNightly ? downloadHref(platform, "nightly") : defaultHref} download>Download again</a>;
}

/** Moves between the two guides without losing the Nightly channel. */
export function GuidePlatformSwitch({ current }: { current: DownloadGuidePlatform }) {
  const channel = useGuideChannel();
  return (
    <nav className={styles.platforms} aria-label="Install guides">
      {DOWNLOAD_GUIDES.map((guide) => (
        <Link
          key={guide.platform}
          href={downloadGuidePath(guide.platform, channel)}
          aria-current={guide.platform === current ? "page" : undefined}
        >
          <PlatformMark platform={guide.platform} />{guide.label}
        </Link>
      ))}
    </nav>
  );
}

export default function NightlyGuideNotice({ platform, label }: { platform: DownloadGuidePlatform; label: string }) {
  if (useGuideChannel() !== "nightly") return null;

  return (
    <aside className={styles.nightlyBanner} aria-label="Nightly channel instructions">
      <p>
        <strong>This is the Nightly developer build for {label}.</strong>{" "}
        After installing, open <strong>Settings → General → Release channel</strong> and choose <strong>Nightly</strong>, or your next update will come from Stable.
      </p>
      <p className={styles.nightlyLinks}>
        <a href={downloadHref(platform, "nightly")} download>Download Nightly again</a>
        <a href={checksumsHref(platform, "nightly")}>Nightly checksums</a>
      </p>
    </aside>
  );
}
