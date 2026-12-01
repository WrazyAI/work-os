-- Manager attestation of whether a generated payroll report was used to pay.
-- Independent of payable-hour approval: recording use never changes hours,
-- findings, or an approval receipt.
begin;

alter table work_payroll_reviews
  add column if not exists usage_status text,
  add column if not exists usage_attested_at timestamptz,
  add column if not exists usage_attested_by uuid,
  add column if not exists usage_note text,
  add column if not exists usage_analysis_revision int,
  add column if not exists usage_request_key text;

do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'work_payroll_reviews_usage_status_check'
  ) then
    alter table work_payroll_reviews
      add constraint work_payroll_reviews_usage_status_check
      check (usage_status is null or usage_status in ('used','not_used'));
  end if;
end $$;

create unique index if not exists work_payroll_reviews_usage_request_key
  on work_payroll_reviews(organization_id, usage_request_key)
  where usage_request_key is not null;

commit;
