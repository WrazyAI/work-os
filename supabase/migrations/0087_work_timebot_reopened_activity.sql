-- A same-interval Worktivity reopen can end a gap started by an early clock-out
-- rather than a no_activity marker. Set that boundary ahead of the generic
-- context trigger (PostgreSQL runs equivalent triggers in name order).
create or replace function work_timebot_activity_return_context()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  select max(exit.observed_at) into new.previous_observed_at
    from public.work_session_events resumed
    join public.work_session_events exit
      on exit.organization_id = resumed.organization_id
     and exit.person_id = resumed.person_id
     and exit.session_id = resumed.session_id
     and exit.event_type = 'clock_out'
     and exit.from_state is distinct from 'eod_due'
     and exit.observed_at = (resumed.metadata->>'previousClockedOutAt')::timestamptz
     and exit.observed_at <= resumed.observed_at
   where resumed.id = new.session_event_id
     and resumed.organization_id = new.organization_id;
  return new;
exception when others then
  raise warning 'timebot activity return context skipped for session event %: %', new.session_event_id, sqlerrm;
  return new;
end;
$$;

revoke all on function public.work_timebot_activity_return_context() from public;

drop trigger if exists work_timebot_activity_return_context on public.work_notification_outbox;
create trigger work_timebot_activity_return_context
before insert on public.work_notification_outbox
for each row
when (new.event_type = 'activity_resumed' and new.previous_observed_at is null)
execute function public.work_timebot_activity_return_context();
