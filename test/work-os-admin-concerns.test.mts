import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { Pool } from "pg";
import {
  acknowledgeAdminConcerns,
  listAdminConcerns,
  loadAdminConcernSummary,
  normalizeAdminConcernFilters,
  resolveAdminConcern,
  runScheduledConcernDetection,
  setAdminConcernExclusion,
  INACTIVITY_MINUTES,
  LATE_CLOCK_IN_MINUTES,
  evaluateAttendanceConcern,
  evaluateEodMissingConcern,
  evaluateInactivityConcern,
  evaluateNoRecapConcern,
  evaluatePersonConcerns,
  selectPriorWorkday,
  type ConcernPendingRow,
  type ConcernReportRow,
  type ConcernSessionRow,
} from "../src/lib/work-os-admin-concerns";
import {
  concernNotificationSummary,
  concernLabel,
  concernDetail,
  concernResolutionLabel,
  concernTone,
  concernTitle,
  formatConcernDate,
  type ConcernEvidence,
} from "@wrazy/work-os-shared/admin-concerns";

const window = (date = "2026-12-09", startsAt = `${date}T09:00:00.000Z`, endsAt = `${date}T17:00:00.000Z`) => ({
  scheduleId: "schedule-1",
  timezone: "UTC",
  shiftDate: date,
  startsAt,
  endsAt,
  breaks: [],
});

const session = (overrides: Partial<ConcernSessionRow> = {}): ConcernSessionRow => ({
  id: "session-1",
  organization_id: "org-1",
  person_id: "person-1",
  shift_date: "2026-12-09",
  state: "active",
  timezone: "UTC",
  scheduled_starts_at: "2026-12-09T09:00:00.000Z",
  scheduled_ends_at: "2026-12-09T17:00:00.000Z",
  clocked_in_at: null,
  clocked_out_at: null,
  attendance_status: "working",
  attendance_observed_at: "2026-12-09T09:00:00.000Z",
  ...overrides,
});

const report = (overrides: Partial<ConcernReportRow> = {}): ConcernReportRow => ({
  id: "report-1",
  person_id: "person-1",
  report_date: "2026-12-08",
  status: "draft",
  submitted_at: null,
  ...overrides,
});

const pending = (overrides: Partial<ConcernPendingRow> = {}): ConcernPendingRow => ({
  id: "concern-1",
  organization_id: "org-1",
  person_id: "person-1",
  kind: "inactivity",
  concern_date: "2026-12-09",
  dedupe_key: "inactivity:session-1:2026-12-09T09:00:00.000Z",
  status: "pending",
  evidence: {},
  ...overrides,
});

test("attendance becomes late at 30 minutes, 2 hours, then a missed shift", () => {
  const at = (time: string) => new Date(`2026-12-09T${time}:00.000Z`);
  assert.equal(evaluateAttendanceConcern({ now: at("09:29"), window: window(), session: session() }), null);
  const late = evaluateAttendanceConcern({ now: at("09:30"), window: window(), session: session() });
  assert.equal(late?.kind, "late_clock_in");
  assert.equal(late?.evidence.lateMinutes, LATE_CLOCK_IN_MINUTES);
  const twoHours = evaluateAttendanceConcern({ now: at("11:00"), window: window(), session: session() });
  assert.equal(twoHours?.kind, "no_clock_in_2h");
  assert.equal(twoHours?.evidence.lateMinutes, 120);
  const missed = evaluateAttendanceConcern({ now: at("17:15"), window: window(), session: session() });
  assert.equal(missed?.kind, "no_clock_in");
  assert.equal(missed?.occurredAt, "2026-12-09T17:00:00.000Z");
});

