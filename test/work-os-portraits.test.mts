import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { join } from "node:path";
import { S3Client } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { after, test, type TestContext } from "node:test";
import {
  normalizePersonPhotos,
  normalizePortraitConfig,
  normalizePortraitDirectory,
  parsePortraitConfig,
  photoRetryDelay,
  portraitChoices,
  PORTRAIT_FIELDS,
  PORTRAIT_STARTER,
  samePortrait,
  withSavedPortrait,
  type PortraitConfig,
} from "@wrazy/work-os-shared/portrait";
import { bearer, closePortraitDatabase, members, org, otherOrg, people, portraitFixture, users, type PortraitUser } from "./helpers/work-os-portraits-fixture.mts";
import { GET, PUT } from "../src/app/api/work-os/portraits/route";
import { PATCH as SAVE_PROFILE } from "../src/app/api/work-os/me/profile/route";
import { GET as GET_AVATAR } from "../src/app/api/work-os/me/profile/avatar/route";
import { GET as GET_PHOTOS } from "../src/app/api/work-os/portraits/photos/route";
import { getStorageBackend, type StorageBackend } from "../src/lib/db/storage";
import { requireWorkOsAccess } from "../src/lib/work-os-api";
import { chooseOwnPicture, forgetPickedPhoto } from "../src/lib/work-os-portraits";
import { profileAvatarObjectPath, profileAvatarUrl, PROFILE_AVATAR_BUCKET } from "../src/lib/work-os-profile-photo";
import { updateWorkOsProfile } from "../src/lib/work-os-profile";

after(closePortraitDatabase);

const curls: PortraitConfig = {
  version: 1, hair: "Curls", ink: "black", skin: "chestnut", face: "Oval", smile: "Smile",
  beard: "None", glasses: "Round", earrings: "Drops", shirt: "cobalt", paper: "lime",
};
const url = "https://work.example.test/api/work-os/portraits";

