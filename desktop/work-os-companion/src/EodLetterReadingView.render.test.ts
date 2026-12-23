import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EodLetterReadingView } from "./EodLetterReadingView";

const report = {
  version: 1 as const,
  summary: "A day of finished threads. The settlement reconciliation closed and the handoff is ready for review.",
  summaryGeneratedAt: "2026-09-14T17:01:00.000Z",
  summarySource: "otto" as const,
  summarySignature: "current",
  completed: ["Reconcile September settlements", "Ship the handoff checklist"],
  inProgress: ["Companion approvals review"],
  next: ["Update the intake checklist"],
  suggestions: { completed: [], inProgress: [], next: [] },
  evidence: [
    {
      source: "tasks",
      label: "Tasks",
      items: [
        { id: "t1", title: "Reconcile September settlements", summary: null, meta: "Payments · completed by you", url: null, at: "2026-09-14T15:30:00.000Z", kind: "completed" },
        { id: "t2", title: "Ship the handoff checklist", summary: null, meta: "Payments · completed by you", url: null, at: "2026-09-14T16:10:00.000Z", kind: "completed" },
      ],
    },
    {
      source: "github",
      label: "GitHub",
      items: [
        { id: "g1", title: "Pull request #482 · Reconcile Q4 supplier ledger", summary: null, meta: "Performed by you · work-os", url: "https://github.com/WrazyAI/work-os/pull/482", at: "2026-09-14T16:12:00.000Z", kind: "performed" },
      ],
    },
  ],
  loomUrl: "https://www.loom.com/share/6f2a9c4b8e1d4f5a6b7c8d9e0f1a2b3c",
  preparedAt: "2026-09-14T16:50:00.000Z",
  source: "scheduled" as const,
};

describe("EodLetterReadingView", () => {
  it("sets the finished report as an editorial day report", () => {
    const html = renderToStaticMarkup(createElement(EodLetterReadingView, { report }));
    expect(html).toContain("eod-letter-reading");
    expect(html).toContain("eod-report");
    expect(html).toContain("eod-report-lead");
    expect(html).toContain("A day of finished threads.");
    expect(html).toContain("Otto · written from your entries and recorded activity");
    expect(html).toContain("eod-report-completed");
    expect(html).toContain("eod-report-task-list");
    expect(html).toContain("eod-report-lanes");
    expect(html).toContain("eod-report-lane is-progress");
    expect(html).toContain("eod-report-lane is-next");
    expect(html).not.toContain("eod-letter-reading-summary");
    expect(html).toContain("Completed today");
    expect(html).toContain("In progress");
    expect(html).toContain("Next");
    expect(html).toContain("Reconcile September settlements");
    expect(html).toContain("Loom recording attached");
    expect(html).not.toMatch(/<(input|textarea)\b|contenteditable/i);
    expect(html).not.toContain("Submit for review");
    expect(html).not.toContain("Refresh summary");
  });

  it("starts recorded evidence collapsed and keeps source marks and links", () => {
    const html = renderToStaticMarkup(createElement(EodLetterReadingView, { report }));
    expect(html).toContain("Recorded evidence");
    expect(html).toContain("2 records");
    expect(html).toContain("1 record");
    expect(html).toContain("github-mark.svg");
    expect(html).toContain("loom-mark.png");
    expect(html.match(/<details\b/g)).toHaveLength(2);
    expect(html).not.toMatch(/<details\b[^>]*\bopen(?:=|\s|>)/);
    expect(html).toContain("Pull request #482");
  });

  it("keeps the full record behind the supplied disclosure", () => {
    const html = renderToStaticMarkup(createElement(EodLetterReadingView, {
      report,
      fullRecord: createElement("details", null, createElement("summary", null, "Full recorded day"), createElement("p", null, "Appendix row")),
    }));
    expect(html).toContain("Full recorded day");
    expect(html).toContain("Appendix row");
  });

  it("does not invent a summary or empty section copy when fields are sparse", () => {
    const html = renderToStaticMarkup(createElement(EodLetterReadingView, {
      report: { ...report, summary: "", completed: [], inProgress: [], next: [], evidence: [], loomUrl: null },
    }));
    expect(html).toContain("No summary was written.");
    expect(html).toContain("No entry recorded.");
    expect(html).toContain("No evidence was recorded for this report.");
    expect(html).not.toContain("Loom recording attached");
  });

  it("credits the employee only for a summary the report shows they wrote", () => {
    const page = (summarySignature: string | null) => renderToStaticMarkup(createElement(EodLetterReadingView, { report: { ...report, summarySource: null, summarySignature } }));
    expect(page("current")).toContain("Written by you");
    // Imported and older reports carry no signature, so their author is unknown.
    expect(page(null)).toContain("Summary from your report");
    expect(page(null)).not.toContain("Written by you");
  });
});
