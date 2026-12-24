import type { PoolClient } from "pg";
import { getPool } from "@/lib/db/pool";
import { execSql, queryRows, withTransaction, type Queryable } from "@/lib/db/typed";
import { HOLIDAY_MAX_DAYS, holidayOn, type CompanyHoliday, type HolidayDay } from "@wrazy/work-os-shared/holidays";

/** Reads of the company holiday list, and the one place it touches flags.
 *
 * Every reminder, flag, and count asks this module whether a date rests, then
 * hands the answer to the schedule resolvers through `restOnHolidays`. Saving
 * a holiday lives in `work-os-holiday-admin`. */

type HolidayRow = { id: string; organization_id: string; name: string; starts_on: string; ends_on: string };

export const holidaysMissing = (error: unknown) => (error as { code?: string } | null)?.code === "42P01";

export const holidayRecord = (row: Omit<HolidayRow, "organization_id">): CompanyHoliday => ({
  id: String(row.id), name: row.name, startsOn: row.starts_on, endsOn: row.ends_on,
});

/** Holidays touching the range, per organization. A server ahead of migration
 * 0097 has no holidays yet; every workday read still has to work. */
export async function loadHolidaysByOrganization(
  organizationIds: readonly string[],
  range: { from: string; through: string },
  db: Queryable = getPool(),
): Promise<Map<string, CompanyHoliday[]>> {
  const byOrganization = new Map<string, CompanyHoliday[]>();
  if (!organizationIds.length) return byOrganization;
  let rows: HolidayRow[];
  try {
    rows = await queryRows<HolidayRow>(db, `
      select id, organization_id, name, starts_on::text as starts_on, ends_on::text as ends_on
        from work_holidays
       where organization_id = any($1::uuid[]) and starts_on <= $3::date and ends_on >= $2::date
       order by starts_on, id
    `, [organizationIds, range.from, range.through]);
  } catch (error) {
    if (holidaysMissing(error)) return byOrganization;
    throw error;
  }
  for (const row of rows ?? []) {
    const list = byOrganization.get(row.organization_id) ?? [];
    list.push(holidayRecord(row));
    byOrganization.set(row.organization_id, list);
  }
  return byOrganization;
}

export async function loadHolidays(
  organizationId: string,
  range: { from: string; through: string },
  db: Queryable = getPool(),
): Promise<CompanyHoliday[]> {
  return (await loadHolidaysByOrganization([organizationId], range, db)).get(organizationId) ?? [];
}

/** How far ahead a holiday looks for the next expected shift: past the longest
 * closure seen from its first day, then two weeks of days off after it. */
export const NEXT_SHIFT_DAYS = HOLIDAY_MAX_DAYS + 14;

/** Holidays that can matter to a workday being judged at `at`: far enough back
 * for a session left open, far enough ahead for the next shift. */
export function loadHolidaysAround(organizationId: string, at: Date): Promise<CompanyHoliday[]> {
  const day = (offset: number) => new Date(at.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
  return loadHolidays(organizationId, { from: day(-8), through: day(NEXT_SHIFT_DAYS + 1) });
}

/** Whether one recorded workday is a holiday in its organization. */
export async function holidayOnDate(organizationId: string, date: string): Promise<HolidayDay | null> {
  return holidayOn(await loadHolidays(organizationId, { from: date, through: date }), date);
}

/** Makes the flag queue agree with the holiday list, in both directions.
 *
 * A pending flag dated on a holiday is resolved as `holiday`; a flag resolved
 * that way returns to pending when its date is no longer one. Only the flag
 * moves: sessions, recaps, and reports are never touched, and anything an
 * administrator resolved stays resolved. Safe to repeat, so the save runs it
 * at once and every sweep runs it again for a flag that raced the save.
 *
 * Excluding a person locks the person, then resolves their flags. This takes
 * the same order: every person whose flags would move is locked before any
 * flag is, by id so that two runs agree too. An exclusion that committed first
 * is then seen by the restore, one that comes second resolves what was
 * restored, and neither holds a flag while waiting for the person. The locks
 * only work inside one transaction, so a caller lends its client or none. */
export async function reconcileHolidayFlags(
  organizationIds: readonly string[],
  client?: PoolClient,
): Promise<{ cleared: number; restored: number }> {
  if (!organizationIds.length) return { cleared: 0, restored: 0 };
  return client ? reconcileFlags(organizationIds, client) : withTransaction((tx) => reconcileFlags(organizationIds, tx));
}

async function reconcileFlags(organizationIds: readonly string[], db: PoolClient) {
  const moving = await queryRows<{ id: string }>(db, `
    select person.id from work_people person
     where person.organization_id = any($1::uuid[]) and exists (
       select 1 from work_admin_concerns concern
        where concern.organization_id = person.organization_id and concern.person_id = person.id
          and (concern.status = 'pending' or concern.resolution = 'holiday')
          and (concern.status = 'pending') = exists (
            select 1 from work_holidays holiday
             where holiday.organization_id = concern.organization_id
               and concern.concern_date between holiday.starts_on and holiday.ends_on
          )
     )
     order by person.id
     for no key update of person
  `, [organizationIds]);
  if (!moving.length) return { cleared: 0, restored: 0 };
  const scope = [organizationIds, moving.map((person) => person.id)];
  const cleared = await execSql(db, `
    update work_admin_concerns concern
       set status = 'resolved', resolved_at = now(), resolved_by = null, resolved_by_name = null,
           resolution = 'holiday', resolution_note = holiday.name, updated_at = now()
      from work_holidays holiday
     where concern.organization_id = any($1::uuid[]) and concern.person_id = any($2::uuid[])
       and concern.status = 'pending'
       and holiday.organization_id = concern.organization_id
       and concern.concern_date between holiday.starts_on and holiday.ends_on
  `, scope);
  const restored = await execSql(db, `
    update work_admin_concerns concern
       set status = 'pending', resolved_at = null, resolved_by = null, resolved_by_name = null,
           resolution = null, resolution_note = null, updated_at = now()
      from work_people person
     where concern.organization_id = any($1::uuid[]) and concern.person_id = any($2::uuid[])
       and concern.status = 'resolved' and concern.resolution = 'holiday'
       and person.organization_id = concern.organization_id and person.id = concern.person_id
       and person.active and not person.excluded_from_concerns
       and not exists (
         select 1 from work_holidays holiday
          where holiday.organization_id = concern.organization_id
            and concern.concern_date between holiday.starts_on and holiday.ends_on
       )
  `, scope);
  return { cleared, restored };
}
