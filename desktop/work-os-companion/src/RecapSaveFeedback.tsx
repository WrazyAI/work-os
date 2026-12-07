import { Check } from "lucide-react";
import { FadeArc } from "./LoadingUi";
import type { ActivityIntervalCard } from "./types";

export type SaveRecap = (
  id: string,
  action: "confirm" | "amend",
  feedback?: string,
  expectedReviewVersion?: number,
) => Promise<{ saved: true; interval?: ActivityIntervalCard } | { saved: false; error?: string }>;

export function RecapSaveFeedback({ phase, savedLabel = "Recap saved" }: { phase: "saving" | "saved" | null; savedLabel?: string }) {
  return (
    <span className={`chat-activity-save-feedback${phase ? ` is-${phase}` : ""}`} role="status">
      {phase === "saving" ? <><FadeArc size={15} role="presentation" aria-label={undefined} aria-hidden="true" /><span>Saving…</span></> : null}
      {phase === "saved" ? <><Check size={15} aria-hidden="true" /><span>{savedLabel}</span></> : null}
    </span>
  );
}
