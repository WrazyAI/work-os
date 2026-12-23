"use client";

import Link from "next/link";
import { useState } from "react";
import PlatformMark from "./PlatformMark";
import { formatReleaseDate, type ReleaseEntry } from "./release-info";
import styles from "./release-log.module.css";

const PAGE = 5;
const VIEWS = [
  { id: "stable", label: "Stable" },
  { id: "all", label: "Every build" },
] as const;

/** `current` is the build the Stable download serves, which the notes alone
 * cannot tell us. */
export default function ReleaseLog({ entries, current }: { entries: readonly ReleaseEntry[]; current: string | null }) {
  const [view, setView] = useState<(typeof VIEWS)[number]["id"]>("stable");
  const [shown, setShown] = useState(PAGE);
  const listed = view === "stable" ? entries.filter((entry) => entry.channel === "stable") : entries;
  const visible = listed.slice(0, shown);
  const ownEntry = new Set(entries.map((entry) => entry.version));

  return (
    <div className={styles.log}>
      <div className={styles.filter}>
        <div role="group" aria-label="Which releases to show">
          {VIEWS.map((option) => (
            <button key={option.id} type="button" aria-pressed={view === option.id} onClick={() => { setView(option.id); setShown(PAGE); }}>
              {option.label}
            </button>
          ))}
        </div>
        <p role="status">{view === "stable" ? "What everyone gets." : "Stable and the Nightly builds that came before it."}</p>
      </div>
      <ol className={styles.entries}>
        {visible.map((entry) => {
          // In the full list each version has its own row, so a Stable roll-up
          // doesn't repeat the Nightly notes printed below it.
          const sections = view === "all"
            ? entry.sections.filter((section) => section.version === entry.version || !ownEntry.has(section.version))
            : entry.sections;
          return (
            <li key={entry.version} data-channel={entry.channel}>
              <div className={styles.stamp}>
                <h2>{entry.version}</h2>
                <p>{entry.channel === "stable" ? "Stable" : "Nightly"}{entry.version === current ? ", current" : ""}</p>
                <p>{formatReleaseDate(entry.publishedAt)}</p>
                {entry.platforms.length ? (
                  <ul className={styles.platforms} aria-label="Available for">
                    {entry.platforms.map((platform) => (
                      <li key={platform}><PlatformMark platform={platform} />{platform === "windows" ? "Windows" : "macOS"}{entry.platforms.length === 1 ? " only" : ""}</li>
                    ))}
                  </ul>
                ) : null}
                {entry.version === current ? <Link href="/downloads">Get this version</Link> : null}
              </div>
              <div className={styles.changes}>
                {sections.length === 0 ? <p>Brings the Nightly changes below to everyone.</p> : null}
                {sections.map((section) => (
                  <section key={section.version} aria-label={`Changes in ${section.version}`}>
                    {sections.length > 1 ? <h3>{section.version}</h3> : null}
                    <ul>{section.notes.map((note) => <li key={note}>{note}</li>)}</ul>
                  </section>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
      {listed.length > visible.length ? (
        <button type="button" className={styles.more} onClick={() => setShown((value) => value + PAGE)}>
          Show earlier releases <span>{listed.length - visible.length} more</span>
        </button>
      ) : (
        <p className={styles.end}>That’s as far back as this page goes.</p>
      )}
    </div>
  );
}
