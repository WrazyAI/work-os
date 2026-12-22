import type { EvidenceRow } from "./evidenceJournal";

/** Controlled Evidence rows for tests and the development preview. Every name,
 * link, and file here is invented; `.test` hosts never resolve. */

export const FIXTURE_DAY = "2026-12-21";
export const FIXTURE_TIMEZONE = "America/New_York";

const event = (occurred_at: string | null, extra: EvidenceRow = {}) => ({ occurred_at, correction_status: "original", evidence_class: "output_evidence", ...extra });

const github = (id: string, at: string, title: string, summary: string, metadata: EvidenceRow, extra: EvidenceRow = {}): EvidenceRow => ({
  id, source: "github", evidence_date: FIXTURE_DAY, evidence_event_id: `event-${id}`, created_at: at,
  title, summary, url: `https://github.test/example/portal/${id}`,
  event: event(at, { metadata: { repository: "example/portal", action: null, ...metadata } }), metrics: { evidenceClass: "output_evidence" }, ...extra,
});

const file = (id: string, at: string, fileName: string, contentType: string, sizeBytes: number, task: { id: string; title: string }, note = ""): EvidenceRow => ({
  id, source: "manual", evidence_date: FIXTURE_DAY, created_at: at, title: `${task.title} — completion evidence`, summary: note || `Attached ${fileName}.`,
  url: `/api/work-os/evidence/${id}/file`, task_id: task.id, task,
  metrics: { evidenceClass: "output_evidence", employeeAttached: true, origin: "task_completion", fileName, contentType, sizeBytes, note },
});

const layoutTask = { id: "task-layout", title: "Review the mobile layout" };
const handoffTask = { id: "task-handoff", title: "Prepare the client handoff" };

/** One ordinary day with every source the server can write. */
export const evidenceDayRows: EvidenceRow[] = [
  github("pr-482", "2026-12-21T21:42:00Z", "Pull request opened: Client portal revisions", "Simplifies the client sign-in flow and improves the mobile layout.", { event: "pull_request", action: "opened" }),
  github("ci-91", "2026-12-21T21:47:00Z", "Workflow success: Portal checks", "The portal checks finished on the sign-in branch.", { event: "workflow_run", action: "completed" }),
  { id: "loom-1", source: "loom", evidence_date: FIXTURE_DAY, created_at: "2026-12-21T21:08:00Z", title: "Portal walkthrough", summary: "The new sign-in flow and account settings.", url: "https://www.loom.test/share/portal-walkthrough", metrics: {} },
  file("file-notes", "2026-12-21T20:36:00Z", "mobile-review.md", "text/markdown", 2_140, layoutTask, "Final notes from the mobile review."),
  { id: "screen-1", source: "worktivity", evidence_date: FIXTURE_DAY, evidence_event_id: "event-screen-1", created_at: "2026-12-21T19:40:00Z", title: "Worktivity screenshot context", summary: "A design tool and a browser were open on portal screens.", metrics: { evidenceClass: "activity_observation" }, event: event("2026-12-21T19:30:00Z", { evidence_class: "activity_observation" }) },
  github("push-7", "2026-12-21T18:12:00Z", "Pushed 2 commits to example/portal", "Updates profile validation and error messages.", { event: "push" }),
  github("pr-477", "2026-12-21T17:20:00Z", "Pull request merged: Account settings update", "The account settings work was merged into main.", { event: "pull_request", action: "closed" }),
  file("file-shot", "2026-12-21T16:45:00Z", "handoff-checklist.png", "image/png", 184_320, handoffTask, "The launch checklist, ready to send."),
  { id: "agent-1", source: "agent", evidence_date: FIXTURE_DAY, created_at: "2026-12-21T15:20:00Z", title: "Progress: Prepare the client handoff", summary: "Collected the open questions for the client.", task_id: handoffTask.id, task: [handoffTask], metrics: { origin: "agent_progress" } },
  { id: "ghl-1", source: "ghl", evidence_date: FIXTURE_DAY, evidence_event_id: "event-ghl-1", created_at: "2026-12-21T15:02:00Z", title: "Call outbound", summary: "A follow-up call about the portal launch.", url: null, metrics: { relation: "performed", evidenceClass: "output_evidence" }, event: [event("2026-12-21T14:58:00Z")] },
  { id: "worktivity-day", source: "worktivity", evidence_date: FIXTURE_DAY, evidence_event_id: "event-day", created_at: "2026-12-21T22:00:00Z", title: "Worktivity activity: Preview Employee", summary: "372 tracked minutes across 5 apps/sites.", metrics: { totalMinutes: 372, topApps: [{ name: "Figma", minutes: 151, productivity: 1 }, { name: "Chrome", minutes: 118, productivity: 2 }, { name: "VS Code", minutes: 74, productivity: 1 }, { name: "Slack", minutes: 29, productivity: 0 }] }, event: event("2026-12-21T12:00:00Z", { evidence_class: "activity_observation" }) },
];

