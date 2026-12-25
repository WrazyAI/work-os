// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import PeoplePage from "./PeoplePage";
import { nameLength } from "./PeopleIndex";
import { seedAdminFixtures } from "./adminFixtures";
import { adminKeys } from "./data";
import { NotificationProvider } from "../NotificationFlyouts";

vi.mock("../api", async (original) => ({ ...await original<typeof import("../api")>(), apiRequest: vi.fn() }));
import { apiRequest } from "../api";

const request = vi.mocked(apiRequest);
let host: HTMLDivElement;
let root: Root;
let client: QueryClient;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  request.mockReset().mockImplementation(async () => ({ person: { display_name: "Amara Okafor" } }) as never);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: Infinity } } });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 20)); });
async function show(props: Parameters<typeof PeoplePage>[0] = {}, seed = true) {
  if (seed) seedAdminFixtures(client, "dense", true);
  await act(async () => root.render(<QueryClientProvider client={client}><NotificationProvider><PeoplePage {...props} /></NotificationProvider></QueryClientProvider>));
  await settle();
}
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const names = () => all(".pi-roster button b").map((node) => node.textContent);
const chosen = () => document.querySelector('.pi-roster button[aria-pressed="true"] b')?.textContent;
const button = (label: string, within = "") => all(`${within} button`.trim()).find((node) => node.textContent!.trim().startsWith(label) || node.getAttribute("aria-label") === label)!;
const click = async (node: HTMLElement) => { await act(async () => node.click()); await settle(); };
const press = async (node: Element, key: string) => { await act(async () => { node.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); }); };
async function search(text: string) {
  const input = document.querySelector<HTMLInputElement>('[aria-label="Search people"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const visibleBlocks = () => all(".admin-person-record .admin-block").filter((node) => !node.hidden).map((node) => node.querySelector("h3")?.textContent?.trim());

it("shows the chosen teammate's day from the loaded team record without another request", async () => {
  await show();
  expect(names()).toHaveLength(8);
  expect(chosen()).toBe("Amara Okafor");
  await click(button("Next teammate"));
  expect(document.querySelector(".pi-cover h2")!.textContent).toBe(names()[1]);
  expect(request).not.toHaveBeenCalled();
});

it("keeps one tab stop in the list and moves it with the arrow keys", async () => {
  await show();
  const first = all(".pi-roster button")[0]!;
  first.focus();
  await press(first, "ArrowDown");
  expect(chosen()).toBe(names()[1]);
  expect(document.activeElement!.textContent).toContain(names()[1]!);
  await press(document.activeElement!, "End");
  expect(chosen()).toBe(names().at(-1));
  await press(document.activeElement!, "Home");
  expect(chosen()).toBe(names()[0]);
  expect(all('.pi-roster button[tabindex="0"]')).toHaveLength(1);
});

it("falls back to a visible person while filtering and returns to the choice afterwards", async () => {
  await show();
  await click(button("Next teammate"));
  const choice = chosen();
  await search("grace");
  expect(chosen()).toBe("Grace Lin");
  await search("nobody here");
  expect(document.querySelector(".pi-empty")!.textContent).toContain("No people match these filters");
  await click(button("Clear", ".pi-empty"));
  expect(chosen()).toBe(choice);
});

it("opens every record on Today and shows one part at a time", async () => {
  await show();
  await click(button("Open Amara Okafor record"));
  expect(visibleBlocks()).toEqual(["Today", "Recaps"]);
  await press(button("Today", ".pi-nav"), "ArrowRight");
  expect(visibleBlocks()).toEqual(["Schedule", "Recent workdays"]);
  await press(document.activeElement!, "End");
  expect(visibleBlocks()).toEqual(["Mappings", "Employee concerns"]);
});

it("still saves a role change from Profile", async () => {
  await show({ initialPersonId: "p-1" });
  await click(button("Profile", ".pi-nav"));
  const select = document.querySelector<HTMLSelectElement>('[aria-label="Set role profile"]')!;
  const next = [...select.options].find((option) => option.value && option.value !== select.value)!;
  await act(async () => { select.value = next.value; select.dispatchEvent(new Event("change", { bubbles: true })); });
  await settle();
  const write = request.mock.calls.find(([, init]) => init?.method && init.method !== "GET")!;
  expect(JSON.stringify(write)).toContain(next.value);
});

it.each([["submitted", ["Work arrangement proposal", "Today", "Recaps"]], ["confirmed", ["Today", "Recaps"]]])("places a %s arrangement where it is needed", async (status, blocks) => {
  seedAdminFixtures(client, "dense", true);
  client.setQueryData(adminKeys.person("p-1"), (current: object) => ({ ...current, arrangementProposal: {
    status, revision: 1, submittedAt: "2026-12-23T09:00:00.000Z", timezone: "UTC", note: null, canReview: true,
    schedule: { arrangement: "scheduled", daysOfWeek: [1, 2], shiftStart: "09:00", shiftEnd: "17:00", breaks: [] },
  } }));
  await show({ initialPersonId: "p-1" }, false);
  expect(visibleBlocks()).toEqual(blocks);
  await click(button("Workdays", ".pi-nav"));
  expect(visibleBlocks().includes("Work arrangement proposal")).toBe(status === "confirmed");
});

it("keeps an approval receipt on Today when another person's review finishes late", async () => {
  seedAdminFixtures(client, "dense", true);
  const propose = (id: string, status: string) => client.setQueryData(adminKeys.person(id), (current: object) => ({ ...current, arrangementProposal: {
    status, revision: 1, submittedAt: "2026-12-23T09:00:00.000Z", timezone: "UTC", note: null, canReview: true,
    schedule: { arrangement: "scheduled", daysOfWeek: [1, 2], shiftStart: "09:00", shiftEnd: "17:00", breaks: [] },
  } }));
  propose("p-1", "submitted");
  propose("p-2", "submitted");
  const finish: Record<string, () => void> = {};
  request.mockImplementation(((path: string, init?: RequestInit) => init?.method === "POST"
    ? new Promise((resolve) => { finish[path.split("/").at(-2)!] = () => resolve({ status: "confirmed", effectiveFrom: null }); })
    : new Promise(() => undefined)) as never);
  await show({}, false);
  for (const [name, id] of [["Amara Okafor", "p-1"], ["Ben Sato", "p-2"]] as const) {
    await click(all(".pi-roster button").find((node) => node.textContent!.includes(name))!);
    await click(button(`Open ${name} record`));
    await click(button("Approve arrangement"));
    expect(finish[id]).toBeTypeOf("function");
    if (id === "p-1") await click(document.querySelector<HTMLElement>('.admin-drawer [aria-label^="Close"]')!);
  }
  finish["p-2"]!();
  await settle();
  await act(async () => { propose("p-2", "confirmed"); });
  finish["p-1"]!();
  await settle();
  expect(visibleBlocks()[0]).toBe("Work arrangement proposal");
  expect(document.querySelector('[aria-label="Work arrangement review"]')!.textContent).toContain("Arrangement approved");
});

it("offers Retry when the team cannot load, and keeps the last team when a refresh fails", async () => {
  request.mockRejectedValue(new Error("Team unavailable"));
  await show({}, false);
  expect(host.textContent).toContain("Team unavailable");
  expect(names()).toHaveLength(0);
  seedAdminFixtures(client, "dense", true);
  await settle();
  expect(names()).toHaveLength(8);
  await act(async () => { await client.refetchQueries({ type: "active" }); });
  await settle();
  expect(host.textContent).toContain("Showing the last team record");
  expect(names()).toHaveLength(8);
});

it("steps the card title down for a long name or a long surname", () => {
  expect(["Ada Lin", "Maya Fernandez"].map(nameLength)).toEqual([undefined, undefined]);
  // Short overall, but the surname alone would not fit the largest size.
  expect(["Joost Vandenberg", "Christopher Lee", "Mohammed Abdulrahman"].map(nameLength)).toEqual(["medium", "medium", "medium"]);
  expect(["Marie Vandenberghe-Dubois", "Maximiliana Konstantinopoulou"].map(nameLength)).toEqual(["long", "long"]);
});
