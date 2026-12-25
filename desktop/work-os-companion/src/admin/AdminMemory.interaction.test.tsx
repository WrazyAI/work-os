// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NotificationProvider } from "../NotificationFlyouts";
import AdminWorkspace from "./AdminWorkspace";
import { adminPreviewConcernSummary, seedAdminFixtures } from "./adminFixtures";
import { installConcernsPreview } from "./concernsPreview";
import { installDaybookPreview } from "./daybookPreview";
import { installDispatchPreview } from "./dispatchPreview";
import { installDocketPreview } from "./docketPreview";
import { installEvidencePreview } from "./evidencePreview";
import { installInsightsPreview } from "./insights/insightsPreview";
import { installPayrollPreview } from "./payrollPreview";
import type { AdminSection, AdminSectionFocus, SessionResponse } from "./types";

/** The shipped shell over each section's scripted backend. Every test leaves a
 * section the way an operator does, and looks at what is there on the way back. */
vi.setConfig({ testTimeout: 25_000 });

const SESSION: SessionResponse = { organizationId: "org-preview", role: "admin", personId: "p-2", userId: "u-1", featureFlags: {} };

let root: Root;
let host: HTMLElement;
let client: QueryClient;
let uninstall: () => void;
let go: (section: AdminSection, focus?: AdminSectionFocus) => Promise<void>;
let signIn: (session: Partial<SessionResponse>) => Promise<void>;

function Shell({ start }: { start: AdminSection }) {
  const [at, setAt] = useState<{ section: AdminSection; focus: AdminSectionFocus }>({ section: start, focus: {} });
  const [session, setSession] = useState(SESSION);
  const navigate = (section: AdminSection, focus?: AdminSectionFocus) => setAt({ section, focus: focus ?? {} });
  go = (section, focus) => act(async () => navigate(section, focus));
  signIn = (next) => act(async () => setSession((now) => ({ ...now, ...next })));
  return <AdminWorkspace session={session} concernSummary={adminPreviewConcernSummary("dense")} section={at.section} focus={at.focus} onNavigate={navigate} onOpenRecaps={() => undefined} onSignOut={() => undefined} />;
}

