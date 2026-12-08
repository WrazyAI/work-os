import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PayrollAuditFilterBar } from "../src/modules/work-os/admin/payroll/PayrollAuditsView";
import { PayrollAuditsTable } from "../src/modules/work-os/admin/payroll/PayrollAuditsTable";
import { PayrollDeleteControl } from "../src/modules/work-os/admin/payroll/PayrollDeleteControl";
import { PayrollReviewView } from "../src/modules/work-os/admin/payroll/PayrollReviewView";
import { PayrollEvidenceCardView } from "../src/modules/work-os/admin/payroll/PayrollSources";
import { PayrollUseControl } from "../src/modules/work-os/admin/payroll/PayrollUseControl";
import { payrollDefaultWindow, payrollWorkspaceHref } from "../src/modules/work-os/admin/payroll/paths";
import pageModule from "../src/app/work-os/admin/payroll/page";
import { payrollAuditFixture, payrollReviewFixture, staleReview } from "./fixtures/work-os-payroll";
import { payrollApi } from "../src/modules/work-os/admin/payroll/api";

test("web finding retrieval reaches the eleventh page", async (context) => {
  let page = 0;
  context.mock.method(payrollApi, "findings", async (_id: string, _status: string, cursor: string | null, revision: number) => {
    assert.equal(cursor, page ? String(page) : null);
    assert.equal(revision, 8);
    page += 1;
    return {
      items: Array.from({ length: page === 11 ? 1 : 100 }, (_, index) => ({ key: `${page}:${index}` })),
      total: 1001,
      nextCursor: page === 11 ? null : String(page),
    };
  });
  const result = await payrollApi.findingsAll("review", 8);
  assert.equal(result.items.length, 1001);
  assert.equal(result.items.at(-1)?.key, "11:0");
  assert.equal(result.nextCursor, null);
});

test("stale review renders a re-analyze action and no approve action", () => {
  const markup = renderToStaticMarkup(createElement(PayrollReviewView, { review: staleReview, onApprove() {}, onAdvance() {} }));
  assert.match(markup, /Re-analyze/);
  assert.doesNotMatch(markup, /Approve payable hours/);
  assert.match(markup, /Evidence changed/);
});

test("a rebuilding audit hides the previous revision until the new draft is ready", () => {
  const review = payrollReviewFixture({ blockers: ["Prior revision blocker"] });
  review.run = {
    id: "run-rebuild", reviewId: review.id, scope: review.scope,
    targetRevision: review.token.analysisRevision + 1, asOf: "2026-11-20T12:00:00.000Z", rowVersion: "1",
    progress: {
      phase: "days", message: "Calculating daily hours.", days: 10, daysDone: 4,
      framesClassified: 0, framesReused: 0, findings: 0, remaining: 6,
      status: "running", nextAttemptAt: null,
    },
  };
  const markup = renderToStaticMarkup(createElement(PayrollReviewView, { review }));
  assert.match(markup, /New draft in progress/);
  assert.match(markup, /Re-analyzing/);
  assert.match(markup, /Building payroll review/);
  assert.doesNotMatch(markup, /Estimated payable/);
  assert.doesNotMatch(markup, /Reviewed the queue and documented the result/);
  assert.doesNotMatch(markup, /employee-reviewed/);
  assert.doesNotMatch(markup, /Prior revision blocker/);
  assert.doesNotMatch(markup, /Approve payable hours/);
});

test("system_recaps_do_not_claim_employee_review", () => {
  const markup = renderToStaticMarkup(createElement(PayrollReviewView, { review: payrollReviewFixture() }));
  assert.match(markup, /3 employee-reviewed/);
  assert.match(markup, /2 system-reviewed/);
  assert.match(markup, /1 pending/);
  assert.doesNotMatch(markup, /employee confirmation/);
});

test("the audit filter band keeps employee, status and one paired period together", () => {
  const props = {
    search: "", onSearch() {}, status: "" as const, onStatus() {}, from: "", onFrom() {},
    through: "", onThrough() {}, filtered: false, onClear() {},
  };
  const markup = renderToStaticMarkup(createElement(PayrollAuditFilterBar, props));
  assert.match(markup, /class="payroll-audit-filters"/);
  assert.match(markup, /<span>Employee<\/span>/);
  assert.match(markup, /<span>Status<\/span>/);
  assert.match(markup, /<span id="payroll-period-label">Period<\/span>/);
  assert.match(markup, /aria-label="Period from"/);
  assert.match(markup, /aria-label="Period through"/);
  assert.doesNotMatch(markup, /Clear filters/);
  const filtered = renderToStaticMarkup(createElement(PayrollAuditFilterBar, { ...props, filtered: true }));
  assert.match(filtered, /Clear filters/);
  assert.equal(payrollWorkspaceHref("2026-11-16", true), "/work-os/admin/payroll?payDate=2026-11-16&new=1");
});

