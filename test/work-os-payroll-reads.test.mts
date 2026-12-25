import assert from "node:assert/strict";
import test from "node:test";
import { payrollFixture, org, person } from "./helpers/work-os-payroll-fixture.mts";
import { adminAccess, otherOrgAdminAccess } from "./helpers/work-os-admin-otto-fixture.mts";
import type { PayrollDayResult } from "../src/modules/work-os/payroll/contracts";

// The break this catches: a roster/days read leaking source arrays, returning
// page length as total, or allowing a manager/foreign admin to read payroll.
const reads = () => import("../src/lib/work-os-payroll-reads");
const api = () => import("../src/lib/work-os-payroll-api");
const reviewId = "94000000-0000-4000-8000-000000000001";
const dayId = "94000000-0000-4000-8000-000000000002";
const findingKey = "inactivity:0-600000";

// Payroll approval lifecycle regression: live values and immutable receipts.
// Uses the existing in-memory PGlite fixture and synthetic provider response.
const lifecycleMinutes = (recommended: number) => ({
  recorded: recommended + 5, eligibleTracked: recommended + 5, outside: 0,
  break: 5, inactivity: 0, held: 0, manualExcluded: 0, recommended, approved: 0,
});
const lifecycleProvider = {
  refreshProvider: async () => ({ complete: true, watermark: "2026-11-15T23:00:00Z",
    verifiedAt: "2026-11-16T06:00:00Z", fingerprint: "provider-a", pages: 1 }),
};
const lifecycleCommand = { rowVersion: "0", analysisRevision: 2, sourceHash: "source-a", requestKey: "approve-lifecycle" };
const lifecycleTotals = { ...lifecycleMinutes(90), recorded: 100, eligibleTracked: 100, break: 10 };

async function seedApprovalLifecycle(f: Awaited<ReturnType<typeof payrollFixture>>) {
  const { getPool } = await import("../src/lib/db/pool");
  const { loadPayrollSourceToken } = await import("../src/lib/work-os-payroll-freshness");
  const client = await getPool().connect();
  let token: string;
  try { token = await loadPayrollSourceToken(client, { organizationId: org, personId: person }); }
  finally { client.release(); }
  await f.db.query(`INSERT INTO work_payroll_reviews
    (id,organization_id,person_id,pay_date,period_start,period_end,timezone,status,analysis_revision,source_hash,totals,retention_expires_at)
    VALUES ($1,$2,$3,'2026-11-16','2026-11-01','2026-11-15','UTC','ready',2,'source-a',$4::jsonb,'2099-12-31Z')`,
  [reviewId, org, person, JSON.stringify(lifecycleTotals)]);
  for (const revision of [1, 2]) {
    await f.db.query(`INSERT INTO work_payroll_analysis_revisions
      (organization_id,review_id,person_id,analysis_revision,source_hash,policy_version,as_of,input_manifest,citation_snapshot,source_token,resolved_policy)
      VALUES ($1,$2,$3,$4,'source-a','v1','2026-11-16Z','{}','{}',$5,'{"providerFingerprint":"provider-a"}')`,
    [org, reviewId, person, revision, token]);
  }
  // A previous analysis revision must not be rewritten on reopen.
  for (const [revision, date, recommended, approved] of [
    [1, "2026-11-02", 15, 15], [2, "2026-11-03", 60, 0], [2, "2026-11-04", 30, 0],
  ] as const) {
    const result = { date, minutes: { ...lifecycleMinutes(recommended), approved }, blockers: [] };
    await f.db.query(`INSERT INTO work_payroll_days
      (organization_id,review_id,person_id,analysis_revision,local_date,week,status,recommended_minutes,approved_minutes,source_hash,original_result,result)
      VALUES ($1,$2,$3,$4,$5,1,'resolved',$6,$7,'source-a',$8::jsonb,$9::jsonb)`,
    [org, reviewId, person, revision, date, recommended, approved,
      JSON.stringify({ ...result, minutes: { ...result.minutes, approved: 0 } }), JSON.stringify(result)]);
  }
}

async function storedLifecycleDays(f: Awaited<ReturnType<typeof payrollFixture>>) {
  return (await f.db.query<{ analysis_revision: number; approved_minutes: number; recommended_minutes: number;
    result: { minutes: ReturnType<typeof lifecycleMinutes> }; original_result: unknown }>(
    `SELECT analysis_revision,approved_minutes,recommended_minutes,result,original_result FROM work_payroll_days
      WHERE organization_id=$1 AND review_id=$2 ORDER BY analysis_revision,local_date`, [org, reviewId])).rows;
}

