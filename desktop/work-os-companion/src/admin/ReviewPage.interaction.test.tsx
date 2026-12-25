// @vitest-environment happy-dom
import { act, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PORTRAIT_STARTER } from "@wrazy/work-os-shared/portrait";
import { PortraitProvider } from "@wrazy/work-os-shared/ui/Portrait";
import { NotificationProvider } from "../NotificationFlyouts";
import { installDaybookPreview, type DaybookScenario } from "./daybookPreview";
import ReviewPage from "./ReviewPage";
import type { DecisionNotes } from "./ReviewDialogs";

// The samples date themselves from "today". Only Date is faked; timers are real.
vi.hoisted(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-14T12:00:00Z") }));

type Props = ComponentProps<typeof ReviewPage>;
let uninstall = () => undefined as void;
let close = async () => undefined as void;

beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); });
afterEach(async () => { await close(); uninstall(); vi.unstubAllGlobals(); });

async function mount(scenario: DaybookScenario = "dense", props: Props = {}, portraits: ComponentProps<typeof PortraitProvider>["directory"] = null) {
  uninstall = installDaybookPreview(scenario);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const render = (key = "page") => act(async () => {
    root.render(<QueryClientProvider client={client}><PortraitProvider directory={portraits}><NotificationProvider><ReviewPage key={key} {...props} /></NotificationProvider></PortraitProvider></QueryClientProvider>);
  });
  close = async () => { await act(async () => root.unmount()); client.clear(); host.remove(); close = async () => undefined; };
  await render();
  return { client, render };
}
const until = (check: () => void, timeout = 4_000) => vi.waitFor(async () => { await act(async () => { await new Promise((done) => setTimeout(done, 15)); }); check(); }, { timeout, interval: 5 });
const all = <T extends HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)];
const one = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector);
const button = (text: string, scope: ParentNode = document) => [...scope.querySelectorAll<HTMLButtonElement>("button")]
  .find((node) => (node.getAttribute("aria-label") ?? node.textContent ?? "").replace(/\s+/g, " ").replace(/\d+$/, "").trim() === text);
const click = (node: Element | null | undefined) => { expect(node).toBeTruthy(); return act(async () => { (node as HTMLElement).click(); }); };
const press = (node: Element | null, key: string) => act(async () => { node!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });
const type = (node: HTMLTextAreaElement | null, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(node, value);
  node!.dispatchEvent(new Event("input", { bubbles: true }));
});
const names = () => all(".db-row-top b").map((node) => node.textContent);
const reader = () => one(".db-page h2")?.textContent;
const requests = (method: string, path: string) => window.__daybookRequests!.filter((entry) => entry.method === method && entry.path.startsWith(path));
const ready = () => until(() => expect(names().length).toBeGreaterThan(0));
const dialog = () => one<HTMLElement>('[role="dialog"]')!;

