-- Completed-task metrics read work_task_day_events. Administration completions
-- and external/provider-synced completions can update work_tasks without a day
-- event, so backfill one completion event per completed task that lacks one and
-- allow the explicit admin provenance for future writes.

alter table public.work_task_day_events drop constraint if exists work_task_day_events_provenance_check;
alter table public.work_task_day_events add constraint work_task_day_events_provenance_check
  check (provenance in ('nifty_exact', 'provider_observed', 'employee_explicit', 'migration_exact', 'migration_observed', 'agent', 'admin_explicit'));

with attributed as (
  select
    task.organization_id,
    task.id,
    task.provider,
    task.provider_task_id,
    task.title,
    task.status,
    task.due_date,
    task.completed_at,
    coalesce(task.assignee_person_ids[1], creator.id, subscriber.id, prior.person_id) as person_id
  from public.work_tasks task
  left join lateral (
    select person.id
    from public.work_people person
    where person.organization_id = task.organization_id
      and person.nifty_member_id = task.raw->>'created_by'
    limit 1
  ) creator on true
  left join lateral (
    select person.id
    from public.work_people person
    where person.organization_id = task.organization_id
      and person.nifty_member_id is not null
      and coalesce(task.raw->'subscribers', '[]'::jsonb) ? person.nifty_member_id
    limit 1
  ) subscriber on true
  left join lateral (
    select event.person_id
    from public.work_task_day_events event
    where event.organization_id = task.organization_id
      and event.task_id = task.id
    order by event.observed_at
    limit 1
  ) prior on true
  where task.completed = true
    and task.completed_at is not null
    and not exists (
      select 1
      from public.work_task_day_events event
      where event.organization_id = task.organization_id
        and event.task_id = task.id
        and event.event_type = 'completed'
    )
),
resolved as (
  select
    attributed.*,
    coalesce((
      select onboarding.timezone
      from public.work_employee_onboarding onboarding
      where onboarding.organization_id = attributed.organization_id
        and onboarding.person_id = attributed.person_id
      limit 1
    ), 'UTC') as timezone
  from attributed
)
insert into public.work_task_day_events (
  organization_id,
  person_id,
  task_id,
  provider,
  provider_task_id,
  local_date,
  event_type,
  provenance,
  exact_at,
  observed_at,
  task_snapshot,
  metadata,
  idempotency_key
)
select
  resolved.organization_id,
  resolved.person_id,
  resolved.id,
  coalesce(nullif(resolved.provider, ''), 'nifty'),
  coalesce(nullif(resolved.provider_task_id, ''), resolved.id::text),
  (resolved.completed_at at time zone resolved.timezone)::date,
  'completed',
  'migration_exact',
  resolved.completed_at,
  resolved.completed_at,
  jsonb_build_object(
    'title', resolved.title,
    'completed', true,
    'status', resolved.status,
    'dueDate', resolved.due_date
  ),
  jsonb_build_object(
    'sourceField', 'work_tasks.completed_at',
    'backfill', 'completed-task-metrics'
  ),
  'backfill:completed:' || resolved.id::text || ':' || to_char(resolved.completed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
from resolved
on conflict (organization_id, idempotency_key) do nothing;