const read = async (user: PortraitUser, organizationId = org) => {
  const response = await GET(new Request(url, { headers: { authorization: bearer(user, organizationId) } }));
  return { status: response.status, body: await response.json(), headers: response.headers };
};
const save = async (user: PortraitUser, body: unknown, organizationId = org, headers: Record<string, string> = {}) => {
  const response = await PUT(new Request(url, {
    method: "PUT",
    headers: { authorization: bearer(user, organizationId), "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
  return { status: response.status, body: await response.json() };
};
const open = async (t: TestContext, options?: { migrate?: boolean }) => {
  const fixture = await portraitFixture(options);
  t.after(() => fixture.close());
  return fixture;
};

/* --- Contract ------------------------------------------------------------ */

test("the documented configuration survives a write, storage, and read round trip", () => {
  const parsed = parsePortraitConfig(curls);
  assert.ok(parsed.ok);
  assert.deepEqual(normalizePortraitConfig(JSON.parse(JSON.stringify(parsed.config))), curls);
  assert.ok(parsePortraitConfig(PORTRAIT_STARTER).ok, "the starting portrait can be saved as it is");
});

test("a write accepts only the known keys and offered values", () => {
  const refused = (value: unknown) => assert.equal(parsePortraitConfig(value).ok, false, JSON.stringify(value));
  refused(null);
  refused([]);
  refused("<svg onload=alert(1)>");
  refused({ ...curls, version: 2 });
  refused({ ...curls, version: undefined });
  refused({ ...curls, svg: "<path/>" });
  refused({ ...curls, ink: 0 });
  refused({ ...curls, ink: "constructor" });
  refused({ ...curls, hair: "curls" });
  for (const field of PORTRAIT_FIELDS) {
    refused(Object.fromEntries(Object.entries(curls).filter(([key]) => key !== field)));
    refused({ ...curls, [field]: "#ff0000" });
    for (const choice of portraitChoices(field)) assert.ok(parsePortraitConfig({ ...curls, [field]: choice }).ok, `${field}: ${choice}`);
  }
});

test("a read keeps what it understands and never guesses at someone's features", () => {
  assert.equal(normalizePortraitConfig(undefined), null);
  assert.equal(normalizePortraitConfig({}), null);
  assert.equal(normalizePortraitConfig({ ...curls, version: 7 }), null, "a newer version falls back to the photo or initials");
  assert.equal(normalizePortraitConfig({ ...curls, skin: "olive" }), null);
  assert.equal(normalizePortraitConfig({ ...curls, hair: undefined }), null);
  const partial = normalizePortraitConfig({ ...curls, glasses: "Monocle", paper: undefined, futureHat: "Beret" });
  assert.deepEqual(partial, { ...curls, glasses: "None", paper: "stone" });
});

test("a directory is accepted only for the account and workspace that asked", () => {
  const scope = { organizationId: org, userId: users.admin };
  const wire = { scope, available: true, self: curls, people: { a: { config: curls, revision: 3 }, b: { config: { version: 9 }, revision: 1 }, c: "bad" }, members: null };
  const directory = normalizePortraitDirectory(wire, scope);
  assert.deepEqual(directory?.people, { a: { config: curls, revision: 3 }, b: { config: null, revision: 1 } });
  assert.deepEqual(directory?.members, {});
  assert.equal(normalizePortraitDirectory(wire, { ...scope, organizationId: otherOrg }), null);
  assert.equal(normalizePortraitDirectory(wire, { ...scope, userId: users.report }), null);
  assert.equal(normalizePortraitDirectory("nope", scope), null);
});

test("a saved portrait updates one person and the viewer's own identity only when it is theirs", () => {
  const scope = { organizationId: org, userId: users.admin };
  const base = normalizePortraitDirectory({ scope, people: { [people.report]: { config: curls, revision: 1 } } }, scope)!;
  const next = { config: { ...curls, hair: "Bun" as const }, revision: 1 };
  const other = withSavedPortrait(base, { subject: { personId: people.colleague }, portrait: next, own: false });
  assert.equal(other.self, null);
  assert.ok(samePortrait(other.people[people.report].config, curls));
  assert.ok(samePortrait(other.people[people.colleague].config, next.config));
  const own = withSavedPortrait(base, { subject: { personId: people.admin }, portrait: next, own: true });
  assert.ok(samePortrait(own.self, next.config));
});

/* --- Persistence and authorization --------------------------------------- */

test("an administrator saves, edits, and clears a portrait that later reads return", async (t) => {
  const { db } = await open(t);
  assert.deepEqual((await read("admin")).body, {
    scope: { organizationId: org, userId: users.admin }, available: true, self: null, selfSubject: { personId: people.admin }, selfPicture: "portrait",
    people: {}, members: {}, choices: {}, photos: {},
  });
  const first = await save("admin", { personId: people.report, expectedRevision: 0, config: curls });
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, { subject: { personId: people.report }, portrait: { config: curls, revision: 1 }, own: false });
  const edited = await save("admin", { personId: people.report, expectedRevision: 1, config: { ...curls, hair: "Bun" } });
  assert.equal(edited.body.portrait.revision, 2);
  const directory = await read("admin");
  assert.equal(directory.headers.get("cache-control"), "no-store");
  assert.deepEqual(directory.body.people, { [people.report]: { config: { ...curls, hair: "Bun" }, revision: 2 } });

  const cleared = await save("admin", { personId: people.report, expectedRevision: 2, config: null });
  assert.deepEqual(cleared.body.portrait, { config: null, revision: 3 });
  assert.deepEqual((await read("admin")).body.people, { [people.report]: { config: null, revision: 3 } });
  assert.deepEqual((await read("colleague")).body.people, {}, "a coworker cannot tell a removed portrait from none");

  const audit = await db.query<{ action: string; actor_user_id: string; target_type: string; target_id: string; metadata: unknown }>(
    `select action, actor_user_id, target_type, target_id, metadata from work_audit_log order by id`,
  );
  assert.deepEqual(audit.rows.map((row) => row.action), ["member.portrait_saved", "member.portrait_saved", "member.portrait_cleared"]);
  assert.ok(audit.rows.every((row) => row.actor_user_id === users.admin && row.target_type === "person" && row.target_id === people.report));
  assert.deepEqual(audit.rows.map((row) => row.metadata), [{ revision: 1 }, { revision: 2 }, { revision: 3 }], "appearance never reaches the audit trail");
});

test("everyone designs their own portrait, and only administrators another person's", async (t) => {
  const { db } = await open(t);
  // A manager sees their report, and co-assignees see each other. Neither edits.
  for (const [user, subject] of [
    ["manager", { personId: people.report }], ["report", { personId: people.colleague }], ["report", { personId: people.admin }],
    ["report", { membershipId: members.report }], ["report", { membershipId: members.unmapped }], ["report", { personId: people.other }],
  ] as const) {
    const refused = await save(user, { ...subject, expectedRevision: 0, config: curls });
    assert.equal(refused.status, 403, `${user} cannot edit ${JSON.stringify(subject)}`);
  }
  const anonymous = await PUT(new Request(url, { method: "PUT", headers: { authorization: "Bearer nope" }, body: "{}" }));
  assert.equal(anonymous.status, 401);
  const crossSite = await PUT(new Request(url, { method: "PUT", headers: { origin: "https://evil.example" }, body: "{}" }));
  assert.equal(crossSite.status, 403, "a cookie write from another site is refused before the session is read");
  assert.equal((await db.query(`select 1 from work_portraits`)).rows.length, 0);
  assert.equal((await db.query(`select 1 from work_audit_log`)).rows.length, 0);

  const made = await save("report", { personId: people.report, expectedRevision: 0, config: curls });
  assert.deepEqual([made.status, made.body.own], [200, true]);
  const mine = (await read("report")).body;
  assert.deepEqual([mine.self, mine.people[people.report]], [curls, { config: curls, revision: 1 }], "their own revision, so they can save again");
  assert.deepEqual((await read("colleague")).body.people, { [people.report]: { config: curls, revision: 0 } });
  assert.equal((await save("admin", { personId: people.report, expectedRevision: 1, config: { ...curls, hair: "Bun" } })).status, 200);
  const stale = await save("report", { personId: people.report, expectedRevision: 1, config: null });
  assert.deepEqual([stale.status, stale.body.current.revision], [409, 2], "an administrator's change is not overwritten unseen");
  assert.equal((await save("report", { personId: people.report, expectedRevision: 2, config: null })).status, 200);
  assert.deepEqual((await read("report")).body.people, { [people.report]: { config: null, revision: 3 } });
  const audit = (await db.query<{ actor_user_id: string }>(`select actor_user_id from work_audit_log order by id`)).rows.map((row) => row.actor_user_id);
  assert.deepEqual(audit, [users.report, users.admin, users.report]);
});

test("no request reads or writes another workspace", async (t) => {
  const { db } = await open(t);
  assert.equal((await save("other", { personId: people.other, expectedRevision: 0, config: curls }, otherOrg)).status, 200);
  assert.deepEqual((await read("admin")).body.people, {});
  assert.equal((await save("admin", { personId: people.other, expectedRevision: 1, config: null })).status, 404);
  assert.equal((await save("admin", { membershipId: members.other, expectedRevision: 0, config: curls })).status, 404);
  assert.equal(
    (await save("admin", { personId: people.other, expectedRevision: 1, config: null }, org, { "x-work-os-organization-id": otherOrg })).status, 403,
    "a header cannot move a session to another workspace",
  );
  assert.equal(
    (await save("admin", { personId: people.other, expectedRevision: 1, config: null }, otherOrg)).status, 403,
    "an administrator here is not one there",
  );
  assert.deepEqual((await read("other", otherOrg)).body.people, { [people.other]: { config: curls, revision: 1 } });
  await assert.rejects(
    db.query(`insert into work_portraits (organization_id, person_id) values ($1, $2)`, [org, people.other]),
    /foreign key/, "the table itself refuses a cross-workspace row",
  );
  await assert.rejects(db.query(`insert into work_portraits (organization_id) values ($1)`, [org]), /work_portraits_subject_check/);
});

test("each role reads the portraits of people it already sees", async (t) => {
  await open(t);
  for (const person of [people.admin, people.manager, people.report, people.colleague, people.stranger]) {
    assert.equal((await save("admin", { personId: person, expectedRevision: 0, config: curls })).status, 200);
  }
  assert.equal((await save("unmapped", { membershipId: members.unmapped, expectedRevision: 0, config: { ...curls, paper: "sky" } })).body.own, true);
  const visible = async (user: PortraitUser) => Object.keys((await read(user)).body.people).sort();
  assert.deepEqual(await visible("report"), [people.report, people.colleague].sort(), "self and co-assignees");
  assert.deepEqual(await visible("stranger"), [people.stranger], "a deleted task shares nothing");
  assert.deepEqual(await visible("manager"), [people.manager, people.report].sort());
  assert.equal((await visible("admin")).length, 5);
  const employee = (await read("report")).body;
  assert.deepEqual(employee.self, curls);
  assert.deepEqual(employee.members, {});
  assert.deepEqual([employee.people[people.report].revision, employee.people[people.colleague].revision], [1, 0], "a revision only for what they can edit");
  const unmapped = (await read("unmapped")).body;
  assert.equal(unmapped.self.paper, "sky", "an unmapped administrator still has an identity");
  assert.equal(unmapped.members[members.unmapped].revision, 1);
});

test("an account's portrait moves to its employee record on the first save after mapping", async (t) => {
  const { db } = await open(t);
  await save("admin", { membershipId: members.unmapped, expectedRevision: 0, config: curls });
  const [created] = (await db.query<{ id: string }>(
    `insert into work_people (id, organization_id, display_name) values (gen_random_uuid(), $1, 'Now mapped') returning id`, [org],
  )).rows;
  await db.query(`update work_org_members set person_id = $1 where id = $2`, [created.id, members.unmapped]);
  assert.deepEqual((await read("admin")).body.people[created.id], { config: curls, revision: 1 }, "mapping loses nothing");
  const stale = await save("admin", { membershipId: members.unmapped, expectedRevision: 1, config: null });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.reason, "member_mapped");
  const moved = await save("admin", { personId: created.id, expectedRevision: 1, config: { ...curls, smile: "Grin" } });
  assert.equal(moved.body.portrait.revision, 2);
  const rows = (await db.query(`select person_id, member_id, revision from work_portraits`)).rows;
  assert.deepEqual(rows, [{ person_id: created.id, member_id: null, revision: 2 }]);
});

test("an inactive membership keeps an editable portrait", async (t) => {
  await open(t);
  assert.equal((await save("admin", { membershipId: members.inactive, expectedRevision: 0, config: curls })).status, 200);
  assert.deepEqual((await read("admin")).body.members[members.inactive], { config: curls, revision: 1 });
});

test("a concurrent change is refused with the current portrait instead of overwritten", async (t) => {
  const { db } = await open(t);
  const [left, right] = await Promise.all([
    save("admin", { personId: people.report, expectedRevision: 0, config: curls }),
    save("unmapped", { personId: people.report, expectedRevision: 0, config: { ...curls, hair: "Bob" } }),
  ]);
  const [winner, loser] = left.status === 200 ? [left, right] : [right, left];
  assert.deepEqual([winner.status, loser.status], [200, 409]);
  assert.equal(loser.body.reason, "portrait_changed");
  assert.deepEqual(loser.body.current, winner.body.portrait);
  assert.equal((await save("admin", { personId: people.report, expectedRevision: 5, config: null })).status, 409);
  assert.equal((await db.query(`select 1 from work_audit_log`)).rows.length, 1);
});

test("two first saves that race past the read still leave one portrait", async (t) => {
  const { db, pool } = await open(t);
  await save("admin", { personId: people.report, expectedRevision: 0, config: curls });
  // The second writer read before the first committed, so it saw no portrait.
  const connect = pool.connect.bind(pool) as () => Promise<{ query: (sql: string, params?: unknown[]) => Promise<unknown>; release: () => void }>;
  let blind = 2;
  pool.connect = (async () => {
    const client = await connect();
    return { ...client, query: (sql: string, params?: unknown[]) => /from work_portraits/.test(sql) && blind-- > 0 ? Promise.resolve({ rows: [] }) : client.query(sql, params) };
  }) as unknown as typeof pool.connect;
  const raced = await save("unmapped", { personId: people.report, expectedRevision: 0, config: { ...curls, hair: "Bob" } });
  assert.equal(raced.status, 409);
  assert.deepEqual(raced.body.current, { config: curls, revision: 1 });
  assert.equal((await db.query(`select 1 from work_portraits`)).rows.length, 1);
});

test("a malformed request is a caller error, and nothing is stored", async (t) => {
  const { db } = await open(t);
  const bad: unknown[] = [
    "not json", {}, { personId: people.report }, { personId: people.report, config: curls },
    { personId: people.report, membershipId: members.report, expectedRevision: 0, config: curls },
    { personId: "1 or 1=1", expectedRevision: 0, config: curls },
    { personId: people.report, expectedRevision: -1, config: curls },
    { personId: people.report, expectedRevision: 0 },
    { personId: people.report, expectedRevision: 0, config: { ...curls, markup: "<script>" } },
    { personId: people.report, expectedRevision: 0, config: { ...curls, shirt: "url(#x)" } },
  ];
  for (const body of bad) assert.equal((await save("admin", body)).status, 400, JSON.stringify(body));
  assert.equal((await db.query(`select 1 from work_portraits`)).rows.length, 0);
});

test("a stored portrait this version cannot draw reads as none, but keeps its revision", async (t) => {
  const { db } = await open(t);
  await save("admin", { personId: people.report, expectedRevision: 0, config: curls });
  await db.query(`update work_portraits set config = '{"version": 9, "hair": "Mohawk"}'::jsonb`);
  assert.deepEqual((await read("admin")).body.people[people.report], { config: null, revision: 1 });
  assert.deepEqual((await read("colleague")).body.people, {});
  assert.equal((await save("admin", { personId: people.report, expectedRevision: 1, config: curls })).status, 200);
});

test("a server ahead of its migration keeps photos and initials, and refuses a save plainly", async (t) => {
  await open(t, { migrate: false });
  const directory = await read("report");
  assert.equal(directory.status, 200);
  assert.deepEqual(directory.body, { scope: { organizationId: org, userId: users.report }, available: false, self: null, selfSubject: { personId: people.report }, selfPicture: "portrait", people: {}, members: {}, choices: {}, photos: {} });
  const refused = await save("admin", { personId: people.report, expectedRevision: 0, config: curls });
  assert.equal(refused.status, 503);
  assert.equal(refused.body.reason, "portraits_unavailable");
});

/* --- Portrait, photo or initials --------------------------------------------------- */

const accessOf = async (user: PortraitUser, organizationId = org) => {
  const auth = await requireWorkOsAccess({ authorization: bearer(user, organizationId), organizationId });
  assert.ok(auth.access);
  return auth.access;
};
const photosFor = async (user: PortraitUser, organizationId = org) => {
  const response = await GET_PHOTOS(new Request(`${url}/photos`, { headers: { authorization: bearer(user, organizationId) } }));
  assert.equal(response.headers.get("cache-control"), "no-store");
  return (await response.json()).photos as Record<string, string>;
};

/** Real photos in local storage, exactly where the profile page puts them. The
 * adapter keeps the folder it finds at first use, so one temporary folder
 * serves the whole file. */
let storageRoot: string | null = null;
after(() => storageRoot ? rm(storageRoot, { recursive: true, force: true }) : undefined);
const withPhotos = async (t: TestContext, db: Awaited<ReturnType<typeof open>>["db"], names: PortraitUser[]) => {
  const driver = process.env.OBJECT_STORAGE_DRIVER;
  const home = process.cwd();
  storageRoot ??= await mkdtemp(join(tmpdir(), "work-os-photos-"));
  await rm(join(storageRoot, ".storage-data"), { recursive: true, force: true });
  process.env.OBJECT_STORAGE_DRIVER = "local";
  process.chdir(storageRoot);
  t.after(() => {
    process.chdir(home);
    if (driver === undefined) delete process.env.OBJECT_STORAGE_DRIVER; else process.env.OBJECT_STORAGE_DRIVER = driver;
  });
  const image = await sharp({ create: { width: 512, height: 512, channels: 3, background: "#3366cc" } }).webp().toBuffer();
  for (const name of names) {
    const stored = await getStorageBackend().upload(PROFILE_AVATAR_BUCKET, profileAvatarObjectPath(users[name], "7"), image);
    assert.equal(stored.error, null);
    await db.query(`update profiles set avatar_url = $2 where id = $1`, [users[name], profileAvatarUrl("7")]);
  }
};

test("someone with both shows the portrait until they pick the photo, and can go back", async (t) => {
  const { db } = await open(t);
  await withPhotos(t, db, ["report"]);
  await save("admin", { personId: people.report, expectedRevision: 0, config: curls });
  const before = (await read("report")).body;
  assert.deepEqual([before.selfPicture, before.photos], ["portrait", {}], "a portrait comes before an uploaded photo");
  assert.deepEqual(await photosFor("admin"), {}, "and the photo it covers is not sent to anyone");

  await chooseOwnPicture(await accessOf("report"), "photo");
  const after = (await read("report")).body;
  assert.equal(after.selfPicture, "photo");
  assert.deepEqual(after.self, curls, "the portrait stays available to pick again");
  assert.deepEqual((await read("admin")).body.photos, { [people.report]: "7" });
  assert.deepEqual((await read("admin")).body.people[people.report], { config: curls, revision: 1 }, "the editor's revision does not move");
  const photos = await photosFor("admin");
  assert.deepEqual(Object.keys(normalizePersonPhotos(photos)), [people.report]);
  const size = await sharp(Buffer.from(photos[people.report].split(",")[1], "base64")).metadata();
  assert.deepEqual([size.format, size.width, size.height], ["webp", 192, 192]);

  assert.equal((await save("admin", { personId: people.report, expectedRevision: 1, config: { ...curls, hair: "Bun" } })).status, 200);
  assert.equal((await read("report")).body.selfPicture, "photo", "an administrator's save never overrides the person's pick");
  await chooseOwnPicture(await accessOf("report"), "portrait");
  assert.deepEqual((await read("admin")).body.photos, {});
  assert.deepEqual(await photosFor("admin"), {});
});

test("without a portrait the uploaded photo shows, until a portrait is made", async (t) => {
  const { db } = await open(t);
  await withPhotos(t, db, ["report", "stranger", "unmapped"]);
  assert.deepEqual((await read("report")).body.photos, { [people.report]: "7" });
  assert.deepEqual(Object.keys(await photosFor("colleague")), [people.report], "a coworker sees it, and only for people they see");
  assert.deepEqual(Object.keys(await photosFor("admin")).sort(), [people.report, people.stranger, members.unmapped].sort());
  assert.equal((await db.query(`select 1 from work_portraits`)).rows.length, 0, "showing a photo stores nothing");
  await save("admin", { personId: people.report, expectedRevision: 0, config: curls });
  assert.deepEqual((await read("colleague")).body.photos, {});
  assert.deepEqual((await read("colleague")).body.people[people.report].config, curls);
  await save("admin", { personId: people.report, expectedRevision: 1, config: null });
  assert.deepEqual((await read("colleague")).body.photos, { [people.report]: "7" });
});

test("someone can choose initials over a portrait and a photo, and coworkers are sent neither", async (t) => {
  const { db } = await open(t);
  await withPhotos(t, db, ["report", "unmapped"]);
  const report = await accessOf("report");
  await chooseOwnPicture(report, "initials");
  await chooseOwnPicture(report, "initials");
  assert.deepEqual((await read("colleague")).body.photos, {}, "with only a photo");
  const chosen = (await read("admin")).body;
  assert.deepEqual([chosen.people, chosen.choices], [{}, { [people.report]: "initials" }], "a choice is not a portrait record");
  // A choice alone is not a change to the portrait an editor has open.
  assert.equal((await save("admin", { personId: people.report, expectedRevision: 0, config: curls })).body.portrait.revision, 1);
  const coworker = (await read("colleague")).body;
  assert.deepEqual([coworker.people, coworker.photos, coworker.choices], [{}, {}, {}], "no sign of what was set aside");
  const admin = (await read("admin")).body;
  assert.deepEqual([admin.people[people.report].config, admin.choices, admin.photos[people.report]], [curls, { [people.report]: "initials" }, undefined]);
  const mine = (await read("report")).body;
  assert.deepEqual([mine.selfPicture, mine.self, mine.choices], ["initials", curls, { [people.report]: "initials" }]);
  await forgetPickedPhoto(users.report);
  assert.equal((await read("report")).body.selfPicture, "initials", "removing a photo leaves initials be");

  // Saving your own portrait shows it; an administrator saving it does not.
  assert.equal((await save("report", { personId: people.report, expectedRevision: 1, config: { ...curls, hair: "Bun" } })).status, 200);
  assert.equal((await read("report")).body.selfPicture, "portrait");
  assert.equal((await read("colleague")).body.people[people.report].config.hair, "Bun");

  await chooseOwnPicture(await accessOf("unmapped"), "initials");
  const unmapped = (await read("unmapped")).body;
  assert.deepEqual([unmapped.selfPicture, unmapped.selfSubject, unmapped.photos], ["initials", { membershipId: members.unmapped }, {}]);
});

test("a picked photo reaches only the people who already see that person", async (t) => {
  const { db } = await open(t);
  await withPhotos(t, db, ["report", "stranger"]);
  for (const user of ["report", "stranger"] as const) {
    await save("admin", { personId: people[user], expectedRevision: 0, config: curls });
    await chooseOwnPicture(await accessOf(user), "photo");
  }
  const visible = async (user: PortraitUser, organizationId = org) => Object.keys(await photosFor(user, organizationId)).sort();
  assert.deepEqual(await visible("admin"), [people.report, people.stranger].sort());
  assert.deepEqual(await visible("manager"), [people.report]);
  assert.deepEqual(await visible("colleague"), [people.report], "a co-assignee");
  assert.deepEqual(await visible("stranger"), [people.stranger]);
  assert.deepEqual((await read("manager")).body.photos, { [people.report]: "7" });
  assert.deepEqual(await visible("other", otherOrg), []);
  const anonymous = await GET_PHOTOS(new Request(`${url}/photos`, { headers: { authorization: "Bearer nope" } }));
  assert.equal(anonymous.status, 401);
});

test("a photo choice needs a photo, and ends with it", async (t) => {
  const { db } = await open(t);
  await withPhotos(t, db, ["report"]);
  const report = await accessOf("report");
  await save("admin", { personId: people.report, expectedRevision: 0, config: curls });
  await save("admin", { personId: people.colleague, expectedRevision: 0, config: curls });
  await chooseOwnPicture(report, "photo");
  await chooseOwnPicture(await accessOf("colleague"), "photo");
  assert.deepEqual((await read("admin")).body.choices, { [people.report]: "photo" }, "only their own choice changes, and only with a photo to show");

  await db.query(`update profiles set avatar_url = 'https://elsewhere.example/me.png' where id = $1`, [users.report]);
  assert.deepEqual((await read("admin")).body.photos, {}, "only a photo uploaded here can be shown");
  await db.query(`update profiles set avatar_url = $2 where id = $1`, [users.report, profileAvatarUrl("8")]);
  await forgetPickedPhoto(users.colleague);
  assert.deepEqual((await read("admin")).body.photos, { [people.report]: "8" });
  await forgetPickedPhoto(users.report);
  assert.deepEqual((await read("admin")).body.photos, {}, "the portrait returns, and stays over a later upload");
  await assert.rejects(db.query(`update work_portraits set picture = 'other'`), /picture_check/);
});

const employee = async (db: Awaited<ReturnType<typeof open>>["db"], name: string) => (await db.query<{ id: string }>(
  `insert into work_people (id, organization_id, display_name) values (gen_random_uuid(), $1, $2) returning id`, [org, name],
)).rows[0].id;
const mapAccount = (db: Awaited<ReturnType<typeof open>>["db"], membershipId: string, personId: string | null) =>
  db.query(`update work_org_members set person_id = $1 where id = $2`, [personId, membershipId]);

test("a choice stays with the account that made it when the account is mapped elsewhere", async (t) => {
  const { db } = await open(t);
  await withPhotos(t, db, ["report", "unmapped"]);
  await save("admin", { personId: people.report, expectedRevision: 0, config: curls });
  await chooseOwnPicture(await accessOf("report"), "initials");
  const next = await employee(db, "New record");
  await mapAccount(db, members.report, next);
  const moved = (await read("admin")).body;
  assert.deepEqual([moved.choices, moved.photos[next]], [{ [next]: "initials" }, undefined], "their photo stays set aside");
  assert.equal((await read("report")).body.selfPicture, "initials");
  assert.equal(moved.choices[people.report], undefined, "and the old record keeps no choice for whoever is mapped next");

  // The same from an account that had no employee record, through the first save.
  await save("admin", { membershipId: members.unmapped, expectedRevision: 0, config: curls });
  await chooseOwnPicture(await accessOf("unmapped"), "initials");
  const first = await employee(db, "First record");
  await mapAccount(db, members.unmapped, first);
  assert.equal((await save("admin", { personId: first, expectedRevision: 1, config: { ...curls, hair: "Bun" } })).body.portrait.revision, 2);
  const after = (await read("admin")).body;
  assert.deepEqual([after.people[first].config.hair, after.choices[first], after.photos[first]], ["Bun", "initials", undefined]);
});

test("two accounts on one employee record show the latest choice, with that account's own photo", async (t) => {
  const { db } = await open(t);
  await withPhotos(t, db, ["report", "unmapped"]);
  await db.query(`update profiles set avatar_url = $2 where id = $1`, [users.unmapped, profileAvatarUrl("9")]);
  await mapAccount(db, members.unmapped, people.report);
  const shown = async () => { const { choices, photos } = (await read("admin")).body; return [choices[people.report], photos[people.report]]; };
  for (const [user, version] of [["report", "7"], ["unmapped", "9"]] as const) {
    await chooseOwnPicture(await accessOf(user), "photo");
    assert.deepEqual(await shown(), ["photo", version]);
  }
  await forgetPickedPhoto(users.report);
  assert.deepEqual(await shown(), ["photo", "9"], "removing one account's photo leaves the other's choice");
  await chooseOwnPicture(await accessOf("report"), "initials");
  assert.deepEqual(await shown(), ["initials", undefined]);
  await chooseOwnPicture(await accessOf("unmapped"), "portrait");
  assert.equal((await shown())[0], undefined, "going back to the default is a choice too");
});

test("a photo removed while it is being chosen is not chosen", async (t) => {
  const { db, pool } = await open(t);
  await withPhotos(t, db, ["report"]);
  const report = await accessOf("report");
  const query = pool.query.bind(pool) as (sql: string, params?: unknown[]) => Promise<unknown>;
  let raced = false;
  pool.query = (async (sql: string, params?: unknown[]) => {
    // Another tab removes the photo just before the choice is written.
    if (!raced && /^\s*(insert into|update) work_portraits/.test(sql)) {
      raced = true;
      await query(`update profiles set avatar_url = null where id = $1`, [users.report]);
    }
    return query(sql, params);
  }) as unknown as typeof pool.query;
  await chooseOwnPicture(report, "photo");
  assert.ok(raced);
  await query(`update profiles set avatar_url = $2 where id = $1`, [users.report, profileAvatarUrl("8")]);
  assert.deepEqual((await read("admin")).body.choices, {}, "so a later upload does not replace a portrait by itself");
});

test("a first save that meets a first choice is not reported as someone else's change", async (t) => {
  const { db, pool } = await open(t);
  await chooseOwnPicture(await accessOf("unmapped"), "initials");
  const connect = pool.connect.bind(pool) as () => Promise<{ query: (sql: string, params?: unknown[]) => Promise<unknown>; release: () => void }>;
  let blind = 1;
  pool.connect = (async () => {
    const client = await connect();
    return { ...client, query: (sql: string, params?: unknown[]) => /from work_portraits/.test(sql) && blind-- > 0 ? Promise.resolve({ rows: [] }) : client.query(sql, params) };
  }) as unknown as typeof pool.connect;
  const saved = await save("admin", { membershipId: members.unmapped, expectedRevision: 0, config: curls });
  assert.equal(saved.status, 200);
  assert.equal((await read("admin")).body.choices[members.unmapped], "initials");
  assert.equal((await db.query(`select 1 from work_portraits`)).rows.length, 1);
});

test("an id is the same person in any letter case", async (t) => {
  const { db } = await open(t);
  const lettered = "abcdef00-0000-4000-8000-00000000abcd";
  await db.query(`insert into work_people (id, organization_id, display_name) values ($1, $2, 'Lettered')`, [lettered, org]);
  await mapAccount(db, members.report, lettered);
  const saved = await save("report", { personId: lettered.toUpperCase(), expectedRevision: 0, config: curls });
  assert.deepEqual([saved.status, saved.body.own, saved.body.subject], [200, true, { personId: lettered }]);
});

test("a deactivated account's photo is not shown", async (t) => {
  const { db } = await open(t);
  await withPhotos(t, db, ["report"]);
  await db.query(`update work_org_members set active = false where id = $1`, [members.report]);
  assert.deepEqual((await read("admin")).body.photos, {});
  assert.deepEqual(await photosFor("admin"), {});
});

test("a missing photo file leaves initials instead of failing everyone's", async (t) => {
  const { db } = await open(t);
  await withPhotos(t, db, ["report"]);
  await db.query(`update profiles set avatar_url = $2 where id = $1`, [users.colleague, profileAvatarUrl("9")]);
  for (const user of ["report", "colleague"] as const) {
    await save("admin", { personId: people[user], expectedRevision: 0, config: curls });
    await chooseOwnPicture(await accessOf(user), "photo");
  }
  assert.deepEqual(Object.keys(await photosFor("admin")), [people.report]);
});

/** What the profile page reads beyond portraits, with its settings write. */
const PROFILE_TABLES = `
  create table work_role_profiles (id uuid primary key, slug text, name text);
  alter table work_people add column role_profile_id uuid references work_role_profiles(id), add column nifty_member_id text,
    add column worktivity_employee_id text, add column github_username text, add column work_profile jsonb, add column raw jsonb;
  alter table work_teams add column active boolean not null default true;
  alter table work_team_members add foreign key (team_id) references work_teams(id);
  create table work_employee_onboarding (organization_id uuid, person_id uuid, draft_revision int, draft_client_mutation_key text, timezone text);
  create table work_consent_records (organization_id uuid, person_id uuid, purpose text, policy_version text, decision text, occurred_at timestamptz);
  create table work_schedules (organization_id uuid, person_id uuid, active boolean, effective_from date);
  create table work_source_accounts (organization_id uuid, person_id uuid, provider text, external_account_id text, verified boolean, metadata jsonb);
  create table work_provider_connections (organization_id uuid, provider text, status text, enabled boolean, metadata jsonb, config jsonb);
  update work_organizations set feature_flags = '{"employee_companion": true}'::jsonb;
  create function work_save_employee_account_settings(p_organization_id uuid, p_person_id uuid, p_expected_revision integer,
    p_mutation_key text, p_onboarding_patch jsonb, p_person_patch jsonb) returns work_employee_onboarding language sql as $$
    update work_employee_onboarding set draft_revision = draft_revision + 1, draft_client_mutation_key = p_mutation_key,
      timezone = p_onboarding_patch->>'timezone'
     where organization_id = p_organization_id and person_id = p_person_id and draft_revision = p_expected_revision returning * $$;
`;

test("the profile page's save uploads a photo and the pick together, and removing it ends the pick", async (t) => {
  const { db } = await open(t);
  await withPhotos(t, db, []);
  await db.exec(PROFILE_TABLES);
  await save("admin", { personId: people.report, expectedRevision: 0, config: curls });
  const profile = async (fields: Record<string, string | File>) => {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    const response = await SAVE_PROFILE(new Request("https://work.example.test/api/work-os/me/profile", {
      method: "PATCH", headers: { authorization: bearer("report") }, body: form,
    }));
    return { status: response.status, body: await response.json() };
  };
  const image = await sharp({ create: { width: 40, height: 40, channels: 3, background: "#cc6633" } }).png().toBuffer();
  const saved = await profile({ avatar: new File([new Uint8Array(image)], "me.png", { type: "image/png" }), picture: "photo" });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.match(saved.body.profile.avatarUrl, /^\/api\/work-os\/me\/profile\/avatar\?v=/);
  assert.equal((await read("report")).body.selfPicture, "photo");
  assert.deepEqual(Object.keys(await photosFor("admin")), [people.report]);

  // A new photo is a new file, and the one it replaced is gone.
  const files = () => readdir(join(storageRoot!, ".storage-data", PROFILE_AVATAR_BUCKET, users.report));
  const [first] = await files();
  assert.equal((await profile({ avatar: new File([new Uint8Array(image)], "me.png", { type: "image/png" }) })).status, 200);
  const replaced = await files();
  assert.equal(replaced.length, 1);
  assert.notEqual(replaced[0], first);

  assert.equal((await profile({ picture: "banner" })).status, 400);
  assert.equal((await read("report")).body.selfPicture, "photo");
  assert.equal((await profile({ removeAvatar: "true" })).status, 200);
  const after = (await read("report")).body;
  assert.deepEqual([after.selfPicture, after.photos, after.self], ["portrait", {}, curls]);
  assert.deepEqual(await files(), []);
});

/* --- A save that fails partway ------------------------------------------- */

const swatch = (background: string) => sharp({ create: { width: 64, height: 64, channels: 3, background } }).png().toBuffer();
const redness = async (bytes: Buffer) => (await sharp(bytes).stats()).channels[0]!.mean;
/** The report's photo as its owner and as a coworker see it: blue is what was
 * there before, red is the replacement. */
const photoSeen = async () => {
  const own = await GET_AVATAR(new Request("https://work.example.test/api/work-os/me/profile/avatar", { headers: { authorization: bearer("report") } }));
  const coworker = (await photosFor("admin"))[people.report];
  const colour = async (bytes: Buffer) => await redness(bytes) > 150 ? "red" : "blue";
  return {
    own: own.status === 200 ? await colour(Buffer.from(await own.arrayBuffer())) : own.status,
    coworker: coworker ? await colour(Buffer.from(coworker.split(",")[1]!, "base64")) : null,
  };
};
/** The storage the app itself uses: under the test loader this file's own import
 * is a second copy, and changing that one would change nothing. */
const appStorage = () => (createRequire(import.meta.url)("../src/lib/db/storage.ts") as { getStorageBackend(): StorageBackend }).getStorageBackend();
const profileRow = async (db: Awaited<ReturnType<typeof open>>["db"]) =>
  (await db.query<{ display_name: string; avatar_url: string | null }>(`select display_name, avatar_url from profiles where id = $1`, [users.report])).rows[0]!;
/** A photo with a version no other test uses: thumbnails are cached by version. */
const startWithPhoto = async (t: TestContext, version: string) => {
  const fixture = await open(t);
  await withPhotos(t, fixture.db, ["report"]);
  await fixture.db.query(`update profiles set avatar_url = $2 where id = $1`, [users.report, profileAvatarUrl(version)]);
  await fixture.db.exec(`update work_organizations set feature_flags = '{"employee_companion": true}'::jsonb`);
  return fixture.db;
};

test("a save whose picture choice fails keeps the old name and photo", async (t) => {
  const db = await startWithPhoto(t, "401");
  const report = await accessOf("report");
  const before = await profileRow(db);
  await db.exec("drop table work_portraits");
  await assert.rejects(updateWorkOsProfile(report, {
    displayName: "New name", avatarBytes: await swatch("#dd2200"), avatarContentType: "image/png", picture: "photo",
  }), /not available on this server/);
  assert.deepEqual(await profileRow(db), before);
  assert.equal((await photoSeen()).own, "blue");
});

test("a save that failed at the last step can simply be sent again", async (t) => {
  const { db } = await open(t);
  await withPhotos(t, db, []);
  await db.exec(PROFILE_TABLES);
  await db.query(`insert into work_employee_onboarding (organization_id, person_id, draft_revision, timezone) values ($1, $2, 3, 'UTC')`, [org, people.report]);
  await db.exec(`
    create function refuse_choice() returns trigger language plpgsql as $$ begin raise exception 'choice refused'; end $$;
    create trigger refuse_choice before insert on work_portraits for each row execute function refuse_choice();
  `);
  const report = await accessOf("report");
  const settings = async () => (await db.query(`select draft_revision, timezone from work_employee_onboarding`)).rows[0];
  const send = async () => updateWorkOsProfile(report, {
    displayName: "New name", picture: "initials", settings: { timezone: "Africa/Accra", revision: 3, clientMutationKey: crypto.randomUUID() },
  });
  await assert.rejects(send(), /choice refused/);
  assert.deepEqual(await settings(), { draft_revision: 3, timezone: "UTC" });
  assert.equal((await profileRow(db)).display_name, "report");
  await db.exec("drop trigger refuse_choice on work_portraits");
  await send();
  assert.deepEqual(await settings(), { draft_revision: 4, timezone: "Africa/Accra" });
  assert.equal((await profileRow(db)).display_name, "New name");
  assert.equal((await read("report")).body.selfPicture, "initials");
});

test("a coworker who looks during a failed replacement never keeps the rejected photo", async (t) => {
  const db = await startWithPhoto(t, "402");
  const report = await accessOf("report");
  await db.exec(`
    create function refuse_profile() returns trigger language plpgsql as $$ begin raise exception 'profile refused'; end $$;
    create trigger refuse_profile before update on profiles for each row execute function refuse_profile();
  `);
  const storage = appStorage();
  const upload = storage.upload;
  t.after(() => { storage.upload = upload; });
  let during: Awaited<ReturnType<typeof photoSeen>> | null = null;
  storage.upload = async (...args) => {
    const result = await upload(...args);
    during ??= await photoSeen();
    return result;
  };
  await assert.rejects(updateWorkOsProfile(report, { avatarBytes: await swatch("#dd2200"), avatarContentType: "image/png" }), /profile refused/);
  assert.deepEqual(during, { own: "blue", coworker: "blue" });
  assert.deepEqual(await photoSeen(), { own: "blue", coworker: "blue" });
});

test("a photo that cannot be deleted is not reported as removed", async (t) => {
  const db = await startWithPhoto(t, "403");
  const report = await accessOf("report");
  await chooseOwnPicture(report, "photo");
  const before = await profileRow(db);
  const storage = appStorage();
  const remove = storage.remove;
  t.after(() => { storage.remove = remove; });
  storage.remove = async () => ({ data: null, error: { message: "storage offline" } });
  await assert.rejects(updateWorkOsProfile(report, { removeAvatar: true }), /storage offline/);
  assert.deepEqual(await profileRow(db), before);
  assert.equal((await read("report")).body.selfPicture, "photo");
});

test("photos are read again only while one is missing", () => {
  const image = "data:image/webp;base64,AAAA";
  assert.equal(photoRetryDelay({}, undefined), false);
  assert.equal(photoRetryDelay({ a: "1", b: "2" }, { a: image, b: image }), false);
  for (const photos of [undefined, { a: image }]) assert.ok(Number(photoRetryDelay({ a: "1", b: "2" }, photos)) > 0);
});

test("a removal that cannot be confirmed leaves the photo in place", async (t) => {
  const db = await startWithPhoto(t, "404");
  const report = await accessOf("report");
  const before = await profileRow(db);
  // Checked only at commit, after the photo's file has been deleted.
  await db.exec(`
    create function refuse_commit() returns trigger language plpgsql as $$ begin raise exception 'commit refused'; end $$;
    create constraint trigger refuse_commit after update on profiles deferrable initially deferred for each row execute function refuse_commit();
  `);
  const storage = appStorage();
  const remove = storage.remove;
  t.after(() => { storage.remove = remove; });
  let removed = 0;
  storage.remove = (...args) => { removed += 1; return remove(...args); };
  await assert.rejects(updateWorkOsProfile(report, { removeAvatar: true }), /commit refused/);
  assert.equal(removed, 1);
  assert.deepEqual(await profileRow(db), before);
  assert.equal((await photoSeen()).own, "blue");
});

test("a photo uploaded on the main site is that person's photo here too", async (t) => {
  const { db } = await open(t);
  await withPhotos(t, db, []);
  await db.exec(`update work_organizations set feature_flags = '{"employee_companion": true}'::jsonb`);
  await db.exec(PROFILE_TABLES);
  const folder = join(storageRoot!, ".storage-data", PROFILE_AVATAR_BUCKET, users.report);
  const upload = async (file: string, address = `/api/objects/avatars/${users.report}/${file}?t=1788`) => {
    const { error } = await getStorageBackend().upload(PROFILE_AVATAR_BUCKET, `${users.report}/${file}`, await swatch("#3366cc"));
    assert.equal(error, null);
    await db.query(`update profiles set avatar_url = $2 where id = $1`, [users.report, address]);
  };
  await upload("avatar.jpg");
  assert.deepEqual((await read("admin")).body.photos, { [people.report]: "site-1788" });
  assert.deepEqual(Object.keys(await photosFor("admin")), [people.report]);
  const report = await accessOf("report");
  await chooseOwnPicture(report, "photo");
  assert.equal((await read("report")).body.selfPicture, "photo");

  // Its file goes when it is replaced or removed: that address needs no sign-in.
  await updateWorkOsProfile(report, { avatarBytes: await swatch("#dd2200"), avatarContentType: "image/png" });
  assert.deepEqual((await readdir(folder)).filter((file) => file === "avatar.jpg"), []);
  await upload("avatar-0b0e1c0a-7d0b-4c55-9a55-0a4d1a6f9f10.png");
  assert.deepEqual((await read("admin")).body.photos, { [people.report]: "site-0b0e1c0a-7d0b-4c55-9a55-0a4d1a6f9f10" }, "two uploads in one instant stay apart");
  await updateWorkOsProfile(report, { removeAvatar: true });
  assert.deepEqual((await readdir(folder)).filter((file) => file.endsWith(".png")), []);
  assert.deepEqual((await read("admin")).body.photos, {});

  // Someone else's file, or any other object, is not this person's photo.
  for (const address of [
    `/api/objects/avatars/${users.colleague}/avatar.jpg?t=1`,
    `/api/objects/avatars/${users.report}/../${users.colleague}/avatar.jpg`,
    `/api/objects/avatars/${users.report}/avatar.jpg/../other.jpg`,
  ]) {
    await db.query(`update profiles set avatar_url = $2 where id = $1`, [users.report, address]);
    assert.deepEqual((await read("admin")).body.photos, {}, address);
    await chooseOwnPicture(report, "photo").catch(() => {});
    assert.deepEqual((await db.query(`select 1 from work_portraits where picture = 'photo'`)).rows, [], address);
  }
});

/** Fails the first `times` commits that touch a profile, and lets the rest by. */
const refuseCommits = (db: Awaited<ReturnType<typeof open>>["db"], times: number) => db.exec(`
  create sequence commits;
  create function refuse_commit() returns trigger language plpgsql as $$ begin
    if nextval('commits') <= ${times} then raise exception 'commit refused'; end if; return null; end $$;
  create constraint trigger refuse_commit after update on profiles deferrable initially deferred for each row execute function refuse_commit();
`);
const reportFiles = () => readdir(join(storageRoot!, ".storage-data", PROFILE_AVATAR_BUCKET, users.report));

test("a photo saved on the main site during a failed removal is not overwritten by the old one", async (t) => {
  const { db, pool } = await open(t);
  await withPhotos(t, db, []);
  const objectPath = `${users.report}/avatar.jpg`;
  const upload = async (background: string, date: string) => {
    assert.equal((await getStorageBackend().upload(PROFILE_AVATAR_BUCKET, objectPath, await swatch(background))).error, null);
    await db.query(`update profiles set avatar_url = $2 where id = $1`, [users.report, `/api/objects/avatars/${objectPath}?t=${date}`]);
  };
  await upload("#3366cc", "1");
  const report = await accessOf("report");
  await refuseCommits(db, 1);
  const connect = pool.connect.bind(pool);
  let transactions = 0;
  pool.connect = (async () => {
    // The main site saves a new photo just before the old one is put back.
    if (++transactions === 2) await upload("#dd2200", "2");
    return connect();
  }) as unknown as typeof pool.connect;
  await assert.rejects(updateWorkOsProfile(report, { removeAvatar: true }), /commit refused/);
  assert.equal(transactions, 2);
  const { data } = await getStorageBackend().download(PROFILE_AVATAR_BUCKET, objectPath);
  assert.ok(await redness(Buffer.from(data!.arrayBuffer)) > 150, "the newer photo is kept");
});

test("two removals at once agree on the photo, whichever of them fails", async (t) => {
  for (const failures of [1, 2]) {
    const db = await startWithPhoto(t, `41${failures}`);
    await db.exec(PROFILE_TABLES);
    const report = await accessOf("report");
    await refuseCommits(db, failures);
    const results = await Promise.allSettled([1, 2].map(() => updateWorkOsProfile(report, { removeAvatar: true })));
    assert.equal(results.filter((result) => result.status === "rejected").length, failures);
    const kept = (await profileRow(db)).avatar_url !== null;
    assert.equal(kept, failures === 2);
    assert.equal((await reportFiles()).length, kept ? 1 : 0, "a photo has its file, and a removed one has none");
  }
});

test("a photo replaced while it is being read is read again, not left out", async (t) => {
  const db = await startWithPhoto(t, "421");
  await db.exec(PROFILE_TABLES);
  const report = await accessOf("report");
  const storage = appStorage();
  const download = storage.download;
  t.after(() => { storage.download = download; });
  let replaced = 0;
  storage.download = async (...args) => {
    if (!replaced++) await updateWorkOsProfile(report, { avatarBytes: await swatch("#dd2200"), avatarContentType: "image/png" });
    return download(...args);
  };
  const photo = (await photosFor("admin"))[people.report];
  assert.ok(photo && await redness(Buffer.from(photo.split(",")[1]!, "base64")) > 150);
});

test("storage reports a file it could not delete, though the request itself succeeded", async (t) => {
  const keys = { OBJECT_STORAGE_DRIVER: "r2", R2_ACCOUNT_ID: "test", R2_ACCESS_KEY_ID: "test", R2_SECRET_ACCESS_KEY: "test" };
  const before = Object.keys(keys).map((key) => [key, process.env[key]] as const);
  t.after(() => before.forEach(([key, value]) => { if (value === undefined) delete process.env[key]; else process.env[key] = value; }));
  Object.assign(process.env, keys);
  let response: object = {};
  t.mock.method(S3Client.prototype, "send", async () => response);
  assert.equal((await getStorageBackend().remove("avatars", ["a"])).error, null);
  response = { Errors: [{ Key: "a", Code: "InternalError", Message: "try again" }] };
  assert.equal((await getStorageBackend().remove("avatars", ["a"])).error?.message, "try again");
});

test("an unknown or contradictory picture is refused before anything is saved", async (t) => {
  await open(t);
  const report = await accessOf("report");
  await assert.rejects(updateWorkOsProfile(report, { displayName: "New", picture: "banner" }), /or initials/);
  await assert.rejects(updateWorkOsProfile(report, { removeAvatar: true, picture: "photo" }), /not both/);
});

test("thumbnails are accepted only as our own inline images", () => {
  assert.deepEqual(normalizePersonPhotos({ a: "data:image/webp;base64,AAAA", b: "https://x.example/a.png", c: "data:image/svg+xml;base64,AAAA", d: 3 }), { a: "data:image/webp;base64,AAAA" });
  assert.deepEqual(normalizePersonPhotos(null), {});
});
