// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { ActivityIntervalList } from "./ActivityIntervalList";
import { workOsKeys } from "./queryClient";

afterEach(() => vi.unstubAllGlobals());

it("brings the recaps to the top for each reminder, only once they have loaded", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const scroll = vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => undefined);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const host = document.createElement("div");
  const root = createRoot(host);
  const date = "2026-12-23";
  const show = (revealRequest: number, ready: boolean) => act(async () => root.render(<QueryClientProvider client={client}>
    <ActivityIntervalList date={ready ? date : null} enabled={ready} onDecide={async () => ({ saved: true })} revealRequest={revealRequest} />
  </QueryClientProvider>));
  client.setQueryData(workOsKeys.activityIntervals(date), { pages: [{ date, intervals: [], nextCursor: null, total: 0 }], pageParams: [null] });

  await show(1, false);
  expect(scroll).not.toHaveBeenCalled();
  await show(1, true);
  expect(scroll).toHaveBeenCalledTimes(1);
  await show(1, true);
  expect(scroll).toHaveBeenCalledTimes(1);
  await show(2, true);
  expect(scroll).toHaveBeenCalledTimes(2);
  await act(async () => root.unmount());
});
