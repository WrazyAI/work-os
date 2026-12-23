import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EodSubmittedReport, submittedEodStatus } from "./EodSubmittedReport";
import { EodReviewView } from "./app/views/EodReviewView";

const props = { status: "submitted" as const, date: "2026-11-04", onAllEods: () => undefined, onToday: () => undefined };

function submittedPage({ queued, failedRefresh, rolledOver = false, withSnapshot = !queued }: { queued: boolean; failedRefresh: boolean; rolledOver?: boolean; withSnapshot?: boolean }) {
  const unusedAction = () => { throw new Error("The receipt must not run a draft action."); };
  const view: Parameters<typeof EodReviewView>[0] = {
    eodDate: props.date,
    submission: { date: props.date, queued, report: withSnapshot ? { id: "filed-report", submitted_at: "2026-11-04T17:00:00Z", submitted_markdown: "Filed handoff notes." } : null },
    eodLanding: false,
    reportDayLoading: false,
    reportDayError: failedRefresh,
    reviewSubmittedStatus: "submitted",
    reviewDay: {
      at: "2026-11-04T17:00:00Z",
      shiftDate: rolledOver ? "2026-11-05" : props.date,
      shift: null,
      prompt: { kind: null, nextPromptAt: null, required: false, reason: "" },
      tasks: [],
      evidence: [],
      proposals: [],
      report: { id: rolledOver ? "next-report" : "filed-report", submitted_markdown: rolledOver ? null : "Filed handoff notes.", markdown: "Old draft." },
      session: null,
      plan: null,
    },
    visibleDay: null,
    eodGate: null,
    eodPreparing: null,
    eodDraft: null,
    eodRedrafting: false,
    eodClockedOut: true,
    screenshotGallery: null,
    eodScreenshotNotice: null,
    reviewShiftOpen: false,
    outstandingDays: [],
    busy: false,
    detailsReady: true,
    onClearEodDate: props.onAllEods,
    onRetryReportDay: unusedAction,
    onShowAllEods: props.onAllEods,
    onOpenView: props.onToday,
    onOpenNotifications: unusedAction,
    onSelectOutstandingDay: unusedAction,
    onRetryEodGate: unusedAction,
    onDraftAnyway: unusedAction,
    onLoomPreview: unusedAction,
    onLoomDraft: unusedAction,
    onRedraft: unusedAction,
    onDeleteDraft: unusedAction,
    onRefine: unusedAction,
    onSubmit: unusedAction,
    onStructuredSave: unusedAction,
    onStructuredSummary: unusedAction,
    onStructuredSubmit: unusedAction,
    onReloadStructured: unusedAction,
    onResetSubmitted: props.onAllEods,
    onHideLanding: unusedAction,
    onCreateDraft: unusedAction,
  } as unknown as Parameters<typeof EodReviewView>[0];
  return renderToStaticMarkup(createElement(EodReviewView, view));
}

