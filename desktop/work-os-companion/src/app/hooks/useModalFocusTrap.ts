import { useEffect, useRef } from "react";
import { useModalScrollLock } from "../../modalScrollLock";
import { moveMenuFocus } from "../../taskSurfaces";

export function useModalFocusTrap({
  modalOpen,
  taskFinderOpen,
  dismissTopLayer,
}: {
  modalOpen: boolean;
  taskFinderOpen: boolean;
  dismissTopLayer: () => void;
}) {
  useModalScrollLock(modalOpen);
  const dismissRef = useRef(dismissTopLayer);
  dismissRef.current = dismissTopLayer;
  const openerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  // Capture the invoking control during render, before an autoFocus field in
  // the mounting dialog moves focus into the dialog.
  if (modalOpen && !wasOpenRef.current && typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
    openerRef.current = document.activeElement;
  }
  wasOpenRef.current = modalOpen;

  useEffect(() => {
    if (!modalOpen || taskFinderOpen) {
      if (!modalOpen && openerRef.current?.isConnected) {
        openerRef.current.focus({ preventScroll: true });
        openerRef.current = null;
      }
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]');
      const dialog = dialogs.item(dialogs.length - 1);
      if (!dialog || dialog.contains(document.activeElement)) return;
      dialog.querySelector<HTMLElement>('input:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])')?.focus();
    });
    const onKey = (event: KeyboardEvent) => {
      // A nested popover or dirty-draft guard that already claimed Escape keeps
      // the enclosing modal open.
      if (event.defaultPrevented) return;
      if (moveMenuFocus(event)) return;
      const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]');
      const dialog = dialogs.item(dialogs.length - 1);
      if (!dialog) return;
      if (event.key === "Escape") { event.preventDefault(); dismissRef.current(); return; }
      if (event.key !== "Tab") return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter((item) => item.offsetParent !== null);
      if (!focusable.length) { event.preventDefault(); dialog.focus(); return; }
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (document.activeElement === dialog) {
        // A dialog focused on open (the task sheet announces its heading this
        // way) keeps Tab and Shift+Tab inside the panel too.
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKey);
    };
  }, [modalOpen, taskFinderOpen]);

  // Restore focus once the modal layer goes away, independent of how often
  // the dismissal callback identity changes while the layer stays open.
  useEffect(() => {
    if (modalOpen) return;
    const opener = openerRef.current;
    openerRef.current = null;
    if (opener?.isConnected && !opener.closest('[role="dialog"], [role="alertdialog"]')) opener.focus({ preventScroll: true });
  }, [modalOpen]);
}
