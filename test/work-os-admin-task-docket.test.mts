import assert from "node:assert/strict";
import test from "node:test";
import { adminAccess, adminUser, fixture, org, otherOrg, otherOrgAccess, otherAdminUser, personA, personB, projectApp, projectWebsite } from "./helpers/work-os-admin-agent-fixture.mts";
import { listAdminTaskDocketIds, parseAdminTaskDocketParams, readAdminTaskCalendar, type AdminTaskDocketPage } from "../src/lib/work-os-admin-task-docket";
import { countAdminTaskRecord } from "../src/lib/work-os-admin-otto-reads";
import { listPersonTasks } from "../src/lib/work-os-tasks";

const TODAY = "2026-12-31";
const id = (n: number) => `90000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const scope = { ownerId: adminUser, personId: null };
const page: AdminTaskDocketPage = { completed: null, overdueOn: null, dueFrom: null, dueTo: null, offset: 0, limit: 100 };

type Seed = { n: number; title: string; due?: string | null; created?: string; providerCreated?: string; completed?: boolean; status?: string; people?: string[]; by?: string; project?: string; organization?: string; owner?: string; raw?: object };

async function withTasks(run: (f: Awaited<ReturnType<typeof fixture>>) => Promise<void>) {
  const f = await fixture();
  try {
    await f.seedDirectory();
    await f.db.query("DELETE FROM work_tasks");
    await f.db.query("UPDATE work_people SET nifty_member_id = 'nifty-ada' WHERE id = $1", [personA]);
    const seeds: Seed[] = [
      // Recorded overdue across a year boundary, assigned to A.
      { n: 1, title: "Quarterly close", due: "2026-12-30", people: [personA], project: projectWebsite },
      // No recorded date: due the day after its UTC creation day, across a month end.
      { n: 2, title: "Default due", due: null, created: "2026-11-30T23:30:00Z", people: [personA], project: projectApp },
      // The provider's creation stamp wins, and its offset resolves to a UTC day.
      { n: 3, title: "Provider stamp", due: null, created: "2026-12-01T00:00:00Z", providerCreated: "2026-12-30T22:00:00-05:00", people: [personB] },
      { n: 4, title: "Due today", due: TODAY, people: [personB], project: projectWebsite },
      { n: 5, title: "New year 100% rollout", due: "2027-01-01", people: [personA] },
      { n: 6, title: "Finished late", due: "2026-12-30", completed: true, people: [personA], project: projectWebsite },
      // B's work that A delegated: part of A's record and of A's counts.
      { n: 7, title: "Delegated", due: "2026-12-29", people: [personB], by: personA },
      { n: 8, title: "Ledger task", due: "2027-01-02", raw: { created_by: "nifty-ada" } },
      { n: 9, title: "Archived", due: "2026-12-30", status: "archived", people: [personA] },
      { n: 10, title: "Another organization", due: "2026-12-30", organization: otherOrg, owner: otherAdminUser },
      { n: 11, title: "Same owner, another organization", due: "2026-12-30", organization: otherOrg },
    ];
    for (const seed of seeds) {
      await f.db.query(`INSERT INTO work_tasks (id, user_id, organization_id, title, due_date, created_at, provider_created_at, completed, status, assignee_person_ids, assigned_by_person_id, project_id, raw)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::uuid[], $11, $12, $13)`, [
        id(seed.n), seed.owner ?? adminUser, seed.organization ?? org, seed.title, seed.due ?? null,
        seed.created ?? `2026-12-01T0${seed.n % 10}:00:00Z`, seed.providerCreated ?? null, seed.completed ?? false,
        seed.status ?? "open", seed.people ?? [], seed.by ?? null, seed.project ?? null, seed.raw ?? {},
      ]);
    }
    await run(f);
  } finally { await f.close(); }
}

const calendar = (from: string, to: string, extra = {}) => readAdminTaskCalendar(adminAccess, { ...scope, from, to, today: TODAY, ...extra });

test("calendar days count recorded and default due dates across month and year boundaries", async () => {
  await withTasks(async () => {
    assert.deepEqual((await calendar("2026-12-27", "2027-01-02")).days, [
      { date: "2026-12-29", open: 1, overdue: 1, completed: 0 },
      { date: "2026-12-30", open: 1, overdue: 1, completed: 1 },
      { date: "2026-12-31", open: 1, overdue: 0, completed: 0 },
      // Task 5, plus task 3: 22:00-05:00 on the 30th is the 31st in UTC.
      { date: "2027-01-01", open: 2, overdue: 0, completed: 0 },
      { date: "2027-01-02", open: 1, overdue: 0, completed: 0 },
    ]);
    assert.deepEqual((await calendar("2026-11-29", "2026-12-05")).days, [
      { date: "2026-12-01", open: 1, overdue: 1, completed: 0 },
    ]);
  });
});

test("calendar totals, day rows and the summary agree in every scope", async () => {
  await withTasks(async () => {
    const scopes = [
      {}, { personId: personA }, { personId: personB }, { projectId: projectWebsite },
      { personId: personA, projectId: projectWebsite }, { query: "due" },
    ];
    for (const extra of scopes) {
      const narrowed = { ...scope, ...extra };
      const counts = await countAdminTaskRecord(adminAccess, { ...narrowed, today: TODAY });
      const { days } = await calendar("2026-11-29", "2027-01-05", extra);
      const sum = (key: "open" | "overdue" | "completed") => days.reduce((total, day) => total + day[key], 0);
      assert.deepEqual([sum("open"), sum("overdue"), sum("completed")], [counts.open, counts.overdue, counts.completed], JSON.stringify(extra));
      const overdue = await listAdminTaskDocketIds(adminAccess, narrowed, { ...page, overdueOn: TODAY });
      assert.equal(overdue.ids.length, counts.overdue, JSON.stringify(extra));
      for (const day of days) {
        const rows = await listAdminTaskDocketIds(adminAccess, narrowed, { ...page, dueFrom: day.date, dueTo: day.date });
        assert.equal(rows.ids.length, day.open + day.completed, `${day.date} ${JSON.stringify(extra)}`);
      }
    }
  });
});

test("a person's counts describe the same tasks as their rows, delegated work included", async () => {
  await withTasks(async () => {
    const rows = await listPersonTasks(adminUser, personA, { organizationId: org, includeLedgerHistory: true, order: "created_desc", completed: "false" });
    const counts = await countAdminTaskRecord(adminAccess, { ...scope, personId: personA, today: TODAY });
    assert.deepEqual(rows.map((row) => String(row.id)).sort(), [1, 2, 5, 7, 8].map(id));
    assert.deepEqual(counts, { open: 5, overdue: 3, overdueRecorded: 2, completed: 1, completedWeek: 0 });
  });
});

test("a search is a literal, case-insensitive match on the title or project name", async () => {
  await withTasks(async () => {
    const find = async (query: string) => (await listAdminTaskDocketIds(adminAccess, { ...scope, query }, page)).ids.sort();
    assert.deepEqual(await find("QUARTERLY"), [id(1)]);
    assert.deepEqual(await find("100%"), [id(5)]);
    assert.deepEqual(await find("%"), [id(5)], "a wildcard is text, not a pattern");
    assert.deepEqual(await find("_"), []);
    assert.deepEqual(await find("\\"), []);
    assert.deepEqual(await find("website"), [1, 4, 6].map(id), "the project name matches");
    await assert.rejects(find("x".repeat(201)), /at most 200/);
  });
});

test("scoped pages never repeat or skip a task, and state whether more exist", async () => {
  await withTasks(async () => {
    const all = await listAdminTaskDocketIds(adminAccess, scope, { ...page, dueFrom: "2026-01-01" });
    assert.equal(all.hasMore, false);
    assert.deepEqual(all.ids, [2, 7, 6, 1, 4, 5, 3, 8].map(id), "a due range reads in due order, newest-created first within a day");
    const paged: string[] = [];
    for (let offset = 0; ; offset += 3) {
      const next = await listAdminTaskDocketIds(adminAccess, scope, { ...page, dueFrom: "2026-01-01", offset, limit: 3 });
      paged.push(...next.ids);
      if (!next.hasMore) break;
    }
    assert.deepEqual(paged, all.ids);
    // An exactly full last page is still the last page.
    assert.equal((await listAdminTaskDocketIds(adminAccess, scope, { ...page, dueFrom: "2026-01-01", limit: 8 })).hasMore, false);
  });
});

test("scoped reads stay inside the organization and require an administrator", async () => {
  await withTasks(async () => {
    const foreign = { ownerId: otherAdminUser, personId: null };
    assert.deepEqual((await readAdminTaskCalendar(otherOrgAccess, { ...foreign, from: "2026-12-27", to: "2027-01-02", today: TODAY })).days,
      [{ date: "2026-12-30", open: 1, overdue: 1, completed: 0 }]);
    assert.deepEqual((await listAdminTaskDocketIds(otherOrgAccess, { ...foreign, personId: personA }, page)).ids, [], "a person from another organization selects nothing");
    assert.deepEqual((await listAdminTaskDocketIds(otherOrgAccess, { ...foreign, projectId: projectWebsite }, page)).ids, []);
    const employee = { ...adminAccess, role: "employee" } as typeof adminAccess;
    await assert.rejects(readAdminTaskCalendar(employee, { ...scope, from: "2026-12-27", to: "2027-01-02", today: TODAY }), /Administration access/);
    await assert.rejects(listAdminTaskDocketIds(employee, scope, page), /Administration access/);
    await assert.rejects(countAdminTaskRecord(employee, { ...scope, today: TODAY }), /Administration access/);
  });
});

test("malformed ranges and ids are refused before a read", async () => {
  await assert.rejects(calendar("2026-02-30", "2026-03-05"), /real calendar date/);
  await assert.rejects(calendar("2026-12-30", "2026-12-29"), /must not be after/);
  await assert.rejects(calendar("2026-01-01", "2026-12-31"), /at most 42 days/);
  await assert.rejects(readAdminTaskCalendar(adminAccess, { ...scope, from: null, to: "2026-12-31", today: TODAY }), /real calendar date/);
  await assert.rejects(calendar("2026-12-27", "2027-01-02", { personId: "ada" }), /personId must be a valid id/);
  await assert.rejects(calendar("2026-12-27", "2027-01-02", { projectId: "1 or 1=1" }), /projectId must be a valid id/);
  const parse = (query: string) => parseAdminTaskDocketParams(new URLSearchParams(query), TODAY);
  assert.equal(parse("completed=false&personId=x&date=2026-12-31"), null, "an established request keeps its established read");
  assert.equal(parse("q=%20%20"), null);
  assert.deepEqual(parse("overdue=true"), { overdueOn: TODAY, dueFrom: null, dueTo: null });
  assert.deepEqual(parse("dueFrom=2026-12-27&dueTo=2027-01-02"), { overdueOn: null, dueFrom: "2026-12-27", dueTo: "2027-01-02" });
  assert.throws(() => parse("dueFrom=2027-01-02&dueTo=2026-12-27"), /must not be after/);
  assert.throws(() => parse("dueFrom=tomorrow"), /real calendar date/);
});
