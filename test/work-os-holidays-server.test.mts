import assert from "node:assert/strict";
import { after, test } from "node:test";
import * as holidaysRoute from "../src/app/api/work-os/admin/holidays/route";
import * as holidayRoute from "../src/app/api/work-os/admin/holidays/[holidayId]/route";
import { runScheduledConcernDetection } from "../src/lib/work-os-admin-concerns";
import { eodDraftShiftGate } from "../src/lib/work-os-eod-shift-gate";
import { listOutstandingEods } from "../src/lib/work-os-eod";
import { reconcileHolidayFlags } from "../src/lib/work-os-holidays";
import { recordInactivityGap } from "../src/lib/work-os-inactivity";
import { clockIn, getDailyPlan, getWorkday } from "../src/lib/work-os-workday";
import { restedSession } from "../src/modules/work-os/holidays";
import { holidayFixture } from "./helpers/work-os-holidays-fixture.mts";
import { bearer, closePortraitDatabase, org, otherOrg, people, type PortraitUser } from "./helpers/work-os-portraits-fixture.mts";

type Fixture = Awaited<ReturnType<typeof holidayFixture>>;
after(closePortraitDatabase);

/** Every request gets an answer; the shared access helper's type allows none. */
const answered = <Args extends unknown[]>(handler: (...args: Args) => Promise<Response | undefined>) => async (...args: Args) => {
  const response = await handler(...args);
  assert.ok(response);
  return response;
};
const GET = answered(holidaysRoute.GET);
const POST = answered(holidaysRoute.POST);
const PUT = answered(holidayRoute.PUT);
const DELETE = answered(holidayRoute.DELETE);

