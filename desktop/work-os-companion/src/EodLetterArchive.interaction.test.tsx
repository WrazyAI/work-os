// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { EodLetterArchive } from "./EodLetterArchive";

const reports = [
  { id: "r-1", date: "2026-09-14", status: "rejected" as const, title: "Returned report", summary: "Returned summary.", summarySource: "otto" as const, completed: 2, inProgress: 1, next: 1, submittedAt: "2026-09-14T17:00:00.000Z", reviewedAt: "2026-09-15T09:10:00.000Z", managerNotes: "Add the staging plan.", structured: true, hasLoom: false },
];
const base = {
  todayDate: "2026-09-15",
  selectedDate: null,
  todayReportStatus: null,
  history: { reports },
  historyLoading: false,
  historyError: false,
  outstandingDays: [{ date: "2026-09-11", status: "no_draft" as const, reportId: null, observedMinutes: 120, completedTasks: 1, hasPlan: true }],
  outstandingLoading: false,
  outstandingError: false,
  shiftOpen: false,
  busy: false,
  redrafting: false,
  authorName: "Amara Okafor",
  onRetryHistory: () => undefined,
  onRetryOutstanding: () => undefined,
  onSelectReport: vi.fn(),
  onSelectOutstandingDay: vi.fn(),
  onSelectDate: vi.fn(),
  onCreateDraft: vi.fn(),
  onOpenToday: vi.fn(),
  onOpenView: vi.fn(),
  onOpenNotifications: vi.fn(),
};

it("opens returned reports, outstanding days, and today's filed report from the archive", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const onSelectReport = vi.fn();
  const onSelectOutstandingDay = vi.fn();
  const onOpenToday = vi.fn();
  try {
    await act(async () => root.render(<EodLetterArchive {...base} todayReportStatus="pending_review" onSelectReport={onSelectReport} onSelectOutstandingDay={onSelectOutstandingDay} onOpenToday={onOpenToday} />));
    const returned = host.querySelector<HTMLButtonElement>(".eod-letter-archive-row");
    expect(returned?.textContent).toContain("Address feedback");
    await act(async () => returned?.click());
    expect(onSelectReport).toHaveBeenCalledWith(reports[0]);
    const outstanding = host.querySelector<HTMLButtonElement>(".eod-letter-outstanding-row");
    await act(async () => outstanding?.click());
    expect(onSelectOutstandingDay).toHaveBeenCalledWith("2026-09-11");
    const today = [...host.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.includes("Read today’s report"));
    await act(async () => today?.click());
    expect(onOpenToday).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
