import sharp from "sharp";
import { getPool } from "@/lib/db/pool";
import { getStorageBackend } from "@/lib/db/storage";
import { execSql, queryOne, queryRows, withTransaction, type Queryable } from "@/lib/db/typed";
import {
  accessibleWorkOsPersonIds,
  WorkOsConflictError,
  WorkOsForbiddenError,
  WorkOsNotFoundError,
  WorkOsValidationError,
  type WorkOsAccess,
} from "@/lib/work-os-api";
import { workOsActorUserId } from "@/lib/work-os-internal";
import { profileAvatarObjectPath, PROFILE_AVATAR_BUCKET, PROFILE_AVATAR_PATH } from "@/lib/work-os-profile-photo";
import {
  normalizePortraitConfig,
  parsePortraitConfig,
  portraitSubjectKey,
  type PersonPhotos,
  type PictureChoice,
  type PictureOverride,
  type PortraitConfig,
  type PortraitDirectory,
  type PortraitRecord,
  type PortraitSaveRequest,
  type PortraitSaveResponse,
  type PortraitSubject,
} from "@wrazy/work-os-shared/portrait";

type PortraitRow = {
  person_id: string | null; member_id: string | null; mapped_person_id: string | null; config: unknown; revision: number;
  picture: PictureChoice;
};
type UploadedPhoto = { userId: string; version: string };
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
  return (await readDirectory(access, db)).directory;
}

const ownSubject = (access: WorkOsAccess): PortraitSubject =>
  access.personId ? { personId: access.personId } : { membershipId: access.membershipId };
const isOwnSubject = (access: WorkOsAccess, subject: PortraitSubject) =>
  portraitSubjectKey(subject) === portraitSubjectKey(ownSubject(access));

async function readDirectory(access: WorkOsAccess, db: Queryable): Promise<{ directory: PortraitDirectory; shown: Record<string, UploadedPhoto> }> {
  const scope = { organizationId: access.organizationId, userId: access.ctx.user.id };
  const selfSubject = ownSubject(access);
  let rows: PortraitRow[];
  try {
    rows = await queryRows<PortraitRow>(db, `
      select p.person_id, p.member_id, m.person_id as mapped_person_id, p.config, p.revision, p.picture
        from work_portraits p
        left join work_org_members m
          on m.organization_id = p.organization_id and m.id = p.member_id
       where p.organization_id = $1
       order by p.updated_at
    `, [access.organizationId]);
  } catch (error) {
    // Avatars are decoration: a server ahead of its migration keeps photos and
    // initials instead of failing every screen that names a person.
    if (pgCode(error) === "42P01") return {
      directory: {
        scope, available: false, self: null, selfSubject, selfPicture: "portrait", people: {}, members: {}, choices: {}, photos: {},
      }, shown: {},
    };
    throw error;
  }
  // Only photos uploaded on the profile page count. An avatar address from
  // anywhere else is not one the employee added here.
  const uploads = new Map<string, UploadedPhoto>();
  for (const row of await queryRows<{ id: string; user_id: string; avatar_url: string }>(db, `
    select coalesce(account.person_id, account.id) as id, account.user_id, profile.avatar_url
      from work_org_members account
      join profiles profile on profile.id = account.user_id
     where account.organization_id = $1 and account.active and profile.avatar_url like $2
     order by account.id
  `, [access.organizationId, `${PROFILE_AVATAR_PATH}?%`])) {
    if (!uploads.has(row.id)) uploads.set(row.id, { userId: row.user_id, version: photoVersion(row.avatar_url) });
  }

  const people: Record<string, PortraitRecord> = {};
  const members: Record<string, PortraitRecord> = {};
  const choices: Record<string, PictureOverride> = {};
  const add = (into: Record<string, PortraitRecord>, id: string, row: PortraitRow) => {
    into[id] = record(row);
    // A chosen photo that is gone leaves the default, not a blank.
    if (row.picture === "initials" || (row.picture === "photo" && uploads.has(id))) choices[id] = row.picture;
    else delete choices[id];
  };
  // An account's portrait follows it to the employee it is mapped to, until
  // that employee has a record of its own.
  for (const row of rows) {
    if (!row.member_id) continue;
    if (row.mapped_person_id) add(people, row.mapped_person_id, row);
    else add(members, row.member_id, row);
  }
  for (const row of rows) if (row.person_id) add(people, row.person_id, row);

  const shown: Record<string, UploadedPhoto> = {};
  for (const [id, photo] of uploads) {
    if (choices[id] === "photo" || (!choices[id] && !(people[id] ?? members[id])?.config)) shown[id] = photo;
  }
  const ownId = access.personId ?? access.membershipId;
  const own = (access.personId ? people : members)[ownId];
  const mine = { scope, available: true, self: own?.config ?? null, selfSubject, selfPicture: choices[ownId] ?? "portrait" as const };
  const versions = (photos: Record<string, UploadedPhoto>) =>
    Object.fromEntries(Object.entries(photos).map(([id, photo]) => [id, photo.version]));

  if (access.role === "admin") {
    return { directory: { ...mine, people, members, choices, photos: versions(shown) }, shown };
  }
  // Everyone else reads only what each coworker shows: no revisions, no
  // choices, and no sign of a portrait that was removed or set aside. Their own
  // record is complete, because they can edit it.
  const visible = await visiblePersonIds(access, db);
  const seen = (id: string) => id === ownId || !visible || visible.has(id);
  const seenPhotos = Object.fromEntries(Object.entries(shown).filter(([id]) => seen(id)));
  const finished = Object.fromEntries(Object.entries(people)
    .filter(([id, entry]) => entry.config && !choices[id] && seen(id))
    .map(([id, entry]) => [id, { config: entry.config, revision: 0 }]));
  return {
    shown: seenPhotos,
    directory: {
      ...mine,
      people: own && access.personId ? { ...finished, [ownId]: own } : finished,
      members: own && !access.personId ? { [ownId]: own } : {},
      choices: choices[ownId] ? { [ownId]: choices[ownId] } : {},
      photos: versions(seenPhotos),
    },
  };
}

