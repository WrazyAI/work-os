import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { Pool, PoolClient } from "pg";

/** Two workspaces, every role, and the real portrait migration on an in-process
 * Postgres. Requests go through the real route handlers with real bearer
 * sessions, so authorization is exercised rather than stubbed. */

const id = (group: string, n: number) => `${group}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const org = id("1", 1);
export const otherOrg = id("1", 2);
export const owner = id("4", 1);
export const otherOwner = id("4", 9);

export const people = {
  admin: id("2", 1), manager: id("2", 2), report: id("2", 3), colleague: id("2", 4), stranger: id("2", 5), other: id("2", 9),
} as const;
export const members = {
  admin: id("5", 1), manager: id("5", 2), report: id("5", 3), colleague: id("5", 4), stranger: id("5", 5),
  /** An active account with no employee record. */
  unmapped: id("5", 6),
  /** An employee whose membership was deactivated. */
  inactive: id("5", 7), other: id("5", 9),
} as const;
export const users = {
  admin: id("4", 1), manager: id("4", 2), report: id("4", 3), colleague: id("4", 4), stranger: id("4", 5),
  unmapped: id("4", 6), other: id("4", 9),
} as const;
export type PortraitUser = keyof typeof users;

const tokenOf = (user: PortraitUser, organizationId: string) => `fixture-${user}-${organizationId}`;
export const bearer = (user: PortraitUser, organizationId = org) => `Bearer ${tokenOf(user, organizationId)}`;

export async function closePortraitDatabase() {
  await shared?.close();
  shared = undefined;
}

/** PGlite is one connection. A transaction holds it until release, exactly as
 * a pooled client would hold its own. */
export function pgliteQueryPool(db: PGlite): Pool {
  let tail: Promise<unknown> = Promise.resolve();
  const acquire = () => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    const ready = tail;
    tail = tail.then(() => held);
    return ready.then(() => release);
  };
  const run = async (sql: string, params?: unknown[]) => {
    const result = await db.query(sql, params);
    return { ...result, rowCount: result.affectedRows ?? result.rows.length };
  };
  return {
    async query(sql: string, params?: unknown[]) {
      const release = await acquire();
      try { return await run(sql, params); } finally { release(); }
    },
    async connect() {
      const release = await acquire();
      return { query: run, release } as unknown as PoolClient;
    },
  } as unknown as Pool;
}

let shared: PGlite | undefined;

/** Starting Postgres dominates these tests, so one process shares an instance
 * and each fixture begins from an empty schema. */
export async function portraitFixture({ migrate = true } = {}) {
  const db = shared ??= new PGlite();
  await db.exec(`
    drop schema public cascade;
    create schema public;
    create table work_organizations (
      id uuid primary key, name text, slug text, feature_flags jsonb not null default '{}'::jsonb,
      legacy_owner_id uuid, created_by uuid, created_at timestamptz default now()
    );
    create table profiles (id uuid primary key, email text, display_name text, avatar_url text, role text, created_at timestamptz default now(), updated_at timestamptz);
    create table work_people (
      id uuid primary key, organization_id uuid not null references work_organizations(id) on delete cascade,
      display_name text, email text, active boolean not null default true
    );
    create unique index work_people_org_id_key on work_people (organization_id, id);
    create table work_org_members (
      id uuid primary key, organization_id uuid not null references work_organizations(id) on delete cascade,
      user_id uuid not null, person_id uuid references work_people(id) on delete set null, role text not null,
      feature_flags jsonb not null default '{}'::jsonb, active boolean not null default true,
      created_at timestamptz not null default now()
    );
    create unique index work_org_members_org_id_key on work_org_members (organization_id, id);
    create table work_teams (id uuid primary key, organization_id uuid, name text);
    create table work_team_members (team_id uuid, person_id uuid, is_manager boolean not null default false);
    create table work_tasks (
      id uuid primary key default gen_random_uuid(), user_id uuid, title text, status text not null default 'active',
      assignee_person_ids uuid[] not null default '{}'
    );
    create table work_desktop_sessions (
      id uuid primary key default gen_random_uuid(), organization_id uuid, user_id uuid, token_hash text unique,
      expires_at timestamptz, last_used_at timestamptz, revoked_at timestamptz
    );
    create table work_audit_log (
      id bigint generated always as identity primary key, organization_id uuid not null, actor_user_id uuid,
      action text not null, target_type text not null, target_id text, reason text,
      metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
    );
  `);
  if (migrate) await db.exec(await readFile(new URL("../../supabase/migrations/0096_work_portraits.sql", import.meta.url), "utf8"));

  await db.query(`insert into work_organizations (id, name, slug, legacy_owner_id) values ($1,'Home','home',$2), ($3,'Other','other',$4)`, [org, owner, otherOrg, otherOwner]);
  for (const [name, user] of Object.entries(users)) {
    await db.query(`insert into profiles (id, email, display_name, role) values ($1, $2, $3, 'member')`, [user, `${name}@example.test`, name]);
  }
  for (const [name, person] of Object.entries(people)) {
    await db.query(`insert into work_people (id, organization_id, display_name) values ($1, $2, $3)`, [person, name === "other" ? otherOrg : org, name]);
  }
  const membership = (member: string, organizationId: string, user: string, person: string | null, role: string, active = true) =>
    db.query(`insert into work_org_members (id, organization_id, user_id, person_id, role, active) values ($1,$2,$3,$4,$5,$6)`, [member, organizationId, user, person, role, active]);
  await membership(members.admin, org, users.admin, people.admin, "admin");
  await membership(members.manager, org, users.manager, people.manager, "manager");
  await membership(members.report, org, users.report, people.report, "employee");
  await membership(members.colleague, org, users.colleague, people.colleague, "employee");
  await membership(members.stranger, org, users.stranger, people.stranger, "employee");
  await membership(members.unmapped, org, users.unmapped, null, "admin");
  await membership(members.inactive, org, id("4", 7), null, "employee", false);
  await membership(members.other, otherOrg, users.other, people.other, "admin");
  // The home administrator is an ordinary employee in the other workspace.
  await membership(id("5", 10), otherOrg, users.admin, null, "employee");
  await db.query(`insert into work_teams (id, organization_id, name) values ($1,$2,'Crew')`, [id("7", 1), org]);
  await db.query(`insert into work_team_members values ($1,$2,true), ($1,$3,false)`, [id("7", 1), people.manager, people.report]);
  await db.query(`insert into work_tasks (user_id, title, assignee_person_ids) values ($1,'Shared',$2::uuid[])`, [owner, [people.report, people.colleague]]);
  await db.query(`insert into work_tasks (user_id, title, status, assignee_person_ids) values ($1,'Gone','deleted',$2::uuid[])`, [owner, [people.report, people.stranger]]);

  const session = (user: PortraitUser, organizationId: string) => db.query(
    `insert into work_desktop_sessions (organization_id, user_id, token_hash, expires_at) values ($1,$2,$3, now() + interval '1 day')`,
    [organizationId, users[user], createHash("sha256").update(tokenOf(user, organizationId)).digest("hex")],
  );
  for (const user of Object.keys(users) as PortraitUser[]) await session(user, user === "other" ? otherOrg : org);
  await session("admin", otherOrg);

  const pool = pgliteQueryPool(db);
  const previous = globalThis.__workOsPgPool;
  globalThis.__workOsPgPool = pool;
  return {
    db,
    pool,
    async close() {
      globalThis.__workOsPgPool = previous;
    },
  };
}
