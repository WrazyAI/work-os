/// <reference types="vitest/config" />
import { defineConfig, mergeConfig } from "vite";
import film from "./vite.film.config";

/** The report the connected app would prepare from the sample day. */
const REPORT = {
  version: 1, summary: "", summaryLead: "", summaryGeneratedAt: null, summarySource: null, summarySignature: null,
  completed: ["Finished the launch page", "Replied to design feedback", "Sent the kickoff invite"],
  inProgress: ["Tidying the shared folder"],
  next: ["Share the launch page for review"],
  suggestions: { completed: ["Checked the page on mobile"], inProgress: ["Collecting launch photos"], next: ["Plan the launch email"] },
  evidence: [{ source: "tasks", label: "Tasks", items: [
    { id: "film-e1", title: "Finish the launch page", summary: null, meta: "Completed by you", url: null, at: "2026-11-04T11:20:00Z", kind: "completed" },
    { id: "film-e2", title: "Reply to design feedback", summary: null, meta: "Completed by you", url: null, at: "2026-11-04T14:05:00Z", kind: "completed" },
  ] }],
  loomUrl: null,
};

/** Each edit names the exact source it stands in for, so a renamed fixture stops
 * the build instead of quietly filming the old sample day. */
const EDITS: Record<string, [from: RegExp, to: string][]> = {
  "/src/scenarios.ts": [
    [/tasks: \[\s*\/\/ Row-shape coverage[\s\S]*?\n    \],\n    evidence:/, `access: { organizationId: "film", personId: "film-person" },
    tasks: [
      { id: "film-1", title: "Finish the launch page", completed: false, due_date: now.toISOString().slice(0, 10), assignee_person_ids: ["film-person"], subtaskProgress: { total: 3, completed: 2 } },
      { id: "film-2", title: "Reply to design feedback", completed: false, due_date: now.toISOString().slice(0, 10), assignee_person_ids: ["film-person"] },
      { id: "film-3", title: "Send the kickoff invite", completed: false, due_date: now.toISOString().slice(0, 10), assignee_person_ids: ["film-person"] },
      { id: "film-4", title: "Tidy the shared folder", completed: false, due_date: now.toISOString().slice(0, 10), assignee_person_ids: ["film-person"] },
    ] as never,
    evidence:`],
    [/freeform_intent: "Ship a dependable Phase 1 workday loop\."/, 'freeform_intent: new URLSearchParams(window.location.search).get("focus") ?? "Get the launch ready"'],
    // An eight-hour shift: early in the morning clips, nearly done in the last one.
    [/now\.getTime\(\) - 30 \* 60_000/, 'now.getTime() - (kind === "eod_due" ? 475 : 102) * 60_000'],
    [/: 7 \* 60\) \* 60_000/, ": 378) * 60_000"],
    [/report: \{\n\s*id: "debug-report-eod",/, `tasks: result.tasks.map((task, index) => ({ ...task, completed: index < 3 })), report: { id: "debug-report-eod", structured_report: ${JSON.stringify(REPORT)},`],
    [/task_id: "debug-task-1"/g, 'task_id: "film-1"'],
    [/task_id: "debug-task-2"/g, 'task_id: "film-2"'],
    [/Complete the Work OS Phase 1 runtime"/g, 'Finish the launch page"'],
    [/title_snapshot: "Review desktop recovery states"/g, 'title_snapshot: "Reply to design feedback"'],
  ],
  // Pinning needs a signed-in account; the sample day has one person and no server.
  "/src/App.tsx": [
    [/enabled: !!visibleDay\?\.access && visibleDay\.access\.organizationId === [\s\S]*?&& !adminShellActive && !syncBypass && \(view/, "enabled: !!visibleDay?.access && !adminShellActive && (view"],
    // A connected app ticks the task, plays its exit, then drops it. The offline
    // sample skips straight to the end.
    [/if \(syncBypassRef\.current\) \{\n(\s*applyScenarioTaskCompletion\(task, completed, refreshDetails\);)\n\s*return;/, `if (syncBypassRef.current) {
      const swap = (set: typeof setLeavingTaskIds, on: boolean) => set((current) => { const next = new Set(current); if (on) next.add(taskId); else next.delete(taskId); return next; });
      swap(setCompletingTaskIds, true);
      window.setTimeout(() => {
        swap(setCompletingTaskIds, false);
        swap(setLeavingTaskIds, true);
        window.setTimeout(() => { $1 swap(setLeavingTaskIds, false); }, 150);
      }, 160);
      return;`],
    [/detailsReady=\{reviewDetailsReady\}/, "detailsReady"],
  ],
};

/** The guide films' build: the filming build with one short, friendly day. */
export default mergeConfig(film, defineConfig({
  build: { outDir: "dist-guides" },
  plugins: [{
    name: "guide-sample-day",
    enforce: "pre",
    transform(code, id) {
      const file = Object.keys(EDITS).find((path) => id.split("?")[0].endsWith(path));
      if (!file) return undefined;
      return EDITS[file].reduce((source, [from, to]) => {
        const next = source.replace(from, to);
        if (next === source) throw new Error(`guide sample day: ${from} is no longer in ${file}`);
        return next;
      }, code);
    },
  }],
}));