async function storedLifecycleReceipts(f: Awaited<ReturnType<typeof payrollFixture>>) {
  return (await f.db.query(`SELECT * FROM work_payroll_approvals WHERE organization_id=$1 AND review_id=$2 ORDER BY revision`, [org, reviewId])).rows;
}

async function assertLiveLifecycle(approved: boolean) {
  const { loadPayrollReview, listPayrollRoster, listPayrollAudits, listPayrollDays, loadPayrollDay } = await reads();
  const live = await loadPayrollReview(adminAccess, reviewId);
  assert.equal(live.status, approved ? "approved" : "reopened");
  assert.equal(live.approval !== null, approved);
  const expected = { ...lifecycleTotals, approved: approved ? 90 : 0 };
  assert.deepEqual(live.totals, expected);
  const roster = await listPayrollRoster(adminAccess, { payDate: "2026-11-16", cursor: null, limit: 50, recordsOnly: true });
  assert.deepEqual(roster.items.find((row) => row.reviewId === reviewId)?.totals, expected);
  const audits = await listPayrollAudits(adminAccess, { cursor: null, limit: 50 });
  assert.deepEqual(audits.items.find((row) => row.reviewId === reviewId)?.totals, expected);
  assert.equal(audits.approvedMinutes, expected.approved, "only the live approval counts, never a kept receipt or an older revision");
  const scoped = (filters: object) => listPayrollAudits(adminAccess, { cursor: null, limit: 1, ...filters }).then((page) => page.approvedMinutes);
  assert.equal(await scoped({ status: "failed" }), expected.approved, "the status filter narrows rows, not the approved total");
  assert.equal(await scoped({ from: "2026-11-15", through: "2026-11-30" }), expected.approved);
  assert.equal(await scoped({ from: "2026-12-01" }), 0);
  assert.equal(await scoped({ q: "not a person" }), 0);
  assert.equal((await listPayrollAudits(otherOrgAdminAccess, { cursor: null, limit: 50 })).approvedMinutes, 0);
  const days = await listPayrollDays(adminAccess, reviewId, { cursor: null, limit: 50 });
  assert.equal(days.total, 2);
  assert.deepEqual(days.items.map((day) => day.minutes), [60, 30].map((n) => ({ ...lifecycleMinutes(n), approved: approved ? n : 0 })));
  for (const day of days.items) {
    assert.ok(day.id);
    assert.deepEqual((await loadPayrollDay(adminAccess, reviewId, day.id)).minutes, day.minutes);
  }
  return live;
}

