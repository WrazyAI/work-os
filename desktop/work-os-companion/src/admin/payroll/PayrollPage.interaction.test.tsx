// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { installPayrollPreview, type PayrollScenario } from "../payrollPreview";
import PayrollPage from "./PayrollPage";

// The fixtures are from 2026, and a date leaves out only the current year.
vi.setSystemTime("2026-12-23T12:00:00Z");

/** The shipped page over the scripted payroll backend: real requests, paging,
 * revision checks and refusals, held in memory. */
vi.setConfig({ testTimeout: 25_000 });

let root: Root;
let host: HTMLElement;
let uninstall: () => void;
let client: QueryClient;

async function mount(scenario: PayrollScenario = "dense") {
  uninstall = installPayrollPreview(scenario);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  await act(async () => root.render(<QueryClientProvider client={client}><PayrollPage organizationId="org-preview" userId="user-preview" /></QueryClientProvider>));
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
const button = (name: string | RegExp, from: ParentNode = document) => [...from.querySelectorAll<HTMLButtonElement>("button")].reverse().find((entry) => {
  const label = entry.getAttribute("aria-label") ?? entry.textContent?.trim() ?? "";
  return typeof name === "string" ? label === name : name.test(label);
});
const enabled = (name: string | RegExp) => until(() => { const found = button(name); return found && !found.disabled ? found : null; });
const click = async (name: string | RegExp) => { const target = await enabled(name); await act(async () => target.click()); };
/** Two presses before React can render the first one's pending state. */
const doublePress = async (name: string | RegExp) => { const target = await enabled(name); await act(async () => { target.click(); target.click(); }); };
const press = (key: string) => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });
const type = async (selector: string, value: string) => {
  const field = await until(() => document.querySelector<HTMLInputElement>(selector));
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const minutes = (value: string) => { const match = /(?:(\d+)h)?\s*(?:(\d+)m)?/.exec(value.trim())!; return Number(match[1] ?? 0) * 60 + Number(match[2] ?? 0); };
const approved = () => host.querySelector(".pr-ticket-hours strong")?.textContent ?? "";
const payable = () => host.querySelector(".pr-total strong")?.textContent ?? "";
const rows = () => [...host.querySelectorAll(".pr-sheet tbody tr")].map((row) => ({
  name: row.querySelector(".pr-open")!.textContent, status: row.querySelector(".pr-state")!.textContent, hours: row.querySelector(".pr-hours b")!.textContent!,
}));
const approvedRows = () => rows().filter((row) => row.status === "Approved").reduce((sum, row) => sum + minutes(row.hours), 0);
const sent = (tail: RegExp) => window.__payrollRequests!.filter((request) => request.method === "POST" && tail.test(request.path)).length;
const open = async (name: string) => {
  const target = await until(() => [...host.querySelectorAll<HTMLButtonElement>(".pr-open")].find((entry) => entry.textContent === name));
  await act(async () => target.click());
  await until(() => host.querySelector(".pr-walk"));
};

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
  window.__payrollFail = undefined;
  host.remove();
  vi.unstubAllGlobals();
});

it("totals approved audits for the search and period, whatever status is shown", async () => {
  await mount();
  await until(() => rows().length === 15);
  expect(minutes(approved())).toBe(approvedRows());
  const total = approved();
  await click("Review audits");
  await until(() => rows().length === 3);
  expect(rows().every((row) => row.status === "Needs review")).toBe(true);
  expect(approved()).toBe(total);
  await type(".dk-search input", "elif");
  // The old scope's total must never sit beside the new scope's label.
  await until(() => approved() !== total);
  expect(approved()).toBe("—");
  await until(() => approved() === "0m");
});

it("reads the total from every approved page when the server does not report it", async () => {
  await mount("legacy");
  await until(() => rows().length === 15);
  await until(() => approved() !== "—");
  expect(minutes(approved())).toBe(approvedRows());
});

