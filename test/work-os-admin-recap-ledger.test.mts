import test from "node:test";
import assert from "node:assert/strict";
import {
  adminRecapCoverageLabel,
  adminRecapDayLabel,
  adminRecapEvidenceCounts,
  adminRecapMatches,
  adminRecapStatusKey,
  adminRecapStatusLabel,
  groupAdminRecaps,
  sortAdminRecaps,
  type AdminRecapRow,
} from "../packages/work-os-shared/src/admin-recap-ledger";

function recap(overrides: Partial<AdminRecapRow> = {}): AdminRecapRow {
  return {
    id: "recap-1",
    personId: "person-1",
    personName: "Ada Okafor",
    label: "1:30–2:30 PM",
    windowStart: "2026-12-17T13:30:00.000Z",
    windowEnd: "2026-12-17T14:30:00.000Z",
    localDate: "2026-12-17",
    timezone: "Europe/London",
    generationStatus: "ready",
    reviewStatus: "confirmed",
    reviewSource: "employee",
    payrollDate: null,
    headline: "Reviewed the reconciliation queue",
    detail: "Frames show the reconciliation sheet.",
    activities: ["Highlighted three rows"],
    workflow: [],
    uncertainties: [],
    employeeFeedback: null,
    recordedActivity: [],
    evidence: [],
    evidenceCount: 0,
    evidenceExpired: false,
    coverage: null,
    generatedAt: "2026-12-17T14:31:00.000Z",
    reviewedAt: "2026-12-17T14:41:00.000Z",
    failureReason: null,
    ...overrides,
  };
}

test("admin recap labels stay short and distinguish auto-approval from employee review", () => {
  assert.equal(adminRecapStatusLabel(recap()), "Confirmed");
  assert.equal(adminRecapStatusLabel(recap({ reviewStatus: "amended", reviewSource: "employee" })), "Corrected");
  assert.equal(adminRecapStatusLabel(recap({ reviewStatus: "confirmed", reviewSource: "payroll_auto" })), "Auto-approved");
  assert.equal(adminRecapStatusLabel(recap({ reviewStatus: "confirmed", reviewSource: "admin" })), "Approved by admin");
  assert.equal(adminRecapStatusLabel(recap({ reviewStatus: "amended", reviewSource: "admin" })), "Corrected by admin");
  assert.equal(adminRecapStatusLabel(recap({ reviewStatus: "inferred", reviewSource: null })), "Awaiting review");
});

test("admin recap status keys power the ledger filters", () => {
  assert.equal(adminRecapStatusKey(recap({ reviewStatus: "inferred", reviewSource: null })), "awaiting");
  assert.equal(adminRecapStatusKey(recap({ reviewStatus: "confirmed", reviewSource: "employee" })), "confirmed");
  assert.equal(adminRecapStatusKey(recap({ reviewStatus: "amended", reviewSource: "employee" })), "amended");
  assert.equal(adminRecapStatusKey(recap({ reviewStatus: "confirmed", reviewSource: "payroll_auto" })), "auto");
});

test("admin recap filters combine person, status and search without leaking unmatched rows", () => {
  const rows = [
    recap({ id: "a", personId: "p1", personName: "Ada Okafor" }),
    recap({ id: "b", personId: "p2", personName: "Luis Moreno", headline: "Worked through invoices", detail: "Northwind export" }),
    recap({ id: "c", personId: "p1", personName: "Ada Okafor", reviewStatus: "inferred", reviewSource: null, headline: "Refined onboarding empty states" }),
  ];
  assert.deepEqual(rows.filter((row) => adminRecapMatches(row, { personId: "p1" })).map((row) => row.id), ["a", "c"]);
  assert.deepEqual(rows.filter((row) => adminRecapMatches(row, { status: "awaiting" })).map((row) => row.id), ["c"]);
  assert.deepEqual(rows.filter((row) => adminRecapMatches(row, { search: "northwind" })).map((row) => row.id), ["b"]);
  assert.deepEqual(rows.filter((row) => adminRecapMatches(row, { personId: "p2", status: "awaiting" })).map((row) => row.id), []);
});

