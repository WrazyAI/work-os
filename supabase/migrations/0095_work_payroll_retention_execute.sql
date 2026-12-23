-- Let the server's own role run the payroll retention purge.
--
-- 0078 granted EXECUTE to the installing role and then transferred ownership to
-- work_payroll_retention. ALTER FUNCTION ... OWNER TO rewrites the old owner's
-- permission entry to the new owner, so that grant was lost. The job only calls
-- the function once a review has expired, so it first failed on 2026-12-16.
--
-- This changes permissions only; it deletes nothing itself.
begin;

-- Membership is needed to grant on a function the retention role owns. As in
-- 0078 it is removed again, so the server never keeps the role's delete rights.
do $$ begin execute format('grant work_payroll_retention to %I',current_user); end $$;
do $$ begin
  execute format('grant execute on function public.work_payroll_purge_expired(uuid,uuid) to %I',current_user);
end $$;
do $$ begin execute format('revoke work_payroll_retention from %I',current_user); end $$;

-- Purging a person's saved payroll context fires work_payroll_source_touch as
-- the retention role, which upserts a version row. 0078 gave that role select,
-- update and delete here but not insert.
grant insert on public.work_payroll_source_versions to work_payroll_retention;

commit;
