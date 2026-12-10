// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import ConcernFlag from "./ConcernFlag";
import { adminKeys } from "./data";
import type { AdminConcernList } from "./types";

afterEach(() => vi.unstubAllGlobals());

it("opens the scoped concern destination when the flag is pressed", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const ledger: AdminConcernList = {
    generatedAt: "2026-12-10T12:00:00.000Z",
    status: "pending",
    from: "2026-12-08",
    to: "2026-12-08",
    counts: { pending: 2, pendingPeople: 1, resolved: 0, filtered: 2 },
    pendingByKind: { late_clock_in: 0, no_clock_in_2h: 0, no_clock_in: 0, inactivity: 0, no_recap: 0, eod_missing: 0 },
    concerns: [],
    truncated: false,
  };
  client.setQueryData(adminKeys.concerns({ status: "pending", personId: "p-1", from: "2026-12-08", to: "2026-12-08", limit: "1" }), ledger);
  const opened = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <ConcernFlag personId="p-1" personName="Amara Okafor" date="2026-12-08" onOpen={opened} />
        </QueryClientProvider>,
      );
    });
    const button = host.querySelector<HTMLButtonElement>(".admin-concern-flag");
    expect(button?.textContent).toContain("2 concerns");
    await act(async () => { button?.click(); });
    expect(opened).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    client.clear();
    host.remove();
  }
});
