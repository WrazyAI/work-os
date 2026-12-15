/** Model test for the payroll decision reducer.
 *
 * The reducer stores the last decision per finding, and the UI only offers the
 * next decision for a finding that is still open. The API accepts a decision
 * for an already-resolved finding, so re-deciding must leave the day in the
 * same state as applying only that last decision to the original day. This
 * model offers every action the reducer accepts for an unverified gap, then
 * compares the real reducer with the same reducer given just the last action.
 */
import { assert, choice, expect, host, test, type Choice } from "@anomaly/tear/mbt";
import { applyPayrollDecisions, calculatePayrollDay } from "../../src/lib/work-os-payroll-hours";
import { unionSpans } from "../../src/lib/work-os-payroll-intervals";
import type {
  FindingDecision,
  NormalizedActivity,
  PayrollDayInput,
  PayrollDayResult,
  PayrollTotals,
  Span,
} from "../../packages/work-os-shared/src/payroll/contracts";

type DecisionAction = "payable" | "excluded" | "acknowledged";
type Act = { action: DecisionAction; findingKey: string };
type Reply = Snap;
interface Snap {
  minutes: PayrollTotals;
  decisionState: NonNullable<PayrollDayResult["decisionState"]>;
  findingStatuses: Record<string, string>;
}
interface App {
  original: PayrollDayResult;
  current: PayrollDayResult;
  recorded: Span[];
}
interface State {
  /** The action of the most recently sent decision, if any. */
  last: DecisionAction | null;
}

const scope = {
  organizationId: "10000000-0000-4000-8000-000000000001",
  personId: "20000000-0000-4000-8000-000000000001",
};

function at(time: string): number {
  return Date.parse(`2026-11-02T${time}:00.000Z`);
}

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
    captures: [
      ...everyMinute("09:00", "09:10", 30),
      ...everyMinute("09:20", "10:00", 30),
    ],
    exceptions: [],
    frameSignals: [],
    frameCandidates: [],
    blockers: [],
    sourceHash: "source-a",
  };
}

function summary(day: PayrollDayResult): Snap {
  return {
    minutes: day.minutes,
    decisionState: day.decisionState ?? {},
    findingStatuses: Object.fromEntries(day.findings.map((finding) => [finding.key, finding.status])),
  };
}

function gapFinding(day: PayrollDayResult) {
  const finding = day.findings.find((item) => item.kind === "unverified_gap");
  if (!finding) throw new Error("the fixture must produce one unverified gap");
  return finding;
}

function decision(app: App, action: DecisionAction, requestKey: string): FindingDecision {
  return {
    requestKey,
    findingKey: gapFinding(app.original).key,
    sourceHash: gapFinding(app.original).sourceHash,
    action,
    note: `model ${action}`,
  };
}

const dayHost = host<App, Act, Reply, Snap>({
  open(): App {
    const input = fixture();
    const original = calculatePayrollDay(input);
    return {
      original,
      current: original,
      recorded: unionSpans([
        ...input.sessions.flatMap((session) => session.recorded ? [session.recorded] : []),
        ...input.captures.flatMap((item) => item.span ? [item.span] : []),
      ]),
    };
  },
  act(app, action) {
    app.current = applyPayrollDecisions(app.current, [
      decision(app, action.action, `step-${action.action}-${app.current.decisionKeys.length}`),
    ]);
    return summary(app.current);
  },
  observe: (app) => summary(app.current),
});

export default test<Act, State, { day: typeof dayHost }>({
  id: "payroll-last-decision-wins",
  description: "re-deciding a payroll finding depends only on the last decision",
  maxSteps: 4,
  hosts: { day: dayHost },
  state: (): State => ({ last: null }),
  choices(w): Choice<Act>[] {
    const { key } = gapFinding(w.apps.day.original);
    return [
      choice<Act>({ action: "acknowledged", findingKey: key }),
      choice<Act>({ action: "payable", findingKey: key }),
      choice<Act>({ action: "excluded", findingKey: key }),
    ];
  },
  act(w, action) {
    w.state.last = action.action;
    w.hosts.day.send(action);
  },
  check(w) {
    const app = w.apps.day;
    const covered = unionSpans(app.current.partition.map((part) => part.span));
    assert(
      JSON.stringify(covered) === JSON.stringify(app.recorded),
      "partition-covers-recorded",
      `partition ${JSON.stringify(covered)} does not cover ${JSON.stringify(app.recorded)}`,
    );
    assert(
      Object.values(app.current.minutes).every((value) => value >= 0),
      "nonnegative-minutes",
      `minutes went negative: ${JSON.stringify(app.current.minutes)}`,
    );
    if (!w.state.last) return;
    const expected = applyPayrollDecisions(app.original, [decision(app, w.state.last, "expected")]);
    expect(app.current.minutes, "last-decision-totals").toEqual(expected.minutes);
    expect(app.current.decisionState ?? {}, "last-decision-state").toEqual(expected.decisionState ?? {});
  },
});
