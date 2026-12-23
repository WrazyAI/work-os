// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { EodReviewView } from "./app/views/EodReviewView";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("starts the wait again for another day, but not for a second try at the same day", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const host = document.createElement("div");
  const root = createRoot(host);
  const show = (eodDate: string, reportDayRetrying = false) => act(() => root.render(<EodReviewView {...{
    eodDate, reportDayRetrying, reportDayLoading: true, reportDayError: false, submission: null, eodLanding: false, reviewSubmittedStatus: null,
    reviewDay: null, visibleDay: null, eodPreparing: null, screenshotGallery: null, outstandingDays: [],
  } as unknown as Parameters<typeof EodReviewView>[0]} />));
  show("2026-12-22");
  act(() => { vi.advanceTimersByTime(25_000); });
  show("2026-12-22", true);
  expect(host.textContent).toContain("25 seconds so far");
  show("2026-12-21");
  expect(host.textContent).not.toContain("so far");
  expect(host.textContent).toContain("Reading your tasks, recorded work, and report.");
  act(() => root.unmount());
});
