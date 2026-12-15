import { nextStepState } from "./avatarLogic";
import { decideRecapNextStep, fetchRecapNextSteps, readRecapNextStep } from "./workOsQueries";
import type { RecapNextStepState, RecapNextStepsMoment } from "./RecapNextStepsCard";
import type { RecapNextStepItem, RecapNextStepsView } from "./types";

/** Timing for the bounded poll that watches one recap's next-step pass. Kept
 * here so both windows (in-app dock and floating companion) wait the same way
 * and a recap approval never blocks on the model call. */
export const RECAP_NEXT_STEPS_FIRST_DELAY_MS = 900;
export const RECAP_NEXT_STEPS_POLL_DELAY_MS = 1_500;
export const RECAP_NEXT_STEPS_POLL_ATTEMPTS = 20;

function itemState(status: unknown): RecapNextStepState {
  if (status === "applied") return "applied";
  if (status === "rejected") return "skipped";
  if (status === "failed" || status === "needs_review" || status === "stale") return "failed";
  return "pending";
}

/** Turns the owner-scoped next-steps read into the shared chat-moment shape. */
export function recapNextStepsMoment(
  intervalId: string,
  fallbackLabel: string | null,
  view: RecapNextStepsView,
): RecapNextStepsMoment {
  const label = view.label ?? fallbackLabel;
  if (view.status === "ready" && view.items.length > 0) {
    const states: Record<string, RecapNextStepState> = {};
    for (const item of view.items) states[item.proposalId] = itemState(item.status);
    return { intervalId, label, status: "ready", items: view.items, states, failures: {}, error: null };
  }
  if (view.status === "failed") {
    return {
      intervalId, label, status: "failed", items: [], states: {}, failures: {},
      error: "Next steps could not be drafted from this recap.",
    };
  }
  if (view.status === "skipped" || view.status === "none" || view.status === "ready") {
    return { intervalId, label, status: "empty", items: [], states: {}, failures: {}, error: null };
  }
  return { intervalId, label, status: "drafting", items: [], states: {}, failures: {}, error: null };
}

export interface WaitForRecapNextStepsOptions {
  /** False after an account/workspace change or a cleared conversation; the
   * poll then stops without writing an outdated moment. */
  isCurrent?: () => boolean;
  fetchView?: (intervalId: string) => Promise<RecapNextStepsView>;
  wait?: (ms: number) => Promise<void>;
  attempts?: number;
}

/** Bounded poll for one recap's next-step suggestions. Generation is queued
 * after the decision response for any approved recap (latest or overdue), so
 * this only observes the pass and settles on ready, empty, or failed. */
export async function waitForRecapNextSteps(
  intervalId: string,
  label: string | null,
  options: WaitForRecapNextStepsOptions = {},
): Promise<RecapNextStepsMoment | null> {
  const isCurrent = options.isCurrent ?? (() => true);
  const fetchView = options.fetchView ?? fetchRecapNextSteps;
  const wait = options.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const attempts = options.attempts ?? RECAP_NEXT_STEPS_POLL_ATTEMPTS;
  let sawProgress = false;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    await wait(attempt === 0 ? RECAP_NEXT_STEPS_FIRST_DELAY_MS : RECAP_NEXT_STEPS_POLL_DELAY_MS);
    if (!isCurrent()) return null;
    let view: RecapNextStepsView | null = null;
    try {
      view = await fetchView(intervalId);
    } catch {
      if (!isCurrent()) return null;
      continue;
    }
    if (!isCurrent()) return null;
    if (!view) continue;
    if (view.status === "pending" || view.status === "generating") sawProgress = true;
    const moment = recapNextStepsMoment(intervalId, label, view);
    if (moment.status !== "drafting") return moment;
  }
  if (!isCurrent()) return null;
  return {
    intervalId,
    label,
    status: "failed",
    items: [],
    states: {},
    failures: {},
    error: sawProgress
      ? "Next steps are still generating. Try again in a moment."
      : "Next steps could not be checked. Try again.",
  };
}

export interface RecapNextStepDecisionResult {
  state: RecapNextStepState;
  failure: string | null;
}

/** Watches a proposal whose apply was still running when the decision response
 * returned (or whose response was lost) until the server settles it. */
export async function reconcileRecapNextStepDecision(
  item: RecapNextStepItem,
  note: string | null = null,
): Promise<RecapNextStepDecisionResult> {
  let state: RecapNextStepState | null = null;
  let failure: string | null = note;
  for (let attempt = 0; attempt < 5 && !state; attempt += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 1_200));
    try {
      const read = await readRecapNextStep(item.proposalId);
      const status = read?.proposal?.status;
      state = status === "applied" ? "applied"
        : status === "rejected" ? "skipped"
          : status === "failed" || status === "needs_review" || status === "stale" ? "failed"
            : null;
      if (state) failure = read?.proposal?.failure_reason ?? failure;
    } catch { /* keep reconciling */ }
  }
  return {
    state: state ?? "processing",
    failure: state ? failure : (failure ?? "The change is still processing. Retry when the connection is steady."),
  };
}

/** One inline suggestion decision, shared by the chat card and the recaps
 * window toast. Nothing is applied by opening a card; each row decides alone. */
export async function decideRecapNextStepItem(
  item: RecapNextStepItem,
  decision: "accept" | "skip",
  edits?: { name?: string },
): Promise<RecapNextStepDecisionResult> {
  try {
    const row = await decideRecapNextStep(item.proposalId, decision === "accept" ? "accept" : "reject", edits);
    const state = nextStepState(decision, row?.outcome);
    if (state === "processing") return reconcileRecapNextStepDecision(item);
    return { state, failure: row?.failure_reason ?? null };
  } catch (value) {
    return reconcileRecapNextStepDecision(item, value instanceof Error ? value.message : null);
  }
}
