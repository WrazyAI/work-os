import assert from "node:assert/strict";
import { after, test, type TestContext } from "node:test";
import {
  normalizePortraitConfig,
  normalizePortraitDirectory,
  parsePortraitConfig,
  portraitChoices,
  PORTRAIT_FIELDS,
  PORTRAIT_STARTER,
  samePortrait,
  withSavedPortrait,
  type PortraitConfig,
} from "@wrazy/work-os-shared/portrait";
import { bearer, closePortraitDatabase, members, org, otherOrg, people, portraitFixture, users, type PortraitUser } from "./helpers/work-os-portraits-fixture.mts";
import { GET, PUT } from "../src/app/api/work-os/portraits/route";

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
    scope: { organizationId: org, userId: users.admin }, available: true, self: null, people: {}, members: {},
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
  assert.deepEqual((await read("report")).body.people, {}, "an employee cannot tell a removed portrait from none");

  const audit = await db.query<{ action: string; actor_user_id: string; target_type: string; target_id: string; metadata: unknown }>(
    `select action, actor_user_id, target_type, target_id, metadata from work_audit_log order by id`,
  );
  assert.deepEqual(audit.rows.map((row) => row.action), ["member.portrait_saved", "member.portrait_saved", "member.portrait_cleared"]);
  assert.ok(audit.rows.every((row) => row.actor_user_id === users.admin && row.target_type === "person" && row.target_id === people.report));
  assert.deepEqual(audit.rows.map((row) => row.metadata), [{ revision: 1 }, { revision: 2 }, { revision: 3 }], "appearance never reaches the audit trail");
});

test("only administrators can save, and a refusal changes nothing", async (t) => {
  const { db } = await open(t);
  for (const user of ["manager", "report"] as const) {
    const refused = await save(user, { personId: people[user], expectedRevision: 0, config: curls });
    assert.equal(refused.status, 403, `${user} cannot edit even their own portrait`);
  }
  const anonymous = await PUT(new Request(url, { method: "PUT", headers: { authorization: "Bearer nope" }, body: "{}" }));
  assert.equal(anonymous.status, 401);
  const crossSite = await PUT(new Request(url, { method: "PUT", headers: { origin: "https://evil.example" }, body: "{}" }));
  assert.equal(crossSite.status, 403, "a cookie write from another site is refused before the session is read");
  assert.equal((await db.query(`select 1 from work_portraits`)).rows.length, 0);
  assert.equal((await db.query(`select 1 from work_audit_log`)).rows.length, 0);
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
  assert.ok(Object.values(employee.people as Record<string, { revision: number }>).every((entry) => entry.revision === 0));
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
  assert.deepEqual((await read("report")).body.people, {});
  assert.equal((await save("admin", { personId: people.report, expectedRevision: 1, config: curls })).status, 200);
});

test("a server ahead of its migration keeps photos and initials, and refuses a save plainly", async (t) => {
  await open(t, { migrate: false });
  const directory = await read("report");
  assert.equal(directory.status, 200);
  assert.deepEqual(directory.body, { scope: { organizationId: org, userId: users.report }, available: false, self: null, people: {}, members: {} });
  const refused = await save("admin", { personId: people.report, expectedRevision: 0, config: curls });
  assert.equal(refused.status, 503);
  assert.equal(refused.body.reason, "portraits_unavailable");
});
