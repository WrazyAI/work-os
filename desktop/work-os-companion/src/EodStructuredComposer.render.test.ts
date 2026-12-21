import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EodStructuredComposer } from "./EodStructuredComposer";

const structured = {
  version: 1 as const,
  summary: "",
  summaryGeneratedAt: null,
  summarySource: null,
  summarySignature: null,
  completed: [],
  inProgress: [],
  next: [],
  suggestions: {
    completed: ["Reconcile September settlements"],
    inProgress: ["Companion approvals"],
    next: ["Update the checklist"],
  },
  evidence: [
    {
      source: "tasks",
      label: "Tasks",
      items: [
        { id: "t1", title: "Reconcile September settlements", summary: null, meta: "Payments · 3:30 PM", url: null, at: "2026-11-25T15:30:00.000Z", kind: "completed" },
      ],
    },
  ],
  loomUrl: null,
  preparedAt: "2026-11-25T16:50:00.000Z",
  source: "scheduled" as const,
};

const base = {
  reportId: "r-1",
  structured,
  onSave: async () => "saved" as const,
  onWriteSummary: async () => ({ source: "otto" as const }),
  onSubmit: async () => "saved" as const,
  onRedraft: () => undefined,
  onDelete: () => undefined,
};

describe("EodStructuredComposer", () => {
  it("does not count the optional Loom editor as a recorded source", () => {
    const markup = renderToStaticMarkup(createElement(EodStructuredComposer, {
      ...base,
      structured: { ...structured, evidence: [] },
    }));
    expect(markup).toContain("No recorded sources");
  });

  it("shows progress and the first question with one editable section", () => {
    const markup = renderToStaticMarkup(createElement(EodStructuredComposer, base));
    expect(markup).toContain("0 of 3 sections filled");
    expect(markup).toContain("What did you finish today?");
    expect(markup).not.toContain("Step 1 of 3");
    expect(markup).not.toContain("Name the work you finished.");
    expect(markup).toContain('aria-label="Completed line 1"');
    expect(markup).not.toContain('aria-label="In progress line 1"');
    expect(markup).toContain('maxLength="240"');
    expect(markup).not.toContain("Submit for review");
  });

  it("keeps a stale summary out of the guided draft", () => {
    const markup = renderToStaticMarkup(createElement(EodStructuredComposer, {
      ...base,
      structured: { ...structured, completed: ["Shipped the handoff"], inProgress: ["Review is open"], next: ["Send the note"], summary: "Old draft summary", summarySignature: "old" },
    }));
    expect(markup).toContain("3 of 3 sections filled");
    expect(markup).not.toContain("Old draft summary");
    expect(markup).not.toContain("Submit for review");
  });

  it("surfaces manager feedback on a returned report", () => {
    const markup = renderToStaticMarkup(createElement(EodStructuredComposer, {
      ...base,
      returnedFeedback: {
        managerNotes: "Add the staging plan before resubmitting.",
        reviewedAt: "2026-09-15T09:10:00.000Z",
      },
    }));
    expect(markup).toContain("Changes requested");
    expect(markup).toContain("Add the staging plan before resubmitting.");
    expect(markup).toContain("eod-guided-feedback");
  });
});
