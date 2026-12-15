import { payrollCorrectionOption } from "@wrazy/work-os-shared/payroll/corrections";
import {
  intersectSpans, subtractSpans, unionSpans,
} from "@/lib/work-os-payroll-intervals";
import type {
  Category, FindingDecision, PayrollCitation, PayrollDayInput, PayrollDayResult,
  PayrollFinding, PayrollFindingEffect, PayrollFindingKind, PayrollFindingStatus, PayrollTotals, Span,
} from "@/modules/work-os/payroll/contracts";

const CATEGORIES: Category[] = ["payable", "break", "inactivity", "held", "manual", "outside"];
const ZERO = (): Record<Category, number> => ({ payable: 0, break: 0, inactivity: 0, held: 0, manual: 0, outside: 0 });
const MINUTE = 60_000;
const GAP_FLAG_MS = 5 * MINUTE;
const LOW_EVIDENCE_RATIO = 0.2;
const LOW_EVIDENCE_CONTINUOUS_MS = 30 * MINUTE;
const INACTIVITY_THRESHOLD_MS = 180_000;
const CONFIDENCE_FLOOR = 0.6;
const MINUTE_ORDER: Category[] = ["payable", "break", "inactivity", "held", "manual", "outside"];
const DAY_EXCLUDED_KEY = "__day_excluded__";
/** The one structural blocker that means the day has no eligible schedule at
 * all. Only its keep-recorded correction may make outside-window time payable. */
export const NO_ELIGIBLE_SCHEDULE_BLOCKER = "No eligible schedule is available for recorded work";
export const LOW_EVIDENCE_REASON = "More than 20% of tracked time is unverified, or a single gap exceeds 30 minutes. Review the individual gaps to change payable time.";

type Part = { span: Span; category: Category; findingKey: string | null };

function duration(spans: Span[]): number {
  return spans.reduce((sum, span) => sum + span.endMs - span.startMs, 0);
}
function validSpan(span: Span | null): span is Span {
  return !!span && Number.isSafeInteger(span.startMs) && Number.isSafeInteger(span.endMs) && span.endMs > span.startMs;
}
function assertInput(input: PayrollDayInput): void {
  if (!input.sourceHash.trim()) throw new Error("A payroll day requires a source hash");
  if (!Number.isSafeInteger(input.pauseResidualMs) || input.pauseResidualMs < 0) {
    throw new Error("Payroll pause residuals must be nonnegative integer milliseconds");
  }
  for (const session of input.sessions) {
    for (const span of [session.recorded, session.eligible]) if (span && !validSpan(span)) throw new Error("Payroll session span is invalid");
  }
  for (const capture of input.captures) if (capture.span && !validSpan(capture.span)) throw new Error("Payroll capture span is invalid");
  for (const span of input.breaks.map((item) => item.span)) if (!validSpan(span)) throw new Error("Payroll break span is invalid");
  for (const span of input.exceptions.map((item) => item.span)) if (!validSpan(span)) throw new Error("Payroll exception span is invalid");
  for (const signal of input.frameSignals ?? []) if (!validSpan(signal.span)) throw new Error("Payroll frame signal span is invalid");
}

function compact(parts: Part[]): Part[] {
  const sorted = parts.filter((part) => part.span.endMs > part.span.startMs)
    .map((part) => ({ ...part, span: { ...part.span } }))
    .sort((left, right) => left.span.startMs - right.span.startMs || left.span.endMs - right.span.endMs);
  const out: Part[] = [];
  for (const part of sorted) {
    const last = out[out.length - 1];
    if (last && last.category === part.category && last.findingKey === part.findingKey && part.span.startMs <= last.span.endMs) {
      last.span.endMs = Math.max(last.span.endMs, part.span.endMs);
    } else out.push(part);
  }
  return out;
}

/** Splits the covered part and replaces the overlap's category/key. The
 * predicate keeps late decisions from rewriting outside/break ownership. */
