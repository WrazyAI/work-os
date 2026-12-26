// @vitest-environment happy-dom
import { act, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTaskCacheMutations } from "./app/hooks/useTaskCacheMutations";
import { workOsKeys } from "./queryClient";
import { mergeDayTasks, type TaskRow } from "./taskWorkspace";
import type { DayData } from "./types";

const existing = { id: "existing", title: "Already here" };
const saved = { id: "server-1", title: "New task", created_at: "2026-12-23T10:00:00.500Z" };
const BEFORE_SAVE = "2026-12-23T10:00:00.000Z";
const AFTER_SAVE = "2026-12-23T10:01:00.000Z";
const pending = { id: "pending-1", title: "New task", description: "" };

let root: Root;
let client: QueryClient;
let rows: TaskRow[];
let caches: ReturnType<typeof useTaskCacheMutations>;
let fetchDay: () => Promise<DayData>;

const page = (at: string, ...tasks: TaskRow[]) => ({ at, shiftDate: "2026-12-23", tasks }) as unknown as DayData;
const list = () => rows.map((row) => [row.id, row.pending_status ?? "saved"]);
/** Query results reach components on a timer, so let two of those pass. */
const settle = async () => { for (let turn = 0; turn < 2; turn += 1) await new Promise((resolve) => setTimeout(resolve, 5)); };
const run = (work: () => unknown) => act(async () => { await work(); await settle(); });
const refresh = (at: string, ...tasks: TaskRow[]) => run(() => {
  fetchDay = async () => page(at, ...tasks);
  return client.refetchQueries({ queryKey: workOsKeys.day("compact") });
});

/** The companion's own path: the day query feeds a merged local copy. */
function Day() {
  const [day, setDay] = useState<DayData | null>(null);
  caches = useTaskCacheMutations(client, "2026-12-23", setDay);
  const query = useQuery({ queryKey: workOsKeys.day("compact"), queryFn: () => fetchDay(), staleTime: Infinity });
  useEffect(() => {
    const next = query.data;
    if (next) setDay((current) => current ? { ...next, tasks: mergeDayTasks(current.tasks, next.tasks, next.at) } : next);
  }, [query.data]);
  rows = day?.tasks ?? [];
  return null;
}

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  fetchDay = async () => page(BEFORE_SAVE, existing);
  root = createRoot(document.createElement("div"));
  await run(() => root.render(<QueryClientProvider client={client}><Day /></QueryClientProvider>));
  await run(() => caches.insertPendingTaskIntoCaches(pending));
  expect(list()).toEqual([["pending-1", "syncing"], ["existing", "saved"]]);
});
afterEach(() => { act(() => root.unmount()); client.clear(); vi.unstubAllGlobals(); });

const save = () => run(() => caches.replaceTaskInCaches(pending.id, saved));
const fail = () => run(() => caches.patchTaskCaches(pending.id, { pending_status: "failed", pending_error: "Offline" }));

describe("a task being added to My day", () => {
  it("becomes exactly one row once saved", async () => {
    await save();
    expect(list()).toEqual([["server-1", "saved"], ["existing", "saved"]]);
    await refresh(AFTER_SAVE, saved, existing);
    expect(list()).toEqual([["server-1", "saved"], ["existing", "saved"]]);
  });

  it("stays one row when a refresh already brought the saved task", async () => {
    await refresh(AFTER_SAVE, existing, saved);
    await save();
    expect(rows.map((row) => row.id).sort()).toEqual(["existing", "server-1"]);
  });

  it("is not lost when a refresh that started before the save finishes after it", async () => {
    let finish!: (day: DayData) => void;
    fetchDay = () => new Promise((resolve) => { finish = resolve; });
    await run(() => { void client.refetchQueries({ queryKey: workOsKeys.day("compact") }); });
    await save();
    await run(() => finish(page(BEFORE_SAVE, { ...existing, title: "Renamed" })));
    expect(list()).toEqual([["server-1", "saved"], ["existing", "saved"]]);
    expect(rows[1].title).toBe("Renamed");
  });

  it.each([["straight away", false], ["after an older refresh", true]])("can be renamed and deleted %s", async (_when, older) => {
    await save();
    if (older) await refresh(BEFORE_SAVE, existing);
    await run(() => caches.patchTaskCaches(saved.id, { title: "Better name" }));
    expect(rows[0]).toMatchObject({ id: "server-1", title: "Better name" });
    await run(() => caches.removeTaskFromCaches(saved.id));
    expect(list()).toEqual([["existing", "saved"]]);
  });

  it("leaves when a later refresh no longer has it", async () => {
    await save();
    await refresh(AFTER_SAVE, existing);
    expect(list()).toEqual([["existing", "saved"]]);
  });

  it("survives a refresh while it is still being sent", async () => {
    await refresh(BEFORE_SAVE, { ...existing, title: "Renamed" });
    expect(list()).toEqual([["pending-1", "syncing"], ["existing", "saved"]]);
    expect(rows[1].title).toBe("Renamed");
  });

  it.each([["before any refresh", false], ["after a refresh", true]])("stays failed and can be retried, failing %s", async (_when, refreshed) => {
    if (refreshed) await refresh(BEFORE_SAVE, { ...existing, title: "Renamed" });
    await fail();
    expect(rows[0]).toMatchObject({ id: "pending-1", pending_status: "failed", pending_error: "Offline" });
    await refresh(BEFORE_SAVE, { ...existing, title: "Renamed again" });
    expect(list()).toEqual([["pending-1", "failed"], ["existing", "saved"]]);
    await run(() => caches.patchTaskCaches(pending.id, { pending_status: "syncing", pending_error: null }));
    expect(list()).toEqual([["pending-1", "syncing"], ["existing", "saved"]]);
    await save();
    expect(list()).toEqual([["server-1", "saved"], ["existing", "saved"]]);
  });

  it("goes away for good when a failed add is dismissed", async () => {
    await fail();
    await run(() => caches.removeTaskFromCaches(pending.id));
    expect(list()).toEqual([["existing", "saved"]]);
    await refresh(BEFORE_SAVE, { ...existing, title: "Renamed" });
    expect(list()).toEqual([["existing", "saved"]]);
  });
});