describe("EOD Review", () => {
  it("opens on the reports awaiting review, newest first, with the first one read", async () => {
    await mount();
    await ready();
    expect(all('.ui-filters button[aria-pressed="true"]').map((node) => node.textContent)).toEqual(["Awaiting review 5"]);
    expect(all(".ui-filters button em").map((node) => node.textContent)).toEqual(["5", "2", "2", "3", "12"]);
    expect(names()).toEqual(["Ben Sato", "Amara Okafor", "Hugo Berg", "Chloe Marin", "Daniel Osei"]);
    expect(reader()).toBe("Ben Sato");
    expect(all(".db-days-strip button").map((node) => node.textContent)).toEqual(["All days 5", "Wed, Oct 14 2", "Tue, Oct 13 1", "Sun, Oct 11 1", "Wed, Oct 7 1"]);
  });

  it("shows every status when opened for a closed period, and only the queue otherwise", async () => {
    await mount("dense", { initialFrom: "2026-10-01", initialTo: "2026-10-14" });
    await ready();
    expect(all('.ui-filters button[aria-pressed="true"]')[0]!.textContent).toMatch(/^All/);
    await close();
    uninstall();
    await mount("dense", { initialFrom: "2026-10-01" });
    await ready();
    expect(all('.ui-filters button[aria-pressed="true"]')[0]!.textContent).toMatch(/^Awaiting review/);
  });

  it("shows saved portraits in the queue, and initials without one", async () => {
    await mount("dense", {}, {
      scope: { organizationId: "o", userId: "u" }, available: true, self: null, selfSubject: null, selfPicture: "portrait",
      people: { "p-2": { config: PORTRAIT_STARTER, revision: 1 } }, members: {}, choices: {}, photos: {},
    });
    await ready();
    const faces = () => Object.fromEntries(all(".db-queue li").map((row) => [row.querySelector("b")!.textContent, !!row.querySelector(".portrait-badge")]));
    expect(faces()).toEqual({ "Ben Sato": true, "Amara Okafor": false, "Hugo Berg": false, "Chloe Marin": false, "Daniel Osei": false });
  });

  it("narrows to one day without asking the server again, and keeps the day only while it applies", async () => {
    await mount();
    await ready();
    const before = requests("GET", "/api/work-os/reports").length;
    await click(one('[data-day="2026-10-13"]'));
    expect(names()).toEqual(["Hugo Berg"]);
    expect(reader()).toBe("Hugo Berg");
    expect(requests("GET", "/api/work-os/reports")).toHaveLength(before);
    await press(one('[data-day="2026-10-13"]'), "ArrowLeft");
    expect(names()).toEqual(["Ben Sato", "Amara Okafor"]);
    expect(document.activeElement).toBe(one('[data-day="2026-10-14"]'));
    // No draft was filed on that day, so every draft shows.
    await click(button("Drafts"));
    await until(() => expect(all(".db-queue li")).toHaveLength(2));
    expect(one('.db-days-strip button[aria-pressed="true"]')?.textContent).toBe("All days 2");
  });

  it("answers a status view from a complete All list while the server confirms it", async () => {
    await mount();
    await ready();
    await click(button("All"));
    await until(() => expect(names()).toHaveLength(12));
    await click(button("Approved"));
    expect(names()).toHaveLength(3);
    expect(one(".db-loading")).toBeNull();
  });

  it("walks reports with the pager and the arrow keys, always from the Report section", async () => {
    await mount();
    await ready();
    await click(button("Evidence"));
    await until(() => expect(document.body.textContent).toContain("GoHighLevel1 record"));
    await click(button("Next report"));
    expect(reader()).toBe("Amara Okafor");
    expect(one('[role="tab"][aria-selected="true"]')?.textContent).toBe("Report");
    expect(document.body.textContent).not.toContain("GoHighLevel1 record");
    // Going back starts at Report too, not where the reviewer last was.
    await click(button("Previous report"));
    expect(one('[role="tab"][aria-selected="true"]')?.textContent).toBe("Report");
    await press(one(".db-queue li button[aria-current]"), "End");
    expect(reader()).toBe("Daniel Osei");
    expect(button("Next report")?.getAttribute("aria-disabled")).toBe("true");
    await click(button("Next report"));
    expect(reader()).toBe("Daniel Osei");
  });

  it("reads evidence and recaps only when their section opens", async () => {
    await mount();
    await ready();
    expect(requests("GET", "/api/work-os/evidence")).toHaveLength(0);
    expect(requests("GET", "/api/work-os/admin/activity-intervals")).toHaveLength(0);
    await click(button("Recaps"));
    await until(() => expect(document.body.textContent).toContain("Triggered by their work"));
    expect(document.body.textContent).toContain("Performed");
    expect(requests("GET", "/api/work-os/evidence")).toHaveLength(0);
    await click(button("History"));
    expect(document.body.textContent).toContain("Submitted by the employee");
    expect(document.body.textContent).toContain("Raw report text");
  });

  it("approves once, moves to the next report, and updates the counts", async () => {
    await mount();
    await ready();
    await click(button("Approve"));
    await type(dialog().querySelector("textarea"), "  Thank you.  ");
    const confirm = button("Approve report", dialog());
    await act(async () => { confirm!.click(); confirm!.click(); });
    await until(() => expect(reader()).toBe("Amara Okafor"));
    expect(requests("PATCH", "/api/work-os/reports/")).toHaveLength(1);
    expect(requests("PATCH", "/api/work-os/reports/")[0]!.body).toEqual({ status: "approved", manager_notes: "Thank you." });
    expect(dialog()).toBeNull();
    expect(names()).not.toContain("Ben Sato");
    expect(all(".ui-filters button em").map((node) => node.textContent)).toEqual(["4", "2", "2", "4", "12"]);
    expect(document.body.textContent).toContain("Ben Sato's EOD report was approved.");
  });

  it("lets two decisions overlap without repeating either or moving to a decided report", async () => {
    await mount();
    await ready();
    await click(button("Approve"));
    await click(button("Approve report", dialog()));
    await click(button("Cancel") ?? button("Close"));
    await click(button("Next report"));
    await click(button("Approve"));
    await click(button("Approve report", dialog()));
    await until(() => expect(names()).toEqual(["Hugo Berg", "Chloe Marin", "Daniel Osei"]));
    expect(reader()).toBe("Hugo Berg");
    expect(requests("PATCH", "/api/work-os/reports/").map((entry) => entry.status)).toEqual([200, 200]);
  });

  it("keeps each report's unsent notes apart, through closing and a visit elsewhere", async () => {
    const notes: DecisionNotes = new Map();
    const view = await mount("dense", { notes });
    await ready();
    await click(button("Request changes"));
    await type(dialog().querySelector("textarea"), "Name the failing test.");
    await click(button("Cancel", dialog()));
    expect(one(".db-decide")?.textContent).toContain("Unsent notes kept for Request changes");
    await click(button("Next report"));
    expect(one(".db-decide")?.textContent).not.toContain("Unsent notes");
    await click(button("Request changes"));
    expect(dialog().querySelector("textarea")!.value).toBe("");
    await click(button("Cancel", dialog()));
    await view.render("again");
    await until(() => expect(reader()).toBe("Ben Sato"));
    await click(button("Request changes"));
    expect(dialog().querySelector("textarea")!.value).toBe("Name the failing test.");
    expect(requests("PATCH", "/api")).toHaveLength(0);
  });

  it("sends a manager version only when it was asked for, written, and different", async () => {
    await mount();
    await ready();
    await click(button("Approve"));
    const box = () => dialog().querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    await click(box());
    const version = () => dialog().querySelectorAll<HTMLTextAreaElement>("textarea")[1]!;
    expect(version().value).toContain("Shipped retry handling");
    await type(version(), "   ");
    await click(button("Approve report", dialog()));
    expect(dialog().querySelector('[role="alert"]')?.textContent).toContain("Write the manager version");
    expect(document.activeElement).toBe(version());
    expect(requests("PATCH", "/api")).toHaveLength(0);
    await type(version(), "Manager wording");
    await click(button("Approve report", dialog()));
    await until(() => expect(requests("PATCH", "/api")).toHaveLength(1));
    expect(requests("PATCH", "/api")[0]!.body).toEqual({ status: "approved", markdown: "Manager wording" });
  });

  it("shows a refusal with everything typed still in place", async () => {
    await mount("readonly");
    await ready();
    await click(button("Request changes"));
    await type(dialog().querySelector("textarea"), "Add the client name.");
    await click(button("Request changes", dialog()));
    await until(() => expect(dialog().querySelector(".admin-notice")?.textContent).toContain("not accepting changes"));
    expect(dialog().querySelector("textarea")!.value).toBe("Add the client name.");
    await click(button("Cancel", dialog()));
    expect(one('.db-decide [role="alert"]')?.textContent).toContain("Changes not requested");
    expect(names()).toHaveLength(5);
  });

  it("offers the existing report instead of drafting a second one", async () => {
    await mount("dense", { initialPersonId: "p-2" });
    await until(() => expect(reader()).toBe("Ben Sato"));
    await click(button("Draft report"));
    await until(() => expect(button("Open existing report", dialog())).toBeTruthy());
    expect(button("Draft report", dialog())).toBeUndefined();
    expect(button("Rebuild draft", dialog())).toBeUndefined();
    await click(button("Open existing report", dialog()));
    expect(dialog()).toBeNull();
    expect(reader()).toBe("Ben Sato");
    expect(requests("POST", "/api")).toHaveLength(0);
  });

  it("asks for a person before drafting, then opens the new draft", async () => {
    await mount();
    await ready();
    await click(button("Draft report"));
    await click(button("Draft report", dialog()));
    expect(dialog().textContent).toContain("Choose a person first.");
    await click(dialog().querySelector(".dk-picker"));
    await click(all('[role="option"]').find((node) => node.textContent?.includes("Elif Kaya")));
    await until(() => expect(dialog().textContent).toContain("No report exists for this day yet."));
    const go = button("Draft report", dialog())!;
    await act(async () => { go.click(); go.click(); });
    await until(() => expect(reader()).toBe("Elif Kaya"));
    expect(requests("POST", "/api/work-os/reports/eod")).toHaveLength(1);
    expect(one(".db-who p")?.textContent).toContain("Draft");
    expect(button("Approve", one(".db-decide")!)).toBeUndefined();
  });

  it("leaves a reopened draft dialog alone when an earlier draft arrives", async () => {
    await mount();
    await ready();
    const pick = async (name: string) => {
      await click(dialog().querySelector(".dk-picker"));
      await click(all('[role="option"]').find((node) => node.textContent?.includes(name)));
    };
    await click(button("Draft report"));
    await pick("Elif Kaya");
    await until(() => expect(dialog().textContent).toContain("No report exists for this day yet."));
    await click(button("Draft report", dialog()));
    await click(button("Close", dialog().querySelector(".dk-foot")!));
    await click(button("Draft report"));
    expect(button("Drafting…", dialog())?.hasAttribute("disabled")).toBe(true);
    await until(() => expect(document.body.textContent).toContain("is ready to review."));
    expect(dialog()).toBeTruthy();
    expect(reader()).toBe("Ben Sato");
    expect(requests("POST", "/api")).toHaveLength(1);
  });

  it("opens a linked report whatever its status, and says so when it does not exist", async () => {
    await mount("dense", { initialReportId: "r-8" });
    await until(() => expect(reader()).toBe("Amara Okafor"));
    expect(one(".db-who p")?.textContent).toContain("Changes requested");
    await close();
    uninstall();
    await mount("dense", { initialReportId: "gone" });
    await until(() => expect(one(".db-message h2")?.textContent).toBe("This report is not in this view"));
    await click(button("Back to the queue"));
    expect(reader()).toBeTruthy();
  });

  it("links the concerns recorded for the report's own person and day", async () => {
    const onOpenConcerns = vi.fn();
    await mount("dense", { onOpenConcerns });
    await until(() => expect(one(".db-head .admin-concern-flag")).toBeTruthy());
    await click(one(".db-head .admin-concern-flag"));
    expect(onOpenConcerns).toHaveBeenCalledWith("p-2", "Ben Sato");
  });

  it("recovers from a failed read, and stays honest when there is nothing", async () => {
    await mount("error");
    await until(() => expect(one(".db-message h2")?.textContent).toBe("The reports did not load"));
    await click(button("Try again"));
    await until(() => expect(document.body.textContent).toContain("The reports did not load"));
    await click(button("Try again"));
    await ready();
    expect(reader()).toBe("Ben Sato");
    await close();
    uninstall();
    await mount("empty");
    await until(() => expect(one(".db-message h2")?.textContent).toBe("Nothing is waiting for review"));
    expect(button("See all reports")).toBeUndefined();
  });

  it("says when the queue holds more reports than one read returns", async () => {
    // Two hundred rows take a while to draw on a busy machine.
    await mount("large");
    await until(() => expect(names().length).toBeGreaterThan(0), 12_000);
    await click(button("All"));
    await until(() => expect(names()).toHaveLength(200), 12_000);
    expect(document.body.textContent).toMatch(/Showing the newest 200 of 2\d\d reports/);
  }, 30_000);
});
