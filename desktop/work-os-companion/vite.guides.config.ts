/// <reference types="vitest/config" />
import { defineConfig, mergeConfig } from "vite";
import { eodCompositionSignature } from "../../packages/work-os-shared/src/eod-structured";
import film from "./vite.film.config";

/** The report the connected app would prepare from the sample day. */
const LINES = {
  completed: ["Finished the launch page", "Replied to design feedback", "Sent the kickoff invite"],
  inProgress: ["Tidying the shared folder"],
  next: ["Share the launch page for review"],
};
const REPORT = {
  version: 1, ...LINES,
  summary: "Finished the launch page, answered the design feedback and sent the kickoff invite. The shared folder is half done. Tomorrow starts with sharing the page for review.",
  summaryLead: "Finished the launch page, answered the design feedback and sent the kickoff invite.",
  summaryGeneratedAt: "2026-11-04T17:12:00Z", summarySource: "otto", summarySignature: eodCompositionSignature(LINES),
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
      { id: "film-1", title: "Finish the launch page", completed: false, synced_at: now.toISOString(), due_date: now.toISOString().slice(0, 10), assignee_person_ids: ["film-person"], subtaskProgress: { total: 3, completed: 2 } },
      { id: "film-2", title: "Reply to design feedback", completed: false, synced_at: now.toISOString(), due_date: now.toISOString().slice(0, 10), assignee_person_ids: ["film-person"] },
      { id: "film-3", title: "Send the kickoff invite", completed: false, synced_at: now.toISOString(), due_date: now.toISOString().slice(0, 10), assignee_person_ids: ["film-person"] },
      { id: "film-4", title: "Tidy the shared folder", completed: false, synced_at: now.toISOString(), due_date: now.toISOString().slice(0, 10), assignee_person_ids: ["film-person"] },
      // Older and later work, for the pages that show more than today.
      ...(new URLSearchParams(window.location.search).has("more") ? [
        { id: "film-5", title: "Send the October invoice", completed: false, synced_at: now.toISOString(), due_date: "2026-11-02", assignee_person_ids: ["film-person"] },
        { id: "film-6", title: "Confirm the venue", completed: true, completed_at: "2026-11-03T15:20:00Z", synced_at: now.toISOString(), due_date: "2026-11-03", assignee_person_ids: ["film-person"] },
        { id: "film-7", title: "Book the photographer", completed: false, synced_at: now.toISOString(), due_date: "2026-11-06", assignee_person_ids: ["film-person"] },
      ] : []),
    ] as never,
    evidence:`],
    [/freeform_intent: "Ship a dependable Phase 1 workday loop\."/, 'freeform_intent: new URLSearchParams(window.location.search).get("focus") ?? "Get the launch ready"'],
    // An eight-hour shift: early in the morning clips, nearly done in the last one.
    [/now\.getTime\(\) - 30 \* 60_000/, 'now.getTime() - (kind === "eod_due" ? 475 : 102) * 60_000'],
    [/: 7 \* 60\) \* 60_000/, ": 378) * 60_000"],
    [/report: \{\n\s*id: "debug-report-eod",/, `tasks: result.tasks.map((task, index) => ({ ...task, completed: index < 3 })), report: { id: "debug-report-eod", structured_report: __GUIDE_REPORT__,`],
    [/worktivityObservedAt: null, stale: true, staleAt: new Date\(\)\.toISOString\(\), error: "[^"]*"/, "worktivityObservedAt: null, stale: false, staleAt: null, error: null"],
    [/task_id: "debug-task-1"/g, 'task_id: "film-1"'],
    [/task_id: "debug-task-2"/g, 'task_id: "film-2"'],
    [/Complete the Work OS Phase 1 runtime"/g, 'Finish the launch page"'],
    [/title_snapshot: "Review desktop recovery states"/g, 'title_snapshot: "Reply to design feedback"'],
  ],
  // The sample snapshot has a fixed age, so it always reads as stale.
  "/src/admin/OverviewPage.tsx": [
    [/notifications\.persistent\(ADMIN_OVERVIEW_STALE_KEY/, "if (!import.meta.env.DEV) notifications.persistent(ADMIN_OVERVIEW_STALE_KEY"],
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
    [/created_at: base\.shiftDate \}\] \};/, "created_at: base.shiftDate, synced_at: new Date().toISOString() }] };"],
    // Sending works offline here, and shows the page a sent report leaves behind.
    [/const result = await submitStructuredEod\(reportId, input, idempotencyKey\);/, "const result = { queued: false, report: { ...(reviewDay.report as object), id: reportId, status: \"submitted\", submitted_at: new Date().toISOString() } } as never as Awaited<ReturnType<typeof submitStructuredEod>>; await new Promise((done) => window.setTimeout(done, 260));"],
    [/detailsReady=\{reviewDetailsReady\}/, "detailsReady"],
    [/const result = await saveStructuredEod\(reportId, input\);/, "await new Promise((done) => window.setTimeout(done, 260)); const result = {} as Awaited<ReturnType<typeof saveStructuredEod>>;"],
    // The scenario notice is for whoever is testing, never for a film.
    [/\{debugScenario\.enabled && <Notice/, "{false && <Notice"],
  ],
};

/** The guide films' build: the filming build with one short, friendly day. */
export default mergeConfig(film, defineConfig({
  build: { outDir: "dist-guides" },
  define: { __GUIDE_REPORT__: REPORT },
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
