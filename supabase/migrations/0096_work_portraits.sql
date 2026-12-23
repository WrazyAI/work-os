-- Illustrated employee portraits.
--
-- A portrait is a small versioned set of option keys. The employee draws their
-- own in Profile settings, and an administrator can draw anyone's in Settings >
-- Members. No image, markup, or free text is stored. The uploaded profile photo
-- is separate state and is never changed here.
--
-- A row belongs to exactly one subject in one organization: the employee
-- record, or the membership while that account has no employee record. The
-- first save after a membership is mapped moves its row to the employee.
--
-- `config` is null once a portrait was removed, or before one exists. The row
-- stays so its revision keeps guarding concurrent edits. Readers treat a missing
-- row, a null, and an unknown version the same way.
--
-- `picture` is what the employee chose to show. The default, 'portrait', means
-- the portrait when there is one, then their uploaded photo, then initials.
-- Choosing never changes `config` or `revision`, and an administrator's save of
-- someone else's portrait never changes the choice. A row that only holds a
-- choice has revision 0, the revision of a portrait that was never saved.

create table if not exists work_portraits (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references work_organizations(id) on delete cascade,
  person_id uuid,
  member_id uuid,
  config jsonb,
  picture text not null default 'portrait' check (picture in ('portrait', 'photo', 'initials')),
  revision integer not null default 1 check (revision >= 0),
  -- Better Auth user id; no cross-schema FK, matching work_admin_concerns.
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint work_portraits_subject_check check (num_nonnulls(person_id, member_id) = 1),
  constraint work_portraits_config_check check (
    config is null or (jsonb_typeof(config) = 'object' and octet_length(config::text) <= 1024)
  ),
  -- The organization is part of both keys, so a row can never point at another
  -- tenant's employee or membership.
  constraint work_portraits_person_fkey foreign key (organization_id, person_id)
    references work_people (organization_id, id) on delete cascade,
  constraint work_portraits_member_fkey foreign key (organization_id, member_id)
    references work_org_members (organization_id, id) on delete cascade,
  constraint work_portraits_person_key unique (organization_id, person_id),
  constraint work_portraits_member_key unique (organization_id, member_id)
);

alter table work_portraits enable row level security;

do $$
begin
  revoke all on work_portraits from public;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on work_portraits from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on work_portraits from authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on work_portraits to service_role;
  end if;
end $$;

notify pgrst, 'reload schema';