it("walks past the end of a page, keeps the section, and returns to the audit read last", async () => {
  await mount("large");
  await until(() => rows().length === 50);
  const last = [...host.querySelectorAll<HTMLButtonElement>(".pr-open")][49]!;
  await act(async () => last.click());
  await until(() => host.querySelector("#payroll-daily-tab"));
  await act(async () => host.querySelector<HTMLButtonElement>("#payroll-daily-tab")!.click());
  await click("Next audit");
  await until(() => host.querySelector(".pr-walk")?.textContent?.includes("51 / 128"));
  await until(() => host.querySelector("#payroll-daily-tab")?.getAttribute("aria-selected") === "true");
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Next audit");
  await click("All audits");
  await until(() => rows().length === 50);
  await until(() => document.activeElement?.matches(".pr-open"));
});

it("stays on the list when the reader leaves while the next page is loading", async () => {
  await mount("large");
  await until(() => rows().length === 50);
  const last = [...host.querySelectorAll<HTMLButtonElement>(".pr-open")][49]!;
  await act(async () => last.click());
  await click("Next audit");
  await click("All audits");
  await until(() => rows().length === 50);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 500)); });
  expect(host.querySelector(".pr-walk")).toBeNull();
  expect(host.querySelector(".pr-pages > span")!.textContent).toBe("1–50 of 128");
});

it("moves through every calendar day by keyboard without changing the period total", async () => {
  await mount();
  await open("Amara Okafor");
  const selected = await until(() => host.querySelector<HTMLButtonElement>('.pr-bars [aria-pressed="true"]'));
  const total = payable();
  const labels = [...host.querySelectorAll(".pr-bars button")].map((entry) => entry.getAttribute("aria-label")!);
  expect(labels).toHaveLength(15);
  expect(labels.reduce((sum, label) => sum + minutes(/: (.*?) payable/.exec(label)?.[1] ?? "0m"), 0)).toBe(minutes(total));
  await act(async () => selected.focus());
  for (let step = 0; step < 4; step += 1) await press("ArrowRight");
  expect(host.querySelector(".pr-readout")!.textContent).toContain("No daily record");
  await press("End");
  expect(host.querySelector('.pr-bars [aria-pressed="true"]')).toBe(document.activeElement);
  expect(host.querySelectorAll('.pr-bars [tabindex="0"]')).toHaveLength(1);
  expect(payable()).toBe(total);
});

it("sends one re-analysis for a double press and hides the old revision's hours at once", async () => {
  await mount();
  await open("Amara Okafor");
  await until(() => payable());
  await doublePress("Re-analyze");
  await until(() => host.querySelector(".pr-progress"));
  expect(payable()).toBe("");
  expect(sent(/\/payroll$/)).toBe(1);
});

it("sends one approval for a double press, for exactly the hours shown", async () => {
  await mount();
  await open("Daniel Osei");
  await until(() => payable());
  const total = payable();
  await click("Approve payable hours");
  await until(() => document.querySelector(".pr-panel"));
  expect(document.querySelector(".pr-panel")!.textContent).toContain(`Approve ${total}`);
  await doublePress("Approve payable hours");
  await until(() => button("Reopen with reason"));
  expect(sent(/\/approve$/)).toBe(1);
  expect(payable()).toBe(total);
});

it("puts the total back and explains itself when a decision is refused", async () => {
  await mount("readonly");
  await open("Amara Okafor");
  await until(() => payable());
  const total = payable();
  await act(async () => host.querySelector<HTMLButtonElement>("#payroll-findings-tab")!.click());
  await act(async () => (await until(() => host.querySelector<HTMLButtonElement>(".pr-findings .ui-button"))).click());
  await click("Approve time");
  await until(() => document.querySelector(".pr-panel .admin-notice.err"));
  await act(async () => host.querySelector<HTMLButtonElement>("#payroll-hours-tab")!.click());
  await until(() => payable() === total);
});
