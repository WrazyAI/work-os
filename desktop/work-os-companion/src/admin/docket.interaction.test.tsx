// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PORTRAIT_STARTER } from "@wrazy/work-os-shared/portrait";
import { PortraitProvider } from "@wrazy/work-os-shared/ui/Portrait";
import { NotificationProvider } from "../NotificationFlyouts";
import { installDocketPreview, type DocketScenario } from "./docketPreview";
import TasksPage from "./TasksPage";

/** The shipped page over the scripted backend: real requests, paging, counts,
 * writes and failures, held in memory. */
vi.setConfig({ testTimeout: 25_000 });

let root: Root;
let host: HTMLElement;
let uninstall: () => void;
let client: QueryClient;

async function mount(props: Parameters<typeof TasksPage>[0] = {}, scenario: DocketScenario = "dense") {
  uninstall = installDocketPreview(scenario);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  await act(async () => root.render(<QueryClientProvider client={client}><NotificationProvider><TasksPage {...props} /></NotificationProvider></QueryClientProvider>));
}
async function until<T>(read: () => T | null | undefined | false): Promise<T> {
  const deadline = Date.now() + 8000;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out: ${read}\n${document.body.textContent?.slice(0, 600)}`);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 15)); });
  }
}
const text = () => document.body.textContent ?? "";
const result = () => host.querySelector(".dk-result > span")?.textContent ?? "";
const rows = () => host.querySelectorAll("tr[data-task-row]").length;
const button = (name: string | RegExp, from: ParentNode = document) => [...from.querySelectorAll<HTMLButtonElement>("button")].reverse().find((entry) => {
  const label = entry.getAttribute("aria-label") ?? entry.textContent?.trim() ?? "";
  return typeof name === "string" ? label === name : name.test(label);
});
const click = async (name: string | RegExp, from?: ParentNode) => {
  const target = await until(() => button(name, from));
  await act(async () => target.click());
};
const type = async (label: string, value: string) => {
  const field = await until(() => document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[aria-label="${label}"]`));
  const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const press = (key: string, init: KeyboardEventInit = {}) => act(async () => { (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init })); });

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  uninstall();
  window.__docketFail = undefined;
  host.remove();
  vi.unstubAllGlobals();
});

it("states whole-record totals and opens exactly the overdue tasks it counted", async () => {
  await mount();
  await until(() => rows() === 100);
  expect(result()).toBe("100 of 276 open tasks");
  const hero = await until(() => host.querySelector<HTMLButtonElement>(".dk-hero-action"));
  const overdue = Number(/^(\d+) overdue/.exec(hero.textContent!)![1]);
  await act(async () => hero.click());
  await until(() => result() === `${overdue} overdue tasks`);
  await until(() => rows() === overdue);
  expect(host.querySelectorAll('tr[data-task-row]:not([data-state="overdue"])')).toHaveLength(0);
});

it("keeps search and person when the calendar replaces the summary, and matches day counts to rows", async () => {
  await mount({ initialPersonId: "p-1" });
  await until(() => rows() > 0);
  await type("Search tasks", "a");
  await click("Calendar");
  expect(host.querySelector(".dk-hero")).toBeNull();
  expect(host.querySelector<HTMLInputElement>('[aria-label="Search tasks"]')!.value).toBe("a");
  expect(button("Filter by person: Amara Okafor")).toBeDefined();
  // A light day shows only dots; every day states its count in its label.
  const countOf = (entry: Element) => Number(/(\d+) tasks?/.exec(entry.getAttribute("aria-label") ?? "")?.[1] ?? 0);
  const day = await until(() => [...host.querySelectorAll<HTMLButtonElement>(".dk-days button")].find((entry) => countOf(entry) > 0));
  const count = countOf(day);
  await act(async () => day.click());
  expect(day.getAttribute("aria-pressed")).toBe("true");
  await until(() => result().startsWith(`${count} open task`));
  await until(() => rows() === count);
  await act(async () => day.click());
  expect(day.getAttribute("aria-pressed")).toBe("false");
  // Back in the list, no hidden day filter remains.
  await click("List");
  await until(() => /^\d+( of \d+)? open tasks?$/.test(result()));
});

