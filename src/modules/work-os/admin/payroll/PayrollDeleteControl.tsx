"use client";

import { useRef, type FocusEvent, type KeyboardEvent } from "react";
import { Loader2, MoreHorizontal, Trash2 } from "lucide-react";

export type PayrollDeleteStage = 0 | 1 | 2;

const LABELS: Record<PayrollDeleteStage, string> = {
  0: "Audit actions for",
  1: "Delete audit for",
  2: "Confirm delete audit for",
};

/** One compact three-step destructive control. The ellipsis becomes a red
 * trashcan, then a "Delete?" button; only the final press calls the server.
 * The slot keeps a fixed width so arming a row never shifts the table. */
export function PayrollDeleteControl({ stage, busy, label, reviewId, onAdvance, onCancel }: {
  stage: PayrollDeleteStage;
  busy: boolean;
  label: string;
  reviewId: string;
  onAdvance: () => void;
  onCancel: () => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const action = busy ? "Deleting audit for" : LABELS[stage];

  function blur(event: FocusEvent<HTMLSpanElement>) {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !event.currentTarget.contains(next)) onCancel();
  }
  function keyDown(event: KeyboardEvent<HTMLSpanElement>) {
    if (event.key !== "Escape" || stage === 0) return;
    event.stopPropagation();
    onCancel();
    button.current?.focus();
  }

  return (
    <span className="payroll-delete-slot" data-review-id={reviewId}
      onBlur={blur} onKeyDown={keyDown}>
      <button ref={button} type="button" className="payroll-delete" data-stage={stage}
        data-payroll-delete-trigger aria-disabled={busy || undefined} data-busy={busy || undefined}
        aria-label={`${action} ${label}`} title={`${action} ${label}`}
        onClick={onAdvance}>
        <span className="payroll-delete-face payroll-delete-more" aria-hidden="true">
          <MoreHorizontal size={16} strokeWidth={2} />
        </span>
        <span className="payroll-delete-face payroll-delete-trash" aria-hidden="true">
          <Trash2 size={15} strokeWidth={2} />
        </span>
        <span className="payroll-delete-face payroll-delete-confirm" aria-hidden="true">
          {busy ? <Loader2 className="payroll-delete-spin" size={14} /> : "Delete?"}
        </span>
      </button>
    </span>
  );
}
