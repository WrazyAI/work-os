"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { downloadGuide, type DownloadGuidePlatform } from "./download-guides";
import { useGuideChannel } from "./guide-channel";
import PlatformMark from "./PlatformMark";
import styles from "./prompt-rehearsal.module.css";

interface Choice {
  readonly label: string;
  /** Stage to open next, or advice for a choice that would stop the install. */
  readonly to?: number;
  readonly advice?: string;
  readonly quiet?: boolean;
}

interface Stage {
  readonly where: string;
  readonly title: string;
  readonly body: ReactNode;
  readonly choices: readonly Choice[];
}

function stagesFor(platform: DownloadGuidePlatform, fileName: string): readonly Stage[] {
  if (platform === "windows") {
    const stop = { label: "Don’t run", advice: "That stops the install. For a file that matched, choose More info first." };
    return [
      {
        where: "Windows SmartScreen",
        title: "Windows protected your PC",
        body: "An unrecognized app was prevented from starting. The button you need is hidden until you choose More info.",
        choices: [{ label: "More info", to: 1, quiet: true }, stop],
      },
      {
        where: "Windows SmartScreen",
        title: "Windows protected your PC",
        body: <>App: <b>{fileName}</b><br />Publisher: <b>Unknown publisher</b></>,
        choices: [{ label: "Run anyway", to: 2 }, { ...stop, advice: "That stops the install. For a file that matched, choose Run anyway." }],
      },
      { where: "You’ve got it", title: "More info, then Run anyway.", body: "Do the same on the real one, and only after your file has matched.", choices: [{ label: "Practise again", to: 0 }] },
    ];
  }
  return [
    {
      where: "macOS",
      title: "Apple could not verify this file",
      body: <>macOS did not open <b>{fileName}</b> because it can’t check it for malware.</>,
      choices: [
        { label: "Done", to: 1 },
        { label: "Move to Bin", advice: "That deletes your download. For a file that matched, choose Done." },
      ],
    },
    {
      where: "System Settings → Privacy & Security",
      title: "Scroll down to Security",
      body: <><b>{fileName}</b> was blocked to protect your Mac.</>,
      choices: [{ label: "Open Anyway", to: 2 }],
    },
    { where: "You’ve got it", title: "Done, then Open Anyway.", body: "macOS asks for your Mac password to confirm. Do this only after your file has matched.", choices: [{ label: "Practise again", to: 0 }] },
  ];
}

/** A labelled practice copy of the one prompt people get stuck on. It is drawn
 * in the site's own print style so it can't be mistaken for the real dialog. */
export default function PromptRehearsal({ platform }: { platform: DownloadGuidePlatform }) {
  const channel = useGuideChannel();
  const panel = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const [at, setAt] = useState(0);
  const [advice, setAdvice] = useState("");
  const guide = downloadGuide(platform, channel);

  useEffect(() => {
    // The pressed button is gone after a step, so focus follows the content.
    if (moved.current) panel.current?.focus({ preventScroll: true });
  }, [at]);

  if (!guide) return null;
  const stages = stagesFor(platform, guide.fileName);
  const stage = stages[at];
  const finished = at === stages.length - 1;

  return (
    <figure className={styles.rehearsal} data-finished={finished ? "true" : undefined}>
      <figcaption>
        <strong>Practise the prompt.</strong> This is a drawing, not the real window. Nothing here opens or installs anything.
      </figcaption>
      <div className={styles.window} ref={panel} tabIndex={-1} role="group" aria-label={`${stage.where}: ${stage.title}`}>
        <p className={styles.where}><PlatformMark platform={platform} />{stage.where}</p>
        <div className={styles.stage} key={at}>
          <p className={styles.title}>{stage.title}</p>
          <p className={styles.body}>{stage.body}</p>
          <div className={styles.choices}>
            {stage.choices.map((choice) => (
              <button
                key={choice.label}
                type="button"
                data-right={choice.to !== undefined ? "true" : undefined}
                data-quiet={choice.quiet ? "true" : undefined}
                onClick={() => {
                  if (choice.to === undefined) {
                    setAdvice(choice.advice ?? "");
                    return;
                  }
                  moved.current = true;
                  setAdvice("");
                  setAt(choice.to);
                }}
              >
                {choice.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className={styles.advice} role="status">{advice}</p>
    </figure>
  );
}
