import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EodLetterComposer, eodDayRecordRows } from "./EodLetterComposer";
import { formatWorkOsDay } from "./dateFormat";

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
  reportDate: "2026-09-14",
  authorName: "Amara Okafor",
  structured,
  onSave: async () => "saved" as const,
  onWriteSummary: async () => ({ source: "otto" as const }),
  onSubmit: async () => "saved" as const,
  onRedraft: () => undefined,
  onDelete: () => undefined,
};

describe("EodLetterComposer", () => {
  it("presents the three numbered sections together on one Letter sheet", () => {
    const markup = renderToStaticMarkup(createElement(EodLetterComposer, base));
    expect(markup).toContain("eod-letter");
    expect(markup).toContain("Daily report / Draft");
    expect(markup).toContain(formatWorkOsDay("2026-09-14", { weekday: "long" }));
    expect(markup).toContain("Amara Okafor");
    expect(markup).toContain("Manager");
    expect(markup).toContain("eod-letter-stamp");
    expect(markup).toContain("01");
    expect(markup).toContain("02");
    expect(markup).toContain("03");
    expect(markup).toContain("Completed");
    expect(markup).toContain("In progress");
    expect(markup).toContain("Next");
    expect(markup).toContain('aria-label="Completed line 1"');
    expect(markup).toContain('aria-label="In progress line 1"');
    expect(markup).toContain('aria-label="Next line 1"');
    expect(markup).toContain('maxLength="240"');
    expect(markup).toContain("0 of 3 sections filled");
    expect(markup).toContain("Review report");
    expect(markup).not.toContain("Submit for review");
  });

  it("keeps suggestions collapsed and lightweight by default", () => {
    const markup = renderToStaticMarkup(createElement(EodLetterComposer, base));
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).not.toContain("eod-letter-suggest-panel");
    expect(markup).not.toContain("Choose a line to add");
  });

  it("builds day-record rows from the real evidence groups and counts", () => {
    const markup = renderToStaticMarkup(createElement(EodLetterComposer, {
      ...base,
      loomEnabled: false,
      structured: {
        ...structured,
        evidence: [
          {
            source: "tasks",
            label: "Tasks",
            items: [
              { id: "t1", title: "Ship the handoff", summary: null, meta: null, url: null, at: null, kind: "completed" },
              { id: "t2", title: "Update the plan", summary: null, meta: null, url: null, at: null, kind: "completed" },
            ],
          },
          {
            source: "worktivity",
            label: "Worktivity",
            items: [{ id: "r1", title: "Settlement review", summary: "Reviewed the ledger.", meta: "2:00–2:30 PM", url: null, at: null, kind: "recap" }],
          },
        ],
      },
    }));
    expect(markup).toContain("Day record");
    expect(markup).toContain("Tasks completed");
    expect(markup).toContain("Recaps");
    expect(markup).toContain("eod-letter-record-row");
    expect(markup).not.toContain("Loom video");
  });

  it("does not count the optional Loom editor as recorded evidence and shows Loom only when enabled", () => {
    const withLoom = renderToStaticMarkup(createElement(EodLetterComposer, {
      ...base,
      loomEnabled: true,
      structured: { ...structured, evidence: [] },
    }));
    expect(withLoom).toContain("Add Loom video");
    expect(withLoom).toContain("No recorded evidence for this day.");
    const attached = renderToStaticMarkup(createElement(EodLetterComposer, {
      ...base,
      loomEnabled: true,
      structured: { ...structured, loomUrl: "https://www.loom.com/share/6f2a9c4b8e1d4f5a6b7c8d9e0f1a2b3c" },
    }));
    expect(attached).toContain("Edit Loom video");
  });

  it("labels completed task rows accurately and merges duplicate sources", () => {
    const rows = eodDayRecordRows([
      { source: "tasks", label: "Tasks", items: [
        { id: "a", title: "One", summary: null, meta: null, url: null, at: null, kind: "completed" },
        { id: "b", title: "Two", summary: null, meta: null, url: null, at: null, kind: "carried" },
      ] },
      { source: "tasks", label: "Tasks", items: [
        { id: "c", title: "Three", summary: null, meta: null, url: null, at: null, kind: "completed" },
      ] },
      { source: "github", label: "GitHub", items: [
        { id: "g", title: "PR", summary: null, meta: null, url: null, at: null, kind: "performed" },
      ] },
    ]);
    expect(rows.map((row) => [row.label, row.count, row.source])).toEqual([
      ["Tasks", 3, "tasks"],
      ["GitHub", 1, "github"],
    ]);
    expect(eodDayRecordRows([
      { source: "worktivity", label: "Worktivity", items: [
        { id: "r", title: "Recap", summary: null, meta: null, url: null, at: null, kind: "recap" },
      ] },
    ])[0]).toMatchObject({ label: "Recaps", count: 1 });
  });

  it("surfaces manager feedback on a returned report", () => {
    const markup = renderToStaticMarkup(createElement(EodLetterComposer, {
      ...base,
      returnedFeedback: {
        managerNotes: "Add the staging plan before resubmitting.",
        reviewedAt: "2026-09-15T09:10:00.000Z",
      },
    }));
    expect(markup).toContain("Changes requested");
    expect(markup).toContain("Add the staging plan before resubmitting.");
    expect(markup).toContain("eod-letter-feedback");
  });

  it("never shows a stale summary as ready in the editable letter", () => {
    const markup = renderToStaticMarkup(createElement(EodLetterComposer, {
      ...base,
      structured: {
        ...structured,
        completed: ["Shipped the handoff"],
        inProgress: ["Review is open"],
        next: ["Send the note"],
        summary: "Old draft summary",
        summarySignature: "old",
      },
    }));
    expect(markup).toContain("3 of 3 sections filled");
    expect(markup).not.toContain("Old draft summary");
    expect(markup).toContain("Summary needs a rewrite after your edits.");
    expect(markup).not.toContain("Submit for review");
  });
});
