import { reportsResponse } from "./adminFixtures";
import { isoDaysAgo } from "./data";
import type { WorkOsReportRow } from "./types";

// A report's queue snippet, filed text, and structured reader share one record.
const entries: Record<string, [string, string, string, string]> = {
  "r-1": ["Shipped retry handling for failed billing webhooks and checked the staging logs.", "Added backoff for temporary delivery failures", "Isolating one intermittent test failure", "Run the final delivery check with Operations"],
  "r-2": ["Reorganized account settings so people can find profile and notification controls together.", "Mapped the existing settings screens", "Checking labels with the support team", "Test the new navigation on a narrow screen"],
  "r-3": ["Verified that duplicate webhook deliveries leave just one billing entry.", "Added a regression test for duplicate events", "Checking slow responses", "Document the retry limits"],
  "r-4": ["Staging access is still blocked. The release checklist is ready for a second pass.", "Documented the missing permissions", "Waiting for access to the staging project", "Confirm the access owner and retry the deploy"],
  "r-5": ["Compared vendor coverage and renewal terms.", "Collected three proposals", "Checking regional support", "Review the shortlist with Finance"],
  "r-6": ["Rebuilt the search index and checked the migrated records.", "Finished the search backfill", "Monitoring query latency", "Review the slowest queries"],
  "r-7": ["Refined the account menu after a usability walkthrough.", "Updated the profile flow", "Checking keyboard order", "Share the revised screens"],
  "r-8": ["Revised the copy for account permissions.", "Removed duplicate field descriptions", "Reviewing the recovery flow", "Confirm the wording with Support"],
  "r-9": ["Checked the remaining account mappings.", "Identified two duplicate records", "Comparing account IDs", "Confirm the active records"],
  "r-10": ["Updated the release checklist after a dry run on staging.", "Verified rollback steps", "Checking environment settings", "Run the checklist with the release lead"],
  "r-11": ["Finished the first accessibility pass on the composer.", "Corrected the keyboard sequence", "Testing contrast in dark mode", "Review remaining focus states"],
  "r-12": ["Compared the final vendor shortlist with the support team.", "Confirmed weekend support coverage", "Checking the renewal window", "Send the comparison to Finance"],
};

export function reviewSamples(state: "dense" | "sparse" | "empty"): WorkOsReportRow[] {
  if (state !== "dense") return [];
  const rows = reportsResponse("").reports;
  const extras = [
    { id: "r-10", base: "r-6", date: isoDaysAgo(1), title: "Staging handoff" },
    { id: "r-11", base: "r-3", date: isoDaysAgo(3), title: "Composer accessibility" },
    { id: "r-12", base: "r-5", date: isoDaysAgo(7), title: "Vendor shortlist" },
  ];
  for (const extra of extras) {
    const base = rows.find(row => row.id === extra.base)!;
    rows.push({ ...base, id: extra.id, title: extra.title, status: "pending_review", report_date: extra.date,
      manager_notes: null, reviewed_at: null });
  }
  return rows.map(row => {
    const [summary, completed, progress, next] = entries[row.id];
    const day = row.report_date;
    const draft = row.status === "draft";
    const created = day + "T08:00:00Z";
    const submitted = draft ? null : day + (row.id === "r-1" ? "T11:40:00Z" : "T08:40:00Z");
    const done = row.id === "r-1" ? [completed, "Reviewed staging logs with the release team"] : [completed];
    const markdown = [
      "# " + row.title, "## Summary", summary, "## Completed today", ...done.map(line => "- " + line),
      "## In progress", "- " + progress, "## Next", "- " + next,
      "Activity context is descriptive and never proves attendance, productivity, or task completion.",
    ].join("\n\n");
    const evidence = [{
      source: "tasks", label: "Tasks", items: done.map((title, index) => ({
        id: row.id + "-work-" + index, title, meta: "Marked complete", kind: "completed", at: created, url: null, summary: null,
      })),
    }];
    return {
      ...row, markdown, submitted_markdown: draft ? null : markdown, submitted_at: submitted, created_at: created,
      metrics: { completed: done.length },
      manager_notes: row.id === "r-8" ? "Please include the revised wording for the recovery step." : row.manager_notes,
      structured_report: { version: 1, summary, summarySource: null, completed: done, inProgress: [progress],
        next: [next], evidence, preparedAt: created, source: "scheduled", suggestions: { completed: [], inProgress: [], next: [] } },
      versions: [
        { id: row.id + "-draft", version_kind: "generated", created_at: created },
        ...(submitted ? [{ id: row.id + "-sent", version_kind: "submitted", created_at: submitted }] : []),
      ],
    };
  });
}