test("a clock-in decides the stage and records the actual lateness", () => {
  const late = evaluateAttendanceConcern({
    now: new Date("2026-12-09T10:00:00.000Z"),
    window: window(),
    session: session({ clocked_in_at: "2026-12-09T09:42:00.000Z" }),
  });
  assert.equal(late?.kind, "late_clock_in");
  assert.equal(late?.evidence.lateMinutes, 42);
  assert.equal(late?.occurredAt, "2026-12-09T09:42:00.000Z");

  const veryLate = evaluateAttendanceConcern({
    now: new Date("2026-12-09T12:00:00.000Z"),
    window: window(),
    session: session({ clocked_in_at: "2026-12-09T11:30:00.000Z" }),
  });
  assert.equal(veryLate?.kind, "no_clock_in_2h");
  assert.equal(veryLate?.evidence.lateMinutes, 150);

  assert.equal(evaluateAttendanceConcern({
    now: new Date("2026-12-09T10:00:00.000Z"),
    window: window(),
    session: session({ clocked_in_at: "2026-12-09T09:15:00.000Z" }),
  }), null);
});

test("a short shift never reaches the 2-hour stage before the missed-shift stage", () => {
  const short = window("2026-12-09", "2026-12-09T09:00:00.000Z", "2026-12-09T09:45:00.000Z");
  const shortSession = session({ scheduled_starts_at: short.startsAt, scheduled_ends_at: short.endsAt });
  assert.equal(evaluateAttendanceConcern({ now: new Date("2026-12-09T09:50:00.000Z"), window: short, session: shortSession })?.kind, "late_clock_in");
  assert.equal(evaluateAttendanceConcern({ now: new Date("2026-12-09T10:00:00.000Z"), window: short, session: shortSession })?.kind, "no_clock_in");
});

test("inactivity uses the durable no-activity marker and survives a failed poll", () => {
  const marker = (eventType: string, observedAt: string) => ({ session_id: "session-1", event_type: eventType, observed_at: observedAt });
  const at = new Date("2026-12-09T09:15:00.000Z");
  // The marker opens at 09:05 after the last 09:00 sample. The admin concern
  // waits until 09:15, and a failed poll writing "unknown" does not clear it.
  assert.equal(evaluateInactivityConcern({
    now: at,
    session: session({ attendance_status: "unknown" }),
    marker: marker("no_activity", "2026-12-09T09:05:00.000Z"),
  })?.kind, "inactivity");
  assert.equal(evaluateInactivityConcern({
    now: new Date("2026-12-09T09:14:59.000Z"),
    session: session(),
    marker: marker("no_activity", "2026-12-09T09:05:00.000Z"),
  }), null);
  assert.equal(evaluateInactivityConcern({
    now: at,
    session: session(),
    marker: marker("activity_resumed", "2026-12-09T09:10:00.000Z"),
  }), null);
  assert.equal(evaluateInactivityConcern({ now: at, session: session(), marker: null }), null);
  assert.equal(INACTIVITY_MINUTES, 15);
});

test("no-recap requires ready recaps, zero employee reviews, and the end-of-day grace", () => {
  const now = new Date("2026-12-09T19:00:00.000Z");
  const clocked = session({ clocked_in_at: "2026-12-09T09:00:00.000Z", clocked_out_at: "2026-12-09T17:00:00.000Z" });
  assert.equal(evaluateNoRecapConcern({ now, window: window(), session: clocked, counts: { ready: 3, reviewed: 0 } })?.kind, "no_recap");
  assert.equal(evaluateNoRecapConcern({ now, window: window(), session: clocked, counts: { ready: 3, reviewed: 1 } }), null);
  assert.equal(evaluateNoRecapConcern({ now, window: window(), session: clocked, counts: { ready: 0, reviewed: 0 } }), null);
  assert.equal(evaluateNoRecapConcern({ now: new Date("2026-12-09T18:00:00.000Z"), window: window(), session: clocked, counts: { ready: 3, reviewed: 0 } }), null);
});

