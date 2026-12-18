import type { QueryClient } from "@tanstack/react-query";
import { adminPreviewOverview } from "./adminFixtures";
import { adminKeys, isoDaysAgo, todayIso, type AdminTaskRow } from "./data";
import type { AdminOverview } from "./types";

// Keep the fixture clock on the same workday as its reports and source events.
// Reconcile the series and summary with the individual records before rendering.
export function scenarioData(state: string, revision = 0) {
  const data = adminPreviewOverview(state === "empty" ? "empty" : "dense");
  const counts = data.counts;
  if (state === "empty") {
    counts.people = counts.unknown = 0;
    return data;
  }
  data.generatedAt = new Date(Date.parse(data.generatedAt) + revision * 60_000).toISOString();
  if (state === "degraded") data.freshness.worktivityObservedAt = data.date + "T07:40:00.000Z";
  const last = data.series.at(-1)!;
  const sum = (field: "tasksCompletedToday" | "updatesToday" | "evidenceToday" | "substantiveUpdatesToday") =>
    data.people.reduce((total, person) => total + person[field], 0);
  last.completed = counts.tasksCompletedToday = sum("tasksCompletedToday");
  last.updates = counts.updatesToday = sum("updatesToday");
  last.evidence = counts.evidenceToday = sum("evidenceToday");
  last.recaps = counts.recapsToday;
  counts.substantiveUpdatesToday = sum("substantiveUpdatesToday");
  counts.evidenceActivityToday = counts.evidenceToday - counts.evidenceOutputToday;
  const missing = data.people.filter(person => person.eodOutstanding);
  counts.eodOutstandingDays = missing.reduce((total, person) => total + (person.eodOutstanding?.days ?? 0), 0);
  const outstanding = data.attention.find(item => item.code === "eod_outstanding")!;
  outstanding.count = counts.eodOutstandingDays;
  outstanding.message = `${outstanding.count} workdays are missing reports from ${missing.length} people.`;
  for (const person of data.people) {
    person.eodToday = ["p-1", "p-2"].includes(person.personId) ? "pending_review" : null;
  }
  counts.reportsSubmittedToday = 2;
  counts.pendingReviewOldestAt = data.freshness.lastReportSubmittedAt;
  return data;
}

// The default Tasks fixture only seeds the first open page. These read-only
// records let both pulse and queue links land on the list they describe.
export function seedOverviewRecords(client: QueryClient, data: AdminOverview) {
  const today = todayIso();
  client.setQueryData(adminKeys.overview(today), data);
  const projects = ["Platform", "Product", "Operations"];
  const areas = ["billing", "onboarding", "search", "settings", "reporting", "delivery", "notifications", "access", "scheduling"];
  const actions = ["Review", "Test", "Document", "Update", "Check", "Verify", "Scope", "Plan"];
  const rows: AdminTaskRow[] = [];
  const add = (personIndex: number, completedOn?: string) => {
    const index = rows.length;
    const person = data.people[personIndex];
    const id = `preview-task-${index}`;
    const due = completedOn ?? (index < data.counts.tasksOverdue ? isoDaysAgo(index + 1) : isoDaysAgo(-(index % 12)));
    const task = {
      id, title: `${actions[Math.floor(index / areas.length) % actions.length]} ${areas[index % areas.length]} changes`,
      completed: Boolean(completedOn), due_date: due, created_at: isoDaysAgo(14) + "T08:00:00Z",
      updated_at: (completedOn ?? today) + "T09:00:00Z",
      assignee_person_ids: [person.personId], assignees: [{ displayName: person.displayName }],
      project: { id: `proj-${index % 3 + 1}`, name: projects[index % 3] },
    };
    rows.push(task);
    client.setQueryData(adminKeys.taskDetails(id), { task, subtasks: [], assignee_ghl: [] });
  };
  for (let index = 0; index < data.counts.tasksOpen; index++) add(index % data.people.length);
  for (const day of data.series.slice(-7)) {
    if (day.date === data.date) {
      data.people.forEach((person, i) => {
        for (let n = 0; n < person.tasksCompletedToday; n++) add(i, day.date);
      });
    } else {
      for (let n = 0; n < day.completed; n++) add(n % data.people.length, day.date);
    }
  }
  const summary = {
    open: data.counts.tasksOpen, overdue: data.counts.tasksOverdue,
    completedWeek: rows.filter(row => row.completed && row.due_date! >= isoDaysAgo(6)).length,
  };
  for (const [filter, completed] of [["open", "false"], ["completed", "true"], ["all", ""]]) {
    const tasks = rows.filter(row => !completed || String(row.completed) === completed);
    const key = adminKeys.tasks({ filter, personId: "", projectId: "", limit: "100", completed, date: today });
    client.setQueryData(key, { pages: [{ tasks, summary, nextOffset: null }], pageParams: [0] });
  }
}
