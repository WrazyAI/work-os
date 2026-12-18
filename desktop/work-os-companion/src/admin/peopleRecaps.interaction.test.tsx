// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import PeoplePage from "./PeoplePage";
import TasksPage from "./TasksPage";
import { seedAdminFixtures } from "./adminFixtures";
import { NotificationProvider } from "../NotificationFlyouts";

vi.mock("../api", async (original) => ({
  ...await original<typeof import("../api")>(),
  apiRequest: vi.fn(async (path: string) => (
    String(path).includes("/admin/activity-intervals") ? { intervals: [] } : {}
  )),
}));

import { apiRequest } from "../api";

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

async function mount(node: React.ReactNode) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => { root.render(node); });
  return { host, root };
}

async function waitFor<T>(read: () => T | null | undefined): Promise<T> {
  const deadline = Date.now() + 3_000;
  while (Date.now() < deadline) {
    const value = read();
    if (value) return value;
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
  }
  throw new Error("Timed out waiting for the rendered control");
}

it("opens the dedicated Recaps view filtered to the person from View all recaps", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  seedAdminFixtures(client, "dense");
  const onOpenSection = vi.fn();
  const onOpenRecaps = vi.fn();
  const { host, root } = await mount(
    <QueryClientProvider client={client}>
      <NotificationProvider>
        <PeoplePage initialPersonId="p-1" onOpenSection={onOpenSection} onOpenRecaps={onOpenRecaps} />
      </NotificationProvider>
    </QueryClientProvider>,
  );
  try {
    const heading = await waitFor(() => Array.from(document.querySelectorAll("h3")).find((node) => node.textContent?.trim() === "Recaps"));
    expect(heading).toBeTruthy();
    expect(Array.from(document.querySelectorAll("h3")).some((node) => node.textContent?.trim() === "Updates")).toBe(false);
    const button = await waitFor(() => Array.from(document.querySelectorAll("button")).find((node) => node.textContent === "View all recaps"));
    await act(async () => { button.click(); });
    expect(onOpenRecaps).not.toHaveBeenCalled();
    expect(onOpenSection).toHaveBeenCalledWith("tasks", {
      personId: "p-1",
      personName: "Amara Okafor",
      taskRecordView: "recaps",
    });
  } finally {
    await act(async () => root.unmount());
    client.clear();
    host.remove();
  }
});

it("starts the Tasks & Recaps recaps ledger filtered to the focused person", async () => {
  vi.mocked(apiRequest).mockClear();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  seedAdminFixtures(client, "dense");
  const { host, root } = await mount(
    <QueryClientProvider client={client}>
      <NotificationProvider>
        <TasksPage initialRecapView initialPersonId="p-1" />
      </NotificationProvider>
    </QueryClientProvider>,
  );
  try {
    const select = await waitFor(() => host.querySelector<HTMLSelectElement>('select[aria-label="Filter recaps by person"]'));
    expect(select.value).toBe("p-1");
    expect(select.selectedOptions[0]?.textContent).toBe("Amara Okafor");
    await waitFor(() => vi.mocked(apiRequest).mock.calls.find(([url]) => String(url).includes("personId=p-1")));
    expect(vi.mocked(apiRequest).mock.calls.some(([url]) => String(url).includes("/admin/activity-intervals") && String(url).includes("personId=p-1"))).toBe(true);
  } finally {
    await act(async () => root.unmount());
    client.clear();
    host.remove();
  }
});
