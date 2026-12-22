import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import type { Pool } from "pg";
import type { WorkOsAccess } from "../../src/lib/work-os-api";

/** In-memory Postgres with the tables the employee day and Insights
 * projections read, wired into the production database helper. */
export const org = "10000000-0000-4000-8000-000000000001";
export const person = "20000000-0000-4000-8000-000000000001";
export const other = "20000000-0000-4000-8000-000000000002";
export const owner = "30000000-0000-4000-8000-000000000001";
export const access = { organizationId: org, personId: person, organizationOwnerId: owner, role: "employee", ctx: { user: { id: owner } }, featureFlags: {} } as WorkOsAccess;
export const now = new Date("2026-11-04T12:00:00Z");
export const id = (n: number) => `40000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export async function fixture() {
  const database = new PGlite();
  await database.exec(`
    create table work_organizations(id uuid primary key, feature_flags jsonb default '{}');
    create table work_people(id uuid primary key, organization_id uuid, nifty_member_id text, display_name text, email text);
    create table work_employee_onboarding(organization_id uuid, person_id uuid, timezone text);
    create table work_projects(id uuid primary key, name text, provider_project_id text);
    create table work_tasks(id uuid primary key, user_id uuid, organization_id uuid, provider text default 'local', provider_task_id text, provider_project_id text,
      title text, description text, completed boolean default false, status text default 'open', workflow_status text default 'pending', priority text, due_date date,
      provider_created_at timestamptz, created_at timestamptz default '2026-10-01', updated_at timestamptz default '2026-11-04',
      provider_updated_at timestamptz, completed_at timestamptz, assignee_person_ids uuid[] default '{}', assignee_provider_ids text[] default '{}',
      assigned_by_person_id uuid, raw jsonb default '{}', parent_task_id uuid, parent_provider_task_id text, project_id uuid references work_projects(id));
    create table work_task_day_events(id uuid primary key, organization_id uuid, person_id uuid, task_id uuid, local_date date, event_type text,
      observed_at timestamptz, exact_at timestamptz, task_snapshot jsonb);
    create table work_daily_plans(id uuid primary key, organization_id uuid, person_id uuid, shift_date date, status text, freeform_intent text,
      focus_summary text, goal_provenance text, suggestion_task_ids uuid[], revision int);
    create table work_daily_plan_items(id uuid primary key, plan_id uuid references work_daily_plans(id), task_id uuid references work_tasks(id),
      item_kind text, completion_state text, completed_at timestamptz, source text, disposition text, title_snapshot text);
    create table work_sessions(id uuid primary key, organization_id uuid, person_id uuid, shift_date date, state text, clocked_in_at timestamptz,
      clocked_out_at timestamptz, created_at timestamptz, correction_status text, correction_reason text, paused_seconds int,
      provider_break_seconds int, provider_break_observed_at timestamptz, provider_break_provenance text, attendance_observed_at timestamptz);
    create table work_check_ins(id uuid primary key, organization_id uuid, person_id uuid, shift_date date, substantive boolean, input_text text, update_kind text);
    create table work_evidence(id uuid primary key, user_id uuid, person_id uuid, evidence_date date, source text, title text, metrics jsonb);
    create table work_provider_connections(organization_id uuid, provider text, active boolean);
    create table work_source_accounts(organization_id uuid, person_id uuid, provider text, verified boolean);
    insert into work_organizations(id) values ('${org}');
    insert into work_people values ('${person}', '${org}', 'member-a', 'Ada', 'ada@example.test'), ('${other}', '${org}', null, 'Other', 'other@example.test');
    insert into work_employee_onboarding values ('${org}', '${person}', 'UTC');
  `);
  const trace: Array<{ sql: string; rows: number; bytes: number }> = [];
  const previousPool = globalThis.__workOsPgPool;
  globalThis.__workOsPgPool = { query: async (sql: string, values?: unknown[]) => {
    assert.match(sql, /^\s*(select|with)\b/i, "production helper must not write in the fixture");
    const result = await database.query(sql, values);
    trace.push({ sql, rows: result.rows.length, bytes: Buffer.byteLength(JSON.stringify(result.rows)) });
    return result;
  } } as unknown as Pool;
  return { database, trace, close: async () => { globalThis.__workOsPgPool = previousPool; await database.close(); } };
}
