import { RecapNextStepsCard, type RecapNextStepsMoment } from "./RecapNextStepsCard";
import type { RecapNextStepItem } from "./types";

/** The active post-approval moment as the recaps window renders it: the same
 * durable moment the chat owns, shown in-window as a decision toast after the
 * employee approves a recap (latest or overdue). */
export interface RecapNextStepsToastState {
  moment: RecapNextStepsMoment;
  busy?: boolean;
  onDecide: (item: RecapNextStepItem, decision: "accept" | "skip", edits?: { name?: string }) => void;
  onRetry?: () => void;
  onDismiss: () => void;
}

/** Shown only once generation produced suggestions or failed; while generation
 * runs the stream's pill carries the status instead. */
export function RecapNextStepsToast({ nextSteps }: { nextSteps?: RecapNextStepsToastState | null }) {
  if (!nextSteps) return null;
  const { moment } = nextSteps;
  if (moment.status !== "ready" && moment.status !== "done" && moment.status !== "failed") return null;
  return (
    <div className="chat-activity-next-steps-toast" data-workos-tool-surface="recap-next-steps-toast">
      <RecapNextStepsCard
        moment={moment}
        busy={nextSteps.busy}
        onDecide={nextSteps.onDecide}
        onRetry={nextSteps.onRetry}
        onDismiss={nextSteps.onDismiss}
      />
    </div>
  );
}