function scenario(name: string, run: (fixture: Fixture) => Promise<void>, options?: { migrate?: boolean }) {
  test(name, async () => {
    const secret = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "holiday-test";
    const fixture = await holidayFixture(options);
    try { await run(fixture); } finally {
      await fixture.close();
      if (secret === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = secret;
    }
  });
}

const request = (user: PortraitUser | null, method = "GET", body?: unknown, organizationId = org) => new Request("http://localhost/api/work-os/admin/holidays", {
  method,
  headers: { ...(user ? { authorization: bearer(user, organizationId) } : {}), "x-work-os-organization-id": organizationId, "content-type": "application/json" },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const context = (holidayId: string) => ({ params: Promise.resolve({ holidayId }) });
const christmas = { name: "Christmas Day", startsOn: "2026-12-25" };
const pending = (f: Fixture) => f.rows<{ kind: string; concern_date: string }>(`select kind, concern_date::text from work_admin_concerns where status = 'pending' order by kind`);

scenario("an administrator adds, edits, and removes a holiday", async (f) => {
  const created = await POST(request("admin", "POST", christmas));
  assert.equal(created.status, 201);
  assert.equal(created.headers.get("cache-control"), "no-store");
  const { holiday } = await created.json();
  assert.deepEqual({ ...holiday, id: null }, { id: null, name: "Christmas Day", startsOn: "2026-12-25", endsOn: "2026-12-25" });
  const edited = await PUT(request("admin", "PUT", { name: "Christmas", startsOn: "2026-12-24", endsOn: "2026-12-26" }), context(holiday.id));
  assert.equal(edited.status, 200);
  assert.deepEqual((await (await GET(request("admin"))).json()).holidays, [{ id: holiday.id, name: "Christmas", startsOn: "2026-12-24", endsOn: "2026-12-26" }]);
  assert.equal((await DELETE(request("admin", "DELETE"), context(holiday.id))).status, 200);
  assert.deepEqual((await (await GET(request("admin"))).json()).holidays, []);
  assert.equal((await DELETE(request("admin", "DELETE"), context(holiday.id))).status, 404);
  assert.deepEqual((await f.rows<{ action: string }>(`select action from work_audit_log order by id`)).map((row) => row.action),
    ["holiday.created", "holiday.updated", "holiday.deleted"]);
});

scenario("only an administrator of the workspace can see or change its holidays", async (f) => {
  const { holiday } = await (await POST(request("admin", "POST", christmas))).json();
  for (const user of ["report", "manager"] as const) {
    assert.equal((await GET(request(user))).status, 403, user);
    assert.equal((await POST(request(user, "POST", { name: "Mine", startsOn: "2026-12-28" }))).status, 403, user);
    assert.equal((await PUT(request(user, "PUT", christmas), context(holiday.id))).status, 403, user);
    assert.equal((await DELETE(request(user, "DELETE"), context(holiday.id))).status, 403, user);
  }
  // Without a session, and with a cookie-style request from another site.
  assert.equal((await POST(new Request("http://localhost/api/work-os/admin/holidays", { method: "POST", headers: { origin: "https://elsewhere.example" }, body: "{}" }))).status, 403);
  // Another workspace's administrator neither sees nor reaches it.
  assert.deepEqual((await (await GET(request("other", "GET", undefined, otherOrg))).json()).holidays, []);
  assert.equal((await PUT(request("other", "PUT", { name: "Taken", startsOn: "2026-12-25" }, otherOrg), context(holiday.id))).status, 404);
  assert.equal((await DELETE(request("other", "DELETE", undefined, otherOrg), context(holiday.id))).status, 404);
  // An administrator here is an ordinary employee there.
  assert.equal((await POST(request("admin", "POST", christmas, otherOrg))).status, 403);
  assert.deepEqual(await f.rows(`select name, organization_id from work_holidays`), [{ name: "Christmas Day", organization_id: org }]);
});

scenario("a bad or overlapping holiday is refused in plain words and saves nothing", async (f) => {
  await POST(request("admin", "POST", { name: "Closure", startsOn: "2026-12-28", endsOn: "2026-12-31" }));
  const nameless = await POST(request("admin", "POST", { startsOn: "2026-12-25" }));
  assert.equal(nameless.status, 400);
  assert.equal((await nameless.json()).error, "Enter a name for the holiday.");
  assert.equal((await POST(request("admin", "POST"))).status, 400);
  const overlap = await POST(request("admin", "POST", { name: "New Year's Eve", startsOn: "2026-12-31" }));
  assert.equal(overlap.status, 409);
  assert.deepEqual(await overlap.json(), { error: "Closure already covers one of those days.", reason: "holiday_overlap" });
  assert.equal((await PUT(request("admin", "PUT", christmas), context("not-an-id"))).status, 404);
  // A holiday that is gone is not found, even when its new days are taken.
  const gone = await PUT(request("admin", "PUT", { name: "Gone", startsOn: "2026-12-30" }), context("00000000-0000-4000-8000-000000000000"));
  assert.equal(gone.status, 404);
  // The same day in another workspace is not an overlap.
  assert.equal((await POST(request("other", "POST", { name: "Theirs", startsOn: "2026-12-28" }, otherOrg))).status, 201);
  assert.equal((await f.rows(`select 1 from work_holidays`)).length, 2);
});

scenario("a server ahead of its migration says so and keeps every workday read working", async (f) => {
  await f.schedule(people.report);
  const listed = await GET(request("admin"));
  assert.equal(listed.status, 503);
  assert.equal((await listed.json()).reason, "holidays_unavailable");
  assert.equal((await POST(request("admin", "POST", christmas))).status, 503);
  const sweep = await runScheduledConcernDetection(10, new Date("2026-12-25T10:00:00Z"));
  assert.equal(sweep.failed, 0);
  assert.deepEqual(await f.rows(`select kind from work_admin_concerns where concern_date = '2026-12-25'`), [{ kind: "late_clock_in" }]);
}, { migrate: false });

scenario("nobody is flagged on a holiday, while the neighbours and another workspace still are", async (f) => {
  await f.schedule(people.report);
  await f.schedule(people.other, { organizationId: otherOrg });
  await f.holiday("Christmas Day", "2026-12-25");
  await runScheduledConcernDetection(10, new Date("2026-12-25T10:00:00Z"));
  await runScheduledConcernDetection(10, new Date("2026-12-25T18:00:00Z"));
  assert.deepEqual(await f.rows(`select distinct organization_id from work_admin_concerns where concern_date = '2026-12-25'`), [{ organization_id: otherOrg }]);
  assert.equal((await f.rows(`select 1 from work_admin_concerns where organization_id = $1 and concern_date = '2026-12-24'`, [org])).length, 1, "the missed shift the day before is still flagged");
  await f.db.exec(`delete from work_admin_concerns`);
  await runScheduledConcernDetection(10, new Date("2026-12-28T10:00:00Z"));
  assert.equal((await f.rows(`select 1 from work_admin_concerns where organization_id = $1`, [org])).length, 1, "the next working day is flagged as usual");
});

scenario("adding a holiday late clears the flags it explains, and removing it brings them back", async (f) => {
  await f.schedule(people.report);
  await f.schedule(people.other, { organizationId: otherOrg });
  await f.db.query(`insert into work_sessions (organization_id, person_id, shift_date, state, clocked_in_at) values ($1,$2,'2026-12-25','clocked_out','2026-12-25T12:00Z')`, [org, people.colleague]);
  const at = new Date("2026-12-25T10:00:00Z");
  await runScheduledConcernDetection(10, at);
  await f.db.exec(`delete from work_admin_concerns where concern_date < '2026-12-25'`);
  await f.db.query(`insert into work_admin_concerns (organization_id, person_id, kind, concern_date, dedupe_key, occurred_at, evidence, status, resolution, resolved_at)
    values ($1,$2,'inactivity','2026-12-25','checked','2026-12-25T09:00Z','{}','resolved','admin_resolved',now()),
           ($1,$2,'eod_missing','2026-12-24','day-before','2026-12-25T09:00Z','{}','pending',null,null)`, [org, people.colleague]);
  assert.equal((await pending(f)).length, 3);

  const created = await (await POST(request("admin", "POST", christmas))).json();
  assert.deepEqual(created.flags, { cleared: 1, restored: 0 });
  assert.deepEqual(await f.rows(`select resolution, resolution_note, resolved_by from work_admin_concerns where organization_id = $1 and kind = 'late_clock_in'`, [org]),
    [{ resolution: "holiday", resolution_note: "Christmas Day", resolved_by: null }]);
  assert.deepEqual(await f.rows(`select kind from work_admin_concerns where organization_id = $1 and status = 'pending'`, [org]), [{ kind: "eod_missing" }]);
  assert.equal((await f.rows(`select 1 from work_admin_concerns where organization_id = $1 and status = 'pending'`, [otherOrg])).length, 1, "another workspace keeps its flag");
  await runScheduledConcernDetection(10, at);
  assert.equal((await f.rows(`select 1 from work_admin_concerns where organization_id = $1 and status = 'pending' and concern_date = '2026-12-25'`, [org])).length, 0, "the sweep does not raise it again");

  const removed = await (await DELETE(request("admin", "DELETE"), context(created.holiday.id))).json();
  assert.deepEqual(removed.flags, { cleared: 0, restored: 1 });
  assert.deepEqual((await f.rows<{ kind: string }>(`select kind from work_admin_concerns where organization_id = $1 and status = 'pending' and concern_date = '2026-12-25'`, [org])).map((row) => row.kind), ["late_clock_in"]);
  assert.equal((await f.rows(`select 1 from work_admin_concerns where resolution = 'admin_resolved'`)).length, 1, "an administrator's own decision stands");
  assert.equal((await f.rows(`select 1 from work_sessions`)).length, 1, "recorded work is untouched");
});

scenario("moving a holiday clears one day and restores the other", async (f) => {
  const { holiday } = await (await POST(request("admin", "POST", christmas))).json();
  await f.db.query(`insert into work_admin_concerns (organization_id, person_id, kind, concern_date, dedupe_key, occurred_at, evidence, status, resolution, resolved_at)
    values ($1,$2,'no_clock_in','2026-12-25','a','2026-12-25T09:00Z','{}','resolved','holiday',now()), ($1,$2,'no_clock_in','2026-12-28','b','2026-12-28T09:00Z','{}','pending',null,null)`, [org, people.report]);
  const moved = await (await PUT(request("admin", "PUT", { name: "Moved", startsOn: "2026-12-28" }), context(holiday.id))).json();
  assert.deepEqual(moved.flags, { cleared: 1, restored: 1 });
  assert.deepEqual(await pending(f), [{ kind: "no_clock_in", concern_date: "2026-12-25" }]);
});

scenario("every flag change locks its people first, in one transaction", async (f) => {
  await f.db.query(`insert into work_admin_concerns (organization_id, person_id, kind, concern_date, dedupe_key, occurred_at, evidence, status, resolution, resolved_at)
    values ($1,$2,'no_clock_in','2026-12-24','a','2026-12-24T09:00Z','{}','resolved','holiday',now()), ($1,$2,'no_clock_in','2026-12-25','b','2026-12-25T09:00Z','{}','pending',null,null)`, [org, people.report]);
  await f.holiday("Christmas Day", "2026-12-25");
  const pool = globalThis.__workOsPgPool!;
  const steps: string[] = [];
  // The sweep has no transaction of its own to lend. An exclusion that commits
  // while it waits for the person must be seen by the restore that follows.
  globalThis.__workOsPgPool = { query: pool.query.bind(pool), async connect() {
    const client = await pool.connect();
    const query = client.query.bind(client) as (sql: string, params?: unknown[]) => Promise<unknown>;
    return { release: () => client.release(), async query(sql: string, params?: unknown[]) {
      if (/^\s*(begin|commit)/i.test(sql)) steps.push(sql.trim().toLowerCase());
      else if (/for no key update/i.test(sql)) { steps.push("people"); await query(`update work_people set excluded_from_concerns = true where id = $1`, [people.report]); }
      else if (/update work_admin_concerns/i.test(sql)) steps.push("flags");
      return query(sql, params);
    } };
  } } as unknown as typeof pool;
  try { assert.deepEqual(await reconcileHolidayFlags([org]), { cleared: 1, restored: 0 }); } finally { globalThis.__workOsPgPool = pool; }
  assert.deepEqual(steps, ["begin", "people", "flags", "flags", "commit"]);
  assert.deepEqual(await pending(f), []);
});

scenario("the longest closure still knows the next shift from its first day", async (f) => {
  await f.schedule(people.report);
  await f.holiday("Winter closure", "2026-12-01", "2026-12-31");
  // The first days after it are off too: another holiday, a weekend, and leave.
  await f.holiday("New Year's Day", "2027-01-01");
  await f.db.query(`insert into work_schedule_exceptions (organization_id, person_id, exception_date, kind) values ($1,$2,'2027-01-04','leave')`, [org, people.report]);
  const day = await getWorkday(f.access("report"), new Date("2026-12-01T10:00:00Z"));
  assert.deepEqual(day.holiday, { date: "2026-12-01", name: "Winter closure" });
  assert.equal(day.shift?.shiftDate, "2027-01-05");
});

scenario("someone may work a holiday: no questions at clock-in, no prompts, and the usual record", async (f) => {
  await f.schedule(people.report);
  await f.holiday("Christmas Day", "2026-12-25");
  await f.db.query(`insert into work_daily_plans (organization_id, person_id, shift_date) values ($1,$2,'2026-12-25')`, [org, people.report]);
  const access = f.access("report");
  const before = await getWorkday(access, new Date("2026-12-25T10:00:00Z"));
  assert.deepEqual(before.holiday, { date: "2026-12-25", name: "Christmas Day" });
  assert.equal(before.shift?.shiftDate, "2026-12-28", "the next expected shift is the next working day");
  assert.equal(before.plan?.shift_date && new Date(before.plan.shift_date).toISOString().slice(0, 10), "2026-12-25", "a plan already saved stays readable");

  // Three hours after the usual start, with no late acknowledgement.
  const { session } = await clockIn(access, { observed_at: "2026-12-25T12:00:00.000Z" }, "holiday-clock-in");
  assert.equal(session.late_acknowledged_at, null);
  assert.equal(session.exception_acknowledged_at, null);
  const [stored] = await f.rows<{ starts: string; ends: string; day: string }>(`select scheduled_starts_at::timestamptz at time zone 'UTC' as starts, shift_date::text as day from work_sessions`);
  assert.equal(stored.day, "2026-12-25");
  assert.ok(stored.starts, "the scheduled hours are recorded exactly as on any day");

  // Past every check-in, and past the end of the shift.
  for (const iso of ["2026-12-25T14:00:00Z", "2026-12-25T16:55:00Z", "2026-12-25T20:00:00Z"]) {
    const day = await getWorkday(access, new Date(iso));
    assert.equal(day.prompt.kind, null, iso);
    assert.equal(day.prompt.required, false, iso);
    assert.equal(day.session?.state, "clocked_in", "the clock alone never makes a report due");
    assert.equal(day.plan?.status, "draft");
    assert.equal(restedSession(day.session, day.holiday)?.scheduled_ends_at, null);
  }
  assert.equal((await getDailyPlan(access, null, new Date("2026-12-25T14:00:00Z"))).editable, true);
  assert.deepEqual(await eodDraftShiftGate(access, people.report, "2026-12-25", new Date("2026-12-25T13:00:00Z")), { blocked: false });
  assert.equal((await eodDraftShiftGate(f.access("colleague"), people.colleague, "2026-12-25", new Date("2026-12-25T13:00:00Z"))).blocked, true, "a day nobody started has nothing to report");

  // After clocking out, the plan they worked from is still there; nobody is given a new one.
  await f.db.query(`update work_sessions set state = 'clocked_out', clocked_out_at = '2026-12-25T18:00:00Z' where id = $1`, [session.id]);
  const after = await getWorkday(access, new Date("2026-12-25T19:00:00Z"));
  assert.equal(after.session, null);
  assert.equal(after.plan?.id, before.plan?.id);
  await f.schedule(people.colleague);
  assert.equal((await getWorkday(f.access("colleague"), new Date("2026-12-25T19:00:00Z"))).plan, null);
  assert.equal((await f.rows(`select 1 from work_daily_plans`)).length, 1);

  const quiet = { status: "working", activityObservedAt: "2026-12-25T13:00:00.000Z" };
  assert.equal(await recordInactivityGap(access, session, quiet, new Date("2026-12-25T14:00:00Z")), null);
  assert.equal(await recordInactivityGap(access, { ...session, shift_date: "2026-12-24" }, quiet, new Date("2026-12-25T14:00:00Z")), "no_activity");
});

scenario("the day before a holiday still asks a late starter, and prompts as usual", async (f) => {
  await f.schedule(people.report);
  await f.holiday("Christmas Day", "2026-12-25");
  await f.db.query(`insert into work_daily_plans (organization_id, person_id, shift_date) values ($1,$2,'2026-12-24')`, [org, people.report]);
  const access = f.access("report");
  await assert.rejects(clockIn(access, { observed_at: "2026-12-24T12:00:00.000Z" }, "eve"), /Late clock-in acknowledgement/);
  await clockIn(access, { observed_at: "2026-12-24T12:00:00.000Z", late_acknowledged: true }, "eve");
  const day = await getWorkday(access, new Date("2026-12-24T16:55:00Z"));
  assert.equal(day.holiday, null);
  assert.equal(day.prompt.kind, "eod");
  assert.equal(day.session?.state, "eod_due");
  // The eve's session is still the eve's after midnight.
  assert.equal((await getWorkday(access, new Date("2026-12-25T00:30:00Z"))).holiday, null);
});

scenario("a holiday never becomes a report someone owes", async (f) => {
  await f.schedule(people.report, { days: [0, 1, 2, 3, 4, 5, 6] });
  const day = (offset: number) => new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);
  for (const date of [day(3), day(2), day(1)]) {
    await f.db.query(`insert into work_sessions (organization_id, person_id, shift_date, state, clocked_in_at, clocked_out_at) values ($1,$2,$3::date,'clocked_out',$3::date + interval '9 hours',$3::date + interval '17 hours')`, [org, people.report, date]);
    // A colleague without a schedule owes nothing on a holiday either.
    await f.db.query(`insert into work_sessions (organization_id, person_id, shift_date, state) values ($1,$2,$3,'clocked_out')`, [org, people.colleague, date]);
  }
  const owed = async (user: "report" | "colleague") => (await listOutstandingEods(f.access(user))).days.map((item) => item.date).sort();
  assert.deepEqual(await owed("report"), [day(3), day(2), day(1)]);
  await f.holiday("Closure", day(2));
  assert.deepEqual(await owed("report"), [day(3), day(1)]);
  assert.deepEqual(await owed("colleague"), [day(3), day(1)]);
});
