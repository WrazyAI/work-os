// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NotificationProvider } from "../NotificationFlyouts";
import { adminKeys } from "./data";
import { installDispatchPreview, previewConcerns, type DispatchScenario } from "./dispatchPreview";
import OverviewPage from "./OverviewPage";
import { newSectionMemory, type SectionMemory } from "./sectionMemory";

/** The shipped page over a scripted backend: real queries, real dialog. */

let client: QueryClient;
let host: HTMLElement;
let root: Root;
let uninstall = () => {};
const opened = { section: vi.fn(), person: vi.fn(), recaps: vi.fn() };

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  Element.prototype.scrollIntoView ??= () => {};
  Object.values(opened).forEach((mock) => mock.mockReset());
});
afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  uninstall();
  host.remove();
  vi.unstubAllGlobals();
});

async function until(done: () => unknown) {
  const deadline = Date.now() + 4000;
  while (!done()) {
    if (Date.now() > deadline) throw new Error(`Still waiting. Page: ${document.body.textContent?.slice(0, 400)}`);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 15)); });
  }
}
async function open(scenario: DispatchScenario, ready = ".dp-pair .dp-issue", memory?: SectionMemory) {
  uninstall = installDispatchPreview(scenario);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root.render(
    <QueryClientProvider client={client}><NotificationProvider>
      <OverviewPage memory={memory} concerns={previewConcerns(scenario)} viewer={{ personId: null, avatarUrl: null }} onOpenSection={opened.section} onOpenPerson={opened.person} onOpenRecaps={opened.recaps} />
    </NotificationProvider></QueryClientProvider>,
  ));
  await until(() => host.querySelector(ready));
}
const text = (selector: string) => document.querySelector(selector)?.textContent ?? "";
const button = (name: string, scope: ParentNode = document) => {
  const match = [...scope.querySelectorAll("button")].find((node) => (node.getAttribute("aria-label") ?? node.textContent ?? "").trim().startsWith(name));
  if (!match) throw new Error(`No button "${name}"`);
  return match;
};
const click = async (name: string, scope?: ParentNode) => {
  const target = button(name, scope);
  target.focus();
  await act(async () => target.click());
};
/** Resting the pointer on a queue row: it has to really move there. */
const hover = async (name: string) => {
  const target = button(name, host.querySelector(".dp-queue")!);
  const event = new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse" });
  Object.defineProperty(event, "movementX", { value: 4 });
  await act(async () => { target.dispatchEvent(event); });
};
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const press = (key: string) => act(async () => { (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });
const refresh = () => act(async () => { await client.refetchQueries({ queryKey: adminKeys.overview(new Date().toISOString().slice(0, 10)).slice(0, 2) }); });
const current = () => text('.dp-queue-row[aria-current="true"] .dp-row-main');

it("keeps the inbox and the queue on the same issue, wrapping at both ends", async () => {
  await open("dense");
  expect(text(".dp-issue h3")).toBe("Disputed evidence");
  await click("Previous issue");
  expect(text(".dp-issue h3")).toBe("Overdue tasks");
  expect(current()).toBe("Overdue tasks");
  await click("Next issue");
  expect(current()).toBe("Disputed evidence");
  await click("Next issue");
  await click("Next issue");
  expect(text(".dp-issue h3")).toBe("Missing reports");
  expect(text(".dp-lead .dp-sr[aria-live]")).toBe("Issue 3 of 5: Missing reports, 2 people.");
});

it("previews a queue row on focus and on hover, and leaves the page where it is", async () => {
  await open("dense");
  await act(async () => button("Missing reports", host.querySelector(".dp-queue")!).focus());
  expect(text(".dp-issue h3")).toBe("Missing reports");
  expect(current()).toBe("Missing reports");
  // The focused row is already read out; the banner stays quiet.
  expect(text(".dp-lead .dp-sr[aria-live]")).toBe("");
  await hover("Overdue tasks");
  await until(() => text(".dp-issue h3") === "Overdue tasks");
  expect(opened.section).not.toHaveBeenCalled();
  expect(dialog()).toBeNull();
});

it("keeps the issue the pager chose while the pointer was still resting on a row", async () => {
  await open("dense");
  await hover("Overdue tasks");
  await click("Next issue");
  const chosen = current();
  expect(chosen).not.toBe("Overdue tasks");
  await act(async () => { await new Promise((done) => setTimeout(done, 200)); });
  expect(current()).toBe(chosen);
});

it("opens the filtered page from a queue row, or the details when there is no page", async () => {
  await open("dense");
  await click("Overdue tasks", host.querySelector(".dp-queue")!);
  expect(opened.section).toHaveBeenCalledTimes(1);
  expect(opened.section).toHaveBeenCalledWith("tasks", { taskView: "open", taskSort: "overdue" });
  expect(dialog()).toBeNull();
  await click("Missing reports", host.querySelector(".dp-queue")!);
  expect(opened.section).toHaveBeenCalledTimes(1);
  expect(dialog()!.textContent).toContain("Missing reports");
});

it("moves off an issue that was handled, without announcing or animating it", async () => {
  await open("resolved");
  expect(text(".dp-issue h3")).toBe("Disputed evidence");
  await refresh();
  await until(() => text(".dp-issue h3") === "Missing reports");
  expect(current()).toBe("Missing reports");
  expect(document.querySelector(".dp-issue")!.hasAttribute("data-moved")).toBe(false);
  expect(text(".dp-lead .dp-sr[aria-live]")).toBe("");
});

it("does not replay the operator's move when a refresh removes that issue", async () => {
  await open("resolved");
  await click("Next issue");
  expect(document.querySelector(".dp-issue")!.hasAttribute("data-moved")).toBe(true);
  expect(text(".dp-lead .dp-sr[aria-live]")).toContain("Reports to review");
  await refresh();
  await until(() => text(".dp-issue h3") !== "Reports to review");
  expect(document.querySelector(".dp-issue")!.hasAttribute("data-moved")).toBe(false);
  expect(text(".dp-lead .dp-sr[aria-live]")).toBe("");
});

it("comes back to the issue the operator left", async () => {
  const memory = newSectionMemory();
  await open("dense", ".dp-pair .dp-issue", memory);
  await click("Overdue tasks", host.querySelector(".dp-queue")!);
  await act(async () => root.unmount());
  root = createRoot(host);
  await act(async () => root.render(
    <QueryClientProvider client={client}><NotificationProvider>
      <OverviewPage memory={memory} concerns={previewConcerns("dense")} onOpenSection={opened.section} onOpenPerson={opened.person} onOpenRecaps={opened.recaps} />
    </NotificationProvider></QueryClientProvider>,
  ));
  expect(text(".dp-issue h3")).toBe("Overdue tasks");
  expect(document.querySelector(".dp-issue")!.hasAttribute("data-moved")).toBe(false);
});

it("sends the action to the filtered page", async () => {
  await open("tasks");
  expect(document.querySelector(".dp-pager")).toBeNull();
  await click("Open overdue tasks");
  expect(opened.section).toHaveBeenCalledWith("tasks", { taskView: "open", taskSort: "overdue" });
});

it("lists who is missing a report and opens their record", async () => {
  await open("missing");
  await click("See who’s missing");
  expect(dialog()!.querySelectorAll(".dp-rows button")).toHaveLength(2);
  await act(async () => dialog()!.querySelector<HTMLElement>(".dp-rows button")!.click());
  expect(opened.person).toHaveBeenCalledTimes(1);
});

it("claims an empty queue only when every check answered", async () => {
  await open("clear");
  await until(() => text(".dp-issue h3") === "No decisions waiting");
  expect(document.querySelector(".dp-pager")).toBeNull();
  expect(text(".dp-queue")).toContain("The queue is empty.");
});

it("withholds the all-clear when the setup check failed, and recovers", async () => {
  await open("degraded");
  await until(() => text(".dp-queue").includes("The setup check didn’t load."));
  expect(text(".dp-issue h3")).toBe("Reports to review");
  await click("Try again", host.querySelector(".dp-queue")!);
  await until(() => !text(".dp-queue").includes("The setup check didn’t load."));
});

it("keeps the last snapshot, labelled, when a refresh fails", async () => {
  await open("stale");
  await refresh();
  await until(() => host.querySelector(".dp-alert"));
  expect(text(".dp-alert")).toContain("The overview didn’t refresh");
  expect(text(".dp-issue h3")).toBe("Disputed evidence");
  expect(text(".dp-team")).toContain("Last known attendance, not live.");
});

it("shows a first-load failure as unknown, then recovers on retry", async () => {
  await open("error", ".dp-unavailable");
  expect(host.textContent).not.toContain("No decisions");
  await click("Try again");
  await until(() => host.querySelector(".dp-issue"));
});

it("does not present missing attendance as an empty shift", async () => {
  await open("unobserved");
  expect(text(".dp-team")).toContain("Worktivity hasn’t reported attendance today.");
  await click("0Off shift");
  expect(dialog()!.textContent).toContain("No one is in this group right now.");
});

it("filters, searches and pages a large team", async () => {
  await open("large");
  await click("View everyone");
  expect(dialog()!.querySelectorAll(".dp-pass")).toHaveLength(24);
  await click("Show 24 more", dialog()!);
  expect(dialog()!.querySelectorAll(".dp-pass")).toHaveLength(48);
  const search = dialog()!.querySelector("input")!;
  const name = dialog()!.querySelectorAll(".dp-pass-main b")[30]!.textContent!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, name);
    search.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const names = [...dialog()!.querySelectorAll(".dp-pass-main b")].map((node) => node.textContent);
  expect(names.length).toBeGreaterThan(0);
  expect(new Set(names)).toEqual(new Set([name]));
});

