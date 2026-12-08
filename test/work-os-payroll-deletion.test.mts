import assert from "node:assert/strict";
import test from "node:test";
import { payrollFixture, org, person } from "./helpers/work-os-payroll-fixture.mts";
import { adminAccess, adminUser, otherOrgAdminAccess } from "./helpers/work-os-admin-otto-fixture.mts";
import type { WorkOsAccess } from "../src/lib/work-os-api";

// The break this catches: a delete destroying approval evidence, hiding an
// approved or payroll-used audit, or a deleted window creating a duplicate
// review when it is analyzed again.
const deletion = () => import("../src/lib/work-os-payroll-deletion");
const reads = () => import("../src/lib/work-os-payroll-reads");
const runs = () => import("../src/lib/work-os-payroll-runs");

const reviewId = "96000000-0000-4000-8000-000000000001";
const approvedId = "96000000-0000-4000-8000-000000000002";
const usedId = "96000000-0000-4000-8000-000000000003";

type Row = Record<string, unknown>;
async function queryRows(
  f: Awaited<ReturnType<typeof payrollFixture>>,
  sql: string,
  params: unknown[] = [],
): Promise<Row[]> {
  return (await f.db.query(sql, params)).rows as Row[];
}

async function seedReview(
  f: Awaited<ReturnType<typeof payrollFixture>>,
  id: string,
  input: { from: string; through: string; payDate: string; status?: string; usage?: string | null },
) {
  await f.db.query(`insert into work_payroll_reviews
    (id,organization_id,person_id,pay_date,period_start,period_end,timezone,status,analysis_revision,row_version,source_hash,totals,retention_expires_at,usage_status)
    values($1,$2,$3,$4::date,$5::date,$6::date,'UTC',$7,1,0,'hash','{}',now() + interval '1 year',$8)`,
  [id, org, person, input.payDate, input.from, input.through, input.status ?? "needs_review", input.usage ?? null]);
}

test("a generated audit is hidden without destroying its payroll record", async () => {
  const { deletePayrollAudit } = await deletion();
  const { listPayrollAudits, listPayrollRoster, listPayrollDays, loadPayrollReview } = await reads();
  const f = await payrollFixture();
  try {
    await seedReview(f, reviewId, { from: "2026-11-01", through: "2026-11-15", payDate: "2026-11-16" });
    const before = await listPayrollAudits(adminAccess, { cursor: null, limit: 50 });
    assert.equal(before.total, 1);
    assert.equal(before.items[0].canDelete, true);

    const result = await deletePayrollAudit(adminAccess, reviewId, "delete-1");
    assert.equal(result.reviewId, reviewId);
    assert.ok(Number.isFinite(Date.parse(result.deletedAt)));

    const [row] = await queryRows(f,
      `select deleted_at, deleted_by, status, analysis_revision from work_payroll_reviews where id=$1`,
      [reviewId],
    );
    assert.ok(row.deleted_at, "the row stays in the database");
    assert.equal(row.deleted_by, adminUser);
    assert.equal(row.status, "needs_review", "deleting is not an approval change");

    assert.equal((await listPayrollAudits(adminAccess, { cursor: null, limit: 50 })).total, 0);
    const roster = await listPayrollRoster(adminAccess, { payDate: "2026-11-16", cursor: null, limit: 50, recordsOnly: true });
    assert.equal(roster.items.length, 0);
    await assert.rejects(loadPayrollReview(adminAccess, reviewId), /not found/i);
    await assert.rejects(listPayrollDays(adminAccess, reviewId, { cursor: null, limit: 50 }), /not found/i);

    const events = await queryRows(f,
      `select metadata from work_audit_log where action='payroll.deleted' and target_id=$1`,
      [reviewId],
    );
    assert.equal(events.length, 1);
    assert.equal((events[0].metadata as Record<string, unknown>).requestKey, "delete-1");

    const replay = await deletePayrollAudit(adminAccess, reviewId, "delete-2");
    assert.equal(replay.deletedAt, result.deletedAt, "a retry returns the recorded deletion");
    const [after] = await queryRows(f,
      `select count(*)::int as n from work_audit_log where action='payroll.deleted' and target_id=$1`,
      [reviewId],
    );
    assert.equal(after.n, 1, "a retry does not append a second event");
  } finally { await f.close(); }
});

test("approved and payroll-used audits stay in the record", async () => {
  const { deletePayrollAudit } = await deletion();
  const { listPayrollAudits } = await reads();
  const f = await payrollFixture();
  try {
    await seedReview(f, approvedId, {
      from: "2026-10-16", through: "2026-10-31", payDate: "2026-11-01", status: "approved",
    });
    await seedReview(f, usedId, {
      from: "2026-10-01", through: "2026-10-15", payDate: "2026-10-16", usage: "used",
    });
    const audits = await listPayrollAudits(adminAccess, { cursor: null, limit: 50 });
    assert.equal(audits.items.find((item) => item.reviewId === approvedId)?.canDelete, false);
    assert.equal(audits.items.find((item) => item.reviewId === usedId)?.canDelete, false);

    await assert.rejects(deletePayrollAudit(adminAccess, approvedId, "approved-delete"), /approved/i);
    await assert.rejects(deletePayrollAudit(adminAccess, usedId, "used-delete"), /used for payroll/i);

    const rows = await queryRows(f,
      `select id, deleted_at from work_payroll_reviews where id in ($1,$2)`,
      [approvedId, usedId],
    );
    assert.equal(rows.length, 2);
    assert.ok(rows.every((row) => row.deleted_at === null));
  } finally { await f.close(); }
});

test("regenerating the same window revives a hidden audit", async () => {
  const { deletePayrollAudit } = await deletion();
  const { startPayrollRun } = await runs();
  const { listPayrollAudits, loadPayrollReview } = await reads();
  const f = await payrollFixture();
  try {
    await seedReview(f, reviewId, { from: "2026-11-01", through: "2026-11-15", payDate: "2026-11-16" });
    await deletePayrollAudit(adminAccess, reviewId, "delete-revive");

    const run = await startPayrollRun(adminAccess, {
      personId: person, payDate: "2026-11-16", requestKey: "revive-1",
    });
    assert.equal(run.reviewId, reviewId, "the same person + window keeps one review");

    const [row] = await queryRows(f, `select deleted_at from work_payroll_reviews where id=$1`, [reviewId]);
    assert.equal(row.deleted_at, null);
    const review = await loadPayrollReview(adminAccess, reviewId);
    assert.equal(review.id, reviewId);
    assert.equal((await listPayrollAudits(adminAccess, { cursor: null, limit: 50 })).total, 1);
  } finally { await f.close(); }
});

test("deleting is admin-only and organization-scoped", async () => {
  const { deletePayrollAudit } = await deletion();
  const f = await payrollFixture();
  try {
    await seedReview(f, reviewId, { from: "2026-11-01", through: "2026-11-15", payDate: "2026-11-16" });
    await assert.rejects(deletePayrollAudit(otherOrgAdminAccess, reviewId, "foreign"), /not found/i);
    await assert.rejects(
      deletePayrollAudit({ ...adminAccess, role: "manager" } as WorkOsAccess, reviewId, "manager"),
      /admin-only/i,
    );
    const [row] = await queryRows(f, `select deleted_at from work_payroll_reviews where id=$1`, [reviewId]);
    assert.equal(row.deleted_at, null);
  } finally { await f.close(); }
});