function applyZone(
  parts: Part[], zone: Span, category: Category, findingKey: string | null,
  predicate: (part: Part) => boolean = () => true,
): Part[] {
  const out: Part[] = [];
  for (const part of parts) {
    const overlap = intersectSpans([part.span], [zone])[0];
    if (!overlap || !predicate(part)) { out.push(part); continue; }
    if (part.span.startMs < overlap.startMs) out.push({ ...part, span: { startMs: part.span.startMs, endMs: overlap.startMs } });
    out.push({ span: overlap, category, findingKey });
    if (overlap.endMs < part.span.endMs) out.push({ ...part, span: { startMs: overlap.endMs, endMs: part.span.endMs } });
  }
  return compact(out);
}

function tagZone(parts: Part[], zone: Span, findingKey: string, predicate: (part: Part) => boolean): Part[] {
  return applyZone(parts, zone, "payable", findingKey, (part) => predicate(part) && part.category === "payable");
}

function partsOf(parts: Part[], category: Category): Span[] {
  return parts.filter((part) => part.category === category).map((part) => part.span);
}

function exactFrom(parts: Part[]): Record<Category, number> {
  const exact = ZERO();
  for (const part of parts) exact[part.category] += part.span.endMs - part.span.startMs;
  return exact;
}

/** Largest-remainder whole-day minute allocation. The target is the recorded
 * duration rounded half up; thresholds were evaluated before this call. */
