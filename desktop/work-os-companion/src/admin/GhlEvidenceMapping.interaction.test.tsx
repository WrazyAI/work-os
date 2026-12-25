// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { NotificationProvider } from "../NotificationFlyouts";
import { seedAdminFixtures } from "./adminFixtures";
import { adminKeys } from "./data";
import EvidencePage from "./EvidencePage";

vi.mock("../api", async (original) => ({
  ...await original<typeof import("../api")>(),
  apiRequest: vi.fn(),
}));

import { apiRequest } from "../api";

afterEach(() => vi.unstubAllGlobals());

it("opens Connections, loads GHL names, and maps an unmapped GHL actor", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const connectionsCalls: Array<{ path: string; init?: RequestInit }> = [];
  vi.mocked(apiRequest).mockImplementation(async (path, init) => {
    if (String(path).includes("/api/work-os/admin/integrations/ghl/users")) {
      return {
        users: [
          { id: "u-ghl-199", name: "Marcus Reed", email: "marcus@example.com", phone: null },
          { id: "u-ghl-204", name: "Nina Patel", email: "nina@example.com", phone: null },
        ],
      };
    }
    if (String(path).includes("/api/work-os/integrations/connections")) {
      connectionsCalls.push({ path: String(path), init });
      return { attributed: 3 };
    }
    return {};
  });

  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  seedAdminFixtures(client, "dense");
  // Names are read from GHL only when someone asks for them.
  client.removeQueries({ queryKey: adminKeys.ghlUsers() });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const text = () => document.body.textContent ?? "";
  const button = (label: string) => [...document.querySelectorAll("button")].find((entry) => entry.textContent?.trim() === label);
  async function settleUntil(done: () => boolean) {
    const deadline = Date.now() + 3000;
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
            <EvidencePage />
          </NotificationProvider>
        </QueryClientProvider>,
      );
    });
    const connections = () => [...document.querySelectorAll<HTMLButtonElement>('[role="tablist"][aria-label="Evidence sections"] button')].find((entry) => entry.textContent?.includes("Connections"));
    await settleUntil(() => !!connections());
    await act(async () => { connections()!.click(); });
    await settleUntil(() => text().includes("Unmapped GoHighLevel accounts"));

    await settleUntil(() => !!button("Load names"));
    await act(async () => { button("Load names")!.click(); });
    await settleUntil(() => text().includes("Marcus Reed"));

    const picker = document.querySelector<HTMLButtonElement>('button[aria-label^="Map u-ghl-199 to a person"]');
    expect(picker).not.toBeNull();
    await act(async () => { picker!.click(); });
    const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((entry) => entry.textContent?.includes("Amara Okafor"));
    expect(option).toBeDefined();
    await act(async () => { option!.click(); });
    const row = [...document.querySelectorAll("li")].find((entry) => entry.textContent?.includes("Marcus Reed"));
    expect(row).toBeDefined();
    const mapButton = [...row!.querySelectorAll("button")].find((entry) => entry.textContent?.trim() === "Map account");
    expect(mapButton).toBeDefined();
    await act(async () => { mapButton!.click(); });
    await settleUntil(() => connectionsCalls.length > 0);

    const call = connectionsCalls[0]!;
    expect(call.init?.method).toBe("PUT");
    const body = JSON.parse(String(call.init?.body));
    expect(body.provider).toBe("ghl");
    expect(body.external_workspace_id).toBe("kIBcQo8BT0retpfdsHc7");
    expect(body.accounts[0]).toMatchObject({
      external_account_id: "u-ghl-199",
      person_id: "p-1",
      verified: true,
    });
    expect(body.accounts[0].metadata.locationId).toBe("kIBcQo8BT0retpfdsHc7");
  } finally {
    await act(async () => root.unmount());
    client.clear();
    host.remove();
  }
});
