import type { QueryClient } from "@tanstack/react-query";
import { reportsResponse } from "./adminFixtures";
import { adminKeys, isoDaysAgo, todayIso } from "./data";
import type { WorkOsReportRow } from "./types";

// A report's queue snippet, filed text, and structured reader share one record.
// Each filed example is distinct so the review queue never repeats the same
// summary under different people, and every timestamp stays in order.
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

const LOOM_RECORDING = "https://www.loom.com/share/0123456789abcdef0123456789abcdef";

function stamp(day: string, hour: number, minute: number) {
  return `${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00.000Z`;
}

type RecapSpec = {
  id: string;
  label: string;
  reviewStatus: "confirmed" | "amended" | "inferred";
  headline: string;
  detail: string;
  evidenceCount: number;
  windowStart: [number, number];
  windowEnd: [number, number];
  generatedAt: [number, number];
  reviewedAt: [number, number] | null;
  recordedActivity?: Array<{ description: string; relation: "performed" | "triggered"; url: string | null }>;
  employeeFeedback?: string | null;
  reviewSource?: "employee" | "admin" | "payroll_auto" | null;
};

// Preview-only recap records keep the Recaps tab useful for every pending
// report, with timestamps that fit inside the sample report's timeline.
const recapSpecs: Record<string, RecapSpec[]> = {
  "r-1": [{
    id: "recap-r-1-1",
    label: "7:20–8:10",
    reviewStatus: "confirmed",
    headline: "Worked through the webhook retry test suite and left review comments.",
    detail: "The window shows one drafting block and one review pass; the record does not establish completion.",
    evidenceCount: 6,
    windowStart: [7, 20], windowEnd: [8, 10], generatedAt: [8, 15], reviewedAt: [8, 25],
    recordedActivity: [
      { description: "Pushed commits to wrazy/agent-os", relation: "performed", url: null },
      { description: "CI run on wrazy/agent-os passed", relation: "triggered", url: null },
    ],
    reviewSource: "employee",
  }],
  "r-2": [{
    id: "recap-r-2-1",
    label: "7:45–8:20",
    reviewStatus: "inferred",
    headline: "Drafted the settings IA in Figma with a Notion outline open.",
    detail: "The window shows one drafting block and one review pass; the record does not establish completion.",
    evidenceCount: 5,
    windowStart: [7, 45], windowEnd: [8, 20], generatedAt: [8, 25], reviewedAt: null,
    recordedActivity: [],
  }],
  "r-10": [{
    id: "recap-r-10-1",
    label: "7:20–8:00",
    reviewStatus: "confirmed",
    headline: "Dry-ran the release checklist on staging and recorded the rollback steps.",
    detail: "The window shows a staging checklist pass and environment review; it does not establish task completion.",
    evidenceCount: 4,
    windowStart: [7, 20], windowEnd: [8, 0], generatedAt: [8, 5], reviewedAt: [8, 15],
    recordedActivity: [
      { description: "Reviewed the staging runbook", relation: "performed", url: null },
      { description: "Staging checklist shared with the release lead", relation: "triggered", url: null },
    ],
    reviewSource: "employee",
  }],
  "r-11": [{
    id: "recap-r-11-1",
    label: "7:30–8:15",
    reviewStatus: "amended",
    headline: "Completed an accessibility pass on the composer and corrected the keyboard focus order.",
    detail: "The window shows a composer review and focus-state testing; it does not establish task completion.",
    evidenceCount: 3,
    windowStart: [7, 30], windowEnd: [8, 15], generatedAt: [8, 20], reviewedAt: [8, 30],
    recordedActivity: [{ description: "Committed the composer focus fix", relation: "performed", url: null }],
    employeeFeedback: "The first pass missed the dark-mode focus ring; added it.",
    reviewSource: "employee",
  }],
  "r-12": [{
    id: "recap-r-12-1",
    label: "8:00–8:45",
    reviewStatus: "inferred",
    headline: "Compared weekend support coverage and renewal windows for the vendor shortlist.",
    detail: "The window shows vendor page review and support-plan comparison; it does not establish task completion.",
    evidenceCount: 2,
    windowStart: [8, 0], windowEnd: [8, 45], generatedAt: [8, 50], reviewedAt: null,
    recordedActivity: [],
  }],
};

/** Seeds coherent report-day recaps for the dense review sample without
 * touching any other administration preview state. */
export function seedReviewRecaps(queryClient: QueryClient) {
  for (const row of reviewSamples("dense")) {
    const specs = recapSpecs[row.id];
    if (!specs || !row.person_id) continue;
    const day = row.report_date;
    queryClient.setQueryData(adminKeys.reportIntervals(row.person_id, day), {
      intervals: specs.map((spec) => ({
        id: spec.id,
        label: spec.label,
        reviewStatus: spec.reviewStatus,
        headline: spec.headline,
        detail: spec.detail,
        evidenceCount: spec.evidenceCount,
        recordedActivity: spec.recordedActivity ?? [],
        windowStart: stamp(day, ...spec.windowStart),
        windowEnd: stamp(day, ...spec.windowEnd),
        promptKind: "follow_up",
        generationStatus: "ready",
        employeeFeedback: spec.employeeFeedback ?? null,
        failureReason: null,
        generatedAt: stamp(day, ...spec.generatedAt),
        reviewedAt: spec.reviewedAt ? stamp(day, ...spec.reviewedAt) : null,
        reviewSource: spec.reviewSource ?? null,
        evidenceExpired: false,
        evidence: [],
        personId: row.person_id,
        personName: row.person?.display_name ?? "Unmapped person",
      })),
    });
  }
}

