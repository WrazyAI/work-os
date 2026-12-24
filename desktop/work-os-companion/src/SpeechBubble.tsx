import type { ReactNode } from "react";
import { X, type LucideIcon } from "lucide-react";
import { cx } from "./chat/cx";

/** What Otto says above his head while the companion is closed.
 *
 * Every proactive message has the same three parts: what kind of thing it is,
 * the thing itself, and at most one filled action with its quieter peer. The
 * close control silences the reminder; it never touches the record behind it. */
export function SpeechBubble({ kind, icon: Icon, label, heading, body, className, onOpen, openLabel, onDismiss, dismissLabel = "Dismiss reminder", actions, children }: {
  kind: string;
  icon: LucideIcon;
  /** The category, in the person's words: "Check-in", "Recap", "Admin". */
  label: ReactNode;
  heading?: ReactNode;
  body?: ReactNode;
  className?: string;
  /** Makes the message itself a way into the conversation. */
  onOpen?: () => void;
  openLabel?: string;
  onDismiss?: () => void;
  dismissLabel?: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const copy = heading || body ? <>
    {heading ? <strong>{heading}</strong> : null}
    {body ? <span>{body}</span> : null}
  </> : null;
  return (
    <section className={cx("avatar-prompt-bubble", `is-${kind}`, className)}>
      <header className="avatar-bubble-kind">
        <Icon size={15} strokeWidth={2.1} aria-hidden="true" />
        <span>{label}</span>
        {onDismiss ? <button
          type="button"
          className="avatar-reminder-dismiss"
          aria-label={dismissLabel}
          title="Dismiss for today"
          onClick={(event) => {
            // A keyboard dismissal removes its own button; focus returns to Otto.
            if (event.detail === 0) {
              event.currentTarget.closest(".avatar-compact")?.querySelector<HTMLButtonElement>(".avatar-orb")?.focus({ preventScroll: true });
            }
            onDismiss();
          }}
        ><X size={16} aria-hidden="true" /></button> : null}
      </header>
      {copy ? onOpen
        ? <button type="button" className="avatar-prompt-open" aria-label={openLabel} onClick={onOpen}>{copy}</button>
        : <div className="avatar-prompt-copy" role="status">{copy}</div> : null}
      {children}
      {actions ? <footer className="avatar-bubble-actions">{actions}</footer> : null}
    </section>
  );
}
