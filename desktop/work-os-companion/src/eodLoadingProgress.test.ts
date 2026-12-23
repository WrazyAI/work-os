import { describe, expect, it } from "vitest";
import { analysisProgress, dayLoadNotes, noteAt, reportDayFailure, waitedLabel } from "./eodLoadingProgress";

const waiting = { analyzed: 0, total: 0, pending: null, failed: 0 };

describe("frame analysis progress", () => {
  it("says it is looking for screenshots until a count is known", () => {
    expect(analysisProgress(waiting, null)).toEqual({ text: "Finding the screenshots recorded for this day.", meter: null });
  });

  it("uses the gallery's analyzed count before the first batch answers, without claiming a total", () => {
    expect(analysisProgress(waiting, { total: 18, pending: 6 })).toEqual({ text: "12 frames already analyzed. Checking for more.", meter: null });
  });

  it("counts the frames and names the next batch", () => {
    expect(analysisProgress({ analyzed: 12, total: 40, pending: 28, failed: 0 }, null))
      .toEqual({ text: "12 of 40 frames analyzed. Reading the next 6.", meter: { value: 12, max: 40 } });
  });

  it("moves with the polled gallery inside a batch and never goes backwards", () => {
    const batch = { analyzed: 12, total: 40, pending: 28, failed: 0 };
    expect(analysisProgress(batch, { total: 40, pending: 25 }).meter).toEqual({ value: 15, max: 40 });
    expect(analysisProgress(batch, { total: 30, pending: 25 }).meter).toEqual({ value: 12, max: 40 });
  });

  it("names a short last batch and frames that could not be read", () => {
    expect(analysisProgress({ analyzed: 39, total: 40, pending: 1, failed: 1 }, null).text)
      .toBe("39 of 40 frames analyzed. Reading the last one. 1 could not be read yet.");
  });
});

describe("waiting notes", () => {
  it("changes the message as the wait grows", () => {
    const notes = dayLoadNotes(false);
    expect(noteAt(notes, 0)).toBe("Reading your tasks, recorded work, and report.");
    expect(noteAt(notes, 6)).toBe("Still waiting for Work OS to answer.");
    expect(noteAt(notes, 34)).toContain("slower than usual");
  });

  it("says when the first try failed", () => {
    expect(noteAt(dayLoadNotes(true), 0)).toBe("The first try did not go through. Trying once more.");
  });

  it("writes the time waited in plain words", () => {
    expect([waitedLabel(4), waitedLabel(5), waitedLabel(60), waitedLabel(75)]).toEqual([null, "5 seconds so far", "1 min so far", "1 min 15 sec so far"]);
  });
});

it("separates an unanswered request from a server error", () => {
  expect(reportDayFailure({ status: null })).toContain("did not answer");
  expect(reportDayFailure({ status: 500 })).not.toContain("did not answer");
  for (const status of [null, 500]) expect(reportDayFailure({ status })).toContain("saved report is not affected");
});
