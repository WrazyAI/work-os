-- Company holidays.
--
-- An administrator names the days nobody is expected to work. On those days
-- the product stops flagging people and its automatic reminders rest. Nothing
-- here changes what is recorded: sessions keep their scheduled hours, reports
-- and recaps stay, and payroll does not read this table.
--
-- Both dates are calendar days in each employee's own timezone, first and last
-- included. One day has the same first and last date.

create table if not exists work_holidays (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references work_organizations(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  starts_on date not null,
  ends_on date not null,
  -- Better Auth user ids; no cross-schema FK, matching work_admin_concerns.
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint work_holidays_range_check check (ends_on >= starts_on and ends_on - starts_on < 31)
);

create index if not exists work_holidays_org_dates_idx
  on work_holidays (organization_id, starts_on, ends_on);

alter table work_holidays enable row level security;

do $$
begin
  revoke all on work_holidays from public;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on work_holidays from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on work_holidays from authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on work_holidays to service_role;
  end if;
end $$;

-- A flag a holiday explains leaves the queue as `holiday`, so removing the
-- holiday can bring back exactly those flags. Keep every historical resolution
-- valid.
alter table work_admin_concerns
  drop constraint if exists work_admin_concerns_resolution_check;
alter table work_admin_concerns
  add constraint work_admin_concerns_resolution_check
  check (resolution is null or resolution in (
    'admin_resolved',
    'superseded',
    'condition_cleared',
    'excluded',
    'holiday'
  ));

notify pgrst, 'reload schema';