/** Rewrites the base sample into the richer review record: distinct content,
 * coherent timestamps, optional Loom, sourced evidence, and a late submission
 * that still sorts under newer report days. */
export function reviewSamples(state: "dense" | "sparse" | "empty"): WorkOsReportRow[] {
  if (state !== "dense") return [];
  const rows = reportsResponse("").reports;
  const today = todayIso();
  const extras = [
    { id: "r-10", base: "r-6", startOffset: 1, title: "Staging handoff" },
    { id: "r-11", base: "r-3", startOffset: 3, title: "Composer accessibility" },
    { id: "r-12", base: "r-5", startOffset: 7, title: "Vendor shortlist" },
  ] as const;
  // Add the three pending reports on days that do not collide with an existing
  // report for that person. Offsets walk back over the calendar until a free
  // day is found, so a weekend or a date rollover cannot duplicate a person/day.
  for (const extra of extras) {
    const base = rows.find((row) => row.id === extra.base);
    if (!base) continue;
    let offset = extra.startOffset;
    let day = isoDaysAgo(offset);
    while (rows.some((row) => row.person_id === base.person_id && row.report_date === day)) {
      offset += 1;
      day = isoDaysAgo(offset);
    }
    rows.push({
      ...base,
      id: extra.id,
      title: extra.title,
      status: "pending_review",
      report_date: day,
      manager_notes: null,
      reviewed_at: null,
    });
  }
  return rows.map((row) => {
    const [summary, completed, progress, next] = entries[row.id];
    const day = row.report_date;
    const draft = row.status === "draft";
    const created = stamp(day, 8, 0);
    const submitted = draft
      ? null
      : row.id === "r-12"
        ? stamp(today, 7, 15)
        : row.id === "r-1"
          ? stamp(day, 11, 40)
          : stamp(day, 8, 40);
    const reviewed = row.status === "approved" || row.status === "rejected" ? stamp(day, 9, 10) : null;
    const markdown = [
      "# " + row.title, "## Summary", summary, "## Completed today", ...(row.id === "r-1" ? [completed, "Reviewed staging logs with the release team"] : [completed]).map((line) => "- " + line),
      "## In progress", "- " + progress, "## Next", "- " + next,
      "Activity context is descriptive and never proves attendance, productivity, or task completion.",
    ].join("\n\n");
    const done = row.id === "r-1" ? [completed, "Reviewed staging logs with the release team"] : [completed];
    const taskEvidence = {
      source: "tasks",
      label: "Tasks",
      items: done.map((title, index) => ({
        id: row.id + "-work-" + index,
        title,
        meta: "Marked complete",
        kind: "completed",
        at: stamp(day, 7, 35 + index * 10),
        url: null,
        summary: null,
      })),
    };
    const evidence = row.id === "r-1"
      ? [
          taskEvidence,
          {
            source: "github",
            label: "GitHub",
            items: [{
              id: row.id + "-gh-1",
              title: "Pull request #482 · Retry billing webhooks",
              meta: "Performed by the employee · work-os",
              kind: "performed",
              at: stamp(day, 7, 52),
              url: "https://github.com/WrazyAI/work-os/pull/482",
              summary: null,
            }],
          },
          {
            source: "worktivity",
            label: "Worktivity",
            items: [{
              id: row.id + "-recap-1",
              title: "Staging retry checks",
              meta: "Activity context · employee confirmed",
              kind: "recap",
              at: stamp(day, 7, 56),
              url: null,
              summary: "Observed the staging dashboard and retry logs during the check-in.",
            }],
          },
        ]
      : [taskEvidence];
    const loomUrl = row.id === "r-11" ? LOOM_RECORDING : null;
    return {
      ...row,
      markdown,
      submitted_markdown: draft ? null : markdown,
      submitted_at: submitted,
      created_at: created,
      reviewed_at: reviewed,
      loom_url: loomUrl,
      metrics: { completed: done.length },
      manager_notes: row.id === "r-8" ? "Please include the revised wording for the recovery step." : row.manager_notes,
      structured_report: {
        version: 1,
        summary,
        summarySource: row.id === "r-12" ? "assembled" : "otto",
        completed: done,
        inProgress: [progress],
        next: [next],
        evidence,
        loomUrl,
        preparedAt: created,
        source: "scheduled",
        suggestions: { completed: [], inProgress: [], next: [] },
      },
      versions: [
        { id: row.id + "-draft", version_kind: "generated", created_at: created },
        ...(submitted ? [{ id: row.id + "-sent", version_kind: "submitted", created_at: submitted }] : []),
      ],
    };
  });
}
