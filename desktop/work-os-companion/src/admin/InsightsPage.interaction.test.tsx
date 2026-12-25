// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../api", async (original) => ({ ...await original<typeof import("../api")>(), apiRequest: vi.fn() }));

import { ApiRequestError, apiRequest } from "../api";
import InsightsPage from "./InsightsPage";
import { insightRecords, insightsPayload } from "./insights/insightsPreview";
import { newMemory, type InsightsMemory } from "./insights/view";
import type { OpenSection } from "./insights/records";

const today = "2026-12-23";
const records = insightRecords("dense", today);
let host: HTMLDivElement, root: Root, client: QueryClient, asked: string[];
/** Holds or fails an Insights read, by its query. */
let gate: (params: URLSearchParams) => Promise<void> | void;
let batches: ((params: URLSearchParams) => unknown) | null;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${today}T15:00:00`) });
  asked = [];
  gate = () => undefined;
  batches = null;
  vi.mocked(apiRequest).mockImplementation(async (path) => {
    asked.push(path);
    const url = new URL(path, "https://fixture.invalid");
    const params = url.searchParams;
    if (url.pathname.endsWith("/admin/insights")) {
      await gate(params);
      return insightsPayload(records, params.get("range") as "7d", params.get("personId") ?? "", params.get("through") ?? today);
    }
    if (url.pathname.endsWith("/otto/records")) {
      if (batches) return batches(params);
      const items = records.done.filter((row) => row.personId === params.get("personIds") && row.date >= params.get("from")! && row.date <= params.get("through")!)
        .map((row) => ({ id: row.id, personId: row.personId, source: "task", localDate: row.date, occurredAt: `${row.date}T10:00:00.000Z`, text: `Completed: ${row.title}`, recordUrl: `/work-os/admin/tasks?task=${row.id}` }));
      return { items, nextCursor: null, total: items.length };
    }
    if (url.pathname.endsWith("/evidence")) return { evidence: records.evidence.filter((row) => row.personId === params.get("personId") && row.source === "worktivity" && row.date >= params.get("from")! && row.date <= params.get("to")!)
      .map((row) => ({ id: row.id, person_id: row.personId, source: row.source, title: row.title, evidence_date: row.date, metrics: { totalMinutes: row.minutes, topApps: row.apps } })) };
    if (url.pathname.endsWith("/reports")) return { reports: [] };
    return {};
  });
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  client.clear();
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const settle = () => act(async () => { for (let turn = 0; turn < 6; turn += 1) await new Promise((resolve) => setTimeout(resolve, 0)); });
async function show(props: { memory?: InsightsMemory; onOpenSection?: OpenSection; initialPersonId?: string } = {}) {
  await act(async () => { root.render(<QueryClientProvider client={client}><InsightsPage {...props} /></QueryClientProvider>); });
  await settle();
}
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const one = (selector: string) => { const node = document.querySelector<HTMLElement>(selector); expect(node, selector).not.toBeNull(); return node!; };
const button = (words: string, within = "button") => { const node = all(within).find((entry) => entry.textContent?.trim() === words || entry.getAttribute("aria-label") === words); expect(node, words).toBeDefined(); return node!; };
async function press(node: HTMLElement) { node.focus(); await act(async () => { node.click(); }); await settle(); }
const done = (personId: string, from: string, to = today) => records.done.filter((row) => (!personId || row.personId === personId) && row.date >= from && row.date <= to).length;
const returnKey = () => (document.activeElement as HTMLElement).dataset.return;

it("moves the headline, chart, reading and people together", async () => {
  await show();
  expect(one(".sg-headline strong").textContent).toBe(String(done("", "2026-12-17")));
  expect(one(".sg-when b").textContent).toContain("2026");
  await press(all(".sg-plot button")[1]!);
  const day = done("", "2026-12-18", "2026-12-18");
  expect(one(".sg-walk small").textContent).toContain(String(day));
  expect(all(".sg-person b").reduce((sum, node) => sum + Number(node.textContent), 0)).toBe(day);
  await press(button("Check-ins", ".sg-signal .ui-switch button"));
  expect(one(".sg-headline h2").textContent).toBe("Check-ins");
  expect(one(".sg-people header p").textContent).toBe("Check-ins by person");
  expect(all(".sg-plot button")[1]!.getAttribute("aria-pressed")).toBe("true");
  // Metric and day are a view of the answer in hand.
  expect(asked).toHaveLength(1);
});

it("keeps the last answer labelled as itself until the next arrives", async () => {
  let release = () => {};
  gate = (params) => params.get("range") === "30d" ? new Promise<void>((resolve) => { release = resolve; }) : undefined;
  await show();
  const before = one(".sg-when b").textContent;
  await press(button("30 days"));
  expect(one(".sg-when b").textContent).toBe(before);
  expect(one(".sg-when [role=status]").textContent).toBe("Loading…");
  expect(one(".sg-headline strong").textContent).toBe(String(done("", "2026-12-17")));
  expect(one(".sg-body").hasAttribute("inert")).toBe(true);
  // Going back before it lands leaves the late answer out of the page.
  await press(button("7 days"));
  await act(async () => { release(); });
  await settle();
  expect(one(".sg-when b").textContent).toBe(before);
  expect(one(".sg-body").hasAttribute("inert")).toBe(false);
});

it("opens a person's records on the figure's own days and returns to it", async () => {
  await show();
  await press(one('[data-return="matrix:p-2:2026-12-17"]'));
  const drawer = one('[role="dialog"]');
  expect(drawer.textContent).toContain("Ben Sato");
  expect(drawer.textContent).toContain("Dec 17, 2026");
  await press(button("Full range"));
  await press(one('[data-return="record:tasks"]'));
  expect(one(".sg-sources header").textContent).toContain("Ben Sato");
  const count = done("p-2", "2026-12-17");
  expect(all(".sg-rows li")).toHaveLength(count);
  expect(one("#sg-source-title").textContent).toContain(`${count} in Insights`);
  const read = new URL(asked.at(-1)!, "https://fixture.invalid").searchParams;
  expect(Object.fromEntries(read)).toMatchObject({ personIds: "p-2", from: "2026-12-17", through: today, source: "task" });
  await press(button("Back to Insights"));
  expect(returnKey()).toBe("record:tasks");
});

it("comes back from another page to the same record, days and control", async () => {
  const memory = newMemory();
  const opened: Array<Parameters<OpenSection>> = [];
  await show({ memory, onOpenSection: (...target) => { opened.push(target); } });
  await press(button("30 days"));
  await press(one('[data-return="signal:p-2"]'));
  await press(button("Full range"));
  await press(one('[data-return="record:reports"]'));
  await press(one('[data-return="source:owner"]'));
  expect(opened).toEqual([["review", { personId: "p-2", reportsFrom: "2026-11-24", reportsTo: today }]]);
  await act(async () => { root.render(null); });
  memory.resume = true;
  await show({ memory });
  expect(one(".sg-sources header").textContent).toContain("Ben Sato");
  expect(returnKey()).toBe("source:owner");
  await press(button("Back to Insights"));
  expect(returnKey()).toBe("record:reports");
  expect(one('[role="dialog"]').textContent).toContain("Nov 24 – Dec 23, 2026");
});

it("keeps figures through a failed refresh and offers another try", async () => {
  await show();
  gate = () => { throw new ApiRequestError("Unavailable", 503, true); };
  await act(async () => { await client.refetchQueries(); });
  await settle();
  expect(host.textContent).toContain("Insights couldn’t refresh.");
  expect(one(".sg-headline strong").textContent).toBe(String(done("", "2026-12-17")));
  gate = () => undefined;
  await press(button("Retry"));
  expect(host.textContent).not.toContain("couldn’t refresh");
});

it("explains a first read that fails", async () => {
  gate = () => { throw new ApiRequestError("Unavailable", 503, true); };
  await show();
  expect(one('[role="alert"]').textContent).toContain("Insights could not be loaded.");
  expect(all(".sg-headline")).toHaveLength(0);
});

it("opens on the person another page asked about", async () => {
  await show({ initialPersonId: "p-2" });
  expect(asked[0]).toContain("personId=p-2");
  expect(one(".sg-portrait h2").textContent).toBe("Ben Sato");
  expect(one(".sg-headline strong").textContent).toBe(String(done("p-2", "2026-12-17")));
});

it("pages through every record when batches do not fill a page", async () => {
  // Twenty-seven rows, then twenty: neither is a whole number of pages.
  batches = (params) => {
    const [start, size] = params.get("cursor") ? [27, 20] : [0, 27];
    const items = Array.from({ length: size }, (_, index) => ({ id: `c-${start + index}`, personId: "p-2", source: "update", localDate: today, occurredAt: new Date(Date.UTC(2026, 11, 23, 12) - (start + index) * 60_000).toISOString(), text: `Completed: note ${start + index}`, recordUrl: "" }));
    return { items, nextCursor: params.get("cursor") ? null : "next", total: 47 };
  };
  await show({ initialPersonId: "p-2" });
  await press(one('[data-return="portrait"]'));
  await press(button("Full range"));
  await press(one('[data-return="record:checkins"]'));
  const seen: string[] = [];
  for (;;) {
    seen.push(...all(".sg-rows li b").map((node) => node.textContent!));
    const older = button("Older records") as HTMLButtonElement;
    if (older.disabled) break;
    await press(older);
  }
  // In order, none skipped, and a check-in keeps its own words.
  expect(seen).toEqual(Array.from({ length: 47 }, (_, index) => `Completed: note ${index}`));
});

it("returns to app records inside a folded part of the employee record", async () => {
  await show();
  await press(one('[data-return="signal:p-2"]'));
  await press(button("Full range"));
  const fold = all('[role="dialog"] details').find((node) => node.textContent!.includes("Apps & sites")) as HTMLDetailsElement;
  await act(async () => { fold.open = true; fold.dispatchEvent(new Event("toggle")); });
  await settle();
  await press(one('[data-return="record:apps"]'));
  expect(one("#sg-source-title").textContent).toContain("Apps & sites");
  await press(button("Back to Insights"));
  expect(returnKey()).toBe("record:apps");
});

it("lets go of a pinned person who leaves the chart", async () => {
  await show();
  await press(all(".sg-pin").find((node) => node.getAttribute("aria-label")!.includes(records.people.find((person) => person.id === "p-2")!.name))!);
  expect(all('.sg-part[data-dim="true"]').length).toBeGreaterThan(0);
  await press(all(".sg-filters button").find((node) => node.getAttribute("aria-label")?.startsWith("Employee"))!);
  await press(all('[role="option"]').find((node) => node.textContent!.includes(records.people.find((person) => person.id === "p-1")!.name))!);
  expect(all(".sg-part").length).toBeGreaterThan(0);
  expect(all('.sg-part[data-dim="true"]')).toHaveLength(0);
});

it("comes back to a later page of records after the list was let go", async () => {
  batches = (params) => {
    const start = Number(params.get("cursor") ?? 0);
    const items = Array.from({ length: 27 }, (_, index) => ({ id: `t-${start + index}`, personId: "p-2", source: "task", localDate: today, occurredAt: new Date(Date.UTC(2026, 11, 23, 12) - (start + index) * 60_000).toISOString(), text: `Completed: task ${start + index}`, recordUrl: `/work-os/admin/tasks?task=t-${start + index}` }));
    return { items, nextCursor: start < 54 ? String(start + 27) : null, total: 81 };
  };
  const memory = newMemory();
  const opened = vi.fn();
  await show({ memory, onOpenSection: opened });
  await press(one('[data-return="signal:p-2"]'));
  await press(button("Full range"));
  await press(one('[data-return="record:tasks"]'));
  for (let turn = 0; turn < 3; turn += 1) await press(button("Older records"));
  const place = all(".sg-rows li b").map((node) => node.textContent);
  const row = all('.sg-rows [data-return^="source:"]')[2]!;
  const key = row.dataset.return;
  await press(row);
  expect(opened).toHaveBeenCalled();
  await act(async () => { root.render(null); });
  client.removeQueries({ queryKey: ["work-os", "admin", "insights", "records"] });
  memory.resume = true;
  await show({ memory, onOpenSection: opened });
  await settle();
  expect(all(".sg-rows li b").map((node) => node.textContent)).toEqual(place);
  expect(returnKey()).toBe(key);
});
