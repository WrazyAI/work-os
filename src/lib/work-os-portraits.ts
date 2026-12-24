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
import { PROFILE_AVATAR_BUCKET, uploadedPhoto, uploadedPhotoSql } from "@/lib/work-os-profile-photo";
import {
  normalizePortraitConfig,
  parsePortraitConfig,
  portraitSubjectKey,
  type PersonPhotos,
  type PictureChoice,
  type PictureOverride,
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
type UploadedPhoto = { userId: string; version: string; objectPath: string };
type EffectiveRow = { id: string; member_id: string | null; config: unknown; revision: number };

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
  const named = personId ?? membershipId;
  if (typeof named !== "string" || !UUID.test(named)) throw new WorkOsValidationError("That employee is not valid.");
  const id = named.toLowerCase();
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
  // Only photos the person uploaded count, not an address from anywhere else.
  const uploads = new Map<string, UploadedPhoto>();
  const accountUploads = new Map<string, UploadedPhoto>();
  for (const row of await queryRows<{ id: string; account_id: string; user_id: string; avatar_url: string }>(db, `
    select coalesce(account.person_id, account.id) as id, account.id as account_id, account.user_id, profile.avatar_url
      from work_org_members account
      join profiles profile on profile.id = account.user_id
     where account.organization_id = $1 and account.active and ${uploadedPhotoSql("profile")}
     order by account.id
  `, [access.organizationId])) {
    const uploaded = uploadedPhoto(row.user_id, row.avatar_url);
    if (!uploaded) continue;
    const photo = { userId: row.user_id, ...uploaded };
    accountUploads.set(row.account_id, photo);
    if (!uploads.has(row.id)) uploads.set(row.id, photo);
  }

  const people: Record<string, PortraitRecord> = {};
  const members: Record<string, PortraitRecord> = {};
  const choices: Record<string, PictureOverride> = {};
  // An account's portrait follows it to the employee it is mapped to, until
  // that employee has a record of its own. Revision 0 is a choice, not a portrait.
  for (const row of rows) {
    if (!row.member_id || !Number(row.revision)) continue;
    if (row.mapped_person_id) people[row.mapped_person_id] = record(row);
    else members[row.member_id] = record(row);
  }
  for (const row of rows) if (row.person_id) people[row.person_id] = record(row);

  // What shows is the account's choice, so it follows the account, not the
  // employee record. Rows come oldest first: when two accounts share an
  // employee, the latest choice wins, with that account's own photo.
  for (const row of rows) {
    if (!row.member_id) continue;
    const id = row.mapped_person_id ?? row.member_id;
    const photo = accountUploads.get(row.member_id);
    if (row.picture === "initials") choices[id] = "initials";
    // A chosen photo that is gone leaves the default, not a blank.
    else if (row.picture === "photo" && photo) {
      choices[id] = "photo";
      uploads.set(id, photo);
    } else if (!row.config) delete choices[id];
  }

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

/** Sharp in a list on a dense screen, and still clean on a large cover. */
const PHOTO_PIXELS = 192;
const PHOTO_CACHE_LIMIT = 500;
/** Keyed by account and photo version. A profile page upload is one file that
 * never changes, so what is kept here can never be another upload. */
const photoCache = new Map<string, string>();

async function thumbnail({ userId, version, objectPath }: UploadedPhoto): Promise<string | null> {
  const key = `${userId}:${version}`;
  const cached = photoCache.get(key);
  if (cached) return cached;
  // One missing or damaged photo leaves that person's initials, not everyone's.
  try {
    const stored = await getStorageBackend().download(PROFILE_AVATAR_BUCKET, objectPath);
    if (stored.error) return null;
    const bytes = await sharp(Buffer.from(stored.data!.arrayBuffer)).rotate()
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
  const load = async () => {
    const { shown } = await readDirectory(access, db);
    return Promise.all(Object.entries(shown).map(async ([id, photo]) => [id, await thumbnail(photo)] as const));
  };
  let images = await load();
  // A file goes as soon as its photo is replaced, so look once more for the new one.
  if (images.some(([, image]) => image === null)) images = await load();
  return Object.fromEntries(images.filter((entry): entry is [string, string] => entry[1] !== null));
}

/** What the signed-in account shows: its portrait, its photo, or initials.
 * Nobody can choose for someone else, and a photo needs an upload to show. */
export async function chooseOwnPicture(access: WorkOsAccess, picture: PictureChoice, db: Queryable = getPool()): Promise<void> {
  try {
    await storeChoice(access, picture, db);
  } catch (error) {
    if (pgCode(error) === "42P01") throw new PortraitsUnavailableError();
    throw error;
  }
}

/** The choice lives on the account's own row, beside its portrait only while it
 * has no employee record. Revision 0 is what an editor that found no portrait
 * names, so a choice never looks like someone else's change. */
async function storeChoice(access: WorkOsAccess, picture: PictureChoice, db: Queryable): Promise<void> {
  const own = [access.organizationId, access.membershipId, picture];
  const photo = picture === "photo";
  // Locking the profile settles a photo being removed at the same moment:
  // either it is already gone here, or its removal ends this choice.
  await execSql(db, `
    insert into work_portraits (organization_id, member_id, picture, revision)
    ${photo
      ? `select $1, $2, $3, 0 from profiles where id = $4 and ${uploadedPhotoSql("profiles")} for share`
      : "values ($1, $2, $3, 0)"}
    on conflict (organization_id, member_id) do update set picture = excluded.picture, updated_at = now()
  `, photo ? [...own, access.ctx.user.id] : own);
}

/** A removed photo ends every choice that showed it, so a later upload does not
 * replace a portrait without being chosen again. */
export async function forgetPickedPhoto(userId: string, db: Queryable = getPool()): Promise<void> {
  // Asked first: a failed statement would end the transaction this runs in.
  const table = await queryOne<{ present: boolean }>(db, "select to_regclass('work_portraits') is not null as present");
  if (!table?.present) return;
  await execSql(db, `
    update work_portraits p
       set picture = 'portrait'
     where p.picture = 'photo'
       and exists (
         select 1 from work_org_members m
          where m.organization_id = p.organization_id and m.user_id = $1
            and m.id = p.member_id
       )
  `, [userId]);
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
      select id, member_id, config, revision from work_portraits
       where organization_id = $1 and member_id = $2 for update
    `, [organizationId, subject.membershipId]);
  }
  const person = await queryOne(db, `
    select id from work_people where organization_id = $1 and id = $2 for share
  `, [organizationId, subject.personId]);
  if (!person) throw new WorkOsNotFoundError("That employee is not in this workspace.");
  return await queryOne<EffectiveRow>(db, `
    select id, member_id, config, revision from work_portraits
     where organization_id = $1 and person_id = $2 for update
  `, [organizationId, subject.personId]) ?? await queryOne<EffectiveRow>(db, `
    select p.id, p.member_id, p.config, p.revision
      from work_portraits p
      join work_org_members m on m.organization_id = p.organization_id and m.id = p.member_id
     where p.organization_id = $1 and m.person_id = $2 and p.revision > 0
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
  if (!isOwnSubject(access, subject) && access.role !== "admin") throw new WorkOsForbiddenError("You can only edit your own portrait.");
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await writePortrait(access, request);
    } catch (error) {
      if (pgCode(error) === "42P01") throw new PortraitsUnavailableError();
      if (pgCode(error) !== "23505") throw error;
      // Another first write landed in between. A portrait is a real conflict;
      // a choice alone is not, so the save goes through on top of it.
      const current = await readSubject(access.organizationId, subject);
      if (attempt || current.revision !== expectedRevision) throw new PortraitConflictError(current);
    }
  }
}

