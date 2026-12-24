import type { PoolClient } from "pg";
import { getPool } from "@/lib/db/pool";
import { execSql, queryOne, queryRows, withTransaction, type Queryable } from "@/lib/db/typed";
import {
  WorkOsConflictError,
  WorkOsForbiddenError,
  WorkOsNotFoundError,
  WorkOsValidationError,
  type WorkOsAccess,
} from "@/lib/work-os-api";
import { workOsActorUserId } from "@/lib/work-os-internal";
import { holidayRecord, holidaysMissing, reconcileHolidayFlags } from "@/lib/work-os-holidays";
import { parseHoliday, type CompanyHoliday } from "@wrazy/work-os-shared/holidays";

/** Administrators' side of company holidays. Every read and write is scoped to
 * `access.organizationId`; an id from another workspace is simply not found. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUMNS = "id, name, starts_on::text as starts_on, ends_on::text as ends_on";

type Row = Parameters<typeof holidayRecord>[0];
/** What a change did to the flag queue, so the receipt can say so. */
export type HolidayFlagChange = { cleared: number; restored: number };

/** The holiday table arrives with migration 0097. */
export class HolidaysUnavailableError extends Error {
  constructor() {
    super("Holidays are not available on this server yet.");
  }
}

function requireAdmin(access: WorkOsAccess) {
  if (access.role !== "admin") throw new WorkOsForbiddenError("Only administrators can change holidays.");
}

function parsed(body: unknown) {
  const result = parseHoliday(body);
  if (!result.ok) throw new WorkOsValidationError(result.error);
  return result.holiday;
}

function holidayId(value: string) {
  if (!UUID.test(value)) throw new WorkOsNotFoundError("That holiday no longer exists.");
  return value;
}

async function guarded<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (holidaysMissing(error)) throw new HolidaysUnavailableError();
    throw error;
  }
}

export async function listHolidays(access: WorkOsAccess): Promise<CompanyHoliday[]> {
  requireAdmin(access);
  return guarded(async () => (await queryRows<Row>(getPool(), `
    select ${COLUMNS} from work_holidays where organization_id = $1 order by starts_on, id
  `, [access.organizationId])).map(holidayRecord));
}

/** One change at a time per workspace, so two administrators cannot both add
 * the same day. */
async function lockWorkspace(db: Queryable, access: WorkOsAccess) {
  await queryOne(db, "select id from work_organizations where id = $1 for no key update", [access.organizationId]);
}

async function refuseOverlap(db: Queryable, access: WorkOsAccess, holiday: Omit<CompanyHoliday, "id">, exceptId: string | null) {
  const taken = await queryOne<{ name: string }>(db, `
    select name from work_holidays
     where organization_id = $1 and starts_on <= $3::date and ends_on >= $2::date and ($4::uuid is null or id <> $4::uuid)
     order by starts_on limit 1
  `, [access.organizationId, holiday.startsOn, holiday.endsOn, exceptId]);
  if (taken) throw new WorkOsConflictError(`${taken.name} already covers one of those days.`, "holiday_overlap");
}

async function settle(db: PoolClient, access: WorkOsAccess, action: string, holiday: CompanyHoliday): Promise<HolidayFlagChange> {
  const flags = await reconcileHolidayFlags([access.organizationId], db);
  await execSql(db, `
    insert into work_audit_log (organization_id, actor_user_id, action, target_type, target_id, metadata)
    values ($1, $2, $3, 'holiday', $4, $5::jsonb)
  `, [access.organizationId, workOsActorUserId(access), action, holiday.id, JSON.stringify({
    name: holiday.name, startsOn: holiday.startsOn, endsOn: holiday.endsOn, ...flags,
  })]);
  return flags;
}

export async function createHoliday(access: WorkOsAccess, body: unknown): Promise<{ holiday: CompanyHoliday; flags: HolidayFlagChange }> {
  requireAdmin(access);
  const input = parsed(body);
  return guarded(() => withTransaction(async (db) => {
    await lockWorkspace(db, access);
    await refuseOverlap(db, access, input, null);
    const row = await queryOne<Row>(db, `
      insert into work_holidays (organization_id, name, starts_on, ends_on, created_by, updated_by)
      values ($1, $2, $3::date, $4::date, $5, $5) returning ${COLUMNS}
    `, [access.organizationId, input.name, input.startsOn, input.endsOn, workOsActorUserId(access)]);
    const holiday = holidayRecord(row!);
    return { holiday, flags: await settle(db, access, "holiday.created", holiday) };
  }));
}

export async function updateHoliday(access: WorkOsAccess, id: string, body: unknown): Promise<{ holiday: CompanyHoliday; flags: HolidayFlagChange }> {
  requireAdmin(access);
  const target = holidayId(id);
  const input = parsed(body);
  return guarded(() => withTransaction(async (db) => {
    await lockWorkspace(db, access);
    const existing = await queryOne(db, "select id from work_holidays where organization_id = $1 and id = $2 for update", [access.organizationId, target]);
    if (!existing) throw new WorkOsNotFoundError("That holiday no longer exists.");
    await refuseOverlap(db, access, input, target);
    const row = await queryOne<Row>(db, `
      update work_holidays set name = $3, starts_on = $4::date, ends_on = $5::date, updated_by = $6, updated_at = now()
       where organization_id = $1 and id = $2 returning ${COLUMNS}
    `, [access.organizationId, target, input.name, input.startsOn, input.endsOn, workOsActorUserId(access)]);
    const holiday = holidayRecord(row!);
    return { holiday, flags: await settle(db, access, "holiday.updated", holiday) };
  }));
}

export async function deleteHoliday(access: WorkOsAccess, id: string): Promise<{ flags: HolidayFlagChange }> {
  requireAdmin(access);
  const target = holidayId(id);
  return guarded(() => withTransaction(async (db) => {
    const row = await queryOne<Row>(db, `
      delete from work_holidays where organization_id = $1 and id = $2 returning ${COLUMNS}
    `, [access.organizationId, target]);
    if (!row) throw new WorkOsNotFoundError("That holiday no longer exists.");
    return { flags: await settle(db, access, "holiday.deleted", holidayRecord(row)) };
  }));
}
