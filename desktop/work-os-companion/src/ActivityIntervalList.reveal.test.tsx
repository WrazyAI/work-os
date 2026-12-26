// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { ActivityIntervalList } from "./ActivityIntervalList";
import { workOsKeys } from "./queryClient";

afterEach(() => vi.unstubAllGlobals());

it("brings the recaps to the top once they have loaded, and only once per reminder", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const scroll = vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => undefined);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const date = "2026-12-23";
  client.setQueryData(workOsKeys.activityIntervals(date), { pages: [{ date, intervals: [], nextCursor: null, total: 0 }], pageParams: [null] });
  const root = createRoot(document.createElement("div"));
  let remind = () => undefined as void;
  function Otto({ open, ready }: { open: boolean; ready: boolean }) {
    const [reveal, setReveal] = useState(false);
    remind = () => setReveal(true);
    return open ? <ActivityIntervalList date={ready ? date : null} enabled={ready} onDecide={async () => ({ saved: true })} reveal={reveal} onRevealed={() => setReveal(false)} /> : null;
  }
  const show = (open: boolean, ready = true) => act(async () => root.render(<QueryClientProvider client={client}><Otto open={open} ready={ready} /></QueryClientProvider>));

  await show(true);
  expect(scroll).not.toHaveBeenCalled();
  await show(true, false);
  await act(async () => remind());
  expect(scroll).not.toHaveBeenCalled();
  await show(true);
  expect(scroll).toHaveBeenCalledTimes(1);
  // Loading again, or leaving and coming back, is not another reminder.
  await show(true, false);
  await show(true);
  await show(false);
  await show(true);
  expect(scroll).toHaveBeenCalledTimes(1);
  await act(async () => remind());
  expect(scroll).toHaveBeenCalledTimes(2);
  await act(async () => root.unmount());
});
