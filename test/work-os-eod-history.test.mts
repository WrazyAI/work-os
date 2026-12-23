import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { summarizeEmployeeEodHistoryRow } from "../src/lib/work-os-eod";

const root = new URL("../", import.meta.url);
const source = (path: string) => readFile(new URL(path, root), "utf8");

test("employee EOD history summarizes structured reports and manager feedback", () => {
  const summary = summarizeEmployeeEodHistoryRow({
    id: "report-1",
    report_date: "2026-09-14T00:00:00.000Z",
    status: "rejected",
    title: "EOD Report: Preview Employee — September 14, 2026",
    submitted_at: "2026-09-14T17:00:00.000Z",
    reviewed_at: "2026-09-15T09:10:00.000Z",
    manager_notes: "Add the staging plan before resubmitting.",
    structured_report: {
      version: 1,
      summary: "A finished day with one open thread.",
      summarySource: "otto",
      completed: ["Reconciled the ledger", "Shipped the handoff"],
      inProgress: ["Staging review"],
      next: ["Publish the checklist"],
      suggestions: { completed: [], inProgress: [], next: [] },
      evidence: [],
      loomUrl: "https://www.loom.com/share/6f2a9c4b8e1d4f5a6b7c8d9e0f1a2b3c",
    },
    markdown: "## Summary\nOld markdown summary.",
  });
  assert.equal(summary.id, "report-1");
  assert.equal(summary.date, "2026-09-14");
  assert.equal(summary.status, "rejected");
  assert.equal(summary.summary, "A finished day with one open thread.");
  assert.equal(summary.summarySource, "otto");
  assert.equal(summary.completed, 2);
  assert.equal(summary.inProgress, 1);
  assert.equal(summary.next, 1);
  assert.equal(summary.submittedAt, "2026-09-14T17:00:00.000Z");
  assert.equal(summary.reviewedAt, "2026-09-15T09:10:00.000Z");
  assert.equal(summary.managerNotes, "Add the staging plan before resubmitting.");
  assert.equal(summary.structured, true);
  assert.equal(summary.hasLoom, true);
});

test("employee EOD history falls back to the legacy markdown for older reports", () => {
  const summary = summarizeEmployeeEodHistoryRow({
    id: "report-2",
    report_date: "2026-08-03",
    status: "approved",
    title: "EOD Report: Preview Employee — August 3, 2026",
    markdown: [
      "# EOD Report: Preview Employee — August 3, 2026",
      "",
      "## Summary",
      "Completed two work items and one recorded recap.",
      "",
      "## Completed today",
      "- Ship the settlement handoff",
      "- Review the intake checklist",
      "",
      "## In progress",
      "- Confirm the payroll audit",
      "",
      "## Next",
      "- Publish the release notes",
    ].join("\n"),
  });
  assert.equal(summary.date, "2026-08-03");
  assert.equal(summary.summary, "Completed two work items and one recorded recap.");
  assert.equal(summary.summarySource, null);
  assert.equal(summary.completed, 2);
  assert.equal(summary.inProgress, 1);
  assert.equal(summary.next, 1);
  assert.equal(summary.structured, false);
  assert.equal(summary.hasLoom, false);
  assert.equal(summary.managerNotes, null);
});

test("employee EOD history tolerates sparse and malformed rows without inventing data", () => {
  const summary = summarizeEmployeeEodHistoryRow({
    id: "report-3",
    report_date: "not-a-date",
    status: "unexpected",
    structured_report: { version: 99, summary: "Unsupported shape" },
  });
  assert.equal(summary.id, "report-3");
  assert.equal(summary.date, "");
  assert.equal(summary.status, "draft");
  assert.equal(summary.summary, "");
  assert.equal(summary.completed, 0);
  assert.equal(summary.inProgress, 0);
  assert.equal(summary.next, 0);
  assert.equal(summary.structured, false);
});

test("legacy submitted status values stay readable in the archive", () => {
  const submitted = summarizeEmployeeEodHistoryRow({
    id: "report-4",
    report_date: "2026-08-04",
    status: "submitted",
    submitted_at: "2026-08-04T17:00:00.000Z",
    markdown: "## Summary\nFiled earlier.",
  });
  assert.equal(submitted.status, "pending_review");
  assert.equal(submitted.submittedAt, "2026-08-04T17:00:00.000Z");
  const returned = summarizeEmployeeEodHistoryRow({ id: "report-5", report_date: "2026-08-05", status: "changes_requested" });
  assert.equal(returned.status, "rejected");
});

test("the employee report-history route is self-scoped and requires an authenticated person", async () => {
  const route = await source("src/app/api/work-os/me/eod/reports/route.ts");
  assert.match(route, /requireWorkOsAccess/);
  assert.match(route, /requirePerson: true/);
  assert.match(route, /feature: "employee_companion"/);
  assert.match(route, /listEmployeeEodReports/);
  assert.match(route, /limit/);
  assert.match(route, /offset/);
  const service = await source("src/lib/work-os-eod.ts");
  const start = service.indexOf("export async function listEmployeeEodReports");
  assert.ok(start >= 0, "the history reader exists");
  const historyReader = service.slice(start);
  assert.match(historyReader, /\.eq\("person_id", personId\)/);
  assert.match(historyReader, /\.eq\("kind", "eod"\)/);
  assert.match(historyReader, /\.eq\("organization_id", access\.organizationId\)/);
  assert.match(historyReader, /order\("report_date", \{ ascending: false \}\)/);
  assert.match(historyReader, /\.range\(offset, offset \+ limit - 1\)/);
});

test("a submitted report refuses a late draft save", async () => {
  const service = await source("src/lib/work-os-eod.ts");
  const start = service.indexOf("export async function saveWorkOsEodComposition");
  const end = service.indexOf("export async function deleteWorkOsEodDraft");
  assert.ok(start >= 0 && end > start);
  const saver = service.slice(start, end);
  assert.match(saver, /\.in\("status", \["draft", "rejected"\]\)/);
  assert.match(saver, /A submitted EOD is with your manager and cannot be edited here/);
});
