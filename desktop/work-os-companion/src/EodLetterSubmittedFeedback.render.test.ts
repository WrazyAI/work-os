import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EodSubmittedReport } from "./EodSubmittedReport";
import { formatWorkOsDateTime } from "./dateFormat";

const structured = {
  version: 1 as const,
  summary: "A finished day.",
  summarySource: "otto" as const,
  completed: ["Shipped the handoff"],
  inProgress: ["Review is open"],
  next: ["Send the note"],
  suggestions: { completed: [], inProgress: [], next: [] },
  evidence: [{ source: "tasks", label: "Tasks", items: [{ id: "t1", title: "Ship the handoff", summary: null, meta: "Payments", url: null, at: null, kind: "completed" }] }],
  loomUrl: "https://www.loom.com/share/6f2a9c4b8e1d4f5a6b7c8d9e0f1a2b3c",
};

describe("EodSubmittedReport Letter feedback", () => {
  it("shows approved manager notes and review provenance as notes, not an error", () => {
    const html = renderToStaticMarkup(createElement(EodSubmittedReport, {
      status: "approved",
      date: "2026-09-14",
      authorName: "Amara Okafor",
      report: {
        id: "r-1",
        status: "approved",
        reviewed_at: "2026-09-15T09:10:00.000Z",
        manager_notes: "Clear and complete — thank you.",
        structured_report: structured,
      },
      markdown: "",
      onAllEods: () => undefined,
      onToday: () => undefined,
    }));
    expect(html).toContain("eod-letter-reading-page");
    expect(html).toContain("Amara Okafor");
    expect(html).toContain("EOD approved");
    expect(html).toContain("Manager notes");
    expect(html).toContain("Clear and complete — thank you.");
    expect(html).toContain("eod-letter-feedback is-approved");
    expect(html).toContain(`Reviewed ${formatWorkOsDateTime("2026-09-15T09:10:00.000Z")}`);
    expect(html).toContain("Loom recording attached");
  });

  it("does not render manager feedback when the report carries none", () => {
    const html = renderToStaticMarkup(createElement(EodSubmittedReport, {
      status: "submitted",
      date: "2026-09-14",
      report: { id: "r-2", status: "pending_review", structured_report: structured },
      markdown: "",
      onAllEods: () => undefined,
      onToday: () => undefined,
    }));
    expect(html).toContain("EOD submitted");
    expect(html).not.toContain("Manager notes");
    expect(html).not.toContain("Manager feedback");
  });
});
