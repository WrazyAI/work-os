import { AlertCircle, Check, ListChecks } from "lucide-react";
import { FadeArc } from "./LoadingUi";
import type { RecapNextStepsMoment } from "./RecapNextStepsCard";
import type { ActivityIntervalCard } from "./types";

export type SaveRecap = (
  id: string,
  action: "confirm" | "amend",
  feedback?: string,
  expectedReviewVersion?: number,
) => Promise<{ saved: true; interval?: ActivityIntervalCard } | { saved: false; error?: string }>;

export type RecapFeedbackPhase = "saving" | "saved" | "suggesting" | "ready" | "empty" | "failed";

const NEXT_STEPS_LABELS: Record<Exclude<RecapFeedbackPhase, "saving" | "saved">, string> = {
  suggesting: "Suggesting next steps…",
  ready: "Next steps ready",
  empty: "No follow-up tasks suggested",
  failed: "Couldn't suggest next steps",
};

/** The in-stream progress pill: the write receipt first, then the next-steps
 * pass that runs for every approved recap (including older unapproved ones). */
export function recapDecisionPillPhase(input: {
  saving: boolean;
  saved: boolean;
  savedHoldElapsed: boolean;
  nextStepsStatus?: RecapNextStepsMoment["status"] | null;
}): RecapFeedbackPhase | null {
  if (input.saving) return "saving";
  if (!input.saved) return null;
  if (!input.nextStepsStatus) return "saved";
  if (!input.savedHoldElapsed) return "saved";
  if (input.nextStepsStatus === "drafting") return "suggesting";
  if (input.nextStepsStatus === "ready") return "ready";
  if (input.nextStepsStatus === "empty") return "empty";
  if (input.nextStepsStatus === "failed") return "failed";
  return null;
}

export function RecapSaveFeedback({ phase, savedLabel = "Recap saved" }: { phase: RecapFeedbackPhase | null; savedLabel?: string }) {
  const label = phase === "saved" ? savedLabel : phase === "saving" ? "Saving…" : phase ? NEXT_STEPS_LABELS[phase] : null;
  return (
    <span className={`chat-activity-save-feedback${phase ? ` is-${phase}` : ""}`} role="status">
      {phase === "saving" || phase === "suggesting"
        ? <FadeArc size={15} role="presentation" aria-label={undefined} aria-hidden="true" />
        : null}
      {phase === "saved" || phase === "empty" ? <Check size={15} aria-hidden="true" /> : null}
      {phase === "ready" ? <ListChecks size={14} aria-hidden="true" /> : null}
      {phase === "failed" ? <AlertCircle size={14} aria-hidden="true" /> : null}
      {label ? <span>{label}</span> : null}
    </span>
  );
}
