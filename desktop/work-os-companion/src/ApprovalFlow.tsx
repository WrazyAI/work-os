import { useEffect, useId, useMemo, useState } from "react";
import { ActionTile } from "./chat/ActionTile";
import { cx } from "./chat/cx";
import { Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Clock3, Minus } from "lucide-react";
import {
  isMutatingToolOp,
  sameToolCall,
  operationLabel,
  operationToolCall,
  usesGroupedCard,
  type ApprovedOpContext,
  type ProposedOperation,
  type ToolCallResult,
} from "./interpretation";

export type ApprovalDecision = "undecided" | "approve" | "skip";

function operationKey(op: ProposedOperation, index: number): string {
  return op.proposalId ?? `${op.op}:${op.taskId ?? ""}:${index}`;
}

/** The settled batch once every pending action has a decision. Null while any
 * action is still undecided — nothing is filed before the last decision. */
export function settleDecisions(
  pending: readonly { op: ProposedOperation; index: number }[],
  decisions: Record<string, ApprovalDecision>,
): { approved: ProposedOperation[]; rejected: ProposedOperation[] } | null {
  const approved: ProposedOperation[] = [];
  const rejected: ProposedOperation[] = [];
  for (const { op, index } of pending) {
    const decision = decisions[operationKey(op, index)] ?? "undecided";
    if (decision === "undecided") return null;
    if (decision === "approve") approved.push(op);
    else rejected.push(op);
  }
  return { approved, rejected };
}

function questionFor(op: ProposedOperation): string {
  const target = op.taskTitle || op.statement;
  if (op.op === "complete_task") return `Mark “${target}” done?`;
  if (op.op === "reopen_task") return `Reopen “${target}”?`;
  if (op.op === "create_task" || op.op === "add_task") return `Add “${target}” to today?`;
  if (op.op === "record_blocker") return "Record this blocker?";
  if (op.op === "record_progress") return "Record this progress update?";
  if (op.op === "archive_task") return `Archive “${target}”?`;
  if (op.op === "delete_task" || op.op === "delete_subtask") return `Permanently delete “${target}”?`;
  return `${operationLabel(op.op)} ${target}?`;
}

function statusLabel(result: ToolCallResult): string {
  if (result.status === "recorded") return "Recorded";
  if (result.status === "queued") return "Queued";
  if (result.status === "denied") return "Skipped";
  if (result.status === "processing") return "Processing";
  return "Failed";
}

/** Lime is reserved for what the server recorded; anything still open, skipped,
 * or failed carries its own mark so a receipt never overstates the outcome. */
function ResultMark({ status }: { status: ToolCallResult["status"] }) {
  const tone = status === "failed" ? "is-danger" : status === "denied" ? "is-quiet" : status === "recorded" ? null : "is-waiting";
  const Icon = status === "failed" ? CircleAlert : status === "denied" ? Minus : status === "recorded" ? Check : Clock3;
  return <span className={cx("tool-mark", tone)} aria-hidden="true"><Icon size={13} strokeWidth={2.4} /></span>;
}

export function ApprovalResults({ results, onRetry }: { results: readonly ToolCallResult[]; onRetry?: (result: ToolCallResult) => void }) {
  const visibleResults = results.filter((result) => !usesGroupedCard(result.op));
  // Accordion, not a full card (design §25.7): the summary line carries the
  // count and anything actionable opens itself so a failure never hides.
  const resultKey = visibleResults.map((result, index) => `${operationKey(result.op, index)}:${result.status}:${result.message}`).join("|");
  const [manual, setManual] = useState<boolean | null>(null);
  const failed = visibleResults.filter((result) => result.status === "failed").length;
  const processing = visibleResults.filter((result) => result.status === "processing").length;
  const queued = visibleResults.filter((result) => result.status === "queued").length;
  const skipped = visibleResults.filter((result) => result.status === "denied").length;
  const recorded = visibleResults.length - failed - processing - queued - skipped;
  const panelId = `action-results-${useId()}`;
  useEffect(() => { setManual(null); }, [resultKey]);
  if (!visibleResults.length) return null;
  const expanded = manual ?? (failed > 0 || processing > 0);
  const summary = failed
    ? `${recorded} recorded · ${failed} failed${processing ? ` · ${processing} processing` : ""}${queued ? ` · ${queued} queued` : ""}`
    : processing
      ? `${recorded} recorded · ${processing} processing${queued ? ` · ${queued} queued` : ""}`
    : skipped
      ? `${recorded} recorded · ${skipped} skipped${queued ? ` · ${queued} queued` : ""}`
    : queued
      ? `${recorded} recorded · ${queued} queued`
      : `${visibleResults.length} action${visibleResults.length === 1 ? "" : "s"} recorded`;
  return (
    <section
      className="approval-results"
      aria-label="Action results"
      data-workos-tool-surface="action-results"
      data-workos-tool-state={failed ? "failed" : processing || queued ? "pending" : skipped ? "skipped" : "recorded"}
    >
      <header className="approval-results-head">
        <button
          type="button"
          className="approval-results-toggle"
          aria-expanded={expanded}
          aria-controls={panelId}
          aria-label={`${summary}: show or hide action results`}
          title={expanded ? "Collapse action results" : "Expand action results"}
          onClick={() => setManual(!expanded)}
        >
          <ResultMark status={failed ? "failed" : processing || queued ? "processing" : recorded ? "recorded" : "denied"} />
          <strong>{summary}</strong>
          <ChevronDown size={15} aria-hidden="true" className={cx("approval-results-chevron", expanded && "is-open")} />
        </button>
      </header>
      <div id={panelId} className="approval-results-body" role="region" aria-label="Action results detail" hidden={!expanded}>
        {visibleResults.map((result, index) => (
          <article key={operationKey(result.op, index)} className={`is-${result.status}`}>
            <ResultMark status={result.status} />
            <div><strong>{operationLabel(result.op.op)} {result.op.taskTitle ?? "update"}</strong><p>{result.message}</p></div>
            <em>{statusLabel(result)}</em>
            {result.retryable && result.op.proposalId && onRetry ? <button type="button" className="approval-retry" onClick={() => onRetry(result)} title={result.createResolution ? "Confirms no earlier copy of this task exists, clears the recorded attempt, and files it." : undefined}>{result.createResolution ? "Nothing was created — retry" : "Retry"}</button> : null}
          </article>
        ))}
      </div>
    </section>
  );
}

