import { InfiniteQueryObserver, QueryClient } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { markEodReportsStale, refreshStaleEodReports } from "./eodReportsFreshness";
import { workOsKeys } from "./queryClient";

let stop: (() => void) | undefined;
afterEach(() => stop?.());

it("reloads the archive only when it is opened after an autosave", async () => {
  const client = new QueryClient();
  const load = vi.fn(async () => ({ reports: [], hasMore: false, nextOffset: null }));
  stop = new InfiniteQueryObserver(client, {
    queryKey: workOsKeys.eodReports(), queryFn: load, staleTime: 120_000, initialPageParam: 0, getNextPageParam: () => undefined,
  }).subscribe(() => undefined);
  await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  await refreshStaleEodReports(client);
  expect(load).toHaveBeenCalledTimes(1);
  markEodReportsStale(client);
  markEodReportsStale(client);
  await Promise.resolve();
  expect(load).toHaveBeenCalledTimes(1);
  await refreshStaleEodReports(client);
  expect(load).toHaveBeenCalledTimes(2);
  await refreshStaleEodReports(client);
  expect(load).toHaveBeenCalledTimes(2);
});