test("EOD missing waits for the next shift start and clears on a submitted report", () => {
  const prior = { date: "2026-12-08", window: window("2026-12-08"), session: session({ shift_date: "2026-12-08", clocked_in_at: "2026-12-08T09:00:00.000Z" }), plan: false };
  const before = evaluateEodMissingConcern({ now: new Date("2026-12-09T08:59:00.000Z"), todayWindow: window(), prior, report: report() });
  assert.equal(before, null);
  const due = evaluateEodMissingConcern({ now: new Date("2026-12-09T09:00:00.000Z"), todayWindow: window(), prior, report: report() });
  assert.equal(due?.kind, "eod_missing");
  assert.equal(due?.concernDate, "2026-12-08");
  assert.equal(evaluateEodMissingConcern({ now: new Date("2026-12-09T09:05:00.000Z"), todayWindow: window(), prior, report: report({ status: "pending_review", submitted_at: "2026-12-09T08:00:00.000Z" }) }), null);
  assert.equal(evaluateEodMissingConcern({ now: new Date("2026-12-09T09:05:00.000Z"), todayWindow: window(), prior, report: report({ status: "approved", submitted_at: "2026-12-09T08:00:00.000Z" }) }), null);
  // A rejected report was sent, but the employee still owes a resubmission.
  assert.equal(evaluateEodMissingConcern({ now: new Date("2026-12-09T09:05:00.000Z"), todayWindow: window(), prior, report: report({ status: "rejected", submitted_at: "2026-12-09T08:00:00.000Z" }) })?.kind, "eod_missing");
});

test("prior workday skips days without recorded work and leave days", () => {
  const rules = [{
    id: "schedule-1", timezone: "UTC", shift_start: "09:00", shift_end: "17:00",
    break_windows: [], days_of_week: [1, 2, 3, 4, 5], effective_from: "2026-01-01", effective_to: null, active: true,
  }];
  const prior = selectPriorWorkday({
    today: "2026-12-09",
    rules,
    exceptions: [],
    workedDates: new Set(["2026-12-04"]),
  });
  assert.equal(prior?.date, "2026-12-04");
  const leave = selectPriorWorkday({
    today: "2026-12-09",
    rules,
    exceptions: [{ exception_date: "2026-12-04", kind: "leave" }],
    workedDates: new Set(["2026-12-04", "2026-12-03"]),
  });
  assert.equal(leave?.date, "2026-12-03");
});

test("inferred exits use the original shift, survive delayed sweeps and continue an existing gap", () => {
  const at = (time: string) => `2026-12-09T${time}:00.000Z`;
  const row = session({ state: "clocked_out", clocked_in_at: at("09:05"), clocked_out_at: at("09:55"), inferred_exit: true });
  const marker = { session_id: row.id, observed_at: at("09:45"), event_type: "no_activity" };
  const key = `inactivity:${row.id}:${marker.observed_at}`;
  const check = (overrides: Partial<Parameters<typeof evaluatePersonConcerns>[0]>) => evaluatePersonConcerns({
    now: new Date(at("10:45")), today: "2026-12-09", todayWindow: window(), yesterdayWindow: null,
    person: { id: "person-1", organization_id: "org-1", display_name: "Test", email: null },
    rules: [], exceptions: [], sessions: [row], reports: [], recapCounts: new Map(), planDates: new Set(),
    latestMarkers: new Map(), pending: [], ...overrides,
  });
  const gaps = (args: Parameters<typeof check>[0]) => check(args).candidates.filter(c => c.kind === "inactivity");
  assert.equal(gaps({todayWindow: window("2026-12-09", at("10:00"), at("16:00")), now: new Date(at("16:30"))})[0]?.evidence.quietMinutes, 395);
  assert.equal(gaps({sessions: [{...row, returned_at: at("10:25")} ]})[0]?.evidence.quietMinutes, 30);
  const continued = check({latestMarkers: new Map([[row.id,marker]]), pending: [pending({dedupe_key:key})]});
  assert.deepEqual(continued.clearIds, []);
  assert.deepEqual(continued.candidates.filter(c => c.kind === "inactivity").map(c => [c.dedupeKey,c.evidence.quietMinutes]), [[key,65]]);
  const withBreak = {...window(), breaks: [{startsAt: at("10:00"), endsAt: at("10:30")}]};
  assert.equal(gaps({todayWindow: withBreak, now: new Date(at("10:44"))}).length, 0);
  assert.equal(gaps({todayWindow: withBreak})[0]?.evidence.quietMinutes, 15);
});