it("names a missing title, keeps the form through a failed save, and never claims a success", async () => {
  await mount({}, "sparse");
  await until(() => rows() === 2);
  await click("Add task", host);
  await click("Add task", await until(() => document.querySelector(".admin-drawer-foot")));
  expect(text()).toContain("Give the task a name before saving it.");
  await type("Task name", "Write the release note");
  window.__docketFail = "The record is locked.";
  await click("Add task", document.querySelector(".admin-drawer-foot")!);
  await until(() => text().includes("The record is locked."));
  expect(document.querySelector<HTMLTextAreaElement>('[aria-label="Task name"]')!.value).toBe("Write the release note");
  expect(text()).not.toContain("was added to");
  window.__docketFail = undefined;
  await click("Add task", document.querySelector(".admin-drawer-foot")!);
  await until(() => rows() === 3);
  expect(text()).toContain("was added to the organization task record");
  expect(document.querySelector(".dk-form")).toBeNull();
});

it("opens Assign from the row menu in the detail drawer, not the editor", async () => {
  await mount({}, "sparse");
  await until(() => rows() === 2);
  await click(/^Actions for /);
  await until(() => document.querySelector(".anchored-menu"));
  await click("Assign", document.querySelector(".anchored-menu")!);
  await until(() => document.querySelector('[role="group"][aria-label="Assignees"]'));
  expect(document.querySelector(".dk-form")).toBeNull();
});

it("shows the server's evidence rule in the drawer and leaves the task open", async () => {
  await mount({ initialTaskId: "task-3" });
  await click("Mark complete", await until(() => document.querySelector(".admin-drawer-foot")));
  await until(() => text().includes("Attach completion evidence"));
  expect(button("Mark complete")).toBeDefined();
  expect(text()).not.toContain("was marked complete");
});

it("asks before discarding an edit, and Escape closes only the top layer", async () => {
  await mount({ initialTaskId: "task-1" });
  await click("Edit task");
  await type("Task name", "Changed");
  await press("Escape");
  await until(() => text().includes("Discard your changes?"));
  await click("Discard");
  await until(() => !document.querySelector(".dk-form"));
  expect(document.querySelectorAll(".admin-drawer")).toHaveLength(1);
});

it("keeps loaded tasks on screen when a refresh fails, and says how old they are", async () => {
  await mount({}, "stale");
  await until(() => rows() === 100);
  await act(async () => { void client.invalidateQueries({ queryKey: ["work-os", "admin", "tasks"] }); });
  await until(() => text().includes("Couldn’t refresh the loaded tasks."));
  expect(rows()).toBe(100);
});

it("counts recaps over the whole period and filters to the ones awaiting review", async () => {
  await mount({ initialRecapView: true });
  await until(() => host.querySelector(".admin-recap-row"));
  expect(result()).toBe("240 recaps · last 30 days");
  const action = await until(() => host.querySelector<HTMLButtonElement>(".dk-hero-action"));
  const awaiting = Number(/^(\d+) awaiting/.exec(action.textContent!)![1]);
  await act(async () => action.click());
  await until(() => result().startsWith(`${awaiting} recaps`));
  const statuses = new Set([...host.querySelectorAll(".admin-recap-row .admin-recap-status")].map((entry) => entry.textContent));
  expect([...statuses]).toEqual(["Awaiting review"]);
  // Read-only: the ledger offers no approval, confirmation or edit.
  expect([...host.querySelectorAll("button")].filter((entry) => /approve|confirm|correct|edit/i.test(entry.textContent ?? "") && !entry.matches(".admin-recap-row, .dk-hero-action, .dk-picker"))).toHaveLength(0);
});

it("locks the form while it saves, and keeps an unfinished task across a visit to Recaps", async () => {
  await mount({}, "sparse");
  await until(() => rows() === 2);
  await click("Add task", host);
  await type("Task name", "Half a thought");
  await press("Escape");
  await click("Recaps", host);
  await until(() => host.querySelector(".admin-recap-row"));
  await click("Tasks", host);
  await until(() => rows() === 2);
  await click("Add task", host);
  const name = await until(() => document.querySelector<HTMLTextAreaElement>('[aria-label="Task name"]'));
  expect(name.value).toBe("Half a thought");
  // Enter that confirms composed text is not a save.
  await act(async () => { name.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, isComposing: true })); });
  expect(button("Adding…")).toBeUndefined();
  await click("Add task", document.querySelector(".admin-drawer-foot")!);
  expect(document.querySelector<HTMLFieldSetElement>(".dk-form fieldset")!.disabled).toBe(true);
  await until(() => rows() === 3);
});

