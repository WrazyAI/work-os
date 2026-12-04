-- Prompt and notification engagement telemetry.
--
-- This is product audit data, not an observability backend. The append-only
-- event table records what the companion actually did (claimed, shown, fired,
-- clicked, dismissed). Completion stays in work_reports,
-- work_activity_intervals, and work_daily_plans so a retried client event can
-- never rewrite a business outcome.
--
-- `work_notification_reads` is current state, not history: one row per person
-- and bell key. The employee badge counts keys with no read row. The event
-- table keeps every seen/click occurrence for the admin timeline.
--
-- `work_companion_presence` stores visible mascot periods. A 60-second
-- heartbeat updates `last_seen_at`; a row is open while `closed_at` is null and
-- `last_seen_at` is recent. One open row is allowed per person and device.

create table if not exists work_engagement_events (
  id bigint generated always as identity primary key,
  organization_id uuid not null references work_organizations(id) on delete cascade,
  person_id uuid not null references work_people(id) on delete cascade,
  session_id uuid references work_sessions(id) on delete set null,
  local_date date not null,
  event_type text not null check (event_type in (
    'prompt.claimed',
    'prompt.shown',
    'prompt.fired',
    'prompt.failed',
    'prompt.permission_denied',
    'prompt.clicked',
    'prompt.dismissed',
    'prompt.snoozed',
    'bell.opened',
    'bell.closed',
    'bell.tab_viewed',
    'bell.item_seen',
    'bell.item_clicked',
    'flyout.shown',
    'flyout.action_clicked',
    'flyout.dismissed'
  )),
  subject_kind text,
  subject_id text,
  prompt_key text,
  surface text,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  app_version text,
  platform text,
  device_id text,
  permission_state text,
  metadata jsonb not null default '{}'::jsonb,
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  unique (organization_id, person_id, idempotency_key)
);

create index if not exists work_engagement_events_person_time_idx
  on work_engagement_events (organization_id, person_id, occurred_at desc);
create index if not exists work_engagement_events_type_time_idx
  on work_engagement_events (organization_id, event_type, occurred_at desc);
create index if not exists work_engagement_events_prompt_idx
  on work_engagement_events (organization_id, prompt_key)
  where prompt_key is not null;

create table if not exists work_companion_presence (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references work_organizations(id) on delete cascade,
  person_id uuid not null references work_people(id) on delete cascade,
  device_id text not null,
  app_version text,
  platform text,
  opened_at timestamptz not null,
  last_seen_at timestamptz not null,
  closed_at timestamptz,
  close_reason text check (close_reason is null or close_reason in (
    'user_hidden',
    'app_exit',
    'replaced',
    'stale',
    'unknown'
  )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists work_companion_presence_open_uidx
  on work_companion_presence (organization_id, person_id, device_id)
  where closed_at is null;
create index if not exists work_companion_presence_person_time_idx
  on work_companion_presence (organization_id, person_id, opened_at desc);

create table if not exists work_notification_reads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references work_organizations(id) on delete cascade,
  person_id uuid not null references work_people(id) on delete cascade,
  item_key text not null check (length(item_key) between 1 and 200),
  seen_at timestamptz not null default now(),
  clicked_at timestamptz,
  surface text,
  device_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, person_id, item_key)
);

create index if not exists work_notification_reads_person_seen_idx
  on work_notification_reads (organization_id, person_id, seen_at desc);

-- Morning-plan origin is immutable: `goal_provenance` may move when an
-- employee edits an AI draft, but `goal_origin` keeps the first source so the
-- admin read can tell self-authored from AI-inferred and AI-drafted goals.
alter table work_daily_plans add column if not exists goal_origin text;
alter table work_daily_plans drop constraint if exists work_daily_plans_goal_origin_check;
alter table work_daily_plans add constraint work_daily_plans_goal_origin_check
  check (goal_origin is null or goal_origin in ('employee', 'suggested', 'accepted_suggestion', 'ai_draft'));

update work_daily_plans
   set goal_origin = case
     when goal_provenance in ('employee', 'suggested', 'accepted_suggestion', 'ai_draft') then goal_provenance
     when nullif(btrim(coalesce(freeform_intent, '')), '') is not null then 'employee'
     else null
   end
 where goal_origin is null;

create or replace function work_set_daily_plan_goal_origin()
returns trigger
language plpgsql
as $$
begin
  if new.goal_origin is null
     and (nullif(btrim(coalesce(new.focus_summary, '')), '') is not null
          or nullif(btrim(coalesce(new.freeform_intent, '')), '') is not null) then
    new.goal_origin := case
      when new.goal_provenance in ('employee', 'suggested', 'accepted_suggestion', 'ai_draft') then new.goal_provenance
      when nullif(btrim(coalesce(new.freeform_intent, '')), '') is not null then 'employee'
      else null
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists work_daily_plans_goal_origin on work_daily_plans;
create trigger work_daily_plans_goal_origin
  before insert or update on work_daily_plans
  for each row execute function work_set_daily_plan_goal_origin();

alter table work_engagement_events enable row level security;
alter table work_companion_presence enable row level security;
alter table work_notification_reads enable row level security;

-- Service-role/server only. There are deliberately no client RLS policies.
do $$
begin
  revoke all on work_engagement_events, work_companion_presence, work_notification_reads from public;
  revoke all on function work_set_daily_plan_goal_origin() from public;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on work_engagement_events, work_companion_presence, work_notification_reads from anon;
    revoke all on function work_set_daily_plan_goal_origin() from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on work_engagement_events, work_companion_presence, work_notification_reads from authenticated;
    revoke all on function work_set_daily_plan_goal_origin() from authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on work_engagement_events, work_companion_presence, work_notification_reads to service_role;
    grant execute on function work_set_daily_plan_goal_origin() to service_role;
  end if;
end $$;
