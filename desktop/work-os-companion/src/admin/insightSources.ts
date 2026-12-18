import { formatMinutes } from "./data";
import { appLabels, sum, updateLabels, type SampleDay, type SamplePerson } from "./insightSamples";
import type { AdminSection } from "./types";

// Only used in the opt-in sample. Each link carries the actual displayed workdays.
export const sources = {
  observedMinutes: ["Session time", "people"],
  outcomesCompleted: ["Tasks completed", "tasks"],
  updates: ["Check-ins", "tasks"],
  eodSubmitted: ["Reports submitted", "review"],
  evidenceOutput: ["Other evidence", "evidence"],
  evidenceActivity: ["Worktivity evidence", "evidence"],
  overdue: ["Overdue tasks", "tasks"],
  outcomesLate: ["Tasks completed late", "tasks"],
  substantiveUpdates: ["Substantive check-ins", "tasks"],
  eodApproved: ["Reports approved", "review"],
  eodRejected: ["Reports returned", "review"],
  trackedMinutes: ["App and site time", "insights"],
  planned: ["Planned items", "tasks"],
  corrections: ["Sessions to correct", "people"],
} as const satisfies Partial<Record<keyof ReturnType<typeof sum>, readonly [string, AdminSection]>>;

export type Metric = keyof typeof sources;
export type SourceScope = { person: SamplePerson; days: SampleDay[]; from: string; to: string; metric: Metric };
export const dailyMetrics = ["observedMinutes", "outcomesCompleted", "updates", "eodSubmitted", "evidenceOutput", "evidenceActivity"] as const;
export const formatMetric = (metric: Metric, value: number) =>
  metric === "observedMinutes" || metric === "trackedMinutes" ? formatMinutes(value) : String(value);

const tasks = ["Review the intake queue", "Reconcile the weekly report", "Update the launch checklist",
  "Verify the dashboard changes", "Prepare the client handoff", "Check the import results"];
const notes = ["Reviewed the latest changes.", "Sent the changes for review.",
  "Waiting for access to the shared folder.", "Moved the client request ahead of the weekly review.",
  "Investigated a new issue with the export."];
const clock = (minute: number) => String(Math.floor(minute / 60)).padStart(2, "0") + ":" + String(minute % 60).padStart(2, "0");

type Entry = { title: string; detail: string; value: number };
export function dayEntries(day: SampleDay, metric: Metric): Entry[] {
  const count = day[metric];
  if (!count) return [];
  const item = (title: string, detail: string, value = 1) => ({ title, detail, value });
  const task = (index: number) => tasks[(Number(day.date.slice(-2)) + index) % tasks.length];
  switch (metric) {
    case "observedMinutes":
      return [item("Clocked session", "09:00 – " + clock(540 + count) + " · No pauses", count)];
    case "corrections":
      return [item("Missing clock-out", "Excluded from session time")];
    case "trackedMinutes":
      return day.apps.flatMap((minutes, i) => minutes ? [item(appLabels[i], "Worktivity", minutes)] : []);
    case "updates":
    case "substantiveUpdates":
      return day.kinds.flatMap((n, i) => Array.from({ length: n }, () => i))
        .slice(0, count).map((kind, i) => item(updateLabels[kind], clock(540 + 60 * i) + " · " + task(i) + " · " + notes[kind] +
          (i < day.substantiveUpdates ? " · Substantive" : "")));
    case "eodSubmitted":
    case "eodApproved":
    case "eodRejected":
      return [item(day.eodRejected ? "Returned" : day.eodApproved ? "Approved" : "Awaiting review",
        day.outcomesCompleted ? "Completed work · " + Array.from({ length: day.outcomesCompleted }, (_, i) => task(i)).join(" · ")
          : "No completed tasks reported")];
    case "evidenceOutput":
      return Array.from({ length: count }, (_, i) => i === 0 ? item("GitHub", "Pull request · Improve report exports")
        : item("GoHighLevel", "Follow-up email sent"));
    case "evidenceActivity": {
      const used = appLabels.filter((_, i) => day.apps[i] > 0);
      return Array.from({ length: count }, (_, i) => item(used[i % used.length] ?? "Activity", "Worktivity · Observation " + (i + 1)));
    }
    case "overdue":
      return [item(task(3), "Open past the due date")];
    case "planned":
      return Array.from({ length: count }, (_, i) => item(task(i < day.plannedCompleted ? i : i + 2),
        i < day.plannedCompleted ? "Completed" : "Not completed"));
    case "outcomesCompleted":
    case "outcomesLate":
      return Array.from({ length: count }, (_, i) => item(task(i), i < day.outcomesLate ? "Completed late" : "Completed on time"));
  }
}
