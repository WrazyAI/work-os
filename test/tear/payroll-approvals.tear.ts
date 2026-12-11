import { assert, choice, expect, host, test } from "@anomaly/tear/mbt";
import { approvePayrollReview, reopenPayrollReview } from "../../src/lib/work-os-payroll-approvals";
import { loadPayrollReview } from "../../src/lib/work-os-payroll-decisions";
import { loadPayrollSourceToken } from "../../src/lib/work-os-payroll-freshness";
import { getPool } from "../../src/lib/db/pool";
import type { PayrollReview } from "../../src/modules/work-os/payroll/contracts";
import { adminAccess } from "../helpers/work-os-admin-otto-fixture.mts";
import { org, payrollFixture, person } from "../helpers/work-os-payroll-fixture.mts";

type Action = { op: "approve" | "retry" | "reopen" };
type App = Awaited<ReturnType<typeof payrollFixture>>;
type Snapshot = { status: PayrollReview["status"]; approvedMinutes: number; activeApproval: boolean; receipts: number };

const reviewId = "90000000-0000-4000-8000-000000000001";
const approvalRequest = { rowVersion: "0", analysisRevision: 1, sourceHash: "source-a", requestKey: "approve" };
const minutes = { recorded: 60, eligibleTracked: 60, break: 0, inactivity: 0, outside: 0, held: 0, manualExcluded: 0, recommended: 60, approved: 0 };
const provider = {
  refreshProvider: async () => ({
    complete: true, watermark: "2026-11-15T23:00:00Z", verifiedAt: "2026-11-16T06:00:00Z",
    fingerprint: "provider-a", pages: 1,
  }),
};

const payroll = host<App, Action, null, Snapshot>({
  async open() {
    const fixture = await payrollFixture();
    try {
      const client = await getPool().connect();
      try {
        const token = await loadPayrollSourceToken(client, { organizationId: org, personId: person });
        await client.query(`INSERT INTO work_payroll_reviews
          (id,organization_id,person_id,pay_date,period_start,period_end,timezone,status,analysis_revision,source_hash,totals,retention_expires_at)
          VALUES ($1,$2,$3,'2026-11-16','2026-11-01','2026-11-15','UTC','ready',1,'source-a',$4,'2099-12-31Z')`,
        [reviewId, org, person, JSON.stringify(minutes)]);
        await client.query(`INSERT INTO work_payroll_analysis_revisions
          (organization_id,review_id,person_id,analysis_revision,source_hash,policy_version,as_of,input_manifest,citation_snapshot,source_token,resolved_policy)
          VALUES ($1,$2,$3,1,'source-a','v1','2026-11-16Z','{}','{}',$4,'{"providerFingerprint":"provider-a"}')`,
        [org, reviewId, person, token]);
        await client.query(`INSERT INTO work_payroll_days
          (organization_id,review_id,person_id,analysis_revision,local_date,week,status,recommended_minutes,source_hash,result)
          VALUES ($1,$2,$3,1,'2026-11-03',1,'resolved',60,'source-a',$4)`,
        [org, reviewId, person, JSON.stringify({ minutes })]);
      } finally {
        client.release();
      }
      return fixture;
    } catch (error) {
      await fixture.close();
      throw error;
    }
  },
  async act(_fixture, action) {
    if (action.op === "reopen") {
      const review = await loadPayrollReview(adminAccess, reviewId);
      await reopenPayrollReview(adminAccess, reviewId, { ...review.token, requestKey: "reopen", reason: "Review new evidence" });
    } else {
      await approvePayrollReview(adminAccess, reviewId, approvalRequest, provider);
    }
    return null;
  },
  async observe(fixture) {
    const review = await loadPayrollReview(adminAccess, reviewId);
    const result = await fixture.db.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM work_payroll_approvals WHERE review_id = $1", [reviewId],
    );
    return {
      status: review.status, approvedMinutes: review.totals.approved,
      activeApproval: review.approval !== null, receipts: result.rows[0].count,
    };
  },
  close: (fixture) => fixture.close(),
});

export default test<Action, undefined, { payroll: typeof payroll }>({
  id: "payroll-approval-lifecycle",
  maxSteps: 6,
  hosts: { payroll },
  // PGlite has one connection. This model checks lifecycle transitions; it
  // does not exercise concurrent approvals or PostgreSQL row locks.
  choices(w) {
    const { status } = w.snapshots.payroll;
    if (status === "ready") return [choice<Action>({ op: "approve" })];
    if (status === "approved") return [choice<Action>({ op: "retry" }), choice<Action>({ op: "reopen" })];
    return [choice<Action>({ op: "retry" })];
  },
  act(w, action) {
    w.hosts.payroll.send(action);
  },
  check(w) {
    const snapshot = w.snapshots.payroll;
    expect(snapshot.receipts, "one-immutable-receipt").toEqual(snapshot.status === "ready" ? 0 : 1);
    assert(snapshot.activeApproval === (snapshot.status === "approved"), "current-approval-matches-status");
    expect(snapshot.approvedMinutes, "active-approved-minutes").toEqual(snapshot.activeApproval ? 60 : 0);
  },
});