test("admin recap evidence counts separate frames from recorded provider activity", () => {
  const row = recap({
    evidenceCount: 1,
    evidence: [
      { capturedAt: "2026-12-17T13:34:00.000Z", usedInModel: true },
      { capturedAt: "2026-12-17T13:40:00.000Z", usedInModel: false },
    ],
    recordedActivity: [
      { description: "Opened pull request #482", relation: "performed", url: null, source: "github" },
      { description: "Logged a call", relation: "performed", url: null, source: "ghl" },
      { description: "Checks passed", relation: "triggered", url: null },
    ],
  });
  assert.deepEqual(adminRecapEvidenceCounts(row), { screenshots: 1, github: 2, ghl: 1, total: 4 });
  assert.deepEqual(adminRecapEvidenceCounts(recap({ evidenceCount: 3 })), { screenshots: 3, github: 0, ghl: 0, total: 3 });
});

test("admin recap coverage is stated only when frames were recorded", () => {
  assert.equal(adminRecapCoverageLabel({ framesRecorded: 7, framesAnalyzed: 4 }), "4 of 7 frames analyzed");
  assert.equal(adminRecapCoverageLabel({ framesRecorded: 4, framesAnalyzed: 4 }), "4 frames analyzed");
  assert.equal(adminRecapCoverageLabel({ framesRecorded: null, framesAnalyzed: 3 }), "3 frames analyzed");
  assert.equal(adminRecapCoverageLabel(null), null);
});

test("admin recaps group newest day first and newest window first inside a day", () => {
  const early = recap({ id: "early", localDate: "2026-12-17", windowStart: "2026-12-17T09:00:00.000Z", windowEnd: "2026-12-17T10:00:00.000Z" });
  const late = recap({ id: "late", localDate: "2026-12-17", windowStart: "2026-12-17T13:30:00.000Z", windowEnd: "2026-12-17T14:30:00.000Z" });
  const prior = recap({ id: "prior", localDate: "2026-12-16", windowStart: "2026-12-16T16:00:00.000Z", windowEnd: "2026-12-16T17:00:00.000Z" });
  const groups = groupAdminRecaps(sortAdminRecaps([early, prior, late]));
  assert.deepEqual(groups.map((group) => group.date), ["2026-12-17", "2026-12-16"]);
  assert.deepEqual(groups[0]!.items.map((row) => row.id), ["late", "early"]);
  assert.deepEqual(groups[1]!.items.map((row) => row.id), ["prior"]);
});

test("one recorded day stays one group when people finish it in different timezones", () => {
  // 02:30Z on the 18th is still the 17th in New York; 01:00Z is already the 18th in London.
  const newYork = recap({ id: "ny", localDate: "2026-12-17", timezone: "America/New_York", windowStart: "2026-12-18T01:30:00.000Z", windowEnd: "2026-12-18T02:30:00.000Z" });
  const london = recap({ id: "ldn", localDate: "2026-12-18", windowStart: "2026-12-18T00:00:00.000Z", windowEnd: "2026-12-18T01:00:00.000Z" });
  const earlier = recap({ id: "early", localDate: "2026-12-17", windowStart: "2026-12-17T13:30:00.000Z", windowEnd: "2026-12-17T14:30:00.000Z" });
  const groups = groupAdminRecaps([newYork, london, earlier]);
  assert.deepEqual(groups.map((group) => group.date), ["2026-12-18", "2026-12-17"]);
  assert.deepEqual(groups[1]!.items.map((row) => row.id), ["ny", "early"]);
});

test("admin recap day labels use calendar dates without timezone drift", () => {
  assert.equal(adminRecapDayLabel("2026-12-17", "2026-12-17"), "Today · Thursday, December 17");
  assert.equal(adminRecapDayLabel("2026-12-16", "2026-12-17"), "Yesterday · Wednesday, December 16");
  assert.equal(adminRecapDayLabel("2026-12-15", "2026-12-17"), "Tuesday, December 15");
  assert.equal(adminRecapDayLabel("2026-12-10", "2026-12-17"), "Thursday, December 10");
});