async function writePortrait(access: WorkOsAccess, { subject, expectedRevision, config }: PortraitSaveRequest): Promise<PortraitSaveResponse> {
  const personId = "personId" in subject ? subject.personId : null;
  const memberId = "membershipId" in subject ? subject.membershipId : null;
  const own = isOwnSubject(access, subject);
  const stored = config ? JSON.stringify(config) : null;
  const actor = workOsActorUserId(access);
  return withTransaction(async (client) => {
    const current = await lockSubject(client, access.organizationId, subject);
    if ((current?.revision ?? 0) !== expectedRevision) {
      throw new PortraitConflictError(current ? record(current) : { config: null, revision: 0 });
    }
    // The first save after mapping moves the portrait to the employee. The
    // account keeps its choice, so only a row with nothing left to say goes.
    const moving = personId !== null && current?.member_id ? current : null;
    if (moving) {
      await execSql(client, `delete from work_portraits where id = $1 and picture = 'portrait'`, [moving.id]);
      await execSql(client, `update work_portraits set config = null, revision = 0 where id = $1`, [moving.id]);
    }
    const saved = current && !moving
      ? await queryOne<{ revision: number }>(client, `
          update work_portraits
             set config = $2::jsonb, revision = revision + 1, updated_by = $3, updated_at = now()
           where id = $1
           returning revision
        `, [current.id, stored, actor])
      : await queryOne<{ revision: number }>(client, `
          insert into work_portraits (organization_id, person_id, member_id, config, revision, updated_by)
          values ($1, $2, $3, $4::jsonb, $5, $6)
          returning revision
        `, [access.organizationId, personId, memberId, stored, expectedRevision + 1, actor]);
    // Saving your own portrait also shows it.
    if (own && config) await storeChoice(access, "portrait", client);
    // The audit trail names who changed whose portrait and which revision,
    // never what the person looks like.
    await execSql(client, `
      insert into work_audit_log (organization_id, actor_user_id, action, target_type, target_id, metadata)
      values ($1, $2, $3, $4, $5, $6::jsonb)
    `, [
      access.organizationId, actor, config ? "member.portrait_saved" : "member.portrait_cleared",
      personId ? "person" : "membership", personId ?? memberId, JSON.stringify({ revision: Number(saved!.revision) }),
    ]);
    return { subject, portrait: { config, revision: Number(saved!.revision) }, own };
  });
}

async function readSubject(organizationId: string, subject: PortraitSubject): Promise<PortraitRecord> {
  const row = await withTransaction((client) => lockSubject(client, organizationId, subject));
  return row ? record(row) : { config: null, revision: 0 };
}
