import assert from "node:assert/strict";
import test from "node:test";
import { payrollBriefText, payrollBriefTitle } from "@wrazy/work-os-shared/payroll/briefs";
import { payrollCorrectionOptions } from "@wrazy/work-os-shared/payroll/corrections";
import { payrollDateRange, payrollFullDate, payrollFullDateTime } from "@wrazy/work-os-shared/payroll/dates";
import { payrollPartialWindowBlocker } from "@wrazy/work-os-shared/payroll/window";
import { applyOptimisticFindingDecision } from "../src/modules/work-os/admin/payroll/optimistic";
import type { PayrollDayResult, PayrollFinding, PayrollTotals } from "../src/modules/work-os/payroll/contracts";
import { payrollReviewFixture } from "./fixtures/work-os-payroll";

const ZERO: PayrollTotals = {
  recorded: 0, eligibleTracked: 0, outside: 0, break: 0, inactivity: 0,
  held: 0, manualExcluded: 0, recommended: 0, approved: 0,
};

function dayWith(finding: PayrollFinding, totals: Partial<PayrollTotals>, partition: PayrollDayResult["partition"]): PayrollDayResult {
  return {
    id: "day-1", scope: finding.scope, date: finding.date, week: 1, partition,
    exactMs: { payable: 0, break: 0, inactivity: 0, held: 0, manual: 0, outside: 0 },
    minutes: { ...ZERO, ...totals }, findings: [finding], blockers: [], sourceHash: finding.sourceHash,
    decisionKeys: [], decisionState: {}, decisionAmounts: {},
  };
}

test("payroll dates read as full letter months and ranges", () => {
  assert.equal(payrollFullDate("2026-09-19"), "September 19, 2026");
  assert.equal(payrollFullDate("2027-10-22"), "October 22, 2027");
  assert.equal(payrollDateRange("2026-11-01", "2026-11-15"), "November 1, 2026 – November 15, 2026");
  assert.equal(payrollFullDateTime("2026-11-30T17:19:00.000Z", "UTC"), "November 30, 2026 at 5:19 PM");
  assert.equal(payrollBriefText("Coverage for 2026-11-19 is incomplete."), "Coverage for November 19, 2026 is incomplete.");
  assert.equal(payrollPartialWindowBlocker("2026-11-16", "2026-11-26"), "This review covers a partial payroll window (November 16, 2026 to November 26, 2026). Analysis is allowed; approval requires the full pay period.");
  assert.equal(
    payrollBriefTitle("Progress Brief — LaunchLoom Fixes, Work OS Payroll Review and EOD Reporting (2026-11-23 to 2026-11-26)", 2),
    "Progress Brief — LaunchLoom Fixes, Work OS Payroll Review and EOD Reporting",
  );
});

test("structural corrections are chosen from the issue, not a free-form reason", () => {
  const session = payrollCorrectionOptions("no_session").map((option) => option.code);
  assert.deepEqual(session, ["keep_recorded", "exclude_day"]);
  const schedule = payrollCorrectionOptions("no_schedule").map((option) => option.code);
  assert.deepEqual(schedule, ["keep_recorded", "exclude_day", "mark_leave"]);
  const timezone = payrollCorrectionOptions("timezone_changed").map((option) => option.code);
  assert.deepEqual(timezone, ["keep_recorded", "exclude_day"]);
});

