import { useEffect, useState } from "react";
import { noteAt, waitedLabel, type WaitNote } from "./eodLoadingProgress";

function useSecondsWaited(): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const startedAt = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1_000)), 1_000);
    return () => clearInterval(timer);
  }, []);
  return seconds;
}

/** The line that changes as a wait grows. Give it a `key` per stage to restart it. */
export function WaitNoteLine({ notes }: { notes: readonly WaitNote[] }) {
  const text = noteAt(notes, useSecondsWaited());
  return text ? <small className="eod-loading-note">{text}</small> : null;
}

/** Time waited. Hidden from assistive tech: it ticks inside a live region. */
export function WaitElapsed() {
  const label = waitedLabel(useSecondsWaited());
  return label ? <small className="eod-loading-elapsed" aria-hidden="true">{label}</small> : null;
}
