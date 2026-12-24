import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Pool, type PoolClient } from "pg";
import { withTransaction } from "../src/lib/db/typed";
import { deleteHoliday, createHoliday, updateHoliday } from "../src/lib/work-os-holiday-admin";
import { setAdminConcernExclusion } from "../src/lib/work-os-admin-concerns";
import type { WorkOsAccess } from "../src/lib/work-os-api";
import { disposablePayrollTarget } from "./helpers/work-os-payroll-postgres.mts";
import { org, people, users } from "./helpers/work-os-portraits-fixture.mts";

// Two real connections are the point here: PGlite runs on one backend and
// cannot show who waits for whom.
const unavailable = !process.env.WORK_OS_TEST_POSTGRES_URL || process.env.WORK_OS_TEST_POSTGRES_DISPOSABLE !== "1"
  ? "Requires explicit disposable loopback PostgreSQL; set WORK_OS_TEST_POSTGRES_URL and WORK_OS_TEST_POSTGRES_DISPOSABLE=1."
  : false;

const access = {
  ctx: { user: { id: users.admin }, profile: { id: users.admin, email: "admin@example.test", displayName: "Admin" } },
  organizationId: org, organizationOwnerId: users.admin, role: "admin", personId: people.admin, featureFlags: {},
} as unknown as WorkOsAccess;

async function withDatabase(run: (pool: Pool) => Promise<void>) {
  const target = disposablePayrollTarget();
  const setup = new Pool({ connectionString: target.href, max: 1, connectionTimeoutMillis: 10_000 });
  const database = `work_holidays_test_${randomUUID().replaceAll("-", "")}`;
  await setup.query(`create database ${database}`);
  target.pathname = `/${database}`;
  const pool = new Pool({ connectionString: target.href, max: 6, connectionTimeoutMillis: 10_000, statement_timeout: 15_000 });
  const previous = globalThis.__workOsPgPool;
  globalThis.__workOsPgPool = pool;
  try {
    await pool.query(`
      do $$ begin
        if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
        if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
        if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
      end $$;
      create schema auth;
      create table auth.users (id uuid primary key);
      create table work_organizations (id uuid primary key, name text);
      create table work_people (
        id uuid primary key, organization_id uuid not null references work_organizations(id) on delete cascade,
        display_name text, email text, active boolean not null default true, updated_at timestamptz default now()
      );
      create table work_audit_log (
        id bigint generated always as identity primary key, organization_id uuid not null references work_organizations(id),
        actor_user_id uuid, action text not null, target_type text not null, target_id text, reason text,
        metadata jsonb not null default '{}', created_at timestamptz not null default now()
      );
    `);
    for (const name of ["0091_work_admin_concerns.sql", "0092_work_concern_exclusions.sql", "0097_work_holidays.sql"]) {
      await pool.query(await readFile(new URL(`../supabase/migrations/${name}`, import.meta.url), "utf8"));
    }
    await pool.query("insert into work_organizations values ($1, 'Fixture')", [org]);
    await pool.query("insert into work_people (id, organization_id, display_name) values ($1, $3, 'Report'), ($2, $3, 'Colleague')", [people.report, people.colleague, org]);
    await run(pool);
  } finally {
    globalThis.__workOsPgPool = previous;
    await pool.end();
    await setup.query(`drop database ${database} with (force)`);
    await setup.end();
  }
}

const flag = (pool: Pool, person: string, date: string, rested = false) => pool.query(`
  insert into work_admin_concerns (organization_id, person_id, kind, concern_date, dedupe_key, occurred_at, status, resolution, resolved_at)
  values ($1, $2, 'no_clock_in', $3::date, $3::text, now(), $4, $5, $6)
`, [org, person, date, rested ? "resolved" : "pending", rested ? "holiday" : null, rested ? new Date() : null]);