test("a pending condition clears when its evidence changes, without resolving the row", () => {
  const evaluation = evaluatePersonConcerns({
    now: new Date("2026-12-09T19:00:00.000Z"),
    person: { id: "person-1", organization_id: "org-1", display_name: "Aden Badon", email: null },
    today: "2026-12-09",
    rules: [],
    exceptions: [],
    todayWindow: window(),
    yesterdayWindow: null,
    sessions: [session({ clocked_in_at: "2026-12-09T09:00:00.000Z", clocked_out_at: "2026-12-09T17:00:00.000Z" })],
    reports: [report({ report_date: "2026-12-08", status: "pending_review", submitted_at: "2026-12-09T10:00:00.000Z" })],
    recapCounts: new Map([["2026-12-09", { ready: 3, reviewed: 1 }]]),
    planDates: new Set(),
    latestMarkers: new Map(),
    pending: [
      pending({ id: "inactivity-1" }),
      pending({ id: "recap-1", kind: "no_recap", dedupe_key: "no_recap:2026-12-09" }),
      pending({ id: "eod-1", kind: "eod_missing", concern_date: "2026-12-08", dedupe_key: "eod_missing:2026-12-08" }),
    ],
  });
  assert.deepEqual(evaluation.clearIds.sort(), ["eod-1", "inactivity-1", "recap-1"]);
  assert.equal(evaluation.candidates.some((candidate) => candidate.kind === "no_recap"), false);
});

test("notification copy aggregates multiple concerns and keeps a single concern specific", () => {
  assert.equal(concernTone(0), "clear");
  assert.equal(concernTone(1), "watch");
  assert.equal(concernTone(9), "watch");
  assert.equal(concernTone(10), "alert");
  assert.equal(concernTone(11), "alert");
  const single = concernNotificationSummary({
    pending: 1,
    pendingPeople: 1,
    pendingByKind: { inactivity: 1 },
    latest: { title: "Aden has been inactive for 22 minutes", detail: "Last Worktivity sample at 9:15 AM." },
  });
  assert.deepEqual(single, { title: "Aden has been inactive for 22 minutes", body: "Last Worktivity sample at 9:15 AM." });
  const multiple = concernNotificationSummary({
    pending: 4,
    pendingPeople: 2,
    pendingByKind: { late_clock_in: 1, no_clock_in: 2, eod_missing: 1 },
    latest: null,
  });
  assert.equal(multiple?.title, "4 unresolved employee concerns");
  assert.match(multiple?.body ?? "", /2 teammates/);
  assert.match(multiple?.body ?? "", /1 late clock-in/);
  assert.match(multiple?.body ?? "", /2 missed shifts/);
});

test("long inactivity and late arrivals show hours and minutes throughout concern copy", () => {
  const gap = { quietMinutes: 157 };
  assert.equal(concernLabel("inactivity", gap), "2h37m without activity");
  assert.equal(concernLabel("inactivity", { quietMinutes: 60 }), "1h without activity");
  assert.equal(concernLabel("inactivity", { quietMinutes: 65 }), "1h5m without activity");
  assert.match(concernDetail("inactivity", gap, "2026-12-09"), /2h37m without activity/);
  assert.equal(concernTitle("Aden", "inactivity", gap, "2026-12-09"), "Aden has been inactive for 2h37m");
  assert.match(concernDetail("no_clock_in_2h", {
    session: { id: "s", state: "active", clockedInAt: "2026-12-09T19:39:00Z", clockedOutAt: null },
    lateMinutes: 279,
  }, "2026-12-09"), /4h39m late/);
});

test("concern copy names the employee and the date without stale relative wording", () => {
  const evidence: ConcernEvidence = {
    session: { id: "session-1", state: "active", clockedInAt: "2026-12-09T09:42:00.000Z", clockedOutAt: null },
    lateMinutes: 42,
  };
  assert.equal(concernTitle("Aden Badon", "late_clock_in", evidence, "2026-12-09"), "Aden clocked in 42 minutes late");
  assert.equal(formatConcernDate("2026-12-09"), "Dec 9");
  const missed = concernTitle("Aden Badon", "no_clock_in", {}, "2026-12-09");
  assert.equal(missed, "Aden didn't clock in on Dec 9");
  const eod = concernTitle("Aden Badon", "eod_missing", {}, "2026-12-08");
  assert.equal(eod, "Aden didn't submit EOD for Dec 8");
  assert.equal(concernResolutionLabel("excluded"), "Excluded from concern detection");
});

