import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import EodReportDocument from "./EodReportDocument";

const markdown = [
  "# EOD Report: Preview Employee — October 22, 2026",
  "",
  "Role profile: Engineer",
  "Goal: Ship the handoff",
  "Goal source: Employee",
  "Session: 9:00 AM – 5:30 PM",
  "",
  "## Summary",
  "Completed 2 work tasks today, including the handoff and the review.",
  "",
  "## Completed today",
  "- Ship the handoff [Work OS · 3:30 PM]",
  "- Review the queue [Work OS · 4:10 PM]",
  "",
  "## In progress",
  "- 2:00–2:30 PM — Confirmed: Work OS retry screen",
  "",
  "## Blocked",
  "- Awaiting the ops lead's sign-off.",
  "",
  "## Next",
  "- Follow up on the handoff [Work OS]",
  "",
  "## Plan check",
  "- Ship the handoff — completed in the task record; the plan still shows it open.",
  "",
  "## Evidence",
  "- 2 work deliverables · 1 recorded recap.",
  "",
  "## Full record",
  "",
  "### Work completed (2)",
  "- Ship the handoff [Work OS · 3:30 PM]",
  "- Review the queue [Work OS · 4:10 PM]",
  "",
  "### Other tasks (1)",
  "- Choose a walking route — Personal task",
  "",
  "### Activity context (1)",
  "- 2:00–2:30 PM — Confirmed: Work OS retry screen",
  "  The interval moved between Work OS and a local preview that would not load.",
].join("\n");

describe("EodReportDocument", () => {
  it("renders the brief and the full record as one document", () => {
    const markup = renderToStaticMarkup(createElement(EodReportDocument, { markdown }));
    expect(markup).toContain("Completed 2 work tasks today");
    expect(markup).toContain("Ship the handoff");
    expect(markup).toContain("Work OS");
    expect(markup).toContain("3:30 PM");
    expect(markup).toContain("Full record");
    expect(markup).toContain("eod-doc-appendix");
    expect(markup).toContain("eod-doc-title");
    expect(markup).toContain("eod-doc-project");
    expect((markup.match(/<svg/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });

  it("renders a recap continuation as a quiet note, not another fact", () => {
    const markup = renderToStaticMarkup(createElement(EodReportDocument, { markdown }));
    expect(markup).toContain("eod-doc-note");
    expect(markup).toContain("The interval moved between Work OS");
    const note = markup.match(/<li class="eod-doc-note">[\s\S]*?<\/li>/)?.[0] ?? "";
    expect(note).toContain("The interval moved");
    expect(note).not.toContain("eod-doc-title");
  });

  it("keeps personal tasks in the appendix and out of the brief", () => {
    const markup = renderToStaticMarkup(createElement(EodReportDocument, { markdown }));
    expect(markup).toContain("Choose a walking route");
    expect(markup).toContain("Personal task");
    expect(markup).toContain("Other tasks");
  });

  it("composes the brief as a goal card, lead, completed board and status lanes", () => {
    const markup = renderToStaticMarkup(createElement(EodReportDocument, { markdown }));
    expect(markup).toContain("eod-report-goal");
    expect(markup).toContain("Engineer");
    expect(markup).toContain("9:00 AM – 5:30 PM");
    expect(markup).toContain("Ship the handoff");
    expect(markup).toContain("Employee goal");
    expect(markup).toContain("eod-report-lead");
    expect(markup).toContain("eod-report-block eod-report-completed");
    expect(markup).toContain("eod-report-groups is-single");
    expect(markup).toContain("eod-report-group-label");
    expect(markup).toContain("eod-report-lanes");
    expect(markup).toContain("eod-report-lane is-progress");
    expect(markup).toContain("eod-report-lane is-blocked");
    expect(markup).toContain("eod-report-lane is-next");
    expect(markup).toContain("eod-report-extra is-plan");
    expect(markup).not.toContain("eod-doc-dateline");
  });

  it("omits the focus card when the report has no goal", () => {
    const noGoal = markdown.replace("Goal: Ship the handoff\n", "");
    const markup = renderToStaticMarkup(createElement(EodReportDocument, { markdown: noGoal }));
    expect(markup).not.toContain("eod-report-goal");
    expect(markup).toContain("Completed 2 work tasks today");
    expect(markup).toContain("Engineer");
  });

  it("shows every line when a hand-edited report repeats a section", () => {
    const repeated = [
      "## Completed today", "- First outcome", "## Work completed", "- Second outcome",
      "## Evidence", "- First source", "## Evidence", "- Second source",
    ].join("\n");
    const markup = renderToStaticMarkup(createElement(EodReportDocument, { markdown: repeated }));
    for (const text of ["First outcome", "Second outcome", "First source", "Second source"]) expect(markup).toContain(text);
    expect(markup).toContain('<span class="eod-report-count">2</span>');
  });

  it("does not raise an alert for a blocked section that only says nothing is blocked", () => {
    const markup = renderToStaticMarkup(createElement(EodReportDocument, { markdown: "## Blocked\nNo blockers recorded.\n\n## Next\n- Send the note" }));
    expect(markup).toContain("eod-report-lane is-blocked is-clear");
    expect(markup).toContain('<span class="eod-report-lane-count">1</span>');
    expect(markup).not.toContain('<span class="eod-report-lane-count">0</span>');
  });

  it("lists scattered one-off work once instead of a card per project", () => {
    const scattered = ["## Completed today", ...["Alpha", "Beta", "Gamma", "Delta"].map((name) => `- Finish ${name} setup [${name} · 3:30 PM]`)].join("\n");
    const markup = renderToStaticMarkup(createElement(EodReportDocument, { markdown: scattered }));
    expect(markup).not.toContain("eod-report-group-label");
    for (const name of ["Alpha", "Beta", "Gamma", "Delta"]) {
      expect(markup).toContain(`Finish ${name} setup`);
      expect(markup).toContain(`<span class="eod-doc-project">${name}</span>`);
    }
  });

  it("keeps a recorded day to what the report above has not already said", () => {
    const day = [
      "Session: 9:00 AM – 5:30 PM", "", "## Summary", "Closed the handoff.", "",
      "## Completed today", "- Shipped the handoff", "- Recorded only here", "", "## Next", "- Send the note", "",
      "## Plan check", "- One planned task moved", "", "## Full record", "", "### Work completed (1)", "- Ship the handoff [Payments · 4:10 PM]",
    ].join("\n");
    const markup = renderToStaticMarkup(createElement(EodReportDocument, { markdown: day, alreadyShown: ["Closed the handoff.", "Shipped the handoff", "Send the note"] }));
    for (const repeated of ["Closed the handoff.", "Shipped the handoff", "Send the note"]) expect(markup).not.toContain(repeated);
    for (const kept of ["9:00 AM – 5:30 PM", "Recorded only here", "One planned task moved", "Ship the handoff", "4:10 PM"]) expect(markup).toContain(kept);
    expect(markup).not.toContain("eod-report-lead-text");
  });

  it("still shows a recorded day that adds nothing new", () => {
    const markup = renderToStaticMarkup(createElement(EodReportDocument, { markdown: "## Completed today\n- Shipped the handoff", alreadyShown: ["Shipped the handoff"] }));
    expect(markup).toContain("Shipped the handoff");
  });
});
