import { afterEach, describe, expect, it, vi } from "vitest";
import { adminPreviewConcernSummary } from "./adminFixtures";
import {
  activityDestination, buildDecisions, changeLabel, dayClose, evidenceSummary, inTeamFilter, missingReportPeople, nameList, reportsFrom,
  resolveSelection, scheduleLabel, sourceRows, teamNow, waitingFor, workdayTrends,
} from "./dispatchModel";
import { previewOverview, previewReadiness } from "./dispatchPreview";
import type { AdminOverview, AdminOverviewActivity, EvidenceRow } from "./types";

const codes = (data: AdminOverview, extra = {}) => buildDecisions(data, data.attention, extra).map((item) => item.code);

afterEach(() => { vi.useRealTimers(); });

describe("decision queue", () => {
  it("keeps one order whatever order or counts the server sends", () => {
    const data = previewOverview("dense");
    const concerns = adminPreviewConcernSummary("dense");
    const expected = ["evidence_disputed", "reports_pending_review", "eod_outstanding", "employee_concerns", "tasks_overdue"];
    expect(codes(data, { concerns })).toEqual(expected);
    data.attention.reverse().forEach((item, index) => { item.count += index * 40; });
    expect(codes(data, { concerns })).toEqual(expected);
  });

  it("puts a server error first and an information signal last", () => {
    const data = previewOverview("dense");
    data.attention.push({ code: "schedule_conflict", severity: "info", count: 1, message: "1 schedule overlaps another", href: null });
    data.attention.push({ code: "readiness_blocked", severity: "error", count: 1, message: "", href: null });
    const order = codes(data);
    expect(order[0]).toBe("readiness_blocked");
    expect(order.at(-1)).toBe("schedule_conflict");
  });

  it("drops zero counts and never adds categories together", () => {
    const data = previewOverview("dense");
    data.attention.forEach((item) => { item.count = 0; });
    expect(codes(data)).toEqual([]);
    const concerns = adminPreviewConcernSummary("dense");
    const decisions = buildDecisions(previewOverview("dense"), previewOverview("dense").attention, { concerns });
    expect(decisions.find((item) => item.kind === "concerns")!.count).toBe(concerns.counts.pending);
  });

  it("names people only from their own records", () => {
    const data = previewOverview("missing");
    const [missing] = buildDecisions(data, data.attention);
    for (const person of missingReportPeople(data)) expect(missing!.summary).toContain(person.name);
    expect(missing!.countLabel).toBe("2 people");
    data.people.forEach((person) => { person.eodOutstanding = null; });
    expect(buildDecisions(data, data.attention)[0]!.summary).toMatch(/^2 people are missing reports/);
  });

  it("keeps the general sentence when the loaded records don't cover the count", () => {
    const row = { source: "worktivity", person: { id: "a", display_name: "Ana" } } as EvidenceRow;
    expect(evidenceSummary([row], 1, "Dec 23", () => "Worktivity")).toBe("Ana’s Worktivity record from Dec 23 has been disputed.");
    expect(evidenceSummary([row], 2, "Dec 23", () => "Worktivity")).toBeNull();
    expect(evidenceSummary([{ ...row, person: null } as EvidenceRow], 1, "Dec 23", () => "Worktivity")).toBeNull();
    expect(nameList(["Ana", "Ben", "Caz", "Dov"])).toBe("Ana, Ben and 2 others");
  });

  it("sends each action to the matching filter", () => {
    const data = previewOverview("dense");
    const target = (kind: string) => buildDecisions(data, data.attention, { concerns: adminPreviewConcernSummary("dense") }).find((item) => item.kind === kind)!.target;
    expect(target("evidence")).toEqual({ section: "evidence", focus: { evidenceCorrection: "disputed", evidenceDate: data.date } });
    expect(target("tasks")).toEqual({ section: "tasks", focus: { taskView: "open", taskSort: "overdue" } });
    expect(target("reports")).toEqual({ section: "review", focus: { reportsFrom: reportsFrom(data) } });
    expect(target("missing")).toBeNull();
    expect(target("concerns")!.focus!.peopleView).toBe("concerns");
  });

  // The sample picks its workday as it loads and skips weekends, so its day can
  // trail the UTC clock. Each clock loads it afresh.
  it.each([
    ["a weekday before midnight UTC", "2026-12-23T23:30:00.000Z", "2025-11-08"],
    ["a weekday after midnight UTC", "2026-12-24T00:30:00.000Z", "2025-11-09"],
    ["a Friday before midnight UTC", "2026-12-25T23:30:00.000Z", "2025-11-10"],
    ["a Saturday after midnight UTC", "2026-12-26T00:30:00.000Z", "2025-11-11"],
  ])("opens Review on a window that holds every waiting report on %s", async (_label, now, yearBeforeOldest) => {
    vi.useFakeTimers({ now: new Date(now), toFake: ["Date"] });
    vi.resetModules();
    const data = (await import("./dispatchPreview")).previewOverview("dense");
    const days = (from: string) => (Date.parse(data.date) - Date.parse(from)) / 86_400_000;
    // Submitted an hour ago, but possibly for a workday months back.
    expect(days(reportsFrom(data))).toBeGreaterThanOrEqual(365);
    // Counted from the sample's own day: on a weekend that is still Friday.
    data.counts.pendingReviewOldestAt = new Date(Date.parse(data.date) - 45 * 86_400_000).toISOString();
    expect(days(reportsFrom(data))).toBe(410);
    // Counted from the clock: a full year before the day it was submitted.
    data.counts.pendingReviewOldestAt = new Date(Date.parse(now) - 45 * 86_400_000).toISOString();
    expect(reportsFrom(data)).toBe(yearBeforeOldest);
    expect(buildDecisions(data, data.attention).find((item) => item.kind === "reports")!.target!.focus).toEqual({ reportsFrom: reportsFrom(data) });
  });

  it("opens the settings page that owns the blocker", () => {
    const data = previewOverview("clear");
    const blocked = [{ code: "readiness_blocked", severity: "error" as const, count: 1, message: "", href: null }];
    expect(buildDecisions(data, blocked, { issues: previewReadiness("connection").issues })[0]).toMatchObject({ kind: "connection", target: { focus: { settingsPage: "connections" } } });
    expect(buildDecisions(data, blocked, { issues: previewReadiness("setup").issues })[0]).toMatchObject({ kind: "setup", target: { focus: { settingsPage: "workspace-status" } } });
  });
});

