import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { adminKeys, normalizePeople, type AdminTaskRow } from "./data";
import { previewTaskKey, seedAdminFixtures } from "./adminFixtures";
import { previewRows, queueRows } from "./taskPreviewModel";
import { taskEffectiveDueDate } from "./TasksPage";

const today = "2026-12-17";
const options = { view: "Open" as const, person: "", project: "", search: "", sort: null, limit: 100 };
function fixture(state: "dense" | "large" | "sparse" | "empty") {
  const client = new QueryClient();
  seedAdminFixtures(client, state === "large" ? "dense" : state);
  const page = client.getQueryData<{pages: { tasks: AdminTaskRow[] }[]}>(previewTaskKey());
  const roster = normalizePeople(client.getQueryData(adminKeys.people())).people;
  return previewRows(page!.pages[0].tasks, roster, today, state);
}

describe("Admin Tasks design preview", () => {
  it("keeps a missing recorded date empty while locking its overdue status", () => {
    const { groups, recorded } = queueRows(fixture("dense"), today, options);
    expect(groups.Open).toHaveLength(10);
    expect(groups.Completed).toHaveLength(3);
    expect(groups.Overdue).toHaveLength(5);
    expect(recorded).toBe(4);
    const derived = groups.Overdue.find(row => !row.due_date)!;
    expect(derived.due_date).toBeNull();
    expect(taskEffectiveDueDate(derived)).toBe("2026-12-14");
    expect(derived.capabilities?.statusLocked).toBe(true);
  });
  it("combines roster, project and text filters", () => {
    const { rows } = queueRows(fixture("dense"), today, { ...options, person: "p-1", project: "proj-1", search: "WEBHOOK" });
    expect(rows.map(t => t.id)).toEqual(["t-1"]);
    expect(rows[0].completion_evidence).toHaveLength(2);
  });
  it("searches only loaded rows and retains the first page on expansion", () => {
    const tasks = fixture("large");
    const first = queueRows(tasks, today, options);
    expect(first.rows).toHaveLength(100);
    expect(first.more).toBe(true);
    const search = "batch 100";
    expect(queueRows(tasks, today, { ...options, search }).rows).toHaveLength(0);
    const next = queueRows(tasks, today, { ...options, limit: 200 });
    expect(next.rows.slice(0,100)).toEqual(first.rows);
    expect(next.more).toBe(false);
    expect(queueRows(tasks, today, { ...options, search, limit: 200 }).rows).toHaveLength(1);
  });
  it("does not infer open work or permissions from sparse records", () => {
    expect(fixture("empty")).toEqual([]);
    const { groups } = queueRows(fixture("sparse"), today, options);
    expect(groups.All).toHaveLength(2);
    expect(groups.Open).toHaveLength(1);
    expect(groups.All.every(row => !row.capabilities)).toBe(true);
  });
});
