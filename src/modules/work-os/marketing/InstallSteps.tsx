"use client";

import Link from "next/link";
import { useState } from "react";
import DaylightOtto from "./DaylightOtto";
import type { DownloadGuidePlatform, DownloadGuideStep } from "./download-guides";
import PromptRehearsal from "./PromptRehearsal";
import SunArc from "./SunArc";
import styles from "./download-guide.module.css";

/** The three install steps with a place to tick them off. The marker rises to
 * midday as they are done: the day is ready to start. */
export default function InstallSteps({ platform, steps }: { platform: DownloadGuidePlatform; steps: readonly DownloadGuideStep[] }) {
  const [done, setDone] = useState<readonly boolean[]>(() => steps.map(() => false));
  const [cheers, setCheers] = useState(0);
  const count = done.filter(Boolean).length;
  const finished = count === steps.length;

  function toggle(index: number) {
    const next = done.map((value, position) => (position === index ? !value : value));
    setDone(next);
    if (next.every(Boolean)) setCheers((value) => value + 1);
  }

  return (
    <div className={styles.installGrid}>
      <ol className={styles.steps}>
        {steps.map((step, index) => (
          <li key={step.title} data-done={done[index] ? "true" : undefined}>
            <span className={styles.stepNumber} aria-hidden="true">{index + 1}</span>
            <div className={styles.stepBody}>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
              {index === 0 ? <PromptRehearsal platform={platform} /> : null}
              <button type="button" className={styles.tick} aria-pressed={done[index]} onClick={() => toggle(index)}>
                <span aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="16" height="16"><path d="m3 8.6 3.2 3.2L13 4.6" fill="none" stroke="currentColor" strokeWidth="2.2" pathLength={1} /></svg>
                </span>
                {done[index] ? "Done" : "Mark as done"}
                <span className={styles.srOnly}>: step {index + 1}, {step.title}</span>
              </button>
            </div>
          </li>
        ))}
      </ol>
      <aside className={styles.progress} aria-label="Install progress">
        <div className={styles.progressArt}>
          <SunArc progress={count / steps.length / 2} marks={[0, 1 / 6, 1 / 3, 1 / 2]} />
          <div className={styles.progressOtto}>
            <DaylightOtto mood="morning" celebrateSignal={cheers} greeting={finished ? "See you on your desktop." : "No rush. One step at a time."} label="Say hello to Otto" />
          </div>
        </div>
        <p role="status">
          <strong>{finished ? "You’re all set." : `${count} of ${steps.length} done`}</strong>{" "}
          {finished ? "Otto is waiting on your desktop." : "Tick each step as you go."}
        </p>
        <Link href="/tutorials/getting-set-up">Watch the first sign-in <span aria-hidden="true">→</span></Link>
      </aside>
    </div>
  );
}
