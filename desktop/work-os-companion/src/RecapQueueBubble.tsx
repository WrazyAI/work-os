import { History } from "lucide-react";
import { SpeechBubble } from "./SpeechBubble";

/** The post-approval queue bubble. It is a presentational control: the owning
 * avatar state decides when it is visible and what opening the queue does. The
 * Dismiss silences this reminder for the workday; a genuinely new
 * recap re-arms it, and the recaps tab stays reachable. */
export function RecapQueueBubble({ onViewRecaps, onDismiss }: { onViewRecaps: () => void; onDismiss: () => void }) {
  return (
    <SpeechBubble
      kind="recap-queue"
      className="avatar-unapproved-bubble"
      icon={History}
      label="Recaps"
      heading="Recaps to review"
      body="Waiting for your approval."
      onDismiss={onDismiss}
      dismissLabel="Dismiss recap reminder"
      actions={<button type="button" className="avatar-prompt-action" onClick={onViewRecaps}>View recaps</button>}
    />
  );
}
