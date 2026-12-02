// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { ActivityIntervalList } from "./ActivityIntervalList";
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

afterEach(() => vi.unstubAllGlobals());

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
  const onDecide = vi.fn(async () => undefined);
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
