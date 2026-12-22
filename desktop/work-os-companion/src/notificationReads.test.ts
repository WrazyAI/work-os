import { QueryClient } from "@tanstack/react-query";
import { expect, it } from "vitest";
import type { NotificationReadsData } from "./types";
import { workOsKeys } from "./queryClient";
import { recordNotificationReads } from "./workOsQueries";

const AT = "2026-12-22T10:00:00.000Z";
const queryKey = workOsKeys.notificationReads();
const keysIn = (client: QueryClient) => client.getQueryData<NotificationReadsData>(queryKey)?.reads.map((read) => read.key);

it("keeps new read marks when an older refetch answers late", async () => {
  const client = new QueryClient();
  client.setQueryData<NotificationReadsData>(queryKey, { reads: [] });
  let answer: (data: NotificationReadsData) => void = () => undefined;
  const refetch = client.fetchQuery({ queryKey, queryFn: () => new Promise<NotificationReadsData>((resolve) => { answer = resolve; }), staleTime: 0 }).catch(() => undefined);
  await recordNotificationReads(client, ["recap:1"], false, AT);
  answer({ reads: [] });
  await refetch;
  expect(keysIn(client)).toEqual(["recap:1"]);
});

it("keeps the first seen and clicked times", async () => {
  const client = new QueryClient();
  await recordNotificationReads(client, ["recap:1"], false, AT);
  await recordNotificationReads(client, ["recap:1"], true, "2026-12-22T11:00:00.000Z");
  await recordNotificationReads(client, ["recap:1"], false, "2026-12-22T12:00:00.000Z");
  expect(client.getQueryData<NotificationReadsData>(queryKey)?.reads).toEqual([{ key: "recap:1", seenAt: AT, clickedAt: "2026-12-22T11:00:00.000Z" }]);
});