/** One decision at a time. Nothing is filed until every action is decided;
 * the last decision files the whole batch in a single review — there is no
 * second confirmation step. */
export function ApprovalFlow({
  operations,
  results = [],
  context,
  busy = false,
  onSubmit,
  onRetry,
}: {
  operations: readonly ProposedOperation[];
  results?: readonly ToolCallResult[];
  context: ApprovedOpContext;
  busy?: boolean;
  onSubmit: (approved: ProposedOperation[], rejected: ProposedOperation[]) => void;
  onRetry?: (result: ToolCallResult) => void;
}) {
  const pending = useMemo(() => operations.map((op, index) => ({ op, index })).filter(({ op }) =>
    isMutatingToolOp(op) && !op.failure && !results.some((result) => sameToolCall(result.op, op))), [operations, results]);
  const signature = pending.map(({ op, index }) => operationKey(op, index)).join("|");
  const [step, setStep] = useState(0);
  const [decisions, setDecisions] = useState<Record<string, ApprovalDecision>>({});
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setStep(0);
    setDecisions({});
    setSubmitted(false);
  }, [signature]);

  if (!pending.length) return <ApprovalResults results={results.filter((result) => isMutatingToolOp(result.op) && !usesGroupedCard(result.op))} onRetry={onRetry} />;

  const decide = (decision: ApprovalDecision) => {
    if (submitted) return;
    const current = pending[step];
    if (!current) return;
    const next = { ...decisions, [operationKey(current.op, current.index)]: decision };
    setDecisions(next);
    const settled = settleDecisions(pending, next);
    if (settled) {
      setSubmitted(true);
      onSubmit(settled.approved.map((op) => ({ ...op, enabled: true })), settled.rejected.map((op) => ({ ...op, enabled: false })));
      return;
    }
    if (step < pending.length - 1) setStep((value) => value + 1);
  };

  const current = pending[step]!;
  const decision = decisions[operationKey(current.op, current.index)] ?? "undecided";
  const destructive = current.op.op === "delete_task" || current.op.op === "delete_subtask";
  const call = operationToolCall(current.op, context);
  const unresolvedTask = (current.op.op === "complete_task" || current.op.op === "reopen_task") && !current.op.taskId;

  return (
    <section
      className={`approval-flow${destructive ? " is-destructive" : ""}`}
      aria-label={`Action ${step + 1} of ${pending.length}`}
      aria-busy={busy}
      data-workos-tool-surface="approval"
      data-workos-tool-state={busy ? "filing" : "review"}
    >
      {pending.length > 1 ? <div className="approval-flow-progressbar" aria-hidden="true">{pending.map(({ op, index }, position) => {
        const settled = decisions[operationKey(op, index)];
        return <span key={operationKey(op, index)} className={cx(settled === "approve" && "is-approve", settled === "skip" && "is-skip", position === step && "is-current")} />;
      })}</div> : null}
      <header>
        <ActionTile kind={current.op.op} danger={destructive} />
        <div className="approval-flow-title"><small>Review action</small><strong>{questionFor(current.op)}</strong></div>
        {pending.length > 1 ? <span className="approval-flow-progress">{step + 1} of {pending.length}</span> : null}
      </header>
      <div className="approval-flow-body">
        {current.op.taskTitle && current.op.statement.trim() && current.op.statement.trim() !== current.op.taskTitle.trim() ? <p className="approval-flow-statement">{current.op.statement}</p> : null}
        {unresolvedTask ? <p className="approval-unresolved" role="status"><CircleAlert size={13} aria-hidden="true" /> This action has no task attached. Skip it, or ask again to rebuild the list.</p> : null}
        <details><summary>Technical details<ChevronDown size={13} aria-hidden="true" /></summary><code>{call.command}</code></details>
      </div>
      <footer>
        {pending.length > 1 ? <div className="approval-step-nav">
          <button type="button" aria-label="Previous action" disabled={step === 0} onClick={() => setStep((value) => value - 1)}><ChevronLeft size={17} /></button>
          <button type="button" aria-label="Next action" disabled={step === pending.length - 1} onClick={() => setStep((value) => value + 1)}><ChevronRight size={17} /></button>
        </div> : null}
        <div className="approval-actions">
          <button type="button" className={decision === "skip" ? "is-selected" : ""} disabled={busy} onClick={() => decide("skip")}>Skip</button>
          <button type="button" className={decision === "approve" ? "approval-approve is-selected" : "approval-approve"} disabled={busy || !current.op.statement.trim()} onClick={() => decide("approve")}><Check size={15} aria-hidden="true" />Approve</button>
        </div>
      </footer>
    </section>
  );
}