/** Rows that are missing, malformed, corrected, or from retired sources. */
export const evidenceEdgeRows: EvidenceRow[] = [
  { id: "legacy-1", source: "nifty", evidence_date: FIXTURE_DAY, created_at: "2026-10-02T09:00:00Z", title: "Imported task note", summary: "" },
  { id: "unknown-1", source: "field_scanner", evidence_date: FIXTURE_DAY, title: null, summary: null, metrics: null, event: [] },
  { id: "unsafe-1", source: "crm", evidence_date: FIXTURE_DAY, title: "Contact updated", summary: "The link on this record is not a web address.", url: "javascript:alert(1)" },
  github("retracted-1", "2026-12-21T13:05:00Z", "Issue opened: Duplicate report", "Opened twice by mistake.", { event: "issues", action: "opened" }, { event: event("2026-12-21T13:05:00Z", { correction_status: "retracted", metadata: { event: "issues", action: "opened", repository: "example/portal" } }) }),
  github("late-1", "2026-12-21T03:30:00Z", "Pushed 1 commit to example/portal", "Saved late on the evening before.", { event: "push" }),
  github("long-1", "2026-12-21T14:10:00Z", "Pull request opened: Rework the onboarding sequence so returning clients keep their saved preferences, notification choices, and partially completed forms across devices", "A long description. ".repeat(40).trim(), { event: "pull_request", action: "opened" }),
  file("file-zip", "2026-12-21T13:40:00Z", "client-assets-final-version-with-a-very-long-file-name-2026-12-21.zip", "application/zip", 5_600_000, handoffTask),
  file("file-missing", "2026-12-21T13:30:00Z", "missing-report.pdf", "application/pdf", 96_000, handoffTask, "This file is no longer available."),
];

export const evidencePreviousRows: EvidenceRow[] = [
  { id: "previous-1", source: "loom", evidence_date: "2026-12-20", created_at: "2026-12-20T16:00:00Z", title: "Kickoff notes", summary: "A recording of the project brief.", url: "https://www.loom.test/share/kickoff", metrics: {} },
  { id: "previous-2", source: "manual", evidence_date: "2026-12-20", created_at: "2026-12-20T15:00:00Z", title: "Progress: Draft the project brief", summary: "Shared the first draft for comments.", metrics: {} },
];

export function denseEvidenceRows(count: number): EvidenceRow[] {
  return Array.from({ length: count }, (_, index) => {
    const at = new Date(Date.UTC(2026, 11, 21, 13, 0) + index * 150_000).toISOString();
    return index % 5 === 4
      ? { id: `dense-${index}`, source: "worktivity", evidence_date: FIXTURE_DAY, evidence_event_id: `dense-event-${index}`, title: "Worktivity screenshot context", summary: `Browser and editor windows were open (${index + 1}).`, metrics: {}, event: event(at) }
      : github(`dense-${index}`, at, `Pushed ${index % 4 + 1} commits to example/portal`, `Change set ${index + 1}.`, { event: "push" });
  });
}

const FILE_BODIES: Record<string, { type: string; body: string }> = {
  "file-notes": { type: "text/markdown", body: "# Mobile review\n\n- Sign-in fits at 360px\n- Error text wraps correctly\n- **Follow up:** larger touch targets in settings\n" },
};

/** Stands in for the authenticated file route. Missing files reject, exactly
 * as the real request does. */
export async function fixtureEvidenceFile(id: string): Promise<Blob> {
  if (id === "file-shot") {
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 600;
    const context = canvas.getContext("2d");
    if (context) {
      context.fillStyle = "#fffef8"; context.fillRect(0, 0, 960, 600);
      context.fillStyle = "#191b16"; context.font = "700 44px sans-serif"; context.fillText("Launch checklist (sample)", 70, 110);
      context.font = "30px sans-serif";
      ["Copy approved links", "Confirm support hours", "Send the handoff note"].forEach((line, index) => { context.strokeRect(72, 178 + index * 84, 32, 32); context.fillText(line, 128, 206 + index * 84); });
    }
    return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The file could not be loaded."))), "image/png"));
  }
  const found = FILE_BODIES[id];
  if (!found) throw new Error("This file is no longer available.");
  return new Blob([found.body], { type: found.type });
}