it("reads the chart by keyboard and keeps the period total still", async () => {
  await open("dense");
  await click("Tasks completed:");
  const chart = dialog()!.querySelector(".dp-plot")!;
  const total = text(".dp-chart-head strong");
  const days = [...chart.querySelectorAll("button")];
  expect(days).toHaveLength(14);
  expect(days.filter((day) => day.tabIndex === 0)).toHaveLength(1);
  days.at(-1)!.focus();
  await press("Home");
  expect(document.activeElement).toBe(chart.querySelector("button"));
  await press("ArrowLeft");
  await press("ArrowRight");
  const second = chart.querySelectorAll("button")[1]!;
  expect(second.getAttribute("aria-pressed")).toBe("true");
  expect(second.getAttribute("aria-label")).toContain(text(".dp-receipt h3"));
  await act(async () => { chart.querySelectorAll("button")[9]!.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" })); });
  await press("ArrowRight");
  expect(document.activeElement).toBe(chart.querySelectorAll("button")[2]);
  expect(text(".dp-chart-head strong")).toBe(total);
  expect(dialog()!.querySelectorAll(".dp-table tbody tr")).toHaveLength(14);
});

it("returns focus to the trigger, or to the inbox when paging replaced it", async () => {
  await open("dense");
  await click("View everyone");
  expect(dialog()).not.toBeNull();
  await press("Escape");
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(button("View everyone"));
  await click("Details", host.querySelector(".dp-issue")!);
  await click("Next issue", dialog()!);
  await press("Escape");
  expect(text(".dp-issue h3")).toBe("Reports to review");
  expect(document.activeElement).toBe(button("Review reports", host.querySelector(".dp-issue")!));
});

it("leaves open activity rows alone across another row and a refresh", async () => {
  await open("dense");
  const rows = () => [...host.querySelectorAll(".dp-activity-row")] as HTMLElement[];
  await act(async () => rows()[0]!.click());
  await act(async () => rows()[2]!.click());
  await click("Show all 24");
  expect(rows()).toHaveLength(24);
  expect(rows().filter((row) => row.getAttribute("aria-expanded") === "true")).toHaveLength(2);
  await refresh();
  expect(rows().filter((row) => row.getAttribute("aria-expanded") === "true")).toHaveLength(2);
});

it("reads only what the visible issue needs and never writes", async () => {
  await open("dense");
  await until(() => text(".dp-issue p").includes("Worktivity"));
  const paths = () => window.__dispatchRequests!.map((request) => request.path.split("?")[0]!.replace("/api/work-os/", ""));
  expect(paths().sort()).toEqual(["admin/overview", "evidence", "readiness"]);
  await click("Next issue");
  await until(() => paths().includes("reports"));
  await click("Previous issue");
  await click("Next issue");
  expect(paths().filter((path) => path === "reports")).toHaveLength(1);
  expect(window.__dispatchRequests!.every((request) => request.method === "GET")).toBe(true);
});
