/** Property: re-deciding a payroll finding depends only on the last decision.
 *
 * This is the same real reducer the payroll review uses. The reducer stores a
 * decision state per finding, so applying a second decision must produce the
 * same day as applying only that second decision to the original day. */
import assert from "node:assert/strict";
import { gen, property } from "@anomaly/tear/pbt";
import { propTest } from "@anomaly/tear/pbt/node";
import { applyPayrollDecisions, calculatePayrollDay } from "../../src/lib/work-os-payroll-hours";
import type {
  FindingDecision, NormalizedActivity, PayrollDayInput, PayrollDayResult,
} from "../../packages/work-os-shared/src/payroll/contracts";

type DecisionAction = "payable" | "excluded" | "acknowledged";

const scope = {
  organizationId: "10000000-0000-4000-8000-000000000001",
  personId: "20000000-0000-4000-8000-000000000001",
};

const at = (time: string) => Date.parse(`2026-11-02T${time}:00.000Z`);

function capture(startMs: number, endMs: number, activity: number): NormalizedActivity {
  return {
    id: `cap-${startMs}-${endMs}`,
    employeeId: "emp-1",
    capturedAt: new Date(startMs).toISOString(),
    span: { startMs, endMs },
    activity,
    zeroEligible: false,
    status: 1,
    app: "Editor",
    title: "Editor",
    domain: null,
    productivityCode: null,
  };
}

function everyMinute(from: string, to: string, activity: number): NormalizedActivity[] {
  const out: NormalizedActivity[] = [];
  for (let ms = at(from); ms < at(to); ms += 60_000) {
    out.push(capture(ms, Math.min(ms + 60_000, at(to)), activity));
  }
  return out;
}

/** One hour of tracked work with a ten-minute hole: 16.7% of tracked time,
 * below the low-evidence threshold, so the only reviewable finding is the
 * unverified gap. */
function fixture(): PayrollDayInput {
  const start = at("09:00");
  const end = at("10:00");
  return {
    scope,
    date: "2026-11-02",
    week: 1,
    timezone: "UTC",
    sessions: [{
      id: "s1",
      recorded: { startMs: start, endMs: end },
      eligible: { startMs: start, endMs: end },
      closed: true,
      scheduleSource: "schedule",
      correctionStatus: "original",
    }],
    breaks: [],
    pauseResidualMs: 0,
    captures: [...everyMinute("09:00", "09:10", 30), ...everyMinute("09:20", "10:00", 30)],
    exceptions: [],
    frameSignals: [],
    frameCandidates: [],
    blockers: [],
    sourceHash: "source-a",
  };
}

function gap(day: PayrollDayResult) {
  const finding = day.findings.find((item) => item.kind === "unverified_gap");
  assert.ok(finding, "the fixture must produce one unverified gap");
  return finding;
}

function decision(day: PayrollDayResult, action: DecisionAction): FindingDecision {
  const finding = gap(day);
  return {
    requestKey: `request-${action}`,
    findingKey: finding.key,
    sourceHash: finding.sourceHash,
    action,
    note: `probe ${action}`,
  };
}

const action = gen.constantFrom<DecisionAction>("acknowledged", "payable", "excluded");

propTest(
  "the last payroll decision determines the day",
  property(action, action, (first, second) => {
    const original = calculatePayrollDay(fixture());
    const afterFirst = applyPayrollDecisions(original, [decision(original, first)]);
    const afterSecond = applyPayrollDecisions(afterFirst, [decision(original, second)]);
    const lastOnly = applyPayrollDecisions(original, [decision(original, second)]);

    assert.deepEqual(
      afterSecond.minutes,
      lastOnly.minutes,
      `after ${first} then ${second}, minutes differ from ${second} alone`,
    );
    assert.deepEqual(
      afterSecond.decisionState ?? {},
      lastOnly.decisionState ?? {},
      `after ${first} then ${second}, decision state differs from ${second} alone`,
    );
  }).example(["excluded", "acknowledged"]),
);
