import { getPool } from "@/lib/db/pool";
import { execSql, queryOne, queryRows, withTransaction, type Queryable } from "@/lib/db/typed";
import {
  accessibleWorkOsPersonIds,
  WorkOsConflictError,
  WorkOsNotFoundError,
  WorkOsValidationError,
  type WorkOsAccess,
} from "@/lib/work-os-api";
import { workOsActorUserId } from "@/lib/work-os-internal";
import {
  normalizePortraitConfig,
  parsePortraitConfig,
  type PortraitConfig,
  type PortraitDirectory,
  type PortraitRecord,
  type PortraitSaveRequest,
  type PortraitSaveResponse,
  type PortraitSubject,
} from "@wrazy/work-os-shared/portrait";

type PortraitRow = { person_id: string | null; member_id: string | null; mapped_person_id: string | null; config: unknown; revision: number };
type EffectiveRow = { id: string; person_id: string | null; config: unknown; revision: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const pgCode = (error: unknown) => (error as { code?: string } | null)?.code;
const record = (row: { config: unknown; revision: number }): PortraitRecord => ({
  config: normalizePortraitConfig(row.config), revision: Number(row.revision),
});

/** Another administrator saved first. The current record travels with the
 * refusal so the editor can offer it without discarding the draft. */
export class PortraitConflictError extends WorkOsConflictError {
  current: PortraitRecord;
  constructor(current: PortraitRecord) {
    super("This portrait was changed by someone else.", "portrait_changed");
    this.current = current;
  }
}

/** The portrait table arrives with migration 0096. */
export class PortraitsUnavailableError extends Error {
  constructor() {
    super("Portraits are not available on this server yet.");
  }
}

/** Strict request parsing: one subject, a known revision, a valid portrait. */
export function parsePortraitSave(body: unknown): PortraitSaveRequest {
  const input = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
  const { personId, membershipId, expectedRevision, config } = input;
  if ((personId === undefined) === (membershipId === undefined)) {
    throw new WorkOsValidationError("Name one employee or one membership.");
  }
  const id = personId ?? membershipId;
  if (typeof id !== "string" || !UUID.test(id)) throw new WorkOsValidationError("That employee is not valid.");
  if (typeof expectedRevision !== "number" || !Number.isInteger(expectedRevision) || expectedRevision < 0) {
    throw new WorkOsValidationError("expectedRevision must be the revision you loaded.");
  }
  const subject: PortraitSubject = personId !== undefined ? { personId: id } : { membershipId: id };
  if (config === null) return { subject, expectedRevision, config: null };
  const parsed = parsePortraitConfig(config);
  if (!parsed.ok) throw new WorkOsValidationError(parsed.error);
  return { subject, expectedRevision, config: parsed.config };
}

/** People whose names this account already sees: its reporting scope, plus the
 * co-assignees on its own tasks. Null means the whole organization. */
async function visiblePersonIds(access: WorkOsAccess, db: Queryable): Promise<Set<string> | null> {
  const accessible = await accessibleWorkOsPersonIds(access);
  if (accessible === null) return null;
  const visible = new Set(accessible);
  if (access.personId && access.organizationOwnerId) {
    const rows = await queryRows<{ person_id: string }>(db, `
      select distinct unnest(t.assignee_person_ids) as person_id
        from work_tasks t
       where t.user_id = $1
         and t.status not in ('archived', 'deleted')
         and t.assignee_person_ids @> array[$2::uuid]
    `, [access.organizationOwnerId, access.personId]);
    for (const row of rows) if (row.person_id) visible.add(row.person_id);
  }
  return visible;
}

/** Every portrait this account may see in its active workspace, in one read. */
export async function loadPortraitDirectory(access: WorkOsAccess, db: Queryable = getPool()): Promise<PortraitDirectory> {
  const scope = { organizationId: access.organizationId, userId: access.ctx.user.id };
  let rows: PortraitRow[];
  try {
    rows = await queryRows<PortraitRow>(db, `
      select p.person_id, p.member_id, m.person_id as mapped_person_id, p.config, p.revision
        from work_portraits p
        left join work_org_members m
          on m.organization_id = p.organization_id and m.id = p.member_id
       where p.organization_id = $1
       order by p.updated_at
    `, [access.organizationId]);
  } catch (error) {
    // Avatars are decoration: a server ahead of its migration keeps photos and
    // initials instead of failing every screen that names a person.
    if (pgCode(error) === "42P01") return { scope, available: false, self: null, people: {}, members: {} };
    throw error;
  }
  const people: Record<string, PortraitRecord> = {};
  const members: Record<string, PortraitRecord> = {};
  // An account's portrait follows it to the employee it is mapped to, until
  // that employee has a record of its own.
  for (const row of rows) {
    if (!row.member_id) continue;
    if (row.mapped_person_id) people[row.mapped_person_id] = record(row);
    else members[row.member_id] = record(row);
  }
  for (const row of rows) if (row.person_id) people[row.person_id] = record(row);
  const self = (access.personId ? people[access.personId] : members[access.membershipId])?.config ?? null;

  if (access.role === "admin") return { scope, available: true, self, people, members };
  // Everyone else reads finished portraits only: no revisions, and no sign
  // that someone's portrait was removed.
  const visible = await visiblePersonIds(access, db);
  return {
    scope,
    available: true,
    self,
    people: Object.fromEntries(Object.entries(people)
      .filter(([id, entry]) => entry.config && (!visible || visible.has(id)))
      .map(([id, entry]) => [id, { config: entry.config, revision: 0 }])),
    members: {},
  };
}

async function lockSubject(db: Queryable, organizationId: string, subject: PortraitSubject): Promise<EffectiveRow | null> {
  if ("membershipId" in subject) {
    const member = await queryOne<{ person_id: string | null }>(db, `
      select person_id from work_org_members where organization_id = $1 and id = $2 for share
    `, [organizationId, subject.membershipId]);
    if (!member) throw new WorkOsNotFoundError("That member is not in this workspace.");
    if (member.person_id) {
      throw new WorkOsConflictError("This account now has an employee record. Reload members, then try again.", "member_mapped");
    }
    return queryOne<EffectiveRow>(db, `
      select id, person_id, config, revision from work_portraits
       where organization_id = $1 and member_id = $2 for update
    `, [organizationId, subject.membershipId]);
  }
  const person = await queryOne(db, `
    select id from work_people where organization_id = $1 and id = $2 for share
  `, [organizationId, subject.personId]);
  if (!person) throw new WorkOsNotFoundError("That employee is not in this workspace.");
  return await queryOne<EffectiveRow>(db, `
    select id, person_id, config, revision from work_portraits
     where organization_id = $1 and person_id = $2 for update
  `, [organizationId, subject.personId]) ?? await queryOne<EffectiveRow>(db, `
    select p.id, p.person_id, p.config, p.revision
      from work_portraits p
      join work_org_members m on m.organization_id = p.organization_id and m.id = p.member_id
     where p.organization_id = $1 and m.person_id = $2
     order by p.updated_at desc
     limit 1
       for update of p
  `, [organizationId, subject.personId]);
}

/** Saves one portrait, or returns the person to their photo or initials. The
 * route has already authorized an administrator of `access.organizationId`. */
export async function savePortrait(access: WorkOsAccess, request: PortraitSaveRequest): Promise<PortraitSaveResponse> {
  const { subject, expectedRevision } = request;
  const personId = "personId" in subject ? subject.personId : null;
  const memberId = "membershipId" in subject ? subject.membershipId : null;
  const config: PortraitConfig | null = request.config;
  const stored = config ? JSON.stringify(config) : null;
  const actor = workOsActorUserId(access);
  try {
    return await withTransaction(async (client) => {
      const current = await lockSubject(client, access.organizationId, subject);
      if ((current?.revision ?? 0) !== expectedRevision) {
        throw new PortraitConflictError(current ? record(current) : { config: null, revision: 0 });
      }
      const saved = current
        ? await queryOne<{ id: string; revision: number }>(client, `
            update work_portraits
               set person_id = $2, member_id = $3, config = $4::jsonb,
                   revision = revision + 1, updated_by = $5, updated_at = now()
             where id = $1
             returning id, revision
          `, [current.id, personId, memberId, stored, actor])
        : await queryOne<{ id: string; revision: number }>(client, `
            insert into work_portraits (organization_id, person_id, member_id, config, updated_by)
            values ($1, $2, $3, $4::jsonb, $5)
            returning id, revision
          `, [access.organizationId, personId, memberId, stored, actor]);
      // The audit trail names who changed whose portrait and which revision,
      // never what the person looks like.
      await execSql(client, `
        insert into work_audit_log (organization_id, actor_user_id, action, target_type, target_id, metadata)
        values ($1, $2, $3, $4, $5, $6::jsonb)
      `, [
        access.organizationId, actor, config ? "member.portrait_saved" : "member.portrait_cleared",
        personId ? "person" : "membership", personId ?? memberId, JSON.stringify({ revision: Number(saved!.revision) }),
      ]);
      return {
        subject,
        portrait: { config, revision: Number(saved!.revision) },
        own: access.personId ? personId === access.personId : memberId === access.membershipId,
      };
    });
  } catch (error) {
    if (pgCode(error) === "42P01") throw new PortraitsUnavailableError();
    // Two first saves raced; the other one is now the portrait.
    if (pgCode(error) === "23505") {
      const current = await readSubject(access.organizationId, subject);
      throw new PortraitConflictError(current);
    }
    throw error;
  }
}

async function readSubject(organizationId: string, subject: PortraitSubject): Promise<PortraitRecord> {
  const row = await withTransaction((client) => lockSubject(client, organizationId, subject));
  return row ? record(row) : { config: null, revision: 0 };
}