test("approval and reopen synchronize active day and review totals without rewriting receipts or prior revisions", async () => {
  const f = await payrollFixture();
  try {
    await seedApprovalLifecycle(f);
    const { approvePayrollReview, reopenPayrollReview } = await import("../src/lib/work-os-payroll-approvals");
    const { loadPayrollPrint } = await import("../src/lib/work-os-payroll-exports");
    const initialDays = await storedLifecycleDays(f);
    const receipt = await approvePayrollReview(adminAccess, reviewId, lifecycleCommand, lifecycleProvider);
    const approved = await assertLiveLifecycle(true);
    const approvedDays = await storedLifecycleDays(f);
    assert.deepEqual(approvedDays.map((day) => day.approved_minutes), [15, 60, 30]);
    assert.deepEqual(approvedDays.map((day) => day.result.minutes.approved), [15, 60, 30]);
    assert.deepEqual(receipt.days.map((day) => day.minutes.approved), [60, 30]);
    assert.equal(receipt.totals.approved, 90);
    const receiptsBefore = await storedLifecycleReceipts(f);
    assert.equal(receiptsBefore.length, 1);

    // An invalid/stale command must not change live totals or receipts.
    await assert.rejects(reopenPayrollReview(adminAccess, reviewId, {
      ...approved.token, rowVersion: "0", requestKey: "stale-reopen", reason: "Synthetic stale token",
    }), /changed/i);
    await assertLiveLifecycle(true);
    assert.deepEqual(await storedLifecycleReceipts(f), receiptsBefore);

    const reopened = await reopenPayrollReview(adminAccess, reviewId, {
      ...approved.token, requestKey: "reopen-lifecycle", reason: "Synthetic new evidence",
    });
    assert.equal(reopened.totals.approved, 0);
    const reloaded = await assertLiveLifecycle(false);
    assert.equal(Number(reloaded.token.rowVersion), Number(approved.token.rowVersion) + 1);
    assert.equal(reloaded.token.analysisRevision, approved.token.analysisRevision);
    assert.equal(reloaded.token.sourceHash, approved.token.sourceHash);
    assert.equal(reloaded.retentionExpiresAt, approved.retentionExpiresAt);
    const { rows: [stored] } = await f.db.query<{ totals: typeof lifecycleTotals; approved_minutes: number | null;
      current_approval_id: string | null; approved_by: string | null; approved_at: unknown; approval_note: string | null }>(
      "SELECT totals,approved_minutes,current_approval_id,approved_by,approved_at,approval_note FROM work_payroll_reviews WHERE id=$1", [reviewId]);
    assert.deepEqual(stored.totals, lifecycleTotals);
    assert.equal(stored.approved_minutes, null);
    assert.equal(stored.current_approval_id, null);
    assert.equal(stored.approved_by, null);
    assert.equal(stored.approved_at, null);
    assert.equal(stored.approval_note, null);
    const reopenedDays = await storedLifecycleDays(f);
    assert.deepEqual(reopenedDays, initialDays, "only active approval fields may change across approve/reopen");
    assert.deepEqual(await storedLifecycleReceipts(f), receiptsBefore, "receipt bytes, hash and metadata must not change");
    const printed = await loadPayrollPrint(adminAccess, receipt.id);
    assert.equal(printed.snapshotHash, receipt.snapshotHash);
    assert.deepEqual(printed.totals, receipt.totals);
    assert.deepEqual(printed.days, receipt.days);

    // Retrying the original key returns the historical receipt, not a new approval.
    const retry = await approvePayrollReview(adminAccess, reviewId, lifecycleCommand, lifecycleProvider);
    assert.equal(retry.id, receipt.id);
    assert.equal(retry.snapshotHash, receipt.snapshotHash);
    await assertLiveLifecycle(false);
    assert.deepEqual(await storedLifecycleReceipts(f), receiptsBefore);
    const audit = await f.db.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM work_audit_log WHERE organization_id=$1 AND target_id=$2 AND action='payroll.reopened'", [org, reviewId]);
    assert.equal(audit.rows[0].n, 1);
  } finally { await f.close(); }
});

test("legacy stale approval JSON and reopened day columns are projected correctly without any backfill", async () => {
  const f = await payrollFixture();
  try {
    await seedApprovalLifecycle(f);
    const { approvePayrollReview } = await import("../src/lib/work-os-payroll-approvals");
    await approvePayrollReview(adminAccess, reviewId, lifecycleCommand, lifecycleProvider);
    const receipts = await storedLifecycleReceipts(f);
    // Recreate old approve behavior: day scalar set, JSON left at zero.
    await f.db.query(`UPDATE work_payroll_days SET result=jsonb_set(result,'{minutes,approved}','0'::jsonb,true)
      WHERE organization_id=$1 AND review_id=$2 AND analysis_revision=2`, [org, reviewId]);
    await assertLiveLifecycle(true);
    // Recreate old reopen behavior: aggregate JSON and day scalar stay approved.
    // This write is to a synthetic in-memory fixture only.
    await f.db.query(`UPDATE work_payroll_reviews SET status='reopened',current_approval_id=NULL,
      approved_minutes=NULL,approved_by=NULL,approved_at=NULL,approval_note=NULL,row_version=row_version+1 WHERE id=$1`, [reviewId]);
    const staleDays = await storedLifecycleDays(f);
    const rawBefore = await f.db.query("SELECT totals FROM work_payroll_reviews WHERE id=$1", [reviewId]);
    assert.equal((rawBefore.rows[0] as { totals: { approved: number } }).totals.approved, 90);
    assert.deepEqual(staleDays.map((day) => day.approved_minutes), [15, 60, 30]);
    await assertLiveLifecycle(false);
    assert.deepEqual(await storedLifecycleDays(f), staleDays);
    assert.deepEqual((await f.db.query("SELECT totals FROM work_payroll_reviews WHERE id=$1", [reviewId])).rows, rawBefore.rows);
    assert.deepEqual(await storedLifecycleReceipts(f), receipts);
  } finally { await f.close(); }
});

