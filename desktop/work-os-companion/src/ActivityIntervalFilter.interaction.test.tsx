// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { ActivityIntervalList, ActivityIntervalStream } from "./ActivityIntervalList";
import * as api from "./api";
import { workOsKeys } from "./queryClient";
import type { ActivityInterval } from "./types";

const interval = (id: string, label: string): ActivityInterval => ({
  id,
  windowStart: "2026-12-02T14:17:00.000Z",
  windowEnd: "2026-12-02T15:17:00.000Z",
  label,
  promptKind: "hourly_fallback",
  generationStatus: "ready",
  reviewStatus: "inferred",
  headline: `Headline for ${id}`,
  detail: "Worked through the queue and verified the result.",
  employeeFeedback: null,
  failureReason: null,
  generatedAt: "2026-12-02T15:18:00.000Z",
  reviewedAt: null,
  evidenceExpired: false,
  evidenceCount: 0,
  evidence: [],
  reviewVersion: 1,
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("removes an approved recap immediately instead of waiting for the refetch", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const key = [...workOsKeys.activityIntervals("2026-12-02"), "inferred"];
  client.setQueryData(key, {
    pages: [{ date: "2026-12-02", intervals: [interval("approved", "9–10 AM"), interval("waiting", "10–11 AM")], nextCursor: null, total: 2 }],
    pageParams: [null],
  });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const onDecide = vi.fn(async () => ({ saved: true as const }));
  try {
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <ActivityIntervalList
            date="2026-12-02"
            enabled
            timezone="UTC"
            onDecide={onDecide}
            decidingId={null}
            filter={{ unapprovedOnly: true, toggle: () => undefined }}
          />
        </QueryClientProvider>,
      );
    });
    const buttons = [...host.querySelectorAll<HTMLButtonElement>('button[aria-label="Looks right"]')];
    expect(buttons).toHaveLength(2);
    await act(async () => {
      buttons[0].click();
      await Promise.resolve();
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(onDecide).toHaveBeenCalledWith("approved", "confirm", undefined, 1);
    expect(host.textContent).not.toContain("9–10 AM");
    expect(host.textContent).toContain("10–11 AM");
  } finally {
    await act(async () => root.unmount());
    client.clear();
    host.remove();
  }
});

it.each(["failure", "success"] as const)("shows save %s while the filter is on", async (result) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const recap = interval("recap", "9–10 AM");
  const date = "2026-12-02";
  const key = workOsKeys.activityIntervals(date);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const page = { pages: [{ date, intervals: [recap], nextCursor: null, total: 1 }], pageParams: [null] };
  client.setQueryData(key, page);
  client.setQueryData([...key, "inferred"], page);
  let finishDecision!: () => void;
  const decision = new Promise((resolve, reject) => {
    finishDecision = () => {
      if (result === "failure") reject(new Error("The recap save timed out."));
      else resolve({ interval: { ...recap, reviewStatus: "confirmed", reviewVersion: 2, reviewSource: "employee" } });
    };
  });
  const transport = vi.spyOn(api, "apiRequest").mockImplementation((path) =>
    path.endsWith("/decision") ? decision : new Promise(() => {}),
  );
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(
      <QueryClientProvider client={client}>
        <ActivityIntervalStream date={date} timezone="UTC" />
      </QueryClientProvider>,
    ));
    await act(async () => host.querySelector<HTMLButtonElement>('button[aria-pressed="false"]')!.click());
    await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Looks right"]')!.click());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(transport).toHaveBeenCalledWith("/api/work-os/me/activity-intervals/recap/decision", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ action: "confirm", expectedReviewVersion: 1 }),
    }));
    const feedback = host.querySelector('.chat-activity-save-feedback[role="status"]');
    expect(feedback?.textContent).toBe("Saving…");
    expect(feedback?.querySelector(".loading-arc")).not.toBeNull();
    await act(async () => {
      finishDecision();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    if (result === "failure") {
      expect(host.querySelector('[role="alert"]')?.textContent).toBe("The recap save timed out.");
      expect(host.textContent).not.toContain("Recap saved");
      expect(host.querySelector<HTMLButtonElement>('button[aria-label="Looks right"]')?.disabled).toBe(false);
    } else {
      expect(feedback?.isConnected).toBe(true);
      expect(feedback?.textContent).toBe("Recap saved");
      expect(feedback?.querySelector(".lucide-check")).not.toBeNull();
      expect(feedback?.querySelector(".loading-arc")).toBeNull();
      expect(host.querySelector('button[aria-label="Looks right"]')).toBeNull();
      expect(host.querySelector('button[aria-pressed="true"]')).not.toBeNull();
      await act(async () => host.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')!.click());
      expect(host.textContent).toContain("Confirmed");
      expect(host.querySelector('button[aria-label="Looks right"]')).toBeNull();
    }
  } finally {
    await act(async () => root.unmount());
    client.clear();
    host.remove();
  }
});
