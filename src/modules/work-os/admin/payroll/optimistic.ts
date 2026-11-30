"use client";

import { applyPayrollDecisions } from "@/lib/work-os-payroll-hours";
import type {
  FindingDecision, Page, PayrollDayResult, PayrollFinding, PayrollReview, PayrollTotals,
} from "@/modules/work-os/payroll/contracts";

export type OptimisticDecisionInput = {
  findingKey: string;
  action: FindingDecision["action"];
  correction?: string;
};

export type OptimisticDecision = {
  review: PayrollReview;
  days: PayrollDayResult[];
  findings: PayrollFinding[];
};

/** Apply a finding decision to the loaded review before the server answers.
 * The same pure calculation owns the payable partition, so the headline number
 * moves with the row instead of waiting for a refetch. */
export function applyOptimisticFindingDecision(
  review: PayrollReview,
  days: PayrollDayResult[],
  findings: PayrollFinding[],
  input: OptimisticDecisionInput,
): OptimisticDecision | null {
  const finding = findings.find((item) => item.key === input.findingKey);
  if (!finding) return null;
  const day = days.find((item) => item.id === finding.dayId);
  if (!day) return null;
  const decision: FindingDecision = {
    requestKey: `optimistic:${input.findingKey}`,
    findingKey: input.findingKey,
    sourceHash: finding.sourceHash,
    action: input.action,
    note: "",
    correction: input.correction,
  };
  const nextDay = applyPayrollDecisions(day, [decision]);
  const nextDays = days.map((item) => item.id === nextDay.id ? nextDay : item);
  const nextFindings = findings.map((item) => nextDay.findings.find((updated) => updated.key === item.key) ?? item);
  const totals: PayrollTotals = {
    recorded: 0, eligibleTracked: 0, outside: 0, break: 0, inactivity: 0,
    held: 0, manualExcluded: 0, recommended: 0, approved: 0,
  };
  for (const item of nextDays) {
    for (const key of Object.keys(totals) as Array<keyof PayrollTotals>) totals[key] += item.minutes[key];
  }
  const blocked = nextFindings.some((item) => item.blocksApproval
    && (item.status === "needs_review" || item.status === "needs_correction"));
  const status = blocked ? "needs_review" : "ready";
  return {
    review: { ...review, totals, status },
    days: nextDays,
    findings: nextFindings,
  };
}

export function pageOf<T>(items: T[], previous?: Page<T>): Page<T> {
  return { items, total: previous?.total ?? items.length, nextCursor: previous?.nextCursor ?? null };
}
