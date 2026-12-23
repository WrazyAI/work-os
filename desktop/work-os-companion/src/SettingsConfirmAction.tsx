import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useModalScrollLock } from "./modalScrollLock";

function ConfirmDialog({ title, detail, confirmLabel, disabled, onDone }: {
  title: string;
  detail: string;
  confirmLabel: string;
  disabled: boolean;
  onDone: (confirmed: boolean) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const keepRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const detailId = useId();
  useModalScrollLock(true);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    keepRef.current?.focus({ preventScroll: true });
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  const finish = (confirmed: boolean) => {
    dialogRef.current?.close();
    onDone(confirmed);
  };
  return <dialog
    ref={dialogRef}
    className="settings-confirm"
    role="alertdialog"
    aria-labelledby={titleId}
    aria-describedby={detailId}
    onCancel={(event) => { event.preventDefault(); finish(false); }}
  >
    <div className="settings-confirm-panel">
      <h2 id={titleId}>{title}</h2>
      <p id={detailId}>{detail}</p>
      <div className="settings-confirm-actions">
        <button ref={keepRef} type="button" className="settings-confirm-cancel" onClick={() => finish(false)}>Cancel</button>
        <button type="button" className="settings-confirm-accept" disabled={disabled} onClick={() => finish(true)}>{confirmLabel}</button>
      </div>
    </div>
  </dialog>;
}

/** A Settings action that asks before it runs. Cancel holds the first focus,
 * so Enter can never confirm by accident, and an action that becomes
 * unavailable while the question is open cannot be confirmed. */
export function SettingsConfirmAction({ children, disabled, title, detail, confirmLabel, onConfirm }: {
  children: ReactNode;
  disabled?: boolean;
  title: string;
  /** Names exactly what is cleared and what stays. */
  detail: string;
  confirmLabel: string;
  onConfirm: () => void;
}) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="quiet-action danger" disabled={disabled} onClick={() => setOpen(true)}>{children}</button>
    {open ? <ConfirmDialog
      title={title}
      detail={detail}
      confirmLabel={confirmLabel}
      disabled={!!disabled}
      onDone={(confirmed) => { setOpen(false); if (confirmed) onConfirm(); }}
    /> : null}
  </>;
}