test("an approved interval moves payable immediately and a rejected gap deducts immediately", () => {
  const review = payrollReviewFixture();
  const held: PayrollFinding = {
    id: "held", key: "inactivity:held", scope: review.scope, dayId: "day-1", date: "2026-11-04",
    kind: "inactivity", status: "needs_review", effect: "hold",
    span: { startMs: 0, endMs: 240_000 }, durationMs: 240_000, minutes: 4,
    sourceHash: "held-source", blocksApproval: true, requiredAction: "decide",
    reason: "Zero activity conflicts with work evidence.", citations: [], frameSummaryIds: [],
  };
  const heldDay = dayWith(held, { recorded: 4, eligibleTracked: 4, held: 4 }, [
    { span: { startMs: 0, endMs: 240_000 }, category: "held", findingKey: held.key },
  ]);
  const approved = applyOptimisticFindingDecision(review, [heldDay], [held], { findingKey: held.key, action: "payable" });
  assert.equal(approved?.review.totals.recommended, 4);
  assert.equal(approved?.review.totals.held, 0);
  assert.equal(approved?.findings[0]?.status, "resolved_payable");

  const gap: PayrollFinding = {
    ...held, id: "gap", key: "unverified_gap:gap", kind: "unverified_gap", effect: "acknowledge",
    span: { startMs: 0, endMs: 600_000 }, durationMs: 600_000, minutes: 10,
    requiredAction: "acknowledge", status: "needs_review", reason: "No coverage.", frameSummaryIds: [],
  };
  const gapDay = dayWith(gap, { recorded: 60, eligibleTracked: 60, recommended: 60 }, [
    { span: { startMs: 0, endMs: 600_000 }, category: "payable", findingKey: gap.key },
    { span: { startMs: 600_000, endMs: 3_600_000 }, category: "payable", findingKey: null },
  ]);
  const rejected = applyOptimisticFindingDecision(review, [gapDay], [gap], { findingKey: gap.key, action: "excluded" });
  assert.equal(rejected?.review.totals.recommended, 50);
  assert.equal(rejected?.review.totals.manualExcluded, 10);
  assert.equal(rejected?.findings[0]?.status, "resolved_excluded");
});

test("an exclude-day correction clears the structural block and deducts in the same pass", () => {
  const review = payrollReviewFixture();
  const structural: PayrollFinding = {
    id: "blocked", key: "no_session:aggregate:2026-11-04", scope: review.scope, dayId: "day-1", date: "2026-11-04",
    kind: "no_session", status: "needs_correction", effect: "acknowledge",
    span: null, durationMs: 0, minutes: 0, sourceHash: "blocked-source",
    blocksApproval: true, requiredAction: "correct",
    reason: "Overlapping sessions require ownership reconciliation", citations: [], frameSummaryIds: [],
  };
  const blockedDay: PayrollDayResult = {
    ...dayWith(structural, { recorded: 60, eligibleTracked: 60, recommended: 60 }, [
      { span: { startMs: 0, endMs: 3_600_000 }, category: "payable", findingKey: null },
    ]),
    blockers: [structural.reason],
    decisionState: { "prior-gap": "excluded" },
    decisionAmounts: { "prior-gap": 900_000 },
  };
  const corrected = applyOptimisticFindingDecision(review, [blockedDay], [structural], {
    findingKey: structural.key, action: "corrected", correction: "exclude_day",
  });
  assert.equal(corrected?.days[0]?.blockers.length, 0);
  assert.equal(corrected?.review.totals.recommended, 0);
  assert.equal(corrected?.review.totals.manualExcluded, 60);
  assert.equal(corrected?.findings[0]?.status, "resolved_excluded");
  const second: PayrollFinding = { ...structural, id: "blocked-2", key: "no_session:aggregate:second", reason: "Second structural block" };
  assert.throws(() => applyOptimisticFindingDecision(review, [{ ...corrected!.days[0], findings: [...corrected!.days[0].findings, second], blockers: [second.reason] }], [second], {
    findingKey: second.key, action: "corrected", correction: "keep_recorded",
  }), /excluded by a correction/i);

  const noSchedule: PayrollFinding = {
    ...structural, id: "no-schedule", key: "no_schedule:aggregate:2026-11-04", kind: "no_schedule",
    reason: "No eligible schedule is available for recorded work",
  };
  const noScheduleDay = dayWith(noSchedule, { recorded: 60, outside: 60 }, [
    { span: { startMs: 0, endMs: 3_600_000 }, category: "outside", findingKey: null },
  ]);
  const kept = applyOptimisticFindingDecision(review, [noScheduleDay], [noSchedule], {
    findingKey: noSchedule.key, action: "corrected", correction: "keep_recorded",
  });
  assert.equal(kept?.review.totals.recommended, 60);
  assert.equal(kept?.review.totals.outside, 0);
});
