import assert from "node:assert/strict";
import test from "node:test";
import { payrollFixture, seedPayroll, org, person } from "./helpers/work-os-payroll-fixture.mts";

// The deployed server is not a superuser. These run as an equivalent role, so a
// missing grant fails here instead of in the nightly retention job.
type Fixture = Awaited<ReturnType<typeof payrollFixture>>;
const count = async (f: Fixture, table: string) =>
  (await f.db.query<{ n: number }>(`select count(*)::int as n from ${table}`)).rows[0].n;

test("the application role can purge an expired payroll review", async () => {
  const f = await payrollFixture({ restrictedOwner: true });
  try {
    const who = await f.db.query<{ su: boolean }>("select rolsuper as su from pg_roles where rolname=current_user");
    assert.equal(who.rows[0].su, false, "fixture must not run as a superuser");
    await seedPayroll(f);
    const { purgeExpiredPayroll } = await import("../src/lib/work-os-payroll-retention");
    const result = await purgeExpiredPayroll({ at: new Date("2026-12-17T00:00:00Z") });
    assert.deepEqual(result, { reviews: 1, artifacts: 1, auditEntries: 1, remaining: 0 });
    for (const table of ["work_payroll_reviews", "work_payroll_approvals", "work_payroll_findings", "work_payroll_days"]) {
      assert.equal(await count(f, table), 0, table);
    }
    assert.equal(await count(f, "work_payroll_retention_tombstones"), 1);
  } finally { await f.close(); }
});

test("the purge also completes for a person with saved payroll context", async () => {
  const f = await payrollFixture({ restrictedOwner: true });
  try {
    const { reviewId } = await seedPayroll(f);
    await f.db.query("insert into work_payroll_person_context(organization_id,person_id,retention_expires_at,updated_by) values($1,$2,'2026-12-16Z',$2)", [org, person]);
    // Without an existing version row the source trigger must insert one.
    await f.db.query("delete from work_payroll_source_versions");
    await f.db.query("select work_payroll_purge_expired($1,$2)", [org, reviewId]);
    assert.equal(await count(f, "work_payroll_person_context"), 0);
    assert.equal(await count(f, "work_payroll_reviews"), 0);
  } finally { await f.close(); }
});

test("purge access stays limited to the application role", async () => {
  const f = await payrollFixture({ restrictedOwner: true });
  try {
    const { reviewId } = await seedPayroll(f);
    const acl = await f.db.query<{ grantee: string }>(`select case when a.grantee=0 then 'PUBLIC' else pg_get_userbyid(a.grantee)::text end as grantee
      from pg_proc p, aclexplode(p.proacl) a where p.proname='work_payroll_purge_expired' order by 1`);
    assert.deepEqual(acl.rows.map((row) => row.grantee), ["work_os_app_owner", "work_payroll_retention"]);
    // The application may run the purge but must not be able to become its owner.
    const member = await f.db.query<{ inherits: boolean; sets: boolean }>(`select
      pg_has_role(current_user,'work_payroll_retention','usage') as inherits,
      pg_has_role(current_user,'work_payroll_retention','set') as sets`);
    assert.deepEqual(member.rows[0], { inherits: false, sets: false });
    await assert.rejects(f.db.query("delete from work_payroll_reviews where id=$1", [reviewId]), /maintenance/i);
    await f.db.query("update work_payroll_reviews set retention_expires_at='2100-01-01Z' where id=$1", [reviewId]);
    await assert.rejects(f.db.query("select work_payroll_purge_expired($1,$2)", [org, reviewId]), /not expired/i);
    for (const role of ["anon", "authenticated"]) {
      await f.db.exec(`reset role; set role ${role}`);
      await assert.rejects(f.db.query("select work_payroll_purge_expired($1,$2)", [org, reviewId]), /permission denied/i);
    }
  } finally { await f.close(); }
});