describe("submitted EOD review", () => {
  it("keeps the filed receipt visible if the subsequent detail refresh fails", () => {
    const html = submittedPage({ queued: false, failedRefresh: true });
    expect(html).toContain("EOD submitted");
    expect(html).toContain("Filed handoff notes.");
    expect(html).not.toContain("Old draft.");
    expect(html).not.toContain("That day could not be loaded");
  });

  it("displays an offline submission as queued", () => {
    const html = submittedPage({ queued: true, failedRefresh: false });
    expect(html).toContain("EOD queued");
    expect(html).not.toContain("Filed handoff notes.");
    expect(html).not.toContain("with your manager");
  });

  it("keeps the submitted day and snapshot if the workspace rolls into the next day", () => {
    const html = submittedPage({ queued: false, failedRefresh: false, rolledOver: true });
    expect(html).toContain("Wednesday, November 4");
    expect(html).toContain("Filed handoff notes.");
    expect(html).not.toContain("Old draft.");
  });

  it("does not show cached report text when the submission response has no filed snapshot", () => {
    const html = submittedPage({ queued: false, failedRefresh: false, withSnapshot: false });
    expect(html).toContain("EOD submitted");
    expect(html).not.toContain("Filed handoff notes.");
    expect(html).not.toContain("Old draft.");
  });

  it.each([
    [{ status: "submitted" }, "submitted"],
    [{ status: "approved" }, "approved"],
    [{ submitted_at: "2026-11-04T17:00:00Z" }, "submitted"],
    [{ status: "draft" }, null],
    [{ status: "rejected", submitted_at: "2026-11-04T17:00:00Z" }, null],
    [null, null],
  ])("selects the read-only state from the report %j", (report, expected) => {
    expect(submittedEodStatus(report)).toBe(expected);
  });

  it("owns the page with confirmation, navigation and the actual read-only report", () => {
    const html = renderToStaticMarkup(createElement(EodSubmittedReport, {
      ...props,
      markdown: "## Summary\nShipped the handoff.\n\n## Completed today\n- Publish checklist [Operations · 4:10 PM]\n\n## Full record\n### Other tasks\n- Update notes",
    }));
    expect(html).toContain("EOD submitted");
    expect(html).toContain("with your manager");
    expect(html).toContain("Wednesday, November 4");
    expect(html).toContain("All EODs");
    expect(html).toContain("Return to today");
    expect(html).toContain('aria-label="End-of-day report"');
    expect(html).toContain("Shipped the handoff.");
    expect(html).toContain("Publish checklist");
    expect(html).toContain("Full record");
    expect(html).toContain("checked-moment");
    expect(html).not.toMatch(/textarea|contenteditable|Submit EOD|Refine draft|Prepare today/);
  });

  it("renders the structured brief and keeps the full recorded day behind a disclosure", () => {
    const html = renderToStaticMarkup(createElement(EodSubmittedReport, {
      ...props,
      markdown: "## Summary\nThe full deterministic record.\n\n## Full record\n### Other tasks\n- Appendix row",
      report: {
        structured_report: {
          version: 1,
          summary: "A day of finished threads. The settlement reconciliation closed.",
          summarySource: "otto",
          completed: ["Reconcile September settlements", "Ship the handoff checklist"],
          inProgress: ["Companion approvals review"],
          next: ["Update the intake checklist"],
          suggestions: { completed: [], inProgress: [], next: [] },
          evidence: [{ source: "tasks", label: "Tasks", items: [{ id: "t1", title: "Reconcile September settlements", summary: null, meta: "Payments · completed by you", url: null, at: "2026-11-04T15:30:00Z", kind: "completed" }] }],
          loomUrl: null,
        },
      },
    }));
    expect(html).toContain("Otto · written from your entries and recorded activity");
    expect(html).toContain("Reconcile September settlements");
    expect(html).toContain("Companion approvals review");
    expect(html).toContain("Full recorded day");
    expect(html).toContain("Appendix row");
    expect(html).not.toMatch(/textarea|contenteditable/);
    expect(html).not.toContain("Submit for review");
  });

  it("keeps a structured brief readable when the markdown text is unavailable", () => {
    const html = renderToStaticMarkup(createElement(EodSubmittedReport, {
      ...props,
      report: {
        structured_report: {
          version: 1,
          summary: "A finished day.",
          summarySource: "otto",
          completed: ["Shipped the handoff"],
          inProgress: ["Review is open"],
          next: ["Send the note"],
          suggestions: { completed: [], inProgress: [], next: [] },
          evidence: [],
          loomUrl: null,
        },
      },
    }));
    expect(html).toContain("A finished day.");
    expect(html).toContain("Shipped the handoff");
    expect(html).not.toContain("text is not available");
  });

  it("distinguishes an approved report from an awaiting-review report", () => {
    const html = renderToStaticMarkup(createElement(EodSubmittedReport, { ...props, status: "approved" }));
    expect(html).toContain("EOD approved");
    expect(html).toContain("approved by your manager");
    expect(html).not.toContain("with your manager");
  });

  it("keeps an employee's plain-text submission readable instead of an empty preview", () => {
    const html = renderToStaticMarkup(createElement(EodSubmittedReport, { ...props, markdown: "Finished the handoff.\nWaiting for review. <script>untrusted</script>" }));
    expect(html).toContain("Finished the handoff.");
    expect(html).toContain("Waiting for review.");
    expect(html).toContain("&lt;script&gt;untrusted&lt;/script&gt;");
    expect(html).not.toContain("Nothing to preview yet");
  });

  it("preserves every line of a customized report behind the read-only text disclosure", () => {
    const html = renderToStaticMarkup(createElement(EodSubmittedReport, { ...props, markdown: "## Summary\nFirst update\nSecond update" }));
    expect(html).toContain("Report text");
    expect(html).toContain("Second update");
    expect(html).not.toContain("textarea");
  });

  it("shows an appendix-only report as text rather than an empty structured preview", () => {
    const html = renderToStaticMarkup(createElement(EodSubmittedReport, { ...props, markdown: "## Full record\n### Other tasks\n- Update notes" }));
    expect(html).toContain("Update notes");
    expect(html).not.toContain("Nothing to preview yet");
  });

  it.each([undefined, null, "", "   "])("does not invent a report when markdown is %j", (markdown) => {
    const html = renderToStaticMarkup(createElement(EodSubmittedReport, { ...props, markdown }));
    expect(html).toContain("EOD submitted");
    expect(html).toContain("The submitted report’s text is not available in this view.");
    expect(html).not.toContain('aria-label="End-of-day report"');
    expect(html).not.toContain("Nothing to preview");
  });

  it("marks a note left before a resubmission as earlier feedback", () => {
    const page = (report: Record<string, unknown>) => renderToStaticMarkup(createElement(EodSubmittedReport, { ...props, markdown: "Notes.", report }));
    const waiting = page({ status: "pending_review", manager_notes: "Add the staging plan.", reviewed_at: null });
    expect(waiting).toContain("Earlier feedback");
    expect(waiting).toContain("From before you resubmitted");
    expect(waiting).toContain('aria-label="Earlier feedback"');
    expect(page({ status: "pending_review", manager_notes: "Add the staging plan.", reviewed_at: "2026-11-05T09:00:00Z" })).toContain("Manager feedback");
  });

  it("states the report date once", () => {
    const html = renderToStaticMarkup(createElement(EodSubmittedReport, { ...props, markdown: "Notes." }));
    expect(html.match(/<time/g)).toHaveLength(1);
  });
});