async function open(start: AdminSection, install: () => () => void, seed = false) {
  uninstall = install();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  if (seed) seedAdminFixtures(client, "dense", true);
  await act(async () => root.render(<QueryClientProvider client={client}><NotificationProvider><Shell start={start} /></NotificationProvider></QueryClientProvider>));
}
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 30)); });
async function until<T>(read: () => T | null | undefined | false): Promise<T> {
  const deadline = Date.now() + 6000;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out: ${read}\n${document.querySelector("main")?.textContent?.slice(0, 500)}`);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 15)); });
  }
}
/** Out to another section and back, both by the rail. */
const awayAndBack = async (section: AdminSection) => { await go("settings"); await settle(); await go(section); };
const main = () => host.querySelector("main")!;
const one = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector);
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const named = (name: string | RegExp, from: ParentNode = main()) => [...from.querySelectorAll<HTMLButtonElement>("button")].find((node) => {
  const label = (node.getAttribute("aria-label") ?? node.textContent ?? "").replace(/\s+/g, " ").trim();
  return typeof name === "string" ? label === name : name.test(label);
});
const click = async (name: string | RegExp, from?: ParentNode) => { const node = await until(() => named(name, from)); await act(async () => node.click()); };
const press = async (selector: string) => { const node = await until(() => one(selector)); await act(async () => node.click()); };
const field = (label: string) => one<HTMLInputElement>(`input[aria-label="${label}"]`);
const type = async (label: string, value: string) => {
  const input = await until(() => field(label));
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const chosen = (group: string) => one(`[aria-label="${group}"] :is([aria-pressed="true"], [aria-checked="true"])`)?.textContent ?? "";
const dialog = () => one('[role="dialog"]');

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // Reads no scripted backend answers.
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ error: "No answer in this test." }), { status: 503, headers: { "content-type": "application/json" } }));
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  document.documentElement.scrollTop = 0;
});
afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  uninstall();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const tasks = () => open("tasks", () => installDocketPreview("dense"));
const taskRows = () => all("tr[data-task-row]").length;

describe("coming back to a section", () => {
  it("keeps the Tasks search, view, layout, open task and place", async () => {
    await tasks();
    await until(() => taskRows());
    await click(/^Overdue/, one('[aria-label="Task views"]')!);
    await type("Search tasks", "a");
    await until(() => taskRows() && !main().textContent!.includes("Updating…"));
    const title = all(".dk-open")[2]!.textContent!;
    await act(async () => all(".dk-open")[2]!.click());
    await until(() => dialog()?.textContent?.includes(title));
    document.documentElement.scrollTop = 640;
    await awayAndBack("tasks");
    expect(field("Search tasks")!.value).toBe("a");
    expect(chosen("Task views")).toContain("Overdue");
    await until(() => dialog()?.textContent?.includes(title));
    expect(document.documentElement.scrollTop).toBe(640);
  });

  it("keeps the Recaps tab, its filters and the open recap", async () => {
    await tasks();
    await click("Recaps");
    await type("Search recaps", "a");
    await press("[data-admin-recap-row]");
    const id = one('[data-admin-recap-row][aria-current="true"]')!.dataset.adminRecapRow;
    await awayAndBack("tasks");
    expect(field("Search recaps")?.value).toBe("a");
    await until(() => one('[data-admin-recap-row][aria-current="true"]')?.dataset.adminRecapRow === id);
  });

  it("keeps the People search, filter, chosen teammate, open record and tab", async () => {
    await open("people", () => () => undefined, true);
    await type("Search people", "a");
    await click(/^Next teammate/);
    const name = one(".pi-cover h2")!.textContent;
    await click(/^Open .* record$/);
    await until(() => dialog()?.textContent?.includes("Workdays"));
    await click("Workdays", dialog()!);
    await awayAndBack("people");
    expect(field("Search people")!.value).toBe("a");
    expect(one(".pi-cover h2")!.textContent).toBe(name);
    await until(() => named("Workdays", dialog() ?? document)?.matches('[aria-selected="true"],[aria-pressed="true"],[aria-current]'));
  });

  it("keeps the Concerns view with its filters and open concern, apart from the team's", async () => {
    await open("people", () => installConcernsPreview("dense", () => undefined), true);
    await type("Search people", "ben");
    await go("people", { peopleView: "concerns" });
    await click(/^Resolved/, await until(() => one('[aria-label="Concern status"]')));
    await until(() => all(".pc-queue button").length > 1);
    await act(async () => all(".pc-queue button")[1]!.click());
    const id = one('.pc-queue [aria-pressed="true"]')!.dataset.concernId;
    await awayAndBack("people");
    expect(chosen("Concern status")).toContain("Resolved");
    await until(() => one('.pc-queue [aria-pressed="true"]')?.dataset.concernId === id);
    await click("Back to People");
    expect(field("Search people")!.value).toBe("ben");
    // The rail's own People entry leaves Concerns, as it always has.
    await go("people", { peopleView: "concerns" });
    await act(async () => named("People", one(".sidebar-navigation")!)!.click());
    expect(field("Search people")).not.toBeNull();
  });

  it("keeps the EOD Review view and the open report", async () => {
    await open("review", () => installDaybookPreview("dense"));
    await click(/^All/, await until(() => one('[aria-label="Report status"]')));
    await until(() => all(".db-queue li button").length > 6);
    await act(async () => all(".db-queue li button")[5]!.click());
    const id = one('.db-queue [aria-current="true"]')!.closest<HTMLElement>("[data-report]")!.dataset.report;
    await awayAndBack("review");
    expect(chosen("Report status")).toContain("All");
    await until(() => one('.db-queue [aria-current="true"]')?.closest<HTMLElement>("[data-report]")?.dataset.report === id);
  });

  it("keeps the Payroll search and the audit being read", async () => {
    await open("payroll", () => installPayrollPreview("dense"));
    await until(() => one(".pr-open"));
    await type("Search employees", "a");
    await until(() => one(".pr-open"));
    const name = one(".pr-open")!.textContent!;
    await press(".pr-open");
    await until(() => one(".pr-walk"));
    await awayAndBack("payroll");
    await until(() => one(".pr-walk"));
    expect(main().textContent).toContain(name);
    await click("All audits");
    expect(field("Search employees")!.value).toBe("a");
  });

  it("keeps the Insights range, section and open employee record", async () => {
    await open("insights", () => installInsightsPreview("dense"));
    await click("30 days");
    await click(/^People$/, one('[role="tablist"][aria-label="Insights"]')!);
    await press('[data-return^="people:"]');
    const title = await until(() => dialog()?.querySelector("h2")?.textContent);
    await awayAndBack("insights");
    expect(chosen("Range")).toBe("30 days");
    expect(one('[role="tablist"][aria-label="Insights"] [aria-selected="true"]')!.textContent).toBe("People");
    await until(() => dialog()?.querySelector("h2")?.textContent === title);
  });

  it("keeps the Evidence filters, folder and chosen record", async () => {
    await open("evidence", () => installEvidencePreview("dense"));
    await click("By person");
    await press("[data-folder]");
    const folder = await until(() => one(".cf-scope h2")?.textContent);
    await until(() => all(".cf-queue .cf-row").length > 3);
    await act(async () => all(".cf-queue .cf-row:not(.is-group)").at(-1)!.click());
    const key = one('.cf-queue [aria-current="true"]')!.dataset.key;
    await awayAndBack("evidence");
    expect(one(".cf-scope h2")?.textContent).toBe(folder);
    await until(() => one('.cf-queue [aria-current="true"]')?.dataset.key === key);
    await click(/^All folders$/);
    expect(one("[data-folder]")).not.toBeNull();
  });

  it("keeps the Overview issue and place", async () => {
    await open("overview", () => installDispatchPreview("dense"));
    // The queue wraps, so one step back from the first issue is the last.
    await click(/^Previous issue/, await until(() => one(".dp-lead .dp-pager")));
    document.documentElement.scrollTop = 300;
    await awayAndBack("overview");
    expect(one(".dp-issue h3")?.textContent).toBe("Overdue tasks");
    expect(document.documentElement.scrollTop).toBe(300);
  });

  it("starts a section at its top when it was never scrolled", async () => {
    await tasks();
    await until(() => taskRows());
    document.documentElement.scrollTop = 500;
    await go("settings");
    await go("review");
    expect(document.documentElement.scrollTop).toBe(0);
  });
});

describe("a new day", () => {
  it("drops the dates chosen the day before and keeps the other filters", async () => {
    await open("review", () => installDaybookPreview("dense"));
    await click(/^All/, await until(() => one('[aria-label="Report status"]')));
    const day = await until(() => all(".db-days button")[1]);
    await act(async () => day.click());
    const picked = one('.db-days [aria-pressed="true"]')!.textContent;
    await awayAndBack("review");
    expect(one('.db-days [aria-pressed="true"]')!.textContent).toBe(picked);
    await go("settings");
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 86_400_000 });
    try {
      await go("review");
      vi.useRealTimers();
      expect(chosen("Report status")).toContain("All");
      expect(one('.db-days [aria-pressed="true"]')?.textContent ?? "All days").toContain("All days");
    } finally { vi.useRealTimers(); }
  });
});

describe("a link into a section", () => {
  it("wins over what was remembered, and is what the next visit finds", async () => {
    await tasks();
    await type("Search tasks", "a");
    document.documentElement.scrollTop = 400;
    await go("overview");
    await go("tasks", { taskSort: "overdue" });
    expect(field("Search tasks")!.value).toBe("");
    expect(chosen("Task views")).toContain("Overdue");
    expect(document.documentElement.scrollTop).toBe(0);
    await awayAndBack("tasks");
    expect(chosen("Task views")).toContain("Overdue");
  });

  it("opens a count that names no filter on the whole section", async () => {
    await open("review", () => installDaybookPreview("dense"));
    await click(/^Approved/, await until(() => one('[aria-label="Report status"]')));
    await go("settings");
    await go("review", { fresh: true });
    expect(chosen("Report status")).toContain("Awaiting review");
  });

  it("opens the linked person, not the one left open", async () => {
    await open("people", () => () => undefined, true);
    await type("Search people", "zzz");
    await go("settings");
    await go("people", { personId: "p-1" });
    expect(field("Search people")!.value).toBe("");
    expect(dialog()?.textContent).toContain("Amara Okafor");
  });
});

describe("what is forgotten", () => {
  it.each([
    ["account", { userId: "u-2" }],
    ["organization", { organizationId: "org-2" }],
  ])("starts over when the %s changes, even on the open section", async (_what, next) => {
    await tasks();
    await type("Search tasks", "a");
    document.documentElement.scrollTop = 200;
    await signIn(next);
    expect(field("Search tasks")!.value).toBe("");
    await awayAndBack("tasks");
    expect(field("Search tasks")!.value).toBe("");
  });

  it("starts over after the role changes and changes back", async () => {
    await tasks();
    await type("Search tasks", "a");
    await signIn({ role: "employee" });
    await signIn({ role: "admin" });
    expect(field("Search tasks")!.value).toBe("");
  });

  it("starts over once the administration workspace has closed", async () => {
    await tasks();
    await type("Search tasks", "a");
    await act(async () => root.render(null));
    await act(async () => root.render(<QueryClientProvider client={client}><NotificationProvider><Shell start="tasks" /></NotificationProvider></QueryClientProvider>));
    expect(field("Search tasks")!.value).toBe("");
  });

  it("writes nothing to browser storage", async () => {
    const before = JSON.stringify([{ ...localStorage }, { ...sessionStorage }]);
    await tasks();
    await type("Search tasks", "a");
    await awayAndBack("tasks");
    expect(JSON.stringify([{ ...localStorage }, { ...sessionStorage }])).toBe(before);
  });
});

/** From here on the workspace gives this answer to every matching read. */
const answer = (match: RegExp, change: (body: Record<string, unknown> | null) => Response | Record<string, unknown>) => {
  const before = window.fetch;
  window.fetch = async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!match.test(url)) return before(input, init);
    const next = change(await (await before(input, init)).json().catch(() => null));
    return next instanceof Response ? next : Response.json(next);
  };
};
const notFound = () => Response.json({ error: "Not found." }, { status: 404 });

describe("a remembered record that is gone", () => {
  it("closes the teammate's record quietly and keeps the team", async () => {
    await open("people", () => installConcernsPreview("dense", () => undefined), true);
    await click(/^Open .* record$/);
    await until(dialog);
    await go("settings");
    client.removeQueries({ queryKey: ["work-os", "admin", "person"] });
    answer(/\/admin\/people\/[^/?]+(\?|$)/, notFound);
    await go("people");
    await until(() => !dialog());
    expect(field("Search people")).not.toBeNull();
    expect(one(".pi-cover h2")).not.toBeNull();
  });

  it("closes the recap quietly and keeps the ledger", async () => {
    await tasks();
    await click("Recaps");
    await until(() => all("[data-admin-recap-row]").length > 3);
    await act(async () => all("[data-admin-recap-row]")[3]!.click());
    const id = one('[data-admin-recap-row][aria-current="true"]')!.dataset.adminRecapRow!;
    await go("settings");
    client.removeQueries({ queryKey: ["work-os", "admin", "intervals"] });
    client.removeQueries({ queryKey: ["work-os", "admin", "recap"] });
    answer(/\/admin\/activity-intervals/, (body) => ({ ...body, intervals: (body?.intervals as { id: string }[] ?? []).filter((row) => row.id !== id) }));
    await go("tasks");
    await until(() => all("[data-admin-recap-row]").length > 2 && !dialog());
    expect(one(`[data-admin-recap-row="${id}"]`)).toBeNull();
    expect(main().textContent).not.toMatch(/no longer|not available|couldn.t/i);
  });

  it("closes the payroll audit quietly and keeps the list", async () => {
    await open("payroll", () => installPayrollPreview("dense"));
    await press(".pr-open");
    await until(() => one(".pr-walk"));
    await go("settings");
    client.removeQueries({ predicate: (query) => query.queryKey.includes("review") });
    answer(/payroll\/reviews\/[^/?]+(\?|$)/, notFound);
    await go("payroll");
    await until(() => !one(".pr-walk") && one(".pr-open"));
    expect(field("Search employees")).not.toBeNull();
  });

  it("goes back to everyone when the remembered person has left Insights", async () => {
    await open("insights", () => installInsightsPreview("dense"));
    await until(() => one(".sg-body"));
    await go("insights", { personId: "someone-who-left" });
    await until(() => main().textContent!.includes("isn’t in Insights"));
    await awayAndBack("insights");
    await until(() => one(".sg-body") && !main().textContent!.includes("isn’t in Insights"));
  });

  it("keeps a record whose read failed, so it can be tried again", async () => {
    await tasks();
    await until(() => taskRows());
    await act(async () => all(".dk-open")[2]!.click());
    await until(dialog);
    await go("settings");
    client.removeQueries({ queryKey: ["work-os", "admin", "task"] });
    answer(/\/work-os\/tasks\/[^/?]+(\?|$)/, () => Response.json({ error: "Try again." }, { status: 400 }));
    await go("tasks");
    await settle();
    await settle();
    expect(dialog()).not.toBeNull();
  });

  it("closes the task quietly and keeps the list", async () => {
    await tasks();
    await until(() => taskRows());
    await act(async () => all(".dk-open")[2]!.click());
    await until(dialog);
    const id = all("tr[data-task-row]")[2]!.dataset.taskRow!;
    await go("settings");
    await fetch(`/api/work-os/tasks/${encodeURIComponent(id)}`, { method: "DELETE" });
    client.removeQueries({ queryKey: ["work-os", "admin", "task"] });
    await go("tasks");
    await until(() => !dialog());
    expect(main().textContent).not.toContain("no longer exists");
    expect(taskRows()).toBeGreaterThan(0);
  });

  it("still says so when a link asked for it", async () => {
    await tasks();
    await go("tasks", { taskId: "gone" });
    await until(() => dialog()?.textContent?.includes("no longer exists"));
  });
});
