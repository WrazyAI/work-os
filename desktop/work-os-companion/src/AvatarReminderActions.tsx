import type { ReactNode } from "react";

export function AvatarReminderActions({ children, onDismiss, dismissLabel = "Dismiss reminder" }: {
  children?: ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
}) {
  return (
    <div className="avatar-reminder-actions">
      {onDismiss && <button
        type="button"
        className="avatar-reminder-dismiss"
        aria-label={dismissLabel}
        onClick={(event) => {
          if (event.detail === 0) {
            event.currentTarget.closest(".avatar-compact")?.querySelector<HTMLButtonElement>(".avatar-orb")?.focus({ preventScroll: true });
          }
          onDismiss();
        }}
      >Dismiss</button>}
      {children}
    </div>
  );
}