export function allocatePayrollMinutes(exactMs: Record<Category, number>): Record<Category, number> {
  let total = 0;
  const floors = ZERO();
  const remainders = ZERO();
  for (const category of CATEGORIES) {
    const value = exactMs[category];
    if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Payroll ${category} duration must be a finite nonnegative integer`);
    total += value;
    floors[category] = Math.floor(value / MINUTE);
    remainders[category] = value - floors[category] * MINUTE;
  }
  const target = Math.floor(total / MINUTE) + (total % MINUTE >= MINUTE / 2 ? 1 : 0);
  let residual = target - CATEGORIES.reduce((sum, category) => sum + floors[category], 0);
  const ordered = MINUTE_ORDER
    .filter((category) => remainders[category] > 0)
    .sort((left, right) => remainders[right] - remainders[left] || MINUTE_ORDER.indexOf(left) - MINUTE_ORDER.indexOf(right));
  const minutes = { ...floors };
  for (let index = 0; residual > 0 && index < ordered.length; index += 1, residual -= 1) {
    if (remainders[ordered[index]] > 0) minutes[ordered[index]] += 1;
  }
  if (residual !== 0) throw new Error("Payroll minute allocation did not converge");
  return minutes;
}

function totalsFrom(exactMs: Record<Category, number>): PayrollTotals {
  const minutes = allocatePayrollMinutes(exactMs);
  const eligibleTracked = minutes.payable + minutes.break + minutes.inactivity + minutes.held + minutes.manual;
  return {
    recorded: eligibleTracked + minutes.outside, eligibleTracked, outside: minutes.outside,
    break: minutes.break, inactivity: minutes.inactivity, held: minutes.held,
    manualExcluded: minutes.manual, recommended: minutes.payable, approved: 0,
  };
}

function finding(
  input: PayrollDayInput, key: string, kind: PayrollFindingKind, status: PayrollFindingStatus,
  effect: PayrollFindingEffect, span: Span | null, durationMs: number, reason: string,
  blocksApproval: boolean, requiredAction: PayrollFinding["requiredAction"], citations: PayrollCitation[] = [],
): PayrollFinding {
  return {
    id: key, key, scope: input.scope, dayId: "", date: input.date, kind, status, effect,
    span, durationMs, minutes: Math.round(durationMs / MINUTE), sourceHash: input.sourceHash,
    blocksApproval, requiredAction, reason, citations,
  };
}

function keysFor(date: string) {
  const used = new Map<string, number>();
  return (kind: string, span: Span | null) => {
    // Findings are stored by review revision, not only by day. A non-timed
    // finding must carry its owning date to stay independently resolvable.
    const base = `${kind}:${span ? `${span.startMs}-${span.endMs}` : `aggregate:${date}`}`;
    const count = (used.get(base) ?? 0) + 1;
    used.set(base, count);
    return count === 1 ? base : `${base}:${count}`;
  };
}

const PROVIDER_BREAK_SOURCES = new Set(["provider_break", "provider"]);
const BREAK_SLICE_DRIFT_MS = 15_000;

/** Provider break captures arrive about one minute apart with a few seconds
 * of clock drift. Fill only that tiny drift between consecutive provider
 * slices; never bridge an active period or merge scheduled/manual pauses. */
function mergeProviderBreakSlices(breaks: PayrollDayInput["breaks"], toleranceMs = BREAK_SLICE_DRIFT_MS): Span[] {
  const slices = unionSpans(breaks.filter((item) => PROVIDER_BREAK_SOURCES.has(item.source)).map((item) => item.span));
  const out: Span[] = [];
  for (const slice of slices) {
    const last = out.at(-1);
    if (last && slice.startMs - last.endMs <= toleranceMs) last.endMs = Math.max(last.endMs, slice.endMs);
    else out.push({ ...slice });
  }
  return out;
}

export function calculatePayrollDay(input: PayrollDayInput): PayrollDayResult {
  assertInput(input);
  const nextKey = keysFor(input.date);
  const findings: PayrollFinding[] = [];
  const derivedBlockers: string[] = [];
  const sessions = input.sessions;
  if (sessions.some((session) => !session.closed)) derivedBlockers.push("Open session requires clock-out or correction");
  const usableEligible = sessions.flatMap((session) => session.eligible ? [session.eligible] : []);
  const sessionRecorded = sessions.flatMap((session) => session.recorded ? [session.recorded] : []);
  if (!usableEligible.length && sessionRecorded.length) derivedBlockers.push(NO_ELIGIBLE_SCHEDULE_BLOCKER);
  for (let left = 0; left < sessionRecorded.length; left += 1) {
    for (let right = left + 1; right < sessionRecorded.length; right += 1) {
      if (intersectSpans([sessionRecorded[left]], [sessionRecorded[right]]).length) {
        derivedBlockers.push("Overlapping sessions require ownership reconciliation");
      }
    }
  }
  if (input.pauseResidualMs > 0) {
    const key = nextKey("break_mismatch", null);
    findings.push(finding(input, key, "break_mismatch", "needs_review", "acknowledge", null, input.pauseResidualMs,
      "An unlocated provider/manual break residual cannot be placed on the timeline. Approve to keep the remaining pay, or reject to exclude the residual.", true, "acknowledge"));
  }
  const blockers = [...new Set([...input.blockers, ...derivedBlockers])];

  const captureSpans = input.captures.flatMap((capture) => capture.span ? [capture.span] : []);
  const tracked = intersectSpans(unionSpans([...sessionRecorded, ...captureSpans]), unionSpans(usableEligible));
  const outside = subtractSpans(unionSpans([...sessionRecorded, ...captureSpans]), unionSpans(usableEligible));
  let parts: Part[] = [
    ...tracked.map((span) => ({ span, category: "payable" as const, findingKey: null })),
    ...outside.map((span) => ({ span, category: "outside" as const, findingKey: null })),
  ];

  // Break time is unpaid, full stop. Worktivity captures no screenshots during
  // a break, so activity samples inside one are not work evidence and never
  // become a payable decision.
  const exactBreakSpans = input.breaks.filter((item) => !PROVIDER_BREAK_SOURCES.has(item.source)).map((item) => item.span);
  const breakSpans = intersectSpans(unionSpans([...mergeProviderBreakSlices(input.breaks), ...exactBreakSpans]), tracked);
  for (const span of breakSpans) {
    const key = nextKey("break", span);
    parts = applyZone(parts, span, "break", key, (part) => part.category === "payable");
    findings.push(finding(input, key, "break", "auto_excluded", "exclude", span, span.endMs - span.startMs,
      "Recorded break time is unpaid and excluded once; activity during a break is not work evidence.", false, "none"));
  }

  const zeroSpans = unionSpans(input.captures
    .filter((capture) => capture.zeroEligible && capture.span)
    .map((capture) => capture.span!));
  const exceptions = input.exceptions.map((item) => item.span);
  const frameSignals = input.frameSignals ?? [];
  const payableSignals = unionSpans([
    ...exceptions,
    ...frameSignals.filter((signal) => ["meeting", "training", "reading", "work"].includes(signal.category) && signal.confidence >= CONFIDENCE_FLOOR)
      .map((signal) => signal.span),
  ]);
  const nonworkSignals = unionSpans(frameSignals
    .filter((signal) => signal.category === "nonwork" && signal.confidence >= CONFIDENCE_FLOOR)
    .map((signal) => signal.span));
  const contradictions = intersectSpans(payableSignals, nonworkSignals);
  const payableEvidence = subtractSpans(payableSignals, contradictions);
  const nonworkEvidence = subtractSpans(nonworkSignals, payableSignals);

  for (const run of zeroSpans) {
    for (const candidate of intersectSpans([run], partsOf(parts, "payable"))) {
      if (candidate.endMs - candidate.startMs < INACTIVITY_THRESHOLD_MS) continue;
      const payableZones = intersectSpans([candidate], payableEvidence);
      const nonworkZones = intersectSpans([candidate], nonworkEvidence);
      const contradictionZones = intersectSpans([candidate], contradictions);
      const covered = unionSpans([...payableZones, ...nonworkZones, ...contradictionZones]);
      const heldZones = subtractSpans([candidate], covered);
      for (const zone of payableZones) {
        const key = nextKey("inactivity", zone);
        parts = applyZone(parts, zone, "payable", key, (part) => part.category === "payable");
        findings.push(finding(input, key, "inactivity", "auto_payable", "payable", zone, zone.endMs - zone.startMs,
          "Continuous verified zero activity is covered by meeting, training, reading or work evidence.", false, "none"));
      }
      for (const zone of nonworkZones) {
        const key = nextKey("inactivity", zone);
        parts = applyZone(parts, zone, "inactivity", key, (part) => part.category === "payable");
        findings.push(finding(input, key, "inactivity", "auto_excluded", "exclude", zone, zone.endMs - zone.startMs,
          "Continuous verified zero activity with clear non-work evidence; the whole run is excluded.", false, "none"));
      }
      for (const zone of heldZones) {
        const key = nextKey("inactivity", zone);
        parts = applyZone(parts, zone, "inactivity", key, (part) => part.category === "payable");
        findings.push(finding(input, key, "inactivity", "auto_excluded", "exclude", zone, zone.endMs - zone.startMs,
          "Continuous verified zero activity for 3 minutes or more is excluded from pay.", false, "none"));
      }
      for (const zone of contradictionZones) {
        const key = nextKey("inactivity", zone);
        parts = applyZone(parts, zone, "held", key, (part) => part.category === "payable");
        findings.push(finding(input, key, "inactivity", "needs_review", "hold", zone, zone.endMs - zone.startMs,
          "Zero-activity evidence conflicts with work-related evidence; hold the run for review.", true, "decide"));
      }
    }
  }

  const coverage = unionSpans(input.captures
    .filter((capture) => capture.activity !== null && capture.span)
    .map((capture) => capture.span!));
  const gapSpans = subtractSpans(subtractSpans(tracked, coverage), unionSpans(input.breaks.map((item) => item.span)));
  let gapTotal = 0;
  for (const span of gapSpans) {
    const gapMs = span.endMs - span.startMs;
    if (gapMs < GAP_FLAG_MS) continue;
    gapTotal += gapMs;
    const key = nextKey("unverified_gap", span);
    parts = tagZone(parts, span, key, (part) => part.findingKey === null);
    findings.push(finding(input, key, "unverified_gap", "needs_review", "acknowledge", span, gapMs,
      "Tracked time has no valid activity coverage. Approve to keep it payable, or reject to exclude it.", true, "acknowledge"));
  }
  const trackedMs = duration(tracked);
  if (gapTotal > 0 && (gapTotal / Math.max(1, trackedMs) > LOW_EVIDENCE_RATIO || gapSpans.some((span) => span.endMs - span.startMs > LOW_EVIDENCE_CONTINUOUS_MS))) {
    const key = nextKey("low_evidence", null);
    findings.push(finding(input, key, "low_evidence", "auto_payable", "acknowledge", null, gapTotal,
      LOW_EVIDENCE_REASON, false, "none"));
  }

  for (const span of outside) {
    const key = nextKey("outside_window", span);
    findings.push(finding(input, key, "outside_window", "auto_excluded", "exclude", span, span.endMs - span.startMs,
      "Recorded time is outside the eligible schedule window and is never payable here.", false, "none"));
  }

  for (const reason of blockers) {
    const kind: PayrollFindingKind = /schedule/i.test(reason) ? "no_schedule" : /session/i.test(reason) ? "no_session" : "source_conflict";
    const key = nextKey(kind, null);
    findings.push(finding(input, key, kind, "needs_correction", "acknowledge", null, 0, reason, true, "correct"));
  }
  if (duration(unionSpans([...sessionRecorded, ...captureSpans])) === 0 && !blockers.some((line) => /leave/i.test(line))) {
    const key = nextKey("no_work", null);
    findings.push(finding(input, key, "no_work", "needs_review", "acknowledge", null, 0,
      "No work was recorded for this workday; acknowledge the empty day.", true, "acknowledge"));
  }

  const exactMs = exactFrom(parts);
  const recordedMs = duration(unionSpans([...sessionRecorded, ...captureSpans]));
  if (Object.values(exactMs).reduce((sum, value) => sum + value, 0) !== recordedMs) {
    throw new Error("Payroll partition does not cover recorded time exactly");
  }
  findings.sort((left, right) => (left.span?.startMs ?? -1) - (right.span?.startMs ?? -1) || left.key.localeCompare(right.key));
  return {
    id: null, scope: input.scope, date: input.date, week: input.week, partition: parts,
    exactMs, minutes: totalsFrom(exactMs), findings, blockers: blockers.length ? blockers : derivedBlockers,
    sourceHash: input.sourceHash, decisionKeys: [], decisionState: {}, decisionAmounts: {},
  };
}

function reassign(parts: Part[], key: string, allowed: Category[], category: Category): Part[] {
  return compact(parts.map((part) => part.findingKey === key && allowed.includes(part.category) ? { ...part, category } : part));
}

function unlocatedExcluded(parts: Part[], state: Record<string, string>, amounts: Record<string, number>): number {
  return Object.entries(state).reduce((sum, [key, action]) => sum + (action === "excluded" ? amounts[key] ?? 0 : 0), 0);
}

export function applyPayrollDecisions(day: PayrollDayResult, decisions: FindingDecision[]): PayrollDayResult {
  let parts = compact(day.partition.map((part) => ({ ...part, span: { ...part.span } })));
  const findings = day.findings.map((item) => ({ ...item }));
  const state = { ...(day.decisionState ?? {}) };
  const amounts = { ...(day.decisionAmounts ?? {}) };
  const keys = [...day.decisionKeys];
  let blockers = [...day.blockers];

  for (const decision of decisions) {
    const finding = findings.find((item) => item.key === decision.findingKey);
    if (!finding) throw new Error("Unknown payroll finding");
    if (finding.sourceHash !== decision.sourceHash) throw new Error("Stale payroll decision: the source evidence changed");
    if (decision.action === "corrected") {
      if (finding.requiredAction !== "correct") throw new Error("Only structural findings accept a correction");
      const option = payrollCorrectionOption(finding.kind, decision.correction);
      if (!option) throw new Error("Unknown payroll correction");
      const nextState = option.effect === "exclude" ? "excluded" : "payable";
      if (state[finding.key] === nextState) continue;
      if (state[DAY_EXCLUDED_KEY] === "excluded" && nextState === "payable") {
        throw new Error("This day was excluded by a correction; re-analyze the period to restore it");
      }
      if (option.effect === "exclude") {
        parts = compact(parts.map((part) => ["payable", "held"].includes(part.category)
          ? { ...part, category: "manual" as const } : part));
        // A full-day exclusion subsumes any earlier unlocated debit on this
        // day. Clearing those amounts prevents the same minutes being
        // deducted twice when totals are reconciled below.
        for (const key of Object.keys(amounts)) delete amounts[key];
        state[DAY_EXCLUDED_KEY] = "excluded";
      } else if (finding.reason === NO_ELIGIBLE_SCHEDULE_BLOCKER) {
        // A no-schedule day starts with its recorded work outside the eligible
        // window. Keeping recorded time payable means that recorded time now
        // owns the payable partition. Only this blocker may do that: on a
        // scheduled day (open session, schedule-stamp or source conflict) the
        // schedule still bounds pay, and time outside it stays outside.
        parts = compact(parts.map((part) => part.category === "outside"
          ? { ...part, category: "payable" as const } : part));
      }
      // A correction resolves the exact structural blocker it names. Other
      // blockers on the day stay open until they are corrected too.
      blockers = blockers.filter((blocker) => blocker !== finding.reason);
      state[finding.key] = nextState;
      finding.status = nextState === "payable" ? "resolved_payable" : "resolved_excluded";
      if (!keys.includes(finding.key)) keys.push(finding.key);
      continue;
    }
    if (finding.kind === "low_evidence" && decision.action !== "acknowledged") throw new Error("Low evidence is informational; decide the individual gaps instead");
    if (finding.kind === "break") throw new Error("Break time is already excluded; use a manual adjustment to pay it");
    if (finding.kind === "outside_window") throw new Error("Outside-window time requires a schedule or session correction");
    if (finding.requiredAction === "correct") throw new Error("Structural payroll findings require a correction, not a payable or excluded decision");
    if (state[finding.key] === decision.action && decision.action !== "acknowledged") continue;
    if (state[DAY_EXCLUDED_KEY] === "excluded" && decision.action === "payable") {
      throw new Error("This day was excluded by a correction; re-analyze the period to restore it");
    }

    if (decision.action === "acknowledged") {
      if (finding.effect !== "acknowledge") throw new Error("A held or excluded interval cannot only be acknowledged");
      // Acknowledging preserves the original payable time. Also repair older
      // acknowledgements that left the finding's previous exclusion in place.
      if (finding.kind === "unverified_gap" && state[DAY_EXCLUDED_KEY] !== "excluded") {
        parts = reassign(parts, finding.key, ["manual"], "payable");
      }
      delete amounts[finding.key];
      state[finding.key] = "acknowledged";
    } else if (decision.action === "payable") {
      if (finding.span && validSpan(finding.span)) {
        const allowed: Category[] = finding.kind === "activity_during_break" ? ["held", "break"] : ["held", "inactivity", "manual", "payable"];
        parts = reassign(parts, finding.key, allowed, "payable");
        state[finding.key] = "payable";
      } else if (state[finding.key] === "excluded" && (amounts[finding.key] ?? 0) > 0) {
        state[finding.key] = "payable";
      } else if (finding.effect === "acknowledge") {
        // Confirming an acknowledge-only finding changes provenance, not time.
        state[finding.key] = "payable";
      } else {
        throw new Error("No payroll debit exists to reverse");
      }
    } else {
      const target: Category = finding.kind === "inactivity" ? "inactivity" : finding.kind === "activity_during_break" ? "break" : "manual";
      if (finding.span && validSpan(finding.span)) {
        parts = reassign(parts, finding.key, ["payable", "held"], target);
      } else {
        const available = partsOf(parts, "payable").reduce((sum, span) => sum + span.endMs - span.startMs, 0);
        amounts[finding.key] = Math.min(finding.durationMs, available);
      }
      state[finding.key] = "excluded";
    }
    if (!keys.includes(finding.key)) keys.push(finding.key);
    const status: PayrollFindingStatus = state[finding.key] === "payable" ? "resolved_payable"
      : state[finding.key] === "excluded" ? "resolved_excluded" : "acknowledged";
    finding.status = status;
  }

  const exactMs = exactFrom(parts);
  const net = unlocatedExcluded(parts, state, amounts);
  if (net > 0) {
    exactMs.payable -= net;
    exactMs.manual += net;
  }
  if (exactMs.payable < 0) throw new Error("Payroll manual exclusion exceeds the payable budget");
  return {
    ...day, partition: parts, exactMs, minutes: totalsFrom(exactMs), findings, blockers, decisionKeys: keys,
    decisionState: state, decisionAmounts: amounts,
  };
}
