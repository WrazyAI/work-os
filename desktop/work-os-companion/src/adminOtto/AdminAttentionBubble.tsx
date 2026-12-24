import { ShieldCheck } from "lucide-react";
import { AvatarReminderActions } from "../AvatarReminderActions";
import { SpeechBubble } from "../SpeechBubble";
import { adminAttentionActionLabel, type AdminAttentionItem } from "./attention";

/** The collapsed Administration bubble. It is the admin counterpart of the
 * employee prompt bubble: one counted arrival, one direct destination, and one
 * Dismiss action that silences it for the workday. */
export function AdminAttentionBubble({
  item,
  onOpen,
  onAction,
  onDismiss,
  otherWorkspace = false,
  compact = true,
}: {
  item: AdminAttentionItem;
  onOpen?: () => void;
  onAction: () => void;
  onDismiss: () => void;
  otherWorkspace?: boolean;
  compact?: boolean;
}) {
  const title = otherWorkspace ? "Admin notifications" : item.title;
  const body = otherWorkspace && item.kind === "eod_submitted"
    ? item.count === 1 ? "A teammate submitted an EOD." : `${item.count} EOD reports were submitted.`
    : otherWorkspace && item.kind === "concerns"
      ? item.count === 1 ? "1 employee concern needs attention." : `${item.count} employee concerns need attention.`
      : item.body;
  const action = <button type="button" className="avatar-prompt-action" onClick={onAction}>
    {otherWorkspace ? "Open Admin" : adminAttentionActionLabel(item)}
  </button>;
  if (compact) {
    return <SpeechBubble
      kind={item.kind}
      className="avatar-admin-attention-bubble"
      icon={ShieldCheck}
      label="Admin"
      heading={title}
      body={body}
      onOpen={onOpen}
      onDismiss={onDismiss}
      dismissLabel="Dismiss admin reminder"
      actions={action}
    />;
  }
  return (
    <section className={`avatar-context avatar-admin-attention-bubble is-${item.kind}`} data-admin-attention={item.kind}>
      <div role="status"><strong>{title}</strong><small>{body}</small></div>
      <AvatarReminderActions onDismiss={onDismiss} dismissLabel="Dismiss admin reminder">{action}</AvatarReminderActions>
    </section>
  );
}
