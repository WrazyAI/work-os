"use client";

import { useState } from "react";
import DaylightOtto from "./DaylightOtto";
import DownloadLink from "./DownloadLink";
import type { DownloadGuidePlatform } from "./download-guides";
import { useLandingMotion } from "./LandingMotion";
import { formatFileSize, formatReleaseDate, type ReleaseFile } from "./release-info";
import LinuxMark from "./LinuxMark";
import PlatformMark from "./PlatformMark";
import SendToComputer from "./SendToComputer";
import { useVisitorPlatform } from "./visitor-platform";
import styles from "./downloads.module.css";

const PLATFORMS = [
  { id: "windows", label: "Windows", yours: "For your Windows PC.", file: "64-bit installer", extension: ".exe", runsOn: "64-bit Windows" },
  { id: "macos", label: "macOS", yours: "For your Mac.", file: "Intel and Apple silicon", extension: ".dmg", runsOn: "macOS 12 or newer" },
] as const satisfies readonly { id: DownloadGuidePlatform; [key: string]: string }[];

/** Long enough to see the ticket tear, short enough not to feel like waiting. */
const TEAR_MS = 420;

/** The Stable download as a ticket. It is made out to the visitor's own
 * computer, and either platform can always be chosen. */
export default function DownloadChooser({ files }: { files: Readonly<Record<DownloadGuidePlatform, ReleaseFile | null>> | null }) {
  const { os, handheld } = useVisitorPlatform();
  const { paused, reduced } = useLandingMotion();
  const [choice, setChoice] = useState<DownloadGuidePlatform | null>(null);
  const [torn, setTorn] = useState(0);

  const detected = !handheld && (os === "windows" || os === "macos") ? os : null;
  const platform = choice ?? detected ?? "windows";
  const current = PLATFORMS.find((entry) => entry.id === platform)!;
  const file = files?.[platform] ?? null;
  const released = formatReleaseDate(file?.publishedAt);
  const size = file ? formatFileSize(file.bytes) : null;

  const addressed = detected === platform
    ? current.yours
    : detected
      ? `You’re on ${detected === "macos" ? "a Mac" : "Windows"} now. This is the ${current.label} build.`
      : handheld
        ? `Install this one on your ${platform === "macos" ? "Mac" : "PC"}.`
        : "Choose the computer you’ll use it on.";

  return (
    <div className={styles.issue}>
      <div className={styles.passenger}>
        <DaylightOtto mood="morning" celebrateSignal={torn} greeting="Hi, I’m Otto. I come with the app." label="Say hello to Otto" />
      </div>
      <div className={styles.ticket} data-torn={torn > 0 ? "true" : undefined}>
        <div className={styles.ticketBody}>
          <div className={styles.ticketTop}>
            <p>Desktop companion · Stable</p>
            <div className={styles.switch} role="group" aria-label="Choose your computer">
              {PLATFORMS.map((entry) => (
                <button key={entry.id} type="button" aria-pressed={entry.id === platform} onClick={() => setChoice(entry.id)}>
                  <PlatformMark platform={entry.id} />{entry.label}
                </button>
              ))}
            </div>
          </div>
          <div className={styles.destination}>
            <p className={styles.platformName} key={platform}>{current.label}</p>
            <p className={styles.addressed} aria-live="polite">{detected || handheld ? <PlatformMark platform={platform} /> : null}{addressed}</p>
          </div>
          <dl className={styles.particulars}>
            {file ? <div><dt>Version</dt><dd>{file.version}</dd></div> : null}
            {released ? <div><dt>Released</dt><dd>{released}</dd></div> : null}
            {size ? <div><dt>Size</dt><dd>{size}</dd></div> : null}
            <div><dt>Runs on</dt><dd>{current.runsOn}</dd></div>
          </dl>
        </div>
        <DownloadLink
          className={styles.stub}
          platform={platform}
          aria-label={`Download for ${current.label}`}
          onStarted={() => {
            setTorn((count) => count + 1);
            return paused || reduced ? 0 : TEAR_MS;
          }}
        >
          <svg className={styles.stubArrow} viewBox="0 0 64 72" aria-hidden="true" focusable="false">
            <path d="M32 4v44M12 31l20 19 20-19" />
            <path d="M6 66h52" />
          </svg>
          <span className={styles.stubLabel}>Download</span>
          <span className={styles.stubFile}>{current.file} · {current.extension}</span>
          <span className={styles.barcode} aria-hidden="true" />
        </DownloadLink>
      </div>
      {handheld ? <SendToComputer /> : null}
      {!handheld && os === "linux" ? (
        <p className={styles.aside}><LinuxMark />There’s no Linux build. Work OS runs on Windows and macOS.</p>
      ) : null}
    </div>
  );
}