it("a slow assignment save never closes the next task's assignee edit", async () => {
  await mount({}, "sparse");
  await until(() => rows() === 2);
  const assign = async (row: number) => {
    await act(async () => host.querySelectorAll<HTMLButtonElement>('button[aria-label^="Actions for "]')[row]!.click());
    await click("Assign", await until(() => document.querySelector(".anchored-menu")));
    const list = await until(() => document.querySelector('[role="group"][aria-label="Assignees"]'));
    await act(async () => list.querySelectorAll<HTMLInputElement>("input[type=checkbox]")[3]!.click());
  };
  await assign(0);
  await act(async () => button("Save assignees")!.click());
  await click("Close");
  await assign(1);
  await until(() => text().includes("is assigned to"));
  expect(button("Save assignees")?.disabled).toBe(false);
});

it("closes an open recap that the chosen day does not hold", async () => {
  await mount({ initialRecapView: true });
  await until(() => host.querySelector(".admin-recap-row"));
  await click("Calendar");
  await until(() => host.querySelectorAll(".admin-recap-day").length > 1);
  const days = host.querySelectorAll(".admin-recap-day");
  const older = [...host.querySelectorAll<HTMLButtonElement>(".admin-recap-row")].at(-1)!;
  expect(days.length).toBeGreaterThan(1);
  await act(async () => older.click());
  await until(() => document.querySelector(".admin-recap-folio"));
  await click("Today", host);
  expect(document.querySelector(".admin-recap-folio")).toBeNull();
});

it("shows saved portraits everywhere the page shows a face, and initials only without one", async () => {
  const saved = new Set(["p-1", "p-2", "p-3", "p-4"]);
  const people = Object.fromEntries([...saved].map((id) => [id, { config: PORTRAIT_STARTER, revision: 1 }]));
  // Cleared on purpose: this person is shown by initials.
  const directory = { scope: { organizationId: "o", userId: "u" }, available: true, self: null, selfSubject: null, selfPicture: "portrait" as const, members: {}, choices: {}, photos: {}, people: { ...people, "p-5": { config: null, revision: 2 } } };
  uninstall = installDocketPreview("dense");
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const page = (props: Parameters<typeof TasksPage>[0]) => act(async () => root.render(
    <PortraitProvider directory={directory}><QueryClientProvider client={client}><NotificationProvider><TasksPage key={JSON.stringify(props)} {...props} /></NotificationProvider></QueryClientProvider></PortraitProvider>));
  const names = [["Amara Okafor", true], ["Ben Sato", true], ["Elif Kaya", false], ["Farid Haddad", false]] as const;
  const check = (scope: string) => {
    let seen = 0;
    for (const face of document.querySelectorAll(`${scope} .dp-person`)) {
      // Stacked faces follow the order of the names beside them.
      const stack = face.closest(".dk-people");
      const label = stack
        ? (stack.getAttribute("title") ?? stack.textContent!).split(", ")[[...face.parentElement!.children].indexOf(face)]!
        : face.closest("li")!.textContent!;
      const named = names.find(([name]) => label.endsWith(name));
      if (!named) continue;
      seen += 1;
      expect(!!face.querySelector(".portrait-badge"), `${scope}: ${named[0]}`).toBe(named[1]);
    }
    expect(seen, scope).toBeGreaterThan(0);
  };
  await page({});
  await until(() => rows() === 100);
  check("tr[data-task-row]");
  await click(/^Filter by person/);
  await until(() => document.querySelector(".dk-pop .dp-person"));
  check(".dk-pop");
  await page({ initialRecapView: true });
  await until(() => host.querySelector(".admin-recap-row .dp-person"));
  expect(host.querySelector(".admin-recap-row .portrait-badge")).not.toBeNull();
});