async function seed(f: Awaited<ReturnType<typeof payrollFixture>>) {
  const day: PayrollDayResult = {
    id: null, scope: { organizationId: org, personId: person }, date: "2026-11-05", week: 1,
    partition: [{ span: { startMs: 0, endMs: 600_000 }, category: "held", findingKey }],
    exactMs: { payable: 0, break: 0, inactivity: 0, held: 600_000, manual: 0, outside: 0 },
    minutes: { recorded: 10, eligibleTracked: 10, outside: 0, break: 0, inactivity: 0, held: 10, manualExcluded: 0, recommended: 0, approved: 0 },
    findings: [], blockers: [], sourceHash: "day", decisionKeys: [], decisionState: {}, decisionAmounts: {},
  };
  await f.db.query(`insert into work_payroll_reviews
    (id,organization_id,person_id,pay_date,period_start,period_end,timezone,status,analysis_revision,row_version,source_hash,totals,retention_expires_at)
    values($1,$2,$3,'2026-11-16','2026-11-01','2026-11-15','UTC','needs_review',1,0,'hash','{"held":10}',now() + interval '1 year')`, [reviewId, org, person]);
  await f.db.query(`insert into work_payroll_analysis_revisions
    (organization_id,review_id,person_id,analysis_revision,source_hash,policy_version,as_of,input_manifest,citation_snapshot)
    values($1,$2,$3,1,'hash','v1','2026-11-16T06:05:00Z','{}','{}')`, [org, reviewId, person]);
  await f.db.query(`insert into work_payroll_days
    (id,organization_id,review_id,person_id,analysis_revision,local_date,week,status,recorded_ms,eligible_ms,exact_ms,partition,held_minutes,recommended_minutes,source_hash,result)
    values($1,$2,$3,$4,1,'2026-11-05',1,'needs_review',600000,600000,'{}','[]',10,0,'day',$5::jsonb)`,
  [dayId, org, reviewId, person, JSON.stringify(day)]);
  await f.db.query(`insert into work_payroll_findings
    (organization_id,review_id,person_id,analysis_revision,day_id,finding_key,kind,status,effect,blocks_approval,required_action,reason,citations,source_hash)
    values($1,$2,$3,1,$4,$5,'inactivity','needs_review','hold',true,'decide','Held run','[]','hash')`, [org, reviewId, person, dayId, findingKey]);
}

test("roster, days, findings and one day read within the organization", async () => {
  const { listPayrollRoster, listPayrollDays, listPayrollFindings, loadPayrollDay } = await reads();
  const f = await payrollFixture();
  try {
    await seed(f);
    const roster = await listPayrollRoster(adminAccess, { payDate: "2026-11-16", cursor: null, limit: 50 });
    assert.equal(roster.total, 1);
    assert.equal(roster.items[0].reviewId, reviewId);
    assert.equal(roster.items[0].mapped, false, "an existing record is not proof of a verified mapping");
    assert.equal(roster.period.from, "2026-11-01");
    const days = await listPayrollDays(adminAccess, reviewId, { cursor: null, limit: 50 });
    assert.equal(days.total, 1);
    assert.equal(days.items[0].id, dayId);
    assert.deepEqual(days.items[0].evidence, { sessions: [], scheduleSource: null, sampledFrames: 0 });
    assert.equal("captures" in days.items[0], false);
    assert.equal("frameCandidates" in days.items[0], false);
    const findings = await listPayrollFindings(adminAccess, reviewId, { status: "needs_review", cursor: null, limit: 50 });
    assert.equal(findings.total, 1);
    assert.equal(findings.items[0].key, findingKey);
    assert.equal(findings.items[0].scope.personId, person);
    const day = await loadPayrollDay(adminAccess, reviewId, dayId);
    assert.equal(day.date, "2026-11-05");
  } finally { await f.close(); }
});

test("a stored partial window is reviewed as stored, not recomputed from the pay date", async () => {
  const { listPayrollRoster, loadPayrollReview } = await reads();
  const f = await payrollFixture();
  try {
    await seed(f);
    await f.db.query("update work_payroll_reviews set period_end='2026-11-10' where id=$1", [reviewId]);
    const review = await loadPayrollReview(adminAccess, reviewId);
    assert.equal(review.period.from, "2026-11-01");
    assert.equal(review.period.through, "2026-11-10");
    assert.equal(review.period.payDate, "2026-11-16");
    assert.equal(review.period.weeks[1].through, "2026-11-10");
    const roster = await listPayrollRoster(adminAccess, { payDate: "2026-11-16", cursor: null, limit: 50 });
    assert.equal(roster.items[0].reviewId, reviewId);
  } finally { await f.close(); }
});