describe("selection after a refresh", () => {
  const data = previewOverview("dense");
  const decisions = buildDecisions(data, data.attention);
  it("follows the same issue when its place moves", () => {
    expect(resolveSelection(decisions.slice(1), { code: decisions[2]!.code, index: 2 })).toBe(1);
  });
  it("takes the next issue when the selected one is gone, and clears with the queue", () => {
    expect(resolveSelection(decisions.slice(1), { code: decisions[0]!.code, index: 0 })).toBe(0);
    expect(resolveSelection(decisions.slice(0, 2), { code: "gone", index: 9 })).toBe(1);
    expect(resolveSelection([], { code: "gone", index: 1 })).toBe(-1);
  });
});

describe("team now", () => {
  it("counts a paused person as paused, never as on shift too", () => {
    const data = previewOverview("dense");
    const team = teamNow(data.people);
    expect(team.counts).toEqual({ all: data.counts.people, on_shift: data.counts.onShift - data.counts.paused, paused: data.counts.paused, off_shift: data.counts.offShift, unknown: data.counts.unknown });
    expect(team.counts.on_shift + team.counts.paused + team.counts.off_shift + team.counts.unknown).toBe(team.total);
    expect(inTeamFilter("paused", "on_shift")).toBe(false);
    expect(team.onShift.map((person) => person.attendance.state)).not.toContain("paused");
  });
  it("never turns missing attendance into off shift", () => {
    const team = teamNow(previewOverview("unobserved").people);
    expect(team.counts).toMatchObject({ on_shift: 0, off_shift: 0, unknown: team.total });
  });
  it("marks stale attendance as last known", () => {
    const team = teamNow(previewOverview("stale").people);
    expect(team.lastKnown).toBe(team.onShift.length);
  });
  it("states a missing or flexible schedule plainly", () => {
    const person = previewOverview("dense").people[0]!;
    expect(scheduleLabel({ ...person, schedule: null })).toBe("No schedule recorded");
    expect(scheduleLabel({ ...person, schedule: { ...person.schedule!, arrangement: "flexible", timezone: "America/New_York" } })).toBe("Flexible hours, New York");
  });
});

