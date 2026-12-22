import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EodLetterArchive } from "./EodLetterArchive";
import { formatWorkOsLetterDate } from "./dateFormat";
import type { EodReportHistoryRow, OutstandingEodDay } from "./types";

const today = "2026-09-15";
const reports: EodReportHistoryRow[] = [
  {
    id: "r-today", date: "2026-09-15", status: "pending_review", title: "EOD Report: Amara Okafor — September 15, 2026",
    summary: "Closed the settlement handoff and reviewed the intake checklist.", summarySource: "otto",
    completed: 2, inProgress: 1, next: 1, submittedAt: "2026-09-15T17:00:00.000Z", reviewedAt: null,
    managerNotes: null, structured: true, hasLoom: false,
  },
  {
    id: "r-approved", date: "2026-09-14", status: "approved", title: "EOD Report: Amara Okafor — September 14, 2026",
    summary: "A finished day of reconciliation and review.", summarySource: "otto",
    completed: 3, inProgress: 1, next: 1, submittedAt: "2026-09-14T17:00:00.000Z", reviewedAt: "2026-09-15T09:10:00.000Z",
    managerNotes: "Clear record — thank you.", structured: true, hasLoom: true,
  },
  {
    id: "r-returned", date: "2026-09-11", status: "rejected", title: "EOD Report: Amara Okafor — September 11, 2026",
    summary: "Worked through the pricing notes and provider follow-ups.", summarySource: "otto",
    completed: 2, inProgress: 1, next: 1, submittedAt: "2026-09-11T17:00:00.000Z", reviewedAt: "2026-09-12T09:10:00.000Z",
    managerNotes: "Add the staging plan before resubmitting.", structured: true, hasLoom: false,
  },
];
const outstanding: OutstandingEodDay[] = [
  { date: "2026-09-10", status: "changes_requested", reportId: "r-10", observedMinutes: 306, completedTasks: 7, hasPlan: true },
  { date: "2026-09-08", status: "no_draft", reportId: null, observedMinutes: 319, completedTasks: 4, hasPlan: true },
];

const base = {
  todayDate: today,
  selectedDate: null,
  todayReportStatus: null as EodReportHistoryRow["status"] | null,
  history: { reports },
  historyLoading: false,
  historyError: false,
  outstandingDays: outstanding,
  outstandingLoading: false,
  outstandingError: false,
  shiftOpen: false,
  busy: false,
  redrafting: false,
  authorName: "Amara Okafor",
  onRetryHistory: () => undefined,
  onRetryOutstanding: () => undefined,
  historyHasMore: true,
  onLoadMoreHistory: () => undefined,
  onSelectReport: () => undefined,
  onSelectOutstandingDay: () => undefined,
  onSelectDate: () => undefined,
  onCreateDraft: () => undefined,
  onOpenToday: () => undefined,
  onOpenView: () => undefined,
  onOpenNotifications: () => undefined,
};

describe("EodLetterArchive", () => {
  it("lays the archive out as a Letter sheet with statuses, previews and feedback", () => {
    const html = renderToStaticMarkup(createElement(EodLetterArchive, base));
    expect(html).toContain("Your EODs");
    expect(html).toContain("eod-letter-stamp");
    expect(html).toContain("eod-letter-archive-row");
    expect(html).toContain("Pending review");
    expect(html).toContain("Approved");
    expect(html).toContain("Changes requested");
    expect(html).toContain("Closed the settlement handoff");
    expect(html).toContain("Add the staging plan before resubmitting.");
    expect(html).toContain("Address feedback");
    expect(html).toContain("September 2026");
    expect(html).toContain("Report date");
  });

  it("lists outstanding earlier days and opens the report date picker", () => {
    const html = renderToStaticMarkup(createElement(EodLetterArchive, base));
    expect(html).toContain("Earlier days");
    expect(html).toContain("Changes requested");
    expect(html).toContain("Needs draft");
    expect(html).toContain("eod-date-jump-trigger");
    expect(html).toContain(formatWorkOsLetterDate("2026-09-15"));
  });

  it("shows today's filed state without inventing a draft action", () => {
    const html = renderToStaticMarkup(createElement(EodLetterArchive, {
      ...base,
      todayReportStatus: "pending_review",
    }));
    expect(html).toContain("Today’s report is filed");
    expect(html).toContain("Read today’s report");
    expect(html).not.toContain("Draft today’s EOD");
  });

  it("keeps the shift-open prompt instead of offering an early draft", () => {
    const html = renderToStaticMarkup(createElement(EodLetterArchive, { ...base, shiftOpen: true }));
    expect(html).toContain("10 minutes before your scheduled clock-out");
    expect(html).toContain("clock out");
    expect(html).not.toContain("Draft today’s EOD");
    expect(html).not.toContain("Create draft for this day");
  });

  it("renders loading, error, and empty archive states honestly", () => {
    const loading = renderToStaticMarkup(createElement(EodLetterArchive, { ...base, history: null, historyLoading: true }));
    expect(loading).toContain("Loading your reports…");
    const error = renderToStaticMarkup(createElement(EodLetterArchive, { ...base, history: null, historyError: true }));
    expect(error).toContain("Your reports could not be loaded.");
    expect(error).toContain("Try again");
    const empty = renderToStaticMarkup(createElement(EodLetterArchive, { ...base, history: { reports: [] }, outstandingDays: [] }));
    expect(empty).toContain("No EOD reports yet.");
    expect(empty).toContain("Nothing is outstanding from earlier days.");
  });

  it("keeps loaded reports and earlier days visible when a refresh fails", () => {
    const html = renderToStaticMarkup(createElement(EodLetterArchive, { ...base, historyError: true, outstandingError: true }));
    expect(html).toContain("Your reports could not be refreshed. Showing the last loaded list.");
    expect(html).toContain("Closed the settlement handoff");
    expect(html).toContain("Earlier days could not be refreshed. Showing the last loaded list.");
    expect(html).toContain("September 10");
    expect(html).not.toContain("Your reports could not be loaded.");
    expect(html).not.toContain("Earlier days could not be loaded.");
  });

  it("offers to load older reports when the archive has another page", () => {
    const html = renderToStaticMarkup(createElement(EodLetterArchive, base));
    expect(html).toContain("Load older reports");
    const loading = renderToStaticMarkup(createElement(EodLetterArchive, { ...base, historyMoreLoading: true }));
    expect(loading).toContain("Loading older reports…");
  });

  it("offers the historical draft action when a date without a report is selected", () => {
    const html = renderToStaticMarkup(createElement(EodLetterArchive, {
      ...base,
      selectedDate: "2026-09-09",
    }));
    expect(html).toContain("Draft the EOD for September 9");
    expect(html).toContain("Create draft for this day");
  });
});
