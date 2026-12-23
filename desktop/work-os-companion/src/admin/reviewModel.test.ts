import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { adminKeys } from "./data";
import { applyDecision, countDays, managerVersion, neighbourOf, NO_DAY, placeholderReports, reportExcerpt, sortReportsNewestFirst, submittedLabel } from "./reviewModel";
import type { ReportsResponse, WorkOsReportRow } from "./types";

const row = (id: string, extra: Partial<WorkOsReportRow> = {}): WorkOsReportRow => ({
  id, person_id: "p-1", person: null, report_date: "2026-12-10", status: "pending_review", title: id, markdown: "", submitted_markdown: null,
  metrics: null, manager_notes: null, submitted_at: null, reviewed_at: null, created_at: "2026-12-10T08:00:00.000Z", ...extra,
});
const scope = { personId: "", from: "2026-12-01", to: "2026-12-20" };
const answer = (reports: WorkOsReportRow[], counts: Partial<ReportsResponse["counts"]> = {}): ReportsResponse =>
  ({ reports, counts: { draft: 0, pending_review: 0, approved: 0, rejected: 0, total: reports.length, ...counts } });

describe("review model", () => {
  it("counts report days newest first and keeps undated reports reachable", () => {
    expect(countDays(sortReportsNewestFirst([row("a"), row("d", { report_date: "" }), row("b", { report_date: "2026-12-12" }), row("c")])))
      .toEqual([{ day: "2026-12-12", count: 1 }, { day: "2026-12-10", count: 2 }, { day: NO_DAY, count: 1 }]);
  });

  it("moves to the next report after a decision, or the one before at the end", () => {
    const rows = [row("a"), row("b"), row("c")];
    expect(neighbourOf(rows, "b")).toBe("c");
    expect(neighbourOf(rows, "c")).toBe("b");
    expect(neighbourOf([row("a")], "a")).toBeNull();
  });

  it("starts a view only from an All answer that is complete for the same scope", () => {
    const client = new QueryClient();
    const rows = [row("a"), row("b", { status: "approved" })];
    client.setQueryData(adminKeys.reports({ status: "", ...scope }), answer(rows));
    expect(placeholderReports(client, { status: "approved", ...scope })?.reports.map((report) => report.id)).toEqual(["b"]);
    expect(placeholderReports(client, { status: "approved", ...scope, personId: "p-2" })).toBeUndefined();
    client.setQueryData(adminKeys.reports({ status: "", ...scope }), answer(rows, { total: 300 }));
    expect(placeholderReports(client, { status: "approved", ...scope })).toBeUndefined();
  });

  it("moves a decided report between cached views and counts, and leaves other scopes alone", () => {
    const client = new QueryClient();
    const report = row("a");
    const pending = adminKeys.reports({ status: "pending_review", ...scope });
    const approved = adminKeys.reports({ status: "approved", ...scope });
    const other = adminKeys.reports({ status: "pending_review", ...scope, personId: "p-2" });
    const counts = { pending_review: 2, total: 2 };
    client.setQueryData(pending, answer([report, row("b")], counts));
    client.setQueryData(approved, answer([], counts));
    client.setQueryData(other, answer([row("z", { person_id: "p-2" })], { pending_review: 1 }));
    applyDecision(client, report, { status: "approved" });
    expect(client.getQueryData<ReportsResponse>(pending)).toMatchObject({ reports: [{ id: "b" }], counts: { pending_review: 1, approved: 1, total: 2 } });
    expect(client.getQueryData<ReportsResponse>(approved)?.reports).toMatchObject([{ id: "a", status: "approved" }]);
    expect(client.getQueryData<ReportsResponse>(other)?.counts.pending_review).toBe(1);
  });

  it("does not count a decision twice when a refresh brought it first", () => {
    const client = new QueryClient();
    const all = adminKeys.reports({ status: "", ...scope });
    const pending = adminKeys.reports({ status: "pending_review", ...scope });
    client.setQueryData(all, answer([row("a", { status: "approved" })], { approved: 1 }));
    client.setQueryData(pending, answer([], { approved: 1, total: 1 }));
    applyDecision(client, row("a"), { status: "approved" });
    for (const key of [all, pending]) expect(client.getQueryData<ReportsResponse>(key)?.counts).toMatchObject({ pending_review: 0, approved: 1, total: 1 });
  });

  it("shows a manager version as soon as it is saved", () => {
    const client = new QueryClient();
    const key = adminKeys.reports({ status: "", ...scope });
    const report = row("a", { markdown: "filed", submitted_markdown: "filed", versions: [] });
    client.setQueryData(key, answer([report], { pending_review: 1 }));
    applyDecision(client, report, { status: "approved", markdown: "edited", reviewed_at: "2026-12-10T18:00:00.000Z" });
    const saved = client.getQueryData<ReportsResponse>(key)!.reports[0]!;
    expect(managerVersion(saved)).toBe("edited");
    expect(saved.versions).toMatchObject([{ version_kind: "manager_edit", created_at: "2026-12-10T18:00:00.000Z" }]);
  });

  it("names a manager version only when one was saved beside the filed text", () => {
    const edit = [{ id: "v", version_kind: "manager_edit", created_at: "2026-12-10T09:00:00.000Z" }];
    expect(managerVersion(row("a", { markdown: "new", submitted_markdown: "old", versions: edit }))).toBe("new");
    expect(managerVersion(row("a", { markdown: "new", submitted_markdown: "old", versions: [] }))).toBeNull();
  });

  it("describes unfamiliar text and late submissions truthfully", () => {
    expect(reportExcerpt(row("a", { markdown: "\n called the client\n* and more" }))).toContain("called the client");
    expect(reportExcerpt(row("a"))).toBe("No facts recorded");
    expect(submittedLabel(row("a"))).toBe("Not submitted");
    expect(submittedLabel(row("a", { submitted_at: "2026-12-15T12:00:00.000Z" }))).toMatch(/^Submitted Dec 15, 2026, /);
  });
});
