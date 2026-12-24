import { readFile } from "node:fs/promises";
import { members, org, otherOrg, people, portraitFixture, users, type PortraitUser } from "./work-os-portraits-fixture.mts";
import type { WorkOsAccess } from "../../src/lib/work-os-api";

/** The two-workspace fixture plus the schedule, session, report, and flag
 * tables a holiday touches, with the real flag and holiday migrations. */
export async function holidayFixture({ migrate = true } = {}) {
  const fixture = await portraitFixture({ migrate: false });
  await fixture.db.exec(`
    create schema if not exists auth;
    create table if not exists auth.users (id uuid primary key);
    alter table work_people add column excluded_from_concerns boolean not null default false,
      add column updated_at timestamptz default now(), add column worktivity_employee_id text;
    create table work_schedules (
      id uuid primary key default gen_random_uuid(), organization_id uuid, person_id uuid, timezone text,
      shift_start time, shift_end time, break_windows jsonb default '[]', days_of_week int[] not null default '{1,2,3,4,5}',
      effective_from date not null default '2026-01-01', effective_to date, active boolean not null default true,
      arrangement text not null default 'scheduled'
    );
    create table work_schedule_exceptions (
      id uuid primary key default gen_random_uuid(), organization_id uuid, person_id uuid, exception_date date,
      kind text, shift_start time, shift_end time, break_windows jsonb default '[]'
    );
    create table work_sessions (
      id uuid primary key default gen_random_uuid(), organization_id uuid, person_id uuid, schedule_id uuid,
      shift_date date, state text, timezone text default 'UTC', source text,
      scheduled_starts_at timestamptz, scheduled_ends_at timestamptz, clocked_in_at timestamptz, clocked_out_at timestamptz,
      paused_at timestamptz, paused_seconds int default 0, correction_status text default 'valid', correction_reason text,
      clock_in_idempotency_key text, clock_out_idempotency_key text, attendance_status text, attendance_observed_at timestamptz,
      first_follow_up_at timestamptz, next_fallback_at timestamptz, last_prompt_kind text, last_prompt_at timestamptz,
      last_substantive_update_at timestamptz, check_in_interval_minutes int, snoozed_until timestamptz,
      late_acknowledged_at timestamptz, late_reason text, late_reason_provided_at timestamptz,
      exception_acknowledged_at timestamptz, exception_reason text, extended_acknowledged_at timestamptz, created_by uuid,
      created_at timestamptz default now(), updated_at timestamptz
    );
    create table work_session_events (
      id uuid primary key default gen_random_uuid(), organization_id uuid, person_id uuid, session_id uuid, event_type text,
      from_state text, to_state text, source text, observed_at timestamptz, recorded_at timestamptz default now(),
      actor_user_id uuid, idempotency_key text unique, metadata jsonb
    );
    create table work_reports (
      id uuid primary key default gen_random_uuid(), organization_id uuid, person_id uuid, report_date date,
      kind text not null default 'eod', status text, submitted_at timestamptz, created_at timestamptz default now()
    );
    create table work_activity_intervals (
      id uuid primary key default gen_random_uuid(), organization_id uuid, person_id uuid, work_session_id uuid,
      local_date date, generation_status text, review_status text, review_source text, window_end timestamptz
    );
    create table work_daily_plans (
      id uuid primary key default gen_random_uuid(), organization_id uuid, person_id uuid, session_id uuid, shift_date date,
      status text not null default 'draft', revision integer not null default 1, confirmed_at timestamptz,
      freeform_intent text, focus_summary text, goal_provenance text, suggestion_task_ids jsonb default '[]',
      interpretation_metadata jsonb default '{}', clarification_answers jsonb default '{}', updated_at timestamptz default now()
    );
    create table work_daily_plan_items (
      id uuid primary key default gen_random_uuid(), organization_id uuid, plan_id uuid references work_daily_plans(id) on delete cascade,
      task_id uuid, title_snapshot text, disposition text, item_kind text, completion_state text, rank integer
    );
    create table work_task_day_events (
      id uuid primary key default gen_random_uuid(), organization_id uuid, person_id uuid, local_date date,
      event_type text, provider_task_id text
    );
    create table work_attendance_observations (
      id uuid primary key default gen_random_uuid(), organization_id uuid, person_id uuid, provider text, local_date date,
      state text, observed_at timestamptz
    );
    create table work_employee_onboarding (organization_id uuid, person_id uuid, timezone text);
  `);
  const migration = async (name: string) => fixture.db.exec(await readFile(new URL(`../../supabase/migrations/${name}`, import.meta.url), "utf8"));
  await migration("0091_work_admin_concerns.sql");
  await migration("0092_work_concern_exclusions.sql");
  if (migrate) await migration("0097_work_holidays.sql");

  const access = (user: Exclude<PortraitUser, "unmapped">, role: WorkOsAccess["role"] = "employee") => ({
    ctx: { user: { id: users[user] }, profile: { id: users[user], email: `${user}@example.test`, displayName: user } },
    organizationId: user === "other" ? otherOrg : org, organizationOwnerId: users.admin, role,
    personId: people[user], membershipId: members[user], featureFlags: {},
  }) as unknown as WorkOsAccess;
  return {
    ...fixture,
    access,
    async schedule(person: string, options: { organizationId?: string; timezone?: string; start?: string; end?: string; days?: number[] } = {}) {
      await fixture.db.query(
        `insert into work_schedules (organization_id, person_id, timezone, shift_start, shift_end, days_of_week) values ($1,$2,$3,$4,$5,$6::int[])`,
        [options.organizationId ?? org, person, options.timezone ?? "UTC", options.start ?? "09:00", options.end ?? "17:00", options.days ?? [1, 2, 3, 4, 5]],
      );
    },
    async holiday(name: string, startsOn: string, endsOn = startsOn, organizationId = org) {
      await fixture.db.query(`insert into work_holidays (organization_id, name, starts_on, ends_on) values ($1,$2,$3,$4)`, [organizationId, name, startsOn, endsOn]);
    },
    async rows<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
      return (await fixture.db.query(sql, params)).rows as T[];
    },
  };
}
