-- Soft-hide a generated payroll audit without destroying its payroll record.
--
-- A deleted audit leaves the audit history and every payroll read/mutation
-- path, but its days, findings, decisions, approvals, exports and audit events
-- stay until the normal retention purge. Regenerating the same window revives
-- the row, so uniqueness per person + window still holds and no duplicate
-- history is created.
begin;

alter table work_payroll_reviews
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid;

-- The audit history reads live rows newest first; keep the expired/deleted
-- rows out of the hot path.
create index if not exists work_payroll_reviews_live_audits
  on work_payroll_reviews(organization_id, pay_date desc)
  where deleted_at is null;

commit;