/* --- Uploaded photos ------------------------------------------------------- */

const photoVersion = (url: string | null) => new URLSearchParams(url?.split("?")[1] ?? "").get("v") || "1";
/** Sharp in a list on a dense screen, and still clean on a large cover. */
const PHOTO_PIXELS = 192;
const PHOTO_CACHE_LIMIT = 500;
/** Keyed by account and photo version, so a new upload never reuses the old one. */
const photoCache = new Map<string, string>();

async function thumbnail({ userId, version }: UploadedPhoto): Promise<string | null> {
  const key = `${userId}:${version}`;
  const cached = photoCache.get(key);
  if (cached) return cached;
  // One missing or damaged photo leaves that person's initials, not everyone's.
  try {
    const stored = await getStorageBackend().download(PROFILE_AVATAR_BUCKET, profileAvatarObjectPath(userId));
    if (stored.error) return null;
    const bytes = await sharp(Buffer.from(stored.data!.arrayBuffer))
      .resize({ width: PHOTO_PIXELS, height: PHOTO_PIXELS, fit: "cover" }).webp({ quality: 80 }).toBuffer();
    const image = `data:image/webp;base64,${bytes.toString("base64")}`;
    if (photoCache.size >= PHOTO_CACHE_LIMIT) photoCache.delete(photoCache.keys().next().value!);
    photoCache.set(key, image);
    return image;
  } catch {
    return null;
  }
}

/** Small copies of the photos Work OS shows, for the people this account already
 * sees and nobody else. */
export async function loadPersonPhotos(access: WorkOsAccess, db: Queryable = getPool()): Promise<PersonPhotos> {
  const { shown } = await readDirectory(access, db);
  const images = await Promise.all(Object.entries(shown).map(async ([id, photo]) => [id, await thumbnail(photo)] as const));
  return Object.fromEntries(images.filter((entry): entry is [string, string] => entry[1] !== null));
}

/** What the signed-in account shows: its portrait, its photo, or initials.
 * Nobody can choose for someone else, and a photo needs an upload to show. */
export async function chooseOwnPicture(access: WorkOsAccess, picture: PictureChoice, db: Queryable = getPool()): Promise<void> {
  const own = [access.organizationId, access.personId, access.personId ? null : access.membershipId];
  try {
    if (picture === "photo" && !await queryOne(db, `select 1 from profiles where id = $1 and avatar_url like $2`,
      [access.ctx.user.id, `${PROFILE_AVATAR_PATH}?%`])) return;
    const updated = await queryOne(db, `
      update work_portraits
         set picture = $4
       where id = (
         select p.id
           from work_portraits p
           left join work_org_members m on m.organization_id = p.organization_id and m.id = p.member_id
          where p.organization_id = $1 and (p.person_id = $2::uuid or m.person_id = $2::uuid or p.member_id = $3::uuid)
          order by (p.person_id is not null) desc, p.updated_at desc
          limit 1
       )
      returning id
    `, [...own, picture]);
    if (updated || picture === "portrait") return;
    // Nobody drew them a portrait yet. Revision 0 is what an editor that found
    // no portrait names, so this never looks like someone else's change.
    await execSql(db, `
      insert into work_portraits (organization_id, person_id, member_id, picture, revision)
      values ($1, $2, $3, $4, 0)
      on conflict (organization_id, ${access.personId ? "person_id" : "member_id"}) do update set picture = excluded.picture
    `, [...own, picture]);
  } catch (error) {
    if (pgCode(error) === "42P01") throw new PortraitsUnavailableError();
    throw error;
  }
}

/** A removed photo ends every choice that showed it, so a later upload does not
 * replace a portrait without being chosen again. */
export async function forgetPickedPhoto(userId: string, db: Queryable = getPool()): Promise<void> {
  try {
    await execSql(db, `
      update work_portraits p
         set picture = 'portrait'
       where p.picture = 'photo'
         and exists (
           select 1 from work_org_members m
            where m.organization_id = p.organization_id and m.user_id = $1
              and (m.id = p.member_id or m.person_id = p.person_id)
         )
    `, [userId]);
  } catch (error) {
    if (pgCode(error) !== "42P01") throw error;
  }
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

/** Saves one portrait, or returns the person to their photo or initials.
 * Administrators can edit anyone in `access.organizationId`; everyone else only
 * themselves. */
export async function savePortrait(access: WorkOsAccess, request: PortraitSaveRequest): Promise<PortraitSaveResponse> {
  const { subject, expectedRevision } = request;
  const personId = "personId" in subject ? subject.personId : null;
  const memberId = "membershipId" in subject ? subject.membershipId : null;
  const config: PortraitConfig | null = request.config;
  const own = isOwnSubject(access, subject);
  if (!own && access.role !== "admin") throw new WorkOsForbiddenError("You can only edit your own portrait.");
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
                   picture = case when $6 then 'portrait' else picture end,
                   revision = revision + 1, updated_by = $5, updated_at = now()
             where id = $1
             returning id, revision
          `, [current.id, personId, memberId, stored, actor, own && config !== null])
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
        own,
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