describe("workdays", () => {
  it("totals exactly the last seven and averages the seven before", () => {
    const data = previewOverview("dense");
    const trends = workdayTrends(data);
    expect(trends.recent).toHaveLength(7);
    expect(trends.prior).toHaveLength(7);
    for (const key of ["completed", "updates", "recaps", "evidence"] as const) {
      expect(trends.metrics[key].total).toBe(data.series.slice(-7).reduce((sum, day) => sum + day[key], 0));
      expect(trends.metrics[key].priorAverage).toBeCloseTo(data.series.slice(-14, -7).reduce((sum, day) => sum + day[key], 0) / 7);
    }
  });
  it("compares daily averages and names the real length when an older server sends ten days", () => {
    const data = previewOverview("short");
    data.series.forEach((day) => { day.completed = 4; });
    const trends = workdayTrends(data);
    expect(trends.prior).toHaveLength(3);
    expect(trends.metrics.completed.change).toBe(0);
    expect(changeLabel(trends.metrics.completed, 3)).toBe("Same daily average as the 3 workdays before");
  });
  it("keeps a missing session record apart from zero", () => {
    const trends = workdayTrends(previewOverview("unobserved"));
    expect(trends.recent.at(-1)!.minutes).toBeNull();
    expect(trends.recent[0]!.minutes).not.toBeNull();
  });
  it("reports no comparison instead of an infinite one", () => {
    const data = previewOverview("dense");
    data.series.slice(0, -7).forEach((day) => { day.recaps = 0; });
    const trends = workdayTrends(data);
    expect(trends.metrics.recaps.change).toBeNull();
    expect(changeLabel(trends.metrics.recaps, 7)).toBe("None in the 7 workdays before");
  });
  it("says how long a report has waited", () => {
    expect(waitingFor("2026-12-21T09:00:00Z", "2026-12-23T10:00:00Z")).toBe("2 days");
    expect(waitingFor(null, "2026-12-23T10:00:00Z")).toBeNull();
  });
});

describe("records", () => {
  const item = (kind: AdminOverviewActivity["kind"], id: string, personId: string | null = "p1") => ({ id, kind, personId, personName: "Ana", at: "", title: "", detail: null, provenance: null }) as unknown as AdminOverviewActivity;
  it("opens the exact report or recap, and otherwise the person's own list", () => {
    expect(activityDestination(item("eod_submitted", "report:r1"))).toMatchObject({ section: "review", focus: { reportId: "r1", personId: "p1" } });
    expect(activityDestination(item("recap", "recap:c1"))).toMatchObject({ section: "tasks", focus: { taskRecordView: "recaps", recapId: "c1" } });
    expect(activityDestination(item("task_completed", "task:t1"))).toMatchObject({ section: "tasks", focus: { personId: "p1", taskView: "completed" } });
    expect(activityDestination(item("evidence", "evidence:e1", null))).toMatchObject({ section: "evidence", focus: undefined });
    expect(activityDestination(item("update", "check-in:u1"))).toMatchObject({ section: "people", focus: { personId: "p1" } });
  });
  it("counts a submitted report once and never counts a draft", () => {
    const data = previewOverview("dense");
    data.people.forEach((person, index) => { person.eodToday = ["draft", "submitted", "approved", "rejected"][index] ?? null; });
    expect(dayClose(data)).toMatchObject({ submitted: 2, total: data.people.length });
  });
  it("keeps the preview's recap totals equal to its per-person rows", () => {
    const { counts, people } = previewOverview("dense");
    expect(counts.recapsToday).toBe(people.reduce((sum, person) => sum + person.recapsToday, 0));
    expect(counts.recapsReviewedToday).toBe(people.reduce((sum, person) => sum + person.recapsReviewedToday, 0));
  });
  it("leaves a source without a record empty", () => {
    expect(sourceRows(previewOverview("unobserved")).find((row) => row.id === "worktivity")!.at).toBeNull();
  });
});
