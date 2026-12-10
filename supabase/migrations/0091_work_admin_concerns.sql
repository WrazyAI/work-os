-- Administration employee concerns.
--
-- A concern is a durable, admin-only exception record derived from the
-- attendance, recap, and EOD record. It is not an employee notification and it
-- never changes the employee's session state. Detection is idempotent per
-- (organization, person, dedupe_key); an escalated attendance stage supersedes
-- the lower pending stage so one teammate/day never leaves a stack of duplicate
-- attendance rows.
--
-- Resolution is an administrator action. A condition that clears (activity
-- resumes, a late EOD is submitted, recaps are reviewed) records
-- condition_cleared_at but stays pending until the administrator resolves it,
-- so the pending list remains an accurate to-do record rather than a live
-- status board. The acknowledgement table is per administrator and only hides
-- the aggregate bell row for the batch the administrator has already seen.

create table if not exists work_admin_concerns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references work_organizations(id) on delete cascade,
  person_id uuid not null references work_people(id) on delete cascade,
  kind text not null check (kind in (
    'late_clock_in',
    'no_clock_in_2h',
    'no_clock_in',
    'inactivity',
    'no_recap',
    'eod_missing'
  )),
  concern_date date not null,
  dedupe_key text not null check (length(dedupe_key) between 1 and 200),
  timezone text not null default 'UTC',
  status text not null default 'pending' check (status in ('pending', 'resolved')),
  severity text not null default 'warn' check (severity in ('info', 'warn', 'error')),
  occurred_at timestamptz not null,
  detected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  condition_cleared_at timestamptz,
  evidence jsonb not null default '{}'::jsonb,
  resolved_at timestamptz,
  -- The deployed auth schema is Better Auth (neon_auth.user + profiles), and
  -- the existing work_audit_log/work_org_members attribution columns carry no
  -- cross-schema auth foreign key. Keep the actor id as a bare uuid and keep
  -- the display-name snapshot for durable attribution.
  resolved_by uuid,
  resolved_by_name text,
  resolution text check (resolution is null or resolution in (
    'admin_resolved',
    'superseded',
    'condition_cleared'
  )),
  resolution_note text,
  superseded_by_id uuid references work_admin_concerns(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, person_id, dedupe_key),
  check (
    (status = 'pending' and resolved_at is null)
    or (status = 'resolved' and resolved_at is not null and resolution is not null)
  )
);

create index if not exists work_admin_concerns_org_status_time_idx
  on work_admin_concerns (organization_id, status, occurred_at desc);
create index if not exists work_admin_concerns_org_person_date_idx
  on work_admin_concerns (organization_id, person_id, concern_date desc);
create index if not exists work_admin_concerns_org_detected_idx
  on work_admin_concerns (organization_id, status, detected_at desc);
create index if not exists work_admin_concerns_org_date_idx
  on work_admin_concerns (organization_id, concern_date desc);

create table if not exists work_admin_concern_acknowledgements (
  organization_id uuid not null references work_organizations(id) on delete cascade,
  -- Better Auth user id; no cross-schema FK, matching work_org_members.user_id
  -- and work_audit_log.actor_user_id in the deployed schema.
  user_id uuid not null,
  acknowledged_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

alter table work_admin_concerns enable row level security;
alter table work_admin_concern_acknowledgements enable row level security;

-- Service-role/server only. Concerns carry employee names and operational
-- detail; there are deliberately no client RLS policies.
do $$
begin
  revoke all on work_admin_concerns, work_admin_concern_acknowledgements from public;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on work_admin_concerns, work_admin_concern_acknowledgements from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on work_admin_concerns, work_admin_concern_acknowledgements from authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on work_admin_concerns, work_admin_concern_acknowledgements to service_role;
  end if;
end $$;

notify pgrst, 'reload schema';
