/** Local sample data and deterministic copy builders for the Daylight landing
 * demos. Pure and server-safe: nothing here talks to a workspace or persists. */

export type DaylightTime = "morning" | "afternoon" | "evening";

export interface SampleTask {
  id: "guide" | "cover" | "copy";
  title: string;
  project: string;
  estimate: string;
  completed: boolean;
}

export const DEFAULT_AMENDMENT = "Waiting for feedback on the cover.";

export const SAMPLE_TASKS: readonly SampleTask[] = [
  {
    id: "guide",
    title: "Outline the launch guide",
    project: "Launch guide",
    estimate: "45 min",
    completed: true,
  },
  {
    id: "cover",
    title: "Review the cover with Priya",
    project: "Brand",
    estimate: "30 min",
    completed: false,
  },
  {
    id: "copy",
    title: "Send the final copy",
    project: "Launch guide",
    estimate: "15 min",
    completed: false,
  },
];

export function completedTasks(tasks: readonly SampleTask[]): SampleTask[] {
  return tasks.filter((task) => task.completed);
}

export function openTasks(tasks: readonly SampleTask[]): SampleTask[] {
  return tasks.filter((task) => !task.completed);
}

export function nextOpenTask(tasks: readonly SampleTask[]): SampleTask | null {
  return openTasks(tasks)[0] ?? null;
}

export function joinTitles(titles: readonly string[]): string {
  if (titles.length === 0) return "";
  if (titles.length === 1) return titles[0]!;
  if (titles.length === 2) return `${titles[0]} and ${titles[1]}`;
  return `${titles.slice(0, -1).join(", ")}, and ${titles.at(-1)}`;
}

/** The observed-work block Otto offers for review. It is always a suggestion:
 * the landing asks the visitor to confirm or amend it. */
export function buildRecapLines(tasks: readonly SampleTask[]): [string, string] {
  const done = completedTasks(tasks).map((task) => task.title);
  const open = openTasks(tasks).map((task) => task.title);
  return [
    done.length
      ? `Completed: ${joinTitles(done)}.`
      : "No tasks are marked complete in this sample block.",
    open.length
      ? `Still open: ${joinTitles(open)}.`
      : "Everything in this sample list is marked done.",
  ];
}

function terminalSentence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  return /[.!?…]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

/** Initial editable summary for the sample EOD letter. */
export function buildReportSummary(tasks: readonly SampleTask[], amendment: string): string {
  const done = completedTasks(tasks).map((task) => task.title);
  const open = openTasks(tasks).map((task) => task.title);
  const lines: string[] = [];
  lines.push(done.length ? `Finished ${joinTitles(done)}.` : "No tasks marked complete yet.");
  const note = terminalSentence(amendment);
  if (note) lines.push(`Added context: ${note}`);
  if (open.length) lines.push(`Next: ${joinTitles(open)}.`);
  return lines.join(" ");
}

export function buildReportNext(tasks: readonly SampleTask[]): string {
  const open = openTasks(tasks).map((task) => task.title);
  return open.length
    ? `Next: ${joinTitles(open)}.`
    : "Everything in this sample list is marked done.";
}
