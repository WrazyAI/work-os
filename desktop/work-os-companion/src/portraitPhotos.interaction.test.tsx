// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { WorkOsPortraits, type PortraitTransport } from "./portraits";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("asks again for a photo that did not load, and stops once it is here", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const scope = { organizationId: "org-1", userId: "u-1" };
  const image = "data:image/webp;base64,AAAA";
  const photos = vi.fn<PortraitTransport["photos"]>()
    .mockResolvedValue({ "p-1": image, "p-2": image })
    .mockResolvedValueOnce({ "p-1": image });
  const transport: PortraitTransport = {
    load: async () => ({
      scope, available: true, self: null, selfSubject: { personId: "p-1" }, selfPicture: "portrait", people: {}, members: {}, choices: {},
      photos: { "p-1": "1", "p-2": "1" },
    }),
    photos, save: vi.fn(),
  };
  const root = createRoot(document.createElement("div"));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => root.render(
    <QueryClientProvider client={client}><WorkOsPortraits scope={scope} transport={transport}>{null}</WorkOsPortraits></QueryClientProvider>,
  ));
  await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
  expect(photos).toHaveBeenCalledTimes(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60_000); });
  expect(photos).toHaveBeenCalledTimes(2);
  await act(async () => { await vi.advanceTimersByTimeAsync(4 * 60 * 60_000); });
  expect(photos).toHaveBeenCalledTimes(2);
  // However many reads went well, a photo that goes missing later is asked for just as soon.
  const refresh = () => act(async () => { void client.invalidateQueries({ queryKey: ["work-os", "portrait-photos"] }); await vi.advanceTimersByTimeAsync(1_000); });
  for (let reads = 3; reads <= 10; reads += 1) await refresh();
  photos.mockResolvedValueOnce({ "p-1": image });
  await refresh();
  expect(photos).toHaveBeenCalledTimes(11);
  await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60_000); });
  expect(photos).toHaveBeenCalledTimes(12);
  await act(async () => root.unmount());
});