test("cross-org reads are not found and expired records are refused", async () => {
  const { listPayrollDays, loadPayrollDay } = await reads();
  const f = await payrollFixture();
  try {
    await seed(f);
    await assert.rejects(listPayrollDays(otherOrgAdminAccess, reviewId, { cursor: null, limit: 50 }), /not found/i);
    await assert.rejects(loadPayrollDay(otherOrgAdminAccess, reviewId, dayId), /not found/i);
    await f.db.query("update work_payroll_reviews set retention_expires_at='2000-01-01Z' where id=$1", [reviewId]);
    await assert.rejects(listPayrollDays(adminAccess, reviewId, { cursor: null, limit: 50 }), /expired/i);
  } finally { await f.close(); }
});

test("an audit exposes its queued progress and pages findings without repeating a row", async () => {
  const { loadPayrollReview, listPayrollRoster, listPayrollFindings } = await reads();
  const f = await payrollFixture();
  try {
    await seed(f);
    await f.db.query(`insert into work_payroll_runs
      (organization_id,review_id,person_id,status,phase,progress,target_revision,as_of,request_key,resolved_policy)
      values($1,$2,$3,'queued','recaps','{"message":"Queued payroll analysis."}',2,'2026-11-16T06:05:00Z','queued-test','{}')`, [org, reviewId, person]);
    await f.db.query(`insert into work_payroll_findings
      (organization_id,review_id,person_id,analysis_revision,day_id,finding_key,kind,status,effect,required_action,reason,source_hash)
      values($1,$2,$3,1,$4,'outside:1','outside_window','auto_excluded','exclude','none','Outside shift','hash')`, [org, reviewId, person, dayId]);
    const review = await loadPayrollReview(adminAccess, reviewId);
    assert.equal(review.run?.progress.status, "queued");
    assert.equal(review.run?.targetRevision, 2);
    const roster = await listPayrollRoster(adminAccess, { payDate: "2026-11-16", cursor: null, limit: 50, recordsOnly: true });
    assert.equal(roster.items[0].auditStatus, "queued");
    const first = await listPayrollFindings(adminAccess, reviewId, { status: null, cursor: null, limit: 1 });
    await assert.rejects(listPayrollFindings(adminAccess, reviewId, {
      status: null, cursor: first.nextCursor, limit: 1, analysisRevision: 2,
    }), /revision changed/i);
    assert.ok(first.nextCursor);
    const second = await listPayrollFindings(adminAccess, reviewId, { status: null, cursor: first.nextCursor, limit: 1 });
    assert.notEqual(first.items[0].id, second.items[0].id);
    assert.equal(second.total, 2);
    assert.equal(second.nextCursor, null);
  } finally { await f.close(); }
});