describe("loading another day's EOD", () => {
  const base = { eodDate: "2026-12-22", submission: null, eodLanding: false, reviewSubmittedStatus: null, reviewDay: null, visibleDay: null, eodGate: null, eodPreparing: null, eodDraft: null, eodRedrafting: false, reportDayLoading: false, reportDayError: false, detailsReady: false, outstandingDays: [], screenshotGallery: null };
  const page = (props: Record<string, unknown>) => renderToStaticMarkup(createElement(EodReviewView, { ...base, ...props } as unknown as Parameters<typeof EodReviewView>[0]));

  it("says what is being read, then that it is trying again", () => {
    expect(page({ reportDayLoading: true })).toContain("Reading your tasks, recorded work, and report.");
    expect(page({ reportDayLoading: true, reportDayRetrying: true })).toContain("Trying once more.");
  });

  it("explains a day that got no answer without blaming the saved report", () => {
    const html = page({ reportDayError: true, reportDayFailureStatus: null });
    expect(html).toContain("That day could not be loaded");
    expect(html).toContain("saved report is not affected");
  });

  it("shows counted frames while the analysis runs", () => {
    const html = page({ eodPreparing: { date: "2026-12-22", analyzed: 12, total: 40, pending: 28, failed: 0 } });
    expect(html).toContain("12 of 40 frames analyzed. Reading the next 6.");
    expect(html).toContain('role="progressbar"');
  });
});
