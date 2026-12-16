import { QueryClient, type InfiniteData } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { adminKeys, todayIso, type AdminTaskListResponse } from "./data";
import { scenarioData, seedOverviewRecords } from "./overviewPreviewData";

describe("development Overview drill-downs", () => {
  it("reconciles workday totals with the people, decisions and task pages", () => {
    const data = scenarioData("dense");
    const client = new QueryClient();
    seedOverviewRecords(client, data);
    const page = (filter: string, completed: string) => client.getQueryData<InfiniteData<AdminTaskListResponse>>(
      adminKeys.tasks({ filter, completed, date: todayIso(), limit: "100", projectId: "", personId: "" }),
    )!.pages[0];
    const open = page("open", "false").tasks;
    const done = page("completed", "true").tasks;
    expect(open).toHaveLength(data.counts.tasksOpen);
    expect(open.filter(task => task.due_date! < todayIso())).toHaveLength(data.counts.tasksOverdue);
    expect(done).toHaveLength(data.series.slice(-7).reduce((sum, day) => sum + day.completed, 0));
    expect(page("all", "").tasks).toHaveLength(open.length + done.length);
    for (const task of [...open, ...done]) {
      expect(client.getQueryData(adminKeys.taskDetails(task.id!))).toMatchObject({ task });
      expect(task.capabilities).toBeUndefined();
    }
    expect(data.series.at(-1)).toMatchObject({
      completed: data.counts.tasksCompletedToday, updates: data.counts.updatesToday,
      recaps: data.counts.recapsToday, evidence: data.counts.evidenceToday,
    });
    expect(data.attention.find(row => row.code === "eod_outstanding")?.count).toBe(data.counts.eodOutstandingDays);
  });

  it("keeps a missing provider, an empty team and a recovered snapshot distinct", () => {
    const partial = scenarioData("degraded");
    expect(partial.freshness.worktivityObservedAt).toContain("07:40");
    expect(partial.attention.length).toBeGreaterThan(0);
    const empty = scenarioData("empty");
    expect(empty.people).toHaveLength(0);
    expect(empty.counts.people).toBe(0);
    expect(empty.attention).toHaveLength(0);
    const recovered = scenarioData("dense", 1);
    expect(recovered.freshness.worktivityObservedAt).toBeTruthy();
    expect(Date.parse(recovered.generatedAt)).toBeGreaterThan(Date.parse(partial.generatedAt));
  });
});