test("the audits view lists every retained audit across pay dates with filters and paging", async () => {
  const { listPayrollAudits, listPayrollRoster } = await reads();
  const f = await payrollFixture();
  const pastId = "94000000-0000-4000-8000-000000000009";
  const approvedId = "94000000-0000-4000-8000-00000000000b";
  const expiredId = "94000000-0000-4000-8000-00000000000a";
  try {
    await seed(f);
    await f.db.query(`insert into work_payroll_reviews
      (id,organization_id,person_id,pay_date,period_start,period_end,timezone,status,analysis_revision,row_version,source_hash,totals,retention_expires_at)
      values($1,$2,$3,'2026-10-16','2026-10-01','2026-10-10','UTC','needs_review',1,0,'hash-past','{"recommended":49}',now() + interval '1 year')`, [pastId, org, person]);
    await f.db.query(`insert into work_payroll_reviews
      (id,organization_id,person_id,pay_date,period_start,period_end,timezone,status,analysis_revision,row_version,source_hash,totals,retention_expires_at)
      values($1,$2,$3,'2026-11-01','2026-10-16','2026-10-31','UTC','approved',2,0,'hash-approved','{"approved":120}',now() + interval '1 year')`, [approvedId, org, person]);
    await f.db.query(`insert into work_payroll_reviews
      (id,organization_id,person_id,pay_date,period_start,period_end,timezone,status,analysis_revision,row_version,source_hash,totals,retention_expires_at)
      values($1,$2,$3,'2026-09-16','2026-09-01','2026-09-15','UTC','failed',1,0,'hash-expired','{}','2000-01-01Z')`, [expiredId, org, person]);

    // Records still show the one review that counts for the selected pay date.
    const records = await listPayrollRoster(adminAccess, { payDate: "2026-11-16", cursor: null, limit: 50, recordsOnly: true });
    assert.equal(records.items.length, 1);
    assert.equal(records.items[0].reviewId, reviewId);

    const all = await listPayrollAudits(adminAccess, { cursor: null, limit: 50 });
    assert.equal(all.total, 3, "expired audits are not listed");
    assert.deepEqual(all.items.map((item) => item.reviewId), [reviewId, approvedId, pastId]);
    assert.deepEqual(all.items.map((item) => item.payDate), ["2026-11-16", "2026-11-01", "2026-10-16"]);
    assert.deepEqual(all.items.map((item) => item.window), [
      { from: "2026-11-01", through: "2026-11-15" },
      { from: "2026-10-16", through: "2026-10-31" },
      { from: "2026-10-01", through: "2026-10-10" },
    ]);
    assert.equal(all.items[2].totals.recommended, 49);
    assert.equal(all.items[1].analysisRevision, 2);
    assert.equal(all.counts.approved, 1);
    assert.equal(all.approvedMinutes, 0, "an approved status without a live approval adds no hours");

    const approved = await listPayrollAudits(adminAccess, { status: "approved", cursor: null, limit: 50 });
    assert.deepEqual(approved.items.map((item) => item.reviewId), [approvedId]);

    const searched = await listPayrollAudits(adminAccess, { q: "ada", cursor: null, limit: 50 });
    assert.equal(searched.total, 3);
    const missing = await listPayrollAudits(adminAccess, { q: "not a person", cursor: null, limit: 50 });
    assert.equal(missing.total, 0);

    const inOctober = await listPayrollAudits(adminAccess, { from: "2026-10-01", through: "2026-10-31", cursor: null, limit: 50 });
    assert.deepEqual(inOctober.items.map((item) => item.reviewId), [approvedId, pastId]);
    const throughOctober15 = await listPayrollAudits(adminAccess, { through: "2026-10-15", cursor: null, limit: 50 });
    assert.deepEqual(throughOctober15.items.map((item) => item.reviewId), [pastId]);
    const exactPayDate = await listPayrollAudits(adminAccess, { payDate: "2026-10-16", cursor: null, limit: 50 });
    assert.deepEqual(exactPayDate.items.map((item) => item.reviewId), [pastId]);
    assert.equal(exactPayDate.period?.from, "2026-10-01");
    assert.equal(exactPayDate.period?.through, "2026-10-15");
    assert.equal(all.period, undefined, "an all-period list has no single period");

    const first = await listPayrollAudits(adminAccess, { cursor: null, limit: 1 });
    assert.ok(first.nextCursor);
    const second = await listPayrollAudits(adminAccess, { cursor: first.nextCursor, limit: 1 });
    const third = await listPayrollAudits(adminAccess, { cursor: second.nextCursor, limit: 1 });
    assert.deepEqual([first.items[0].reviewId, second.items[0].reviewId, third.items[0].reviewId], [reviewId, approvedId, pastId]);
    assert.equal(third.nextCursor, null);

    await assert.rejects(listPayrollAudits(adminAccess, { status: "bogus" as never, cursor: null, limit: 50 }), /unknown payroll review status/i);
    await assert.rejects(listPayrollAudits(adminAccess, { from: "2026-11-30", through: "2026-11-01", cursor: null, limit: 50 }), /period end/i);

    const foreign = await listPayrollAudits(otherOrgAdminAccess, { cursor: null, limit: 50 });
    assert.equal(foreign.total, 0);
    assert.equal(foreign.items.length, 0);
  } finally { await f.close(); }
});

test("route shells use admin auth and service-secret routes reject unauthenticated calls", async () => {
  const { readFileSync } = await import("node:fs");
  const rosterRoute = readFileSync(new URL("../src/app/api/work-os/admin/payroll/route.ts", import.meta.url), "utf8");
  const serviceRoute = readFileSync(new URL("../src/app/api/work-os/admin/payroll/run-due/route.ts", import.meta.url), "utf8");
  assert.match(rosterRoute, /requirePayrollAdmin/);
  assert.match(serviceRoute, /payrollCronAuthorized/);
  const { payrollCronAuthorized } = await import("../src/lib/work-os-payroll-recap-approval");
  assert.equal(payrollCronAuthorized(new Request("http://localhost/x")), false);
  const { payrollLimit } = await api();
  assert.equal(payrollLimit(new URL("http://localhost/x?limit=1000")), 100);
});
