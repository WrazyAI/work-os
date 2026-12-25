import { FileCheck2, MessageCircle, Target } from "lucide-react";
import { bubbleAction, type AvatarPromptKind, type BubbleActionKind } from "./avatarLogic";
import { SpeechBubble } from "./SpeechBubble";

const KIND = {
  eod: { icon: FileCheck2, label: "End of day" },
  agenda: { icon: Target, label: "Today" },
  check_in: { icon: MessageCircle, label: "Check-in" },
} as const;

/** The collapsed companion's prompt bubble. Tapping the copy opens the chat;
 * the filled action goes straight to the prompt's destination: the EOD review
 * page, the planning step, or the composer for a check-in. Dismiss silences an
 * EOD or planning prompt for the workday; a check-in can only be snoozed. */
export function AvatarPromptBubble({
  kind,
  heading,
  compact,
  onOpen,
  onAction,
  onDismiss,
  onSnooze,
  snoozeLabel,
}: {
  kind: AvatarPromptKind;
  heading: string;
  compact: string;
  onOpen: () => void;
  onAction: (action: BubbleActionKind) => void;
  onDismiss?: () => void;
  onSnooze?: () => void;
  snoozeLabel?: string;
}) {
  const action = bubbleAction(kind);
  const meta = kind === "eod" || kind === "agenda" ? KIND[kind] : KIND.check_in;
  return (
    <SpeechBubble
      kind={kind}
      icon={meta.icon}
      label={meta.label}
      heading={heading}
      body={compact}
      onOpen={onOpen}
      onDismiss={onDismiss}
      actions={<>
        {action
          ? <button type="button" className="avatar-prompt-action" onClick={() => onAction(action.kind)}>{action.label}</button>
          : <button type="button" className="avatar-prompt-action" onClick={onOpen}>Share update</button>}
        {onSnooze ? <button type="button" className="avatar-bubble-quiet" onClick={onSnooze}>{snoozeLabel ?? "Snooze"}</button> : null}
      </>}
    />
  );
}