test("the Audits table lists retained audits from every pay period, newest first", () => {
  const markup = renderToStaticMarkup(createElement(PayrollAuditsTable, { page: payrollAuditFixture }));
  assert.match(markup, />Audit period</);
  assert.match(markup, />Pay date</);
  assert.equal((markup.match(/>Open audit</g) ?? []).length, 2);
  assert.match(markup, /November 16, 2026 – November 30, 2026/);
  assert.match(markup, /November 1, 2026 – November 15, 2026/);
  assert.match(markup, /December 1, 2026/);
  assert.match(markup, /November 16, 2026/);
  assert.match(markup, /2 retained audits/);
  assert.match(markup, /payDate=2026-12-01/);
  assert.match(markup, /payDate=2026-11-16/);
  assert.match(markup, /for Ada Lovelace, November 16, 2026 – November 30, 2026/);
  const empty = renderToStaticMarkup(createElement(PayrollAuditsTable, {
    page: { ...payrollAuditFixture, items: [], total: 0, counts: {} }, filtered: true,
  }));
  assert.match(empty, /No audits match these filters/);
});

test("Payroll opens on Audits and the new-audit route keeps its seed pay date", async () => {
  const PayrollOverviewPage = typeof pageModule === "function"
    ? pageModule : (pageModule as { default: typeof pageModule }).default;
  const page = await PayrollOverviewPage({ searchParams: Promise.resolve({}) });
  assert.equal(page.props.newAudit, false);
  assert.equal(page.props.initialPayDate, undefined);
  const audit = await PayrollOverviewPage({ searchParams: Promise.resolve({ new: "1", payDate: "2026-11-16" }) });
  assert.equal(audit.props.newAudit, true);
  assert.equal(audit.props.initialPayDate, "2026-11-16");
  const legacy = await PayrollOverviewPage({ searchParams: Promise.resolve({ tab: "records", new: "1", payDate: "2026-11-16" }) });
  assert.equal(legacy.props.newAudit, true);
  assert.equal(legacy.props.initialPayDate, "2026-11-16");
});

test("weekly briefs read as structured memos with dates, sources and observation sections", () => {
  const review = payrollReviewFixture();
  const source = { type: "interval" as const, id: "recap-42", revision: 7 };
  review.briefs = [{
    ...review.briefs[0],
    summaryCitations: [source],
    themes: [{ heading: "Release checks", detail: "Documented the rollback checks.", citations: [source] }],
    openItems: [{ text: "Confirm the staging result.", citations: [] }],
    gaps: ["Friday capture coverage is incomplete."],
  }];
  const markup = renderToStaticMarkup(createElement(PayrollReviewView, { review }));
  assert.match(markup, /class="payroll-brief-head"/);
  assert.match(markup, /class="payroll-brief-week">Week 1</);
  assert.match(markup, /class="payroll-brief-period">November 1, 2026 – November 7, 2026</);
  assert.match(markup, /class="payroll-brief-state" data-tone="ok">Grounded in 1 source</);
  assert.match(markup, /class="payroll-brief-summary"/);
  assert.match(markup, /<h4>Work observed<\/h4>/);
  assert.match(markup, /class="payroll-brief-observation"/);
  assert.match(markup, /<h4>Open items<\/h4>/);
  assert.match(markup, /class="payroll-brief-limit"/);
  assert.match(markup, /Sources \(1\)/);
});

