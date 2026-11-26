import { AvatarReminderActions } from "./AvatarReminderActions";

/** The post-approval queue bubble. It is a presentational control: the owning
 * avatar state decides when it is visible and what opening the queue does. The
 * Dismiss silences this reminder for the workday; a genuinely new
 * recap re-arms it, and the recaps tab stays reachable. */
export function RecapQueueBubble({ onViewRecaps, onDismiss }: { onViewRecaps: () => void; onDismiss: () => void }) {
  return (
    <div className="avatar-prompt-bubble avatar-unapproved-bubble">
      <strong>Recaps to review</strong>
      <span>Waiting for your approval.</span>
      <AvatarReminderActions onDismiss={onDismiss} dismissLabel="Dismiss recap reminder">
        <button type="button" className="avatar-prompt-action" onClick={onViewRecaps}>View recaps</button>
      </AvatarReminderActions>
    </div>
  );
}