test("the scheduler persists one attendance ladder and the summary/resolve/acknowledge reads agree", async (t) => {
  const db = new PGlite();
  t.after(async () => { await db.close(); });
  await db.exec(`
    create schema if not exists auth;
    create table auth.users (id uuid primary key);
    create table work_organizations (id uuid primary key, name text, slug text, feature_flags jsonb default '{}'::jsonb);
    create table work_people (
      id uuid primary key, organization_id uuid, display_name text, email text,
      active boolean default true, excluded_from_concerns boolean not null default false,
      concerns_excluded_at timestamptz, concerns_excluded_by_name text,
      updated_at timestamptz default now()
    );
    create table work_schedules (
      id uuid primary key, organization_id uuid, person_id uuid, timezone text,
      shift_start time, shift_end time, break_windows jsonb default '[]'::jsonb,
      days_of_week int[] not null default '{1,2,3,4,5}',
      effective_from date not null default current_date, effective_to date,
      active boolean not null default true, arrangement text not null default 'scheduled'
    );
    create table work_schedule_exceptions (
      id uuid primary key default gen_random_uuid(), organization_id uuid, person_id uuid,
      exception_date date, kind text, shift_start time, shift_end time, break_windows jsonb default '[]'::jsonb
    );
    create table work_sessions (
      id uuid primary key default gen_random_uuid(), organization_id uuid, person_id uuid,
      shift_date date, state text, timezone text, scheduled_starts_at timestamptz, scheduled_ends_at timestamptz,
      clocked_in_at timestamptz, clocked_out_at timestamptz, attendance_status text, attendance_observed_at timestamptz
    );
    create table work_reports (
      id uuid primary key default gen_random_uuid(), organization_id uuid, person_id uuid,
      report_date date, kind text not null default 'eod', status text, submitted_at timestamptz
    );
    create table work_session_events (
      organization_id uuid, person_id uuid, session_id uuid, event_type text, observed_at timestamptz,
      source text, from_state text, metadata jsonb
    );
    create table work_activity_intervals (
      id uuid primary key default gen_random_uuid(), organization_id uuid, person_id uuid,
      local_date date, generation_status text, review_status text, review_source text
    );
    create table work_daily_plans (organization_id uuid, person_id uuid, shift_date date);
    create table work_audit_log (
      id uuid primary key default gen_random_uuid(), organization_id uuid, actor_user_id uuid,
      action text, target_type text, target_id text, metadata jsonb default '{}'::jsonb,
      created_at timestamptz default now()
    );
    insert into auth.users values ('00000000-0000-4000-8000-0000000000a1');
    insert into work_organizations (id,name,slug,feature_flags) values
      ('00000000-0000-4000-8000-000000000001','Fixture','fixture','{"employee_companion":true}'),
      ('00000000-0000-4000-8000-000000000002','Other','other','{"employee_companion":true}');
    insert into work_people (id,organization_id,display_name,email,active) values
      ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','Aden Badon','aden@example.com',true),
      ('00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000002','Other Person','other@example.com',true);
    insert into work_schedules (id,organization_id,person_id,timezone,shift_start,shift_end,break_windows,days_of_week,effective_from,effective_to,active,arrangement)
      values ('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','UTC','09:00','17:00','[]','{1,2,3,4,5}','2026-01-01',null,true,'scheduled');
    insert into work_sessions (organization_id,person_id,shift_date,state,timezone,scheduled_starts_at,scheduled_ends_at,clocked_in_at,clocked_out_at)
      values ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','2026-12-08','clocked_out','UTC','2026-12-08T09:00:00.000Z','2026-12-08T17:00:00.000Z','2026-12-08T09:00:00.000Z','2026-12-08T17:00:00.000Z');
    insert into work_reports (organization_id,person_id,report_date,status,submitted_at)
      values ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','2026-12-08','pending_review','2026-12-08T18:00:00.000Z');
  `);
  await db.exec(await readFile(new URL("../supabase/migrations/0091_work_admin_concerns.sql", import.meta.url), "utf8"));
  await db.exec(await readFile(new URL("../supabase/migrations/0092_work_concern_exclusions.sql", import.meta.url), "utf8"));
  const originalPool = globalThis.__workOsPgPool;
  const originalSecret = process.env.CRON_SECRET;
  process.env.CRON_SECRET = "test-concern-secret";
  const runQuery = async (sql: string, values?: unknown[]) => {
    const result = await db.query(sql, values as unknown[]);
    const affected = (result as unknown as { affectedRows?: number }).affectedRows;
    return {
      ...result,
      rowCount: (result as unknown as { rowCount?: number }).rowCount ?? affected ?? result.rows.length,
    };
  };
  globalThis.__workOsPgPool = {
    query: runQuery,
    connect: async () => ({ query: runQuery, release: () => undefined }),
  } as unknown as Pool;
  t.after(async () => {
    globalThis.__workOsPgPool = originalPool;
    if (originalSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalSecret;
  });

  const access = {
    organizationId: "00000000-0000-4000-8000-000000000001",
    ctx: {
      user: { id: "00000000-0000-4000-8000-0000000000a1" },
      profile: { displayName: "Amara Okafor", email: "amara@example.com" },
    },
  } as unknown as import("../src/lib/work-os-api").WorkOsAccess;

  const run = (iso: string) => runScheduledConcernDetection(10, new Date(iso));
  const first = await run("2026-12-09T09:30:00.000Z");
  assert.equal(first.created, 1);
  const second = await run("2026-12-09T09:30:00.000Z");
  assert.equal(second.created, 0);
  assert.equal(second.updated, 1);
  const lateRows = await db.query<{ kind: string; status: string }>(`select kind,status from work_admin_concerns order by occurred_at`);
  assert.deepEqual(lateRows.rows, [{ kind: "late_clock_in", status: "pending" }]);

  const twoHours = await run("2026-12-09T11:00:00.000Z");
  assert.equal(twoHours.created, 1);
  assert.ok(twoHours.superseded >= 1);
  const ladder = await db.query<{ kind: string; status: string; resolution: string | null }>(
    `select kind,status,resolution from work_admin_concerns order by occurred_at`,
  );
  assert.deepEqual(ladder.rows.map((row) => [row.kind, row.status, row.resolution]), [
    ["late_clock_in", "resolved", "superseded"],
    ["no_clock_in_2h", "pending", null],
  ]);

  const missedRun = await run("2026-12-09T17:15:00.000Z");
  assert.equal(missedRun.created, 1);
  const pendingRows = await db.query<{ id: string; kind: string; status: string }>(
    `select id,kind,status from work_admin_concerns where status='pending'`,
  );
  assert.equal(pendingRows.rows.length, 1);
  assert.equal(pendingRows.rows[0]?.kind, "no_clock_in");

  const summaryBefore = await loadAdminConcernSummary(access);
  assert.equal(summaryBefore.counts.pending, 1);
  assert.equal(summaryBefore.counts.pendingPeople, 1);
  assert.equal(summaryBefore.unread, 1);
  assert.equal(summaryBefore.notification?.title, "Aden didn't clock in on Dec 9");
  await acknowledgeAdminConcerns(access, summaryBefore.latestPendingAt);
  const summaryAfter = await loadAdminConcernSummary(access);
  assert.equal(summaryAfter.unread, 0);
  assert.equal(summaryAfter.counts.pending, 1);

  // A concern arriving after the displayed batch stays unread, and an older
  // acknowledgement cannot move the marker backward.
  const markerConcern = await db.query<{ id: string }>(`
    insert into work_admin_concerns
      (organization_id, person_id, kind, concern_date, dedupe_key, occurred_at, detected_at, evidence)
    values
      ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003',
       'no_recap','2026-12-09','marker-test:2026-12-09','2026-12-09T19:00:00.000Z',
       now() + interval '1 second','{}')
    returning id
  `);
  const marked = await loadAdminConcernSummary(access);
  assert.equal(marked.unread, 2, "the aggregate row becomes unread with the whole pending batch");
  await acknowledgeAdminConcerns(access, summaryAfter.acknowledgedAt);
  assert.equal((await loadAdminConcernSummary(access)).unread, 2, "the old marker cannot acknowledge a newer concern");
  await acknowledgeAdminConcerns(access, marked.latestPendingAt);
  assert.equal((await loadAdminConcernSummary(access)).unread, 0);
  await db.query(`delete from work_admin_concerns where id = $1`, [markerConcern.rows[0]!.id]);

  const resolved = await resolveAdminConcern(access, pendingRows.rows[0]!.id, "Checked with Aden");
  assert.equal(resolved.status, "resolved");
  assert.equal(resolved.resolution, "admin_resolved");
  assert.equal(resolved.resolvedByName, "Amara Okafor");
  assert.equal(resolved.resolutionNote, "Checked with Aden");
  const auditRows = await db.query<{ action: string }>(`select action from work_audit_log`);
  assert.deepEqual(auditRows.rows, [{ action: "admin_concern.resolved" }]);
  const afterResolve = await loadAdminConcernSummary(access);
  assert.equal(afterResolve.counts.pending, 0);
  assert.equal(afterResolve.notification, null);

  const resolvedList = await listAdminConcerns(access, normalizeAdminConcernFilters({
    status: "resolved", from: "2026-12-01", to: "2026-12-31",
  }));
  assert.equal(resolvedList.concerns.length, 3);
  assert.equal(resolvedList.counts.pending, 0);
  assert.equal(resolvedList.concerns.filter((row) => row.resolution === "superseded").length, 2);

  await db.exec(`
    insert into work_admin_concerns (organization_id, person_id, kind, concern_date, dedupe_key, occurred_at, evidence)
    values ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000005','inactivity','2026-12-09','inactivity:other','2026-12-09T09:00Z','{}');
  `);
  const tenantList = await listAdminConcerns(access, normalizeAdminConcernFilters({ status: "pending" }));
  assert.equal(tenantList.concerns.some((row) => row.personName === "Other Person"), false);

  // A submitted report of another kind is not an EOD. Making the seeded EOD a
  // weekly report must expose the missing EOD, not suppress it.
  await db.query(`update work_reports set kind = 'weekly' where organization_id = $1 and report_date = $2`, [
    "00000000-0000-4000-8000-000000000001", "2026-12-08",
  ]);
  await db.query(`delete from work_admin_concerns where organization_id = $1 and kind = 'eod_missing'`, [
    "00000000-0000-4000-8000-000000000001",
  ]);
  await run("2026-12-10T09:05:00.000Z");
  const eodRows = await db.query<{ kind: string; concern_date: string }>(`
    select kind, concern_date::text as concern_date
    from work_admin_concerns
    where organization_id = $1 and kind = 'eod_missing'
  `, ["00000000-0000-4000-8000-000000000001"]);
  assert.equal(eodRows.rows.length, 1);
  assert.equal(eodRows.rows[0]?.concern_date, "2026-12-08");

  const adenId = "00000000-0000-4000-8000-000000000003";
  await db.exec(`
    insert into work_admin_concerns (organization_id, person_id, kind, concern_date, dedupe_key, occurred_at, evidence)
    values ('00000000-0000-4000-8000-000000000001','${adenId}','no_recap','2026-12-10','exclusion-test','2026-12-10T09:30Z','{}');
  `);
  const excluded = await setAdminConcernExclusion(access, adenId, true);
  assert.equal(excluded.person.excluded_from_concerns, true);
  assert.equal(excluded.person.concerns_excluded_by_name, "Amara Okafor");
  assert.equal(excluded.resolvedPending, 2);
  const excludedConcern = await db.query<{ status: string; resolution: string | null }>(`
    select status, resolution from work_admin_concerns
    where organization_id = $1 and person_id = $2 and dedupe_key = 'exclusion-test'
  `, ["00000000-0000-4000-8000-000000000001", adenId]);
  assert.deepEqual(excludedConcern.rows, [{ status: "resolved", resolution: "excluded" }]);
  const afterExclusionSummary = await loadAdminConcernSummary(access);
  assert.equal(afterExclusionSummary.counts.pending, 0);
  assert.equal(afterExclusionSummary.notification, null);

  // The sweep skips the excluded person entirely.
  const excludedRun = await run("2026-12-10T10:30:00.000Z");
  assert.equal(excludedRun.attempted, 1, "only the other organization's included person remains in the sweep");
  const noNewConcerns = await db.query<{ total: number }>(`
    select count(*)::int as total from work_admin_concerns
    where organization_id = $1 and person_id = $2 and status = 'pending'
  `, ["00000000-0000-4000-8000-000000000001", adenId]);
  assert.equal(noNewConcerns.rows[0]?.total, 0);

  // Re-including clears the flag and detection starts again without reopening
  // the excluded concern.
  const included = await setAdminConcernExclusion(access, adenId, false);
  assert.equal(included.person.excluded_from_concerns, false);
  assert.equal(included.person.concerns_excluded_at, null);
  assert.equal(included.resolvedPending, 0);
  const resumedRun = await run("2026-12-10T10:30:00.000Z");
  assert.equal(resumedRun.attempted, 2);
  assert.ok(resumedRun.created >= 1);
  const reopened = await db.query<{ status: string }>(`
    select status from work_admin_concerns
    where organization_id = $1 and person_id = $2 and dedupe_key = 'exclusion-test'
  `, ["00000000-0000-4000-8000-000000000001", adenId]);
  assert.deepEqual(reopened.rows, [{ status: "resolved" }]);
  const exclusionAudit = await db.query<{ action: string; metadata: { excluded: boolean; resolvedPending: number } }>(`
    select action, metadata from work_audit_log
    where action = 'admin_concern.exclusion_changed'
    order by created_at, action
  `);
  assert.equal(exclusionAudit.rows.length, 2);
  assert.equal(exclusionAudit.rows[0]?.metadata.excluded, true);
  assert.equal(exclusionAudit.rows[0]?.metadata.resolvedPending, 2);
  assert.equal(exclusionAudit.rows[1]?.metadata.excluded, false);

  // A provider reset ends the first session. The next session can adopt the
  // original punch, so only its clock-in event has the real return time.
  await db.exec(`
    insert into work_sessions (organization_id,person_id,shift_date,state,timezone,scheduled_starts_at,scheduled_ends_at,clocked_in_at,clocked_out_at)
    select organization_id,person_id,'2026-12-10','clocked_out','UTC','2026-12-10T09:00Z','2026-12-10T17:00Z','2026-12-10T09:05Z','2026-12-10T09:55Z' from work_schedules;
    insert into work_session_events
    select organization_id,person_id,id,'clock_out',clocked_out_at,'worktivity','active','{"providerBoundaryInferred":false}'::jsonb
    from work_sessions where shift_date='2026-12-10';
  `);
  const gaps = async () => (await db.query(`select occurred_at,condition_cleared_at,status,evidence->>'quietMinutes' minutes
    from work_admin_concerns where kind='inactivity' and concern_date='2026-12-10'`)).rows;
  await run("2026-12-10T10:11Z");
  assert.deepEqual(await gaps(), []);
  await db.exec(`update work_session_events set metadata='{"providerBoundaryInferred":true,"providerStatus":"yet_to_start"}' where event_type='clock_out'`);
  await run("2026-12-10T10:09:59Z");
  assert.deepEqual(await gaps(), []);
  await run("2026-12-10T10:10Z");
  await run("2026-12-10T10:15Z");
  assert.deepEqual(await gaps(), [{ occurred_at: new Date("2026-12-10T10:10Z"), condition_cleared_at: null, status: "pending", minutes: "20" }]);
  await db.exec(`
    with returned as (
      insert into work_sessions (organization_id,person_id,shift_date,state,timezone,scheduled_starts_at,scheduled_ends_at,clocked_in_at)
      select organization_id,person_id,shift_date,'active',timezone,scheduled_starts_at,scheduled_ends_at,clocked_in_at
      from work_sessions where shift_date='2026-12-10' returning *
    )
    insert into work_session_events select organization_id,person_id,id,'clock_in','2026-12-10T12:32Z','worktivity','scheduled','{}'::jsonb from returned;
  `);
  await run("2026-12-10T12:35Z");
  await run("2026-12-10T13:00Z");
  assert.deepEqual(await gaps(), [{ occurred_at: new Date("2026-12-10T10:10Z"), condition_cleared_at: new Date("2026-12-10T12:32Z"), status: "pending", minutes: "157" }]);
});