test("brief titles and prose drop repeated week, date and citation plumbing", () => {
  const review = payrollReviewFixture();
  review.briefs = [{
    ...review.briefs[0],
    title: "Week 1 progress brief — 2026-11-01 through 2026-11-07",
    summary: "Reviewed the queue [interval:recap-7@3; interval:recap-8@2] and documented the result.",
    themes: [{ heading: "Release checks", detail: "Ran the rollback checklist [interval:recap-9@1].", citations: [] }],
    gaps: ["Friday capture coverage is incomplete [interval:recap-10@1]."],
  }];
  const markup = renderToStaticMarkup(createElement(PayrollReviewView, { review }));
  assert.match(markup, /<h3 id="payroll-brief-week-1">Progress brief<\/h3>/);
  assert.doesNotMatch(markup, /\[interval:/);
  assert.match(markup, /Reviewed the queue and documented the result\./);
  assert.match(markup, /Ran the rollback checklist\./);
  assert.match(markup, /Friday capture coverage is incomplete\./);
});

test("truncated citation plumbing at the end of a brief gap is removed", () => {
  const review = payrollReviewFixture();
  review.briefs = [{
    ...review.briefs[0],
    summary: "Coverage is incomplete.",
    gaps: ["Screenshots show review activity, not verified outcomes [interval:16d6d700-914e-4b52-aca2-d363eac64e6f@1; interval:08db38"],
  }];
  const markup = renderToStaticMarkup(createElement(PayrollReviewView, { review }));
  assert.doesNotMatch(markup, /\[interval:/);
  assert.match(markup, /Screenshots show review activity, not verified outcomes/);
});

test("sub-minute exclusions read as under one minute, not zero", () => {
  const review = payrollReviewFixture();
  const finding = {
    id: "outside-subminute", key: "outside:subminute", scope: review.scope, dayId: "d1", date: "2026-11-04",
    kind: "outside_window" as const, status: "auto_excluded" as const, effect: "exclude" as const,
    span: { startMs: 0, endMs: 30_000 }, durationMs: 30_000, minutes: 0,
    sourceHash: "s", blocksApproval: false, requiredAction: "none" as const,
    reason: "Outside the window.", citations: [], frameSummaryIds: [],
  };
  const markup = renderToStaticMarkup(createElement(PayrollReviewView, { review, findings: [finding] }));
  assert.match(markup, /class="payroll-rule-minutes">&lt;1m</);
  assert.doesNotMatch(markup, /class="payroll-rule-minutes">0m</);
});

test("empty exclusion rules stay flat, compact and honest about zero removals", () => {
  const review = payrollReviewFixture();
  const markup = renderToStaticMarkup(createElement(PayrollReviewView, { review }));
  assert.doesNotMatch(markup, /<details class="payroll-rule"/);
  assert.match(markup, /No intervals removed from pay/);
  assert.match(markup, /class="payroll-rule-count">None</);
  assert.doesNotMatch(markup, /class="payroll-rule-empty"/);
});

test("excluded findings align to labelled columns on every rule", () => {
  const review = payrollReviewFixture();
  const finding = {
    id: "break-1", key: "break:1", scope: review.scope, dayId: "d1", date: "2026-11-04",
    kind: "break" as const, status: "auto_excluded" as const, effect: "exclude" as const,
    span: { startMs: 0, endMs: 1_800_000 }, durationMs: 1_800_000, minutes: 30,
    sourceHash: "s", blocksApproval: false, requiredAction: "none" as const,
    reason: "Break time is unpaid.", citations: [], frameSummaryIds: [],
  };
  const markup = renderToStaticMarkup(createElement(PayrollReviewView, { review, findings: [finding] }));
  assert.match(markup, /class="payroll-rule-columns"/);
  for (const label of ["Date", "Time", "Excluded", "Evidence"]) assert.match(markup, new RegExp(`>${label}<`));
  assert.match(markup, /class="payroll-rule-evidence">No frames by policy/);
});

test("audit presents saved themes, open work, limitations and source revisions", () => {
  const review = payrollReviewFixture();
  const source = { type: "interval" as const, id: "recap-42", revision: 7 };
  review.briefs[0] = {
    ...review.briefs[0],
    summaryCitations: [source],
    themes: [{ heading: "Release checks", detail: "Documented the rollback checks.", citations: [source] }],
    openItems: [{ text: "Confirm the staging result.", citations: [source] }],
    gaps: ["Friday capture coverage is incomplete."],
  };
  review.sourceLabels = {
    "interval:recap-42": {
      type: "interval", id: "recap-42", revision: 7,
      label: "Recap · November 4, 2026 · 9:00–10:00 AM",
      title: "Queue and review", subtitle: "Reviewed the support queue.", status: "Employee confirmed",
    },
  };
  const markup = renderToStaticMarkup(createElement(PayrollReviewView, { review }));
  for (const text of ["Release checks", "Confirm the staging result.", "Friday capture coverage is incomplete.", "Recap · November 4, 2026 · 9:00–10:00 AM", "Queue and review"]) {
    assert.ok(markup.includes(text), text);
  }
  assert.doesNotMatch(markup, /recap-42/);
  assert.match(markup, /class="payroll-source-link"/);
});

test("structural findings offer bounded corrections instead of a dead end", () => {
  const review = payrollReviewFixture();
  review.status = "needs_review";
  const finding = {
    id: "f-correct", key: "no_session:aggregate:2026-11-04", scope: review.scope, dayId: "d1", date: "2026-11-04",
    kind: "no_session" as const, status: "needs_correction" as const, effect: "acknowledge" as const,
    span: null, durationMs: 0, minutes: 0, sourceHash: "s", blocksApproval: true, requiredAction: "correct" as const,
    reason: "Overlapping sessions require ownership reconciliation", citations: [], frameSummaryIds: [],
  };
  const markup = renderToStaticMarkup(createElement(PayrollReviewView, { review, findings: [finding], onDecide: async () => {} }));
  assert.match(markup, />Apply correction</);
  assert.match(markup, /Keep recorded time payable/);
  assert.match(markup, /Exclude this day from pay/);
  assert.doesNotMatch(markup, /Correct the source, then re-analyze\./);
  assert.doesNotMatch(markup, /Reason \(required\)/);
});

test("a running first analysis reserves the review shape and names its phase", () => {
  const review = payrollReviewFixture();
  review.status = "analyzing";
  review.token.analysisRevision = 0;
  review.run = {
    id: "run-1", reviewId: review.id, scope: review.scope, targetRevision: 1, asOf: "2026-11-30T18:00:00.000Z",
    rowVersion: "1",
    progress: {
      phase: "evidence", message: "Reading provider evidence pages.", daysDone: 3, days: 11,
      framesClassified: 0, framesReused: 0, findings: 0, remaining: 0, status: "running", nextAttemptAt: null,
    },
  };
  const markup = renderToStaticMarkup(createElement(PayrollReviewView, { review, findings: [] }));
  assert.match(markup, /class="payroll-progress-card"/);
  assert.match(markup, /Reading provider evidence pages\./);
  assert.match(markup, /3\/11<\/b> days/);
  assert.match(markup, /class="payroll-review-skeleton"/);
  assert.match(markup, />Evidence</);
});

test("a recap source opens as the same detailed card used in recap review", () => {
  const markup = renderToStaticMarkup(createElement(PayrollEvidenceCardView, {
    card: {
      kind: "recap",
      citation: { type: "interval", id: "recap-42", revision: 7 },
      summary: {
        type: "interval", id: "recap-42", revision: 7,
        label: "Recap · November 19, 2026 · 2:07–3:12 PM", title: "Queue and review",
        subtitle: "Reviewed the payroll queue.", status: "Employee confirmed",
      },
      recap: {
        id: "recap-42", windowStart: "2026-11-19T14:07:00.000Z", windowEnd: "2026-11-19T15:12:00.000Z",
        label: "Recap · November 19, 2026 · 2:07–3:12 PM", timezone: "UTC",
        generationStatus: "ready", reviewStatus: "confirmed", reviewSource: "employee",
        reviewVersion: 7, payrollDate: "2026-11-16", headline: "Queue and review",
        detail: "Reviewed the support queue and documented the reconciliation.",
        activities: ["Reviewed the payroll queue"], workflow: ["Inspect", "Reconcile"],
        uncertainties: ["The final export was not visible on screen."],
        employeeFeedback: "Also checked the rollback steps.", failureReason: null,
        reviewedAt: "2026-11-19T16:00:00.000Z", evidenceExpired: false,
        coverage: { framesRecorded: 6, framesAnalyzed: 5 },
        evidence: [{ summaryId: "frame-1", capturedAt: "2026-11-19T14:10:00.000Z", visibleApp: "Payroll",
          frameSummary: "Open payroll review with a findings table.", usedInModel: true, retained: true }],
      },
    },
  }));
  assert.match(markup, /Queue and review/);
  assert.match(markup, /Reviewed the support queue and documented the reconciliation\./);
  assert.match(markup, /Reviewed the payroll queue/);
  assert.match(markup, /Also checked the rollback steps\./);
  assert.match(markup, /The final export was not visible on screen\./);
  assert.match(markup, /Open payroll review with a findings table\./);
  assert.match(markup, /5 of 6 frames analyzed/);
  assert.match(markup, /Employee confirmed/);
});

test("payroll use is an explicit confirmation independent of hour approval", () => {
  const review = payrollReviewFixture();
  const empty = renderToStaticMarkup(createElement(PayrollUseControl, { review, onAttest: async () => {} }));
  assert.match(empty, /Payroll use/);
  assert.match(empty, /Not confirmed/);
  assert.match(empty, />Used for payroll</);
  assert.match(empty, />Not used</);
  review.usage = {
    status: "used", attestedAt: "2026-12-01T15:00:00.000Z", attestedBy: "admin",
    note: null, analysisRevision: 1,
  };
  const used = renderToStaticMarkup(createElement(PayrollUseControl, { review, onAttest: async () => {} }));
  assert.match(used, /Used for payroll/);
  assert.match(used, /Confirmed December 1, 2026/);
  assert.doesNotMatch(used, /Not confirmed/);
  assert.doesNotMatch(used, /earlier version/);
});

test("payroll use confirmed on an earlier report revision asks to be confirmed again", () => {
  const review = payrollReviewFixture();
  review.token.analysisRevision = 3;
  review.usage = {
    status: "used", attestedAt: "2026-12-01T15:00:00.000Z", attestedBy: "admin",
    note: null, analysisRevision: 2,
  };
  const stale = renderToStaticMarkup(createElement(PayrollUseControl, { review, onAttest: async () => {} }));
  assert.match(stale, /Confirm again/);
  assert.match(stale, /earlier version of this report/);
  assert.doesNotMatch(stale, />Used for payroll<\/span>/);
  assert.doesNotMatch(stale, /aria-pressed="true"/);
});

test("attention findings stay actionable on a ready review and expose linked frames", () => {
  const review = payrollReviewFixture();
  const finding = {
    id: "f-action", key: "inactivity:action", scope: review.scope, dayId: "d1", date: "2026-11-04",
    kind: "inactivity" as const, status: "needs_review" as const, effect: "hold" as const,
    span: { startMs: 0, endMs: 240_000 }, durationMs: 240_000, minutes: 4,
    sourceHash: "s", blocksApproval: true, requiredAction: "decide" as const,
    reason: "Continuous verified zero activity for 3 minutes or more is excluded from pay.",
    citations: [], frameSummaryIds: ["90000000-0000-4000-8000-000000000010"],
  };
  const markup = renderToStaticMarkup(createElement(PayrollReviewView, { review, findings: [finding], onDecide: async () => {} }));
  assert.match(markup, />Approve</);
  assert.match(markup, />Reject</);
  assert.match(markup, /1 frame/);
  assert.ok(markup.indexOf("Needs attention") < markup.indexOf("Excluded by rule"), "decisions come before the excluded ledger");
  assert.ok(markup.indexOf("Excluded by rule") < markup.indexOf("Daily evidence"), "daily evidence follows the review queue");
  assert.ok(markup.indexOf("Daily evidence") < markup.indexOf("Weekly briefs"), "briefs are supporting context");
  assert.ok(markup.indexOf("Weekly briefs") < markup.indexOf("Apps and sites"), "apps are context after the review");
});

test("pay-affecting acknowledgement findings offer approve or reject, not a bare acknowledgement", () => {
  const review = payrollReviewFixture();
  const finding = {
    id: "f-gap", key: "unverified_gap:1", scope: review.scope, dayId: "d1", date: "2026-11-04",
    kind: "unverified_gap" as const, status: "needs_review" as const, effect: "acknowledge" as const,
    span: { startMs: 0, endMs: 360_000 }, durationMs: 360_000, minutes: 6,
    sourceHash: "s", blocksApproval: true, requiredAction: "acknowledge" as const,
    reason: "Tracked time has no valid activity coverage. Approve to keep it payable, or reject to exclude it.",
    citations: [], frameSummaryIds: ["90000000-0000-4000-8000-000000000010"],
  };
  const markup = renderToStaticMarkup(createElement(PayrollReviewView, { review, findings: [finding], onDecide: async () => {} }));
  assert.match(markup, />Approve</);
  assert.match(markup, />Reject</);
  assert.doesNotMatch(markup, />Acknowledge</);
});

test("a running analysis offers cancel and cannot record a decision", () => {
  const review = payrollReviewFixture({
    status: "analyzing",
    run: {
      id: "run-1", reviewId: "95000000-0000-4000-8000-000000000001",
      scope: { organizationId: "10000000-0000-4000-8000-000000000001", personId: "20000000-0000-4000-8000-000000000001" },
      targetRevision: 2, asOf: "2026-11-16T06:05:00Z",
      progress: { phase: "evidence", message: "Reading provider evidence.", daysDone: 0, days: 10, framesClassified: 0, framesReused: 0, findings: 0, remaining: 10, status: "running", nextAttemptAt: null },
      rowVersion: "0",
    },
  });
  const markup = renderToStaticMarkup(createElement(PayrollReviewView, { review, onCancel() {}, onDecide: async () => {} }));
  assert.match(markup, /Cancel analysis/);
  assert.doesNotMatch(markup, />Approve</);
});

test("new audit windows default to the available days in the current period", () => {
  assert.deepEqual(payrollDefaultWindow("2026-11-16", "2026-11-03"), { from: "2026-11-01", through: "2026-11-03", future: false });
  assert.deepEqual(payrollDefaultWindow("2026-11-16", "2026-12-01"), { from: "2026-11-01", through: "2026-11-15", future: false });
  assert.deepEqual(payrollDefaultWindow("2027-01-01", "2026-12-01"), { from: "2026-12-16", through: "2026-12-31", future: true });
});

test("excluded inactivity intervals are shown with frames and breaks carry no frames", () => {
  const review = payrollReviewFixture();
  const base = {
    id: "f1", key: "inactivity:1", scope: review.scope, dayId: "d1", date: "2026-11-04",
    effect: "exclude" as const, sourceHash: "s", blocksApproval: false, requiredAction: "none" as const,
    citations: [],
  };
  const findings = [
    { ...base, kind: "inactivity" as const, status: "auto_excluded" as const, span: { startMs: 0, endMs: 180_000 }, durationMs: 180_000, minutes: 3,
      reason: "Continuous verified zero activity for 3 minutes or more is excluded from pay.", frameSummaryIds: ["90000000-0000-4000-8000-000000000010"] },
    { ...base, id: "f2", key: "break:1", kind: "break" as const, status: "auto_excluded" as const, span: { startMs: 0, endMs: 1_800_000 }, durationMs: 1_800_000, minutes: 30,
      reason: "Break time is unpaid.", frameSummaryIds: [] },
  ];
  const markup = renderToStaticMarkup(createElement(PayrollReviewView, { review, findings }));
  assert.match(markup, /Excluded by rule/);
  assert.match(markup, /Continuous inactivity · 3 minutes or more/);
  assert.match(markup, /1 frame/);
  assert.match(markup, /No frames by policy/);
  assert.doesNotMatch(markup, /Activity during break/);
});

test("the delete control moves from ellipsis to trash to Delete?", () => {
  const label = "Ada Lovelace, November 16, 2026 – November 30, 2026";
  const at = (stage: 0 | 1 | 2) => renderToStaticMarkup(createElement(PayrollDeleteControl, {
    stage, busy: false, label, reviewId: "review", onAdvance() {}, onCancel() {},
  }));
  const idle = at(0);
  assert.match(idle, /data-stage="0"/);
  assert.match(idle, /aria-label="Audit actions for Ada Lovelace/);
  const trash = at(1);
  assert.match(trash, /data-stage="1"/);
  assert.match(trash, /aria-label="Delete audit for Ada Lovelace/);
  const confirm = at(2);
  assert.match(confirm, /data-stage="2"/);
  assert.match(confirm, />Delete\?</);
  assert.match(confirm, /aria-label="Confirm delete audit for Ada Lovelace/);
});

test("the audit history only offers delete for removable audits", () => {
  const markup = renderToStaticMarkup(createElement(PayrollAuditsTable, {
    page: payrollAuditFixture, onDelete: async () => {},
  }));
  assert.equal((markup.match(/data-payroll-delete-trigger/g) ?? []).length, 1);
  assert.match(markup, /Audit actions for Ada Lovelace, November 16, 2026 – November 30, 2026/);
  assert.doesNotMatch(markup, /Audit actions for Ada Lovelace, November 1, 2026 – November 15, 2026/);
});
