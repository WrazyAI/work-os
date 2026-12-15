-- Employee concern exclusions.
--
-- Some mapped people should stay in the roster and keep their work record but
-- must not create new administration concerns (test accounts, shared inboxes,
-- owners, and roles the concern sweep does not apply to). The exclusion is a
-- person flag rather than a deleted concern: turning it on resolves the
-- person's pending concerns with an explicit `excluded` resolution so the
-- notification and counts drop immediately, while Resolved keeps the history.
--
-- Detection reads only active, included people. Re-including a person starts
-- fresh detection; previously resolved concerns stay as history.

alter table work_people
  add column if not exists excluded_from_concerns boolean not null default false,
  add column if not exists concerns_excluded_at timestamptz,
  add column if not exists concerns_excluded_by_name text;

create index if not exists work_people_concern_candidates_idx
  on work_people (organization_id, id)
  where active and not excluded_from_concerns;

-- The ledger records why a pending concern left the queue when its person was
-- excluded. Keep every historical resolution valid.
alter table work_admin_concerns
  drop constraint if exists work_admin_concerns_resolution_check;
alter table work_admin_concerns
  add constraint work_admin_concerns_resolution_check
  check (resolution is null or resolution in (
    'admin_resolved',
    'superseded',
    'condition_cleared',
    'excluded'
  ));

notify pgrst, 'reload schema';
