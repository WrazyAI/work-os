// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { NotificationProvider } from "../NotificationFlyouts";
import PeopleConcerns from "./PeopleConcerns";
import { ReviewConcernsButton } from "./ReviewConcernsButton";
import { adminPreviewConcerns } from "./adminFixtures";
import { adminKeys } from "./data";

vi.mock("../api", async (original) => ({
  ...await original<typeof import("../api")>(),
  apiRequest: vi.fn(),
}));

import { apiRequest } from "../api";

afterEach(() => vi.unstubAllGlobals());

it("lands on concerns scoped to the reviewed employee and workday", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const fixture = adminPreviewConcerns("dense", "pending");
  const concern = fixture.concerns.find((row) => row.personId === "p-2")!;
  vi.mocked(apiRequest).mockResolvedValue(fixture);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    const initialScope = { personId: concern.personId, personName: concern.personName, date: concern.concernDate };
    const path = () => String(vi.mocked(apiRequest).mock.calls.at(-1)?.[0] ?? "");
    const previousCalls = vi.mocked(apiRequest).mock.calls.length;
    await act(async () => root.render(
      <QueryClientProvider client={client}>
        <NotificationProvider>
          <PeopleConcerns initialScope={initialScope} onBack={() => undefined} onOpenPerson={() => undefined} />
        </NotificationProvider>
      </QueryClientProvider>,
    ));
    expect(vi.mocked(apiRequest).mock.calls.length).toBeGreaterThan(previousCalls);
    const filters = new URL(path(), "https://fixture.invalid").searchParams;
    expect(filters.get("status")).toBe("pending");
    expect(filters.get("personId")).toBe(concern.personId);
    expect(filters.get("from")).toBe(concern.concernDate);
    expect(filters.get("to")).toBe(concern.concernDate);
    expect(host.querySelector('button[aria-label="Clear employee and date filters"]')).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
    client.clear();
    host.remove();
  }
});

it("shows the exact unresolved count and hides the shortcut when that day's count clears", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const fixture = adminPreviewConcerns("dense", "pending");
  const scope = { personId: "p-2", personName: "Ben Sato", date: "2026-11-01" };
  const key = adminKeys.concerns({ status: "pending", personId: "p-2", from: "2026-11-01", to: "2026-11-01", limit: "1" });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(key, { ...fixture, counts: { ...fixture.counts, pending: 12, filtered: 2 } });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const onOpen = vi.fn();
  try {
    await act(async () => root.render(
      <QueryClientProvider client={client}><ReviewConcernsButton scope={scope} onOpen={onOpen} /></QueryClientProvider>,
    ));
    const button = host.querySelector("button");
    expect(button?.textContent).toBe("Unresolved concerns2");
    await act(async () => button?.click());
    expect(onOpen).toHaveBeenCalledWith(scope);
    vi.mocked(apiRequest).mockRejectedValue(new Error("Offline"));
    await act(async () => {
      await client.invalidateQueries({ queryKey: key });
      await new Promise((resolve) => setTimeout(resolve, 15));
    });
    expect(host.querySelector("button")?.textContent).toBe("Unresolved concerns2");
    await act(async () => {
      client.setQueryData(key, { ...fixture, counts: { ...fixture.counts, pending: 10, filtered: 0 } });
      await new Promise((resolve) => setTimeout(resolve, 15));
    });
    expect(host.querySelector("button")).toBeNull();
  } finally {
    await act(async () => root.unmount());
    client.clear();
    host.remove();
  }
});

it("resolves a concern, leaves the row, and focuses the next pending action", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  let resolved = false;
  vi.mocked(apiRequest).mockImplementation(async (path) => {
    if (path.includes("/resolve")) {
      resolved = true;
      return { concern: { id: "concern-preview-inactivity", status: "resolved" } };
    }
    const fixture = adminPreviewConcerns("dense", "pending");
    const concerns = resolved
      ? fixture.concerns.filter((row) => row.id !== "concern-preview-inactivity")
      : fixture.concerns;
    return {
      ...fixture,
      counts: { ...fixture.counts, pending: concerns.length, pendingPeople: 2, filtered: concerns.length },
      concerns,
    };
  });

  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  client.setQueryData(adminKeys.concerns({ status: "pending", limit: "500" }), adminPreviewConcerns("dense", "pending"));
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  async function settleUntil(done: () => boolean) {
    const deadline = Date.now() + 3_000;
    while (!done() && Date.now() < deadline) {
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
    }
    expect(done()).toBe(true);
  }
  try {
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <NotificationProvider>
            <PeopleConcerns onBack={() => undefined} onOpenPerson={() => undefined} />
          </NotificationProvider>
        </QueryClientProvider>,
      );
    });
    const first = host.querySelector<HTMLButtonElement>(".concern-resolve");
    expect(first).not.toBeNull();
    expect(host.textContent).toContain("22 minutes without activity");

    await act(async () => { first!.click(); });
    await settleUntil(() => !host.textContent?.includes("22 minutes without activity"));

    expect(vi.mocked(apiRequest).mock.calls.some(([path]) => String(path).includes("/concern-preview-inactivity/resolve"))).toBe(true);
    expect(host.querySelectorAll(".concern-resolve").length).toBe(2);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 40)); });
    expect(document.activeElement?.classList.contains("concern-resolve")).toBe(true);
  } finally {
    await act(async () => root.unmount());
    client.clear();
    host.remove();
  }
});