const flags = async (pool: Pool, person: string) => Object.fromEntries((await pool.query<{ day: string; state: string }>(
  "select concern_date::text as day, coalesce(resolution, status) as state from work_admin_concerns where person_id = $1 order by 1", [person],
)).rows.map((row) => [row.day, row.state]));

/** The exclusion's two writes, run apart so a test can act between them. */
const exclude = (client: PoolClient) => client.query("update work_people set excluded_from_concerns = true where id = $1", [people.report]);
const resolvePending = (client: PoolClient) => client.query("update work_admin_concerns set status = 'resolved', resolved_at = now(), resolution = 'excluded' where person_id = $1 and status = 'pending'", [people.report]);

async function someoneWaits(pool: Pool) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const { rows } = await pool.query("select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'");
    if (rows.length) return true;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return false;
}

test("removing a holiday waits for an exclusion in progress and leaves nothing pending", { skip: unavailable }, () => withDatabase(async (pool) => {
  const { holiday } = await createHoliday(access, { name: "Christmas Day", startsOn: "2026-12-25" });
  await flag(pool, people.report, "2026-12-25", true);
  await flag(pool, people.colleague, "2026-12-25", true);
  let removing!: ReturnType<typeof deleteHoliday>;
  const waited = await withTransaction(async (client) => {
    await exclude(client);
    await resolvePending(client);
    removing = deleteHoliday(access, holiday.id);
    removing.catch(() => undefined);
    return someoneWaits(pool);
  }, pool);
  assert.deepEqual((await removing).flags, { cleared: 0, restored: 1 });
  assert.ok(waited, "the restore waits for the person being excluded");
  assert.deepEqual(await flags(pool, people.report), { "2026-12-25": "holiday" });
  assert.deepEqual(await flags(pool, people.colleague), { "2026-12-25": "pending" });
}));

test("moving a holiday takes the person before any flag, so an exclusion can finish", { skip: unavailable }, () => withDatabase(async (pool) => {
  const { holiday } = await createHoliday(access, { name: "Closure", startsOn: "2026-12-25" });
  await flag(pool, people.report, "2026-12-25", true);
  await flag(pool, people.report, "2026-12-28");
  let moving!: ReturnType<typeof updateHoliday>;
  const waited = await withTransaction(async (client) => {
    await exclude(client);
    moving = updateHoliday(access, holiday.id, { name: "Closure", startsOn: "2026-12-28" });
    // A failure surfaces below, after the exclusion has had its turn.
    moving.catch(() => undefined);
    const blocked = await someoneWaits(pool);
    // Had the move already taken the 28th's flag, this would be a deadlock.
    await resolvePending(client);
    return blocked;
  }, pool);
  assert.deepEqual((await moving).flags, { cleared: 0, restored: 0 });
  assert.ok(waited, "the move waits for the person being excluded");
  assert.deepEqual(await flags(pool, people.report), { "2026-12-25": "holiday", "2026-12-28": "excluded" });
}));

test("an exclusion that arrives second resolves what the removal restored", { skip: unavailable }, () => withDatabase(async (pool) => {
  for (let round = 0; round < 25; round += 1) {
    await pool.query("delete from work_admin_concerns");
    await setAdminConcernExclusion(access, people.report, false);
    const { holiday } = await createHoliday(access, { name: "Closure", startsOn: "2026-12-25", endsOn: "2026-12-28" });
    for (const date of ["2026-12-25", "2026-12-28"]) await flag(pool, people.report, date, true);
    for (const date of ["2026-12-29", "2026-12-30"]) await flag(pool, people.report, date);
    // Both directions at once: two flags return and two are cleared.
    await Promise.all([
      updateHoliday(access, holiday.id, { name: "Closure", startsOn: "2026-12-29", endsOn: "2026-12-30" }),
      setAdminConcernExclusion(access, people.report, true),
    ]);
    assert.ok(!Object.values(await flags(pool, people.report)).includes("pending"), `round ${round}: an excluded person has no pending flag`);
    await deleteHoliday(access, holiday.id);
  }
}));
