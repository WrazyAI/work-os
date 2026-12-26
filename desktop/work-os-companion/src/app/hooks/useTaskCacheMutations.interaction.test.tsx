// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import type { DayData } from "../../types";
import { workOsKeys } from "../../queryClient";
import { dayScopedTasks } from "../../taskWorkspace";
import { useTaskCacheMutations } from "./useTaskCacheMutations";

afterEach(() => { vi.unstubAllGlobals(); });

it.each([["no due date", null], ["a later due date", "2026-12-28"]])("keeps a new task with %s on My Day while it saves, and if it fails", (_name, dueDate) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const client = new QueryClient();
  client.setQueryData(workOsKeys.day("compact"), { shiftDate: "2026-12-24", tasks: [] } as unknown as DayData);
  let caches!: ReturnType<typeof useTaskCacheMutations>;
  const Grab = () => { caches = useTaskCacheMutations(client, "2026-12-24", () => undefined); return null; };
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<QueryClientProvider client={client}><Grab /></QueryClientProvider>));
  const today = () => dayScopedTasks(client.getQueryData<DayData>(workOsKeys.day("compact"))!.tasks, [], "2026-12-24");
  act(() => caches.insertPendingTaskIntoCaches({ id: "pending-1", title: "Send the draft", description: "", dueDate, createdOn: "2026-12-24" }));
  expect(today()).toMatchObject([{ id: "pending-1", due_date: dueDate, pending_status: "syncing" }]);
  act(() => caches.patchTaskCaches("pending-1", { pending_status: "failed", pending_error: "Offline" }));
  expect(today()).toMatchObject([{ id: "pending-1", pending_status: "failed" }]);
  act(() => root.unmount());
});
