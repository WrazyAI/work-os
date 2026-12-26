// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import EmployeeRecaps from "./EmployeeRecaps";
import { BUSY_RECAP_ID, installEmployeeRecapsPreview, OLD_RECAP_ID, PREVIEW_TODAY, type EmployeeRecapsScenario } from "./employeeRecapsPreview";
import { NotificationProvider } from "./NotificationFlyouts";

vi.setConfig({ testTimeout: 25_000 });

let root: Root;
let host: HTMLElement;
let client: QueryClient;
let backend: ReturnType<typeof installEmployeeRecapsPreview>;
const saved = vi.fn();

function Page({ initial }: { initial: string | null }) {
  const [recapId, setRecapId] = useState(initial);
  return <EmployeeRecaps date={PREVIEW_TODAY} recapId={recapId} onRecap={setRecapId} onRecapSaved={saved} />;
}
async function mount(initial: string | null = null, scenario: EmployeeRecapsScenario = "dense") {
  backend = installEmployeeRecapsPreview(scenario);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  await act(async () => root.render(<QueryClientProvider client={client}><NotificationProvider><Page initial={initial} /></NotificationProvider></QueryClientProvider>));
}
async function until<T>(read: () => T | null | undefined | false): Promise<T> {
  const deadline = Date.now() + 4000;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out: ${read}\n${document.body.textContent?.slice(0, 900)}`);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 15)); });
  }
}
const text = () => document.body.textContent ?? "";
const button = (name: string | RegExp) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((entry) => {
  const label = entry.getAttribute("aria-label") ?? entry.textContent?.trim() ?? "";
  return typeof name === "string" ? label === name : name.test(label);
});
const click = async (name: string | RegExp) => { const target = await until(() => button(name)); await act(async () => target.click()); };
const write = async (value: string) => {
  const field = await until(() => document.querySelector<HTMLTextAreaElement>(".employee-recap-review textarea"));
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  saved.mockClear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  backend.uninstall();
  host.remove();
  vi.unstubAllGlobals();
});

it("reads every recap in the period and never shows a person", async () => {
  await mount();
  await until(() => host.querySelector(".admin-recap-row"));
  expect(host.querySelector(".dk-hero-count strong")?.textContent).toBe("130");
  expect(host.querySelector(".dk-hero-action")?.textContent).toContain("44 awaiting review");
  expect(text()).not.toMatch(/Unmapped person|Person/);
  await act(async () => host.querySelector<HTMLButtonElement>(".dk-hero-action")!.click());
  expect(new Set([...host.querySelectorAll(".admin-recap-row .admin-recap-status")].map((entry) => entry.textContent))).toEqual(new Set(["Awaiting review"]));
});

it("lists everything recorded in the window and leads with what the recap used", async () => {
  await mount(BUSY_RECAP_ID);
  await until(() => text().includes("1 of 26 went into this recap."));
  expect(text()).toContain("1 of 2 went into this recap.");
  const lists = document.querySelectorAll(".admin-recap-provider-list");
  const calls = [...lists[1]!.children];
  expect(calls).toHaveLength(12);
  expect(calls[0]!.textContent).toMatch(/In this recap.*Sent a text to lead 21|In this recap.*lead 21/);
  expect(calls[1]!.textContent).toContain("lead 1");
  expect(calls[1]!.textContent).not.toContain("In this recap");
  await click("Show all 26");
  expect(document.querySelectorAll(".admin-recap-provider-list")[1]!.children).toHaveLength(26);
});

it("confirms a recap where its evidence is and asks for next steps", async () => {
  await mount(BUSY_RECAP_ID);
  await click("Looks right");
  await until(() => !button("Looks right"));
  expect(backend.decisions).toEqual([expect.objectContaining({ id: BUSY_RECAP_ID, action: "confirm" })]);
  expect(saved).toHaveBeenCalledExactlyOnceWith({ id: BUSY_RECAP_ID, label: expect.any(String) });
  expect(document.querySelector(".admin-recap-folio-body .admin-recap-status, .admin-recap-status")?.textContent).toBe("Confirmed");
  expect(host.querySelector(".dk-hero-action")?.textContent).toContain("43 awaiting review");
});

it("keeps an unsent note while another recap is read, then sends it", async () => {
  await mount(BUSY_RECAP_ID);
  await click("Add or correct");
  await write("I booked the last lead.");
  await click(/^Next/);
  await click(/^Previous/);
  const field = await until(() => document.querySelector<HTMLTextAreaElement>(".employee-recap-review textarea"));
  expect(field.value).toBe("I booked the last lead.");
  await click("Send note");
  await until(() => text().includes("Your note"));
  expect(backend.decisions[0]).toMatchObject({ action: "amend", feedback: "I booked the last lead." });
});

it("keeps the note and says why when a review could not be saved", async () => {
  await mount(BUSY_RECAP_ID, "save-failed");
  await click("Add or correct");
  await write("Wrong client.");
  await click("Send note");
  await until(() => document.querySelector(".employee-recap-review-error")?.textContent?.includes("This recap changed."));
  expect(document.querySelector<HTMLTextAreaElement>(".employee-recap-review textarea")?.value).toBe("Wrong client.");
  expect(saved).not.toHaveBeenCalled();
});

it("opens a linked recap older than the period without adding it to the list", async () => {
  await mount(OLD_RECAP_ID);
  await until(() => document.querySelector(".admin-recap-folio-headline"));
  await until(() => text().includes("Pushed 2 commits"));
  expect(host.querySelector(`[data-admin-recap-row="${OLD_RECAP_ID}"]`)).toBeNull();
  expect(host.querySelector(".dk-hero-count strong")?.textContent).toBe("130");
});

it("tells a recap that is gone from one that could not be read", async () => {
  await mount("missing");
  await until(() => text().includes("This recap isn’t available"));
  await act(async () => root.unmount());
  root = createRoot(host);
  backend.uninstall();
  await mount(OLD_RECAP_ID, "evidence-failed");
  await until(() => text().includes("Couldn’t load this recap"));
  backend.heal();
  await click("Retry");
  await until(() => text().includes("Pushed 2 commits"));
});

it("never calls a source empty when it failed or is off", async () => {
  await mount("recap-2", "ghl-failed");
  await until(() => text().includes("GoHighLevel activity couldn’t be loaded."));
  expect(text()).not.toContain("Nothing was recorded");
  backend.heal();
  await click("Retry");
  await until(() => text().includes("Nothing was recorded for you on GoHighLevel in this window."));
  await act(async () => root.unmount());
  root = createRoot(host);
  backend.uninstall();
  await mount("recap-2", "ghl-off");
  await until(() => text().includes("Pushed 2 commits"));
  expect(text()).not.toMatch(/GoHighLevel/);
});

it("keeps what the recap cites while the full record cannot be read", async () => {
  await mount(BUSY_RECAP_ID, "evidence-failed");
  await until(() => text().includes("Couldn’t load everything recorded in this window."));
  expect(button("Looks right")).toBeTruthy();
});

it("says when there is nothing yet, and offers a retry when the list fails", async () => {
  await mount(null, "empty");
  await until(() => text().includes("A recap appears here after a work interval is summarized."));
  await act(async () => root.unmount());
  root = createRoot(host);
  backend.uninstall();
  await mount(null, "error");
  await until(() => text().includes("Recaps could not be loaded."));
  backend.heal();
  await click("Retry");
  await until(() => host.querySelector(".admin-recap-row"));
});

it("shows a saved review even when the page cannot be read again", async () => {
  await mount(BUSY_RECAP_ID);
  await until(() => button("Looks right"));
  const working = window.fetch;
  window.fetch = async (input, init) => (init?.method === "POST" ? working(input, init) : new Response("{}", { status: 503 }));
  await click("Looks right");
  await until(() => !button("Looks right") && !button("Saving…"));
  expect(backend.decisions).toHaveLength(1);
  expect(host.querySelector(`[data-admin-recap-row="${BUSY_RECAP_ID}"]`)?.textContent).toContain("Confirmed");
});
