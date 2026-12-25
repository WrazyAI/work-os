// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NotificationProvider } from "../NotificationFlyouts";
import PeopleConcerns from "./PeopleConcerns";
import { adminPreviewConcerns } from "./adminFixtures";

vi.mock("../api", async (original) => ({ ...await original<typeof import("../api")>(), apiRequest: vi.fn() }));
import { apiRequest } from "../api";

const request = vi.mocked(apiRequest);
let host: HTMLDivElement;
let root: Root;
let client: QueryClient;
let resolved: Set<string>;
let failReads: boolean;
let answerWrite: () => Promise<unknown>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  resolved = new Set();
  failReads = false;
  answerWrite = async () => ({});
  request.mockReset().mockImplementation((async (path: string) => {
    const write = /concerns\/([^/]+)\/resolve/.exec(path);
    if (write) {
      const answer = await answerWrite();
      resolved.add(write[1]!);
      return answer;
    }
    if (!path.includes("/admin/concerns")) return { people: [], roleProfiles: [] };
    if (failReads) throw new Error("offline");
    const query = new URL(path, "http://preview").searchParams;
    const fixture = adminPreviewConcerns("dense", query.get("status") as "pending" | "resolved");
    const open = fixture.concerns.filter((row) => !resolved.has(row.id));
    const concerns = open.filter((row) => (!query.get("personId") || row.personId === query.get("personId")) && (!query.get("kind") || row.kind === query.get("kind")));
    return { ...fixture, counts: { ...fixture.counts, pending: open.length, filtered: concerns.length }, concerns };
  }) as never);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 30)); });
async function show(props: Partial<Parameters<typeof PeopleConcerns>[0]> = {}) {
  await act(async () => root.render(<QueryClientProvider client={client}><NotificationProvider><PeopleConcerns onBack={() => undefined} onOpenPerson={() => undefined} {...props} /></NotificationProvider></QueryClientProvider>));
  await settle();
}
const queue = () => [...host.querySelectorAll<HTMLButtonElement>(".pc-queue button")];
const titles = () => queue().map((node) => node.querySelector("b")!.textContent);
const open = () => host.querySelector(".pi-cover h2")?.textContent;
const resolveButton = () => host.querySelector<HTMLButtonElement>('.pc-actions [data-kind="confirm"]')!;
const click = async (node: HTMLElement) => { await act(async () => node.click()); await settle(); };
const writes = () => request.mock.calls.filter(([path]) => String(path).includes("/resolve")).map(([path]) => String(path));

it("resolves the open concern, opens the next one, and keeps focus on Resolve", async () => {
  await show();
  expect(titles()).toEqual(["22 minutes without activity", "No clock-in after 2 hours", "EOD not submitted"]);
  resolveButton().focus();
  await click(resolveButton());
  expect(writes()).toEqual([expect.stringContaining("/concern-preview-inactivity/resolve")]);
  expect(titles()).toEqual(["No clock-in after 2 hours", "EOD not submitted"]);
  expect(open()).toBe("No clock-in after 2 hours");
  expect(document.activeElement).toBe(resolveButton());
});

it("takes a resolved concern off the queue even when the next read fails", async () => {
  await show();
  failReads = true;
  await click(resolveButton());
  expect(titles()).toEqual(["No clock-in after 2 hours", "EOD not submitted"]);
  expect(host.textContent).toContain("Showing the last concern record");
  expect(host.querySelector('.ui-filters [aria-pressed="true"]')!.textContent).toBe("Pending 2");
  // Leaving and coming back while the reads still fail must not revive it.
  await act(async () => root.render(null));
  await show();
  expect(titles()).toEqual(["No clock-in after 2 hours", "EOD not submitted"]);
});

it("sends one decision at a time and never moves someone who chose another concern", async () => {
  await show();
  let finish = () => undefined as void;
  answerWrite = () => new Promise((done) => { finish = () => done({}); });
  await click(resolveButton());
  await click(resolveButton());
  await click(queue()[2]!);
  expect(resolveButton().disabled).toBe(true);
  expect(writes()).toHaveLength(1);
  queue()[2]!.focus();
  finish();
  await settle();
  expect(open()).toBe("EOD not submitted");
  expect(document.activeElement!.textContent).toContain("EOD not submitted");
});

it("keeps the concern open when resolving fails", async () => {
  await show();
  answerWrite = async () => { throw new Error("refused"); };
  await click(resolveButton());
  expect(titles()).toHaveLength(3);
  expect(open()).toBe("22 minutes without activity");
  expect(resolveButton().disabled).toBe(false);
});

it("opens the linked concern and moves through the queue by keyboard", async () => {
  await show({ initialConcernId: "concern-preview-two-hours" });
  expect(open()).toBe("No clock-in after 2 hours");
  expect(queue().filter((node) => node.tabIndex === 0)).toHaveLength(1);
  const press = (key: string) => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });
  queue()[1]!.focus();
  await press("ArrowDown");
  expect(open()).toBe("EOD not submitted");
  expect(document.activeElement).toBe(queue()[2]);
  await press("Home");
  expect(open()).toBe("22 minutes without activity");
});

it("opens filtered to one person, and Show everyone clears it", async () => {
  await show({ initialPersonId: "p-1", initialPersonName: "Amara Okafor" });
  expect(titles()).toEqual(["22 minutes without activity", "EOD not submitted"]);
  await click(host.querySelector<HTMLButtonElement>('[aria-label="Clear the Amara Okafor concern filter"]')!);
  expect(titles()).toHaveLength(3);
});

it("shows who resolved a concern, with no way to resolve it again", async () => {
  await show();
  await click([...host.querySelectorAll<HTMLButtonElement>(".pc-head .ui-filters button")][1]!);
  expect(host.querySelector(".pc-receipt")!.textContent).toContain("Resolved by Hugo Berg");
  expect(resolveButton()).toBeNull();
});

it("settles only one concern on a double-click", async () => {
  await show();
  await act(async () => { resolveButton().dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })); });
  await settle();
  await act(async () => { resolveButton().dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 })); });
  await settle();
  expect(writes()).toHaveLength(1);
  expect(titles()).toHaveLength(2);
});
