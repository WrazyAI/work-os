// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CompanyHoliday } from "@wrazy/work-os-shared/holidays";
import { NotificationProvider } from "../NotificationFlyouts";
import { HolidaysSettings, holidayReceipt } from "./HolidaysSettings";

vi.mock("../api", async (original) => ({
  ...await original<typeof import("../api")>(),
  apiRequest: vi.fn(),
}));

import { apiRequest } from "../api";

const shift = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const past: CompanyHoliday = { id: "past", name: "Founders Day", startsOn: shift(-40), endsOn: shift(-40) };
const break_: CompanyHoliday = { id: "break", name: "Winter break", startsOn: shift(20), endsOn: shift(23) };

let stored: CompanyHoliday[];
let refusal: Error | null;
let writes: Array<{ method: string; path: string; body: unknown }>;
let host: HTMLElement;
let root: Root;
let client: QueryClient;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  stored = [past, break_];
  refusal = null;
  writes = [];
  vi.mocked(apiRequest).mockImplementation(async (path, init) => {
    const method = init?.method ?? "GET";
    if (method === "GET") {
      if (refusal) throw refusal;
      return { holidays: stored };
    }
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    writes.push({ method, path: String(path), body });
    if (refusal) throw refusal;
    const id = decodeURIComponent(String(path).split("/").at(-1)!);
    if (method === "DELETE") { stored = stored.filter((row) => row.id !== id); return { flags: { cleared: 0, restored: 2 } }; }
    const holiday = { id: method === "POST" ? "new" : id, ...body };
    stored = [...stored.filter((row) => row.id !== holiday.id), holiday];
    return { holiday, flags: { cleared: 1, restored: 0 } };
  });
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 30)); });
async function open() {
  await act(async () => root.render(<QueryClientProvider client={client}><NotificationProvider><HolidaysSettings /></NotificationProvider></QueryClientProvider>));
  await settle();
}
const button = (text: string, scope: ParentNode = document) =>
  [...scope.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.textContent?.trim() === text)!;
const click = async (target: HTMLElement) => { await act(async () => target.click()); await settle(); };
async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const name = (scope: ParentNode = host) => scope.querySelector<HTMLInputElement>("[data-field=name] input")!;
async function pickToday(field: string, scope: ParentNode = host) {
  await click(scope.querySelector<HTMLButtonElement>(`[data-field=${field}] button`)!);
  await click(button("Today"));
}

it("lists what is ahead and what has passed", async () => {
  await open();
  expect(host.textContent).toContain("Coming up");
  expect(host.textContent).toContain("Winter break");
  expect(host.textContent).toContain("4 days");
  expect(host.textContent!.indexOf("Founders Day")).toBeGreaterThan(host.textContent!.indexOf("Past"));
});

it("explains a missing name or day beside the form and sends nothing", async () => {
  await open();
  await click(button("Add holiday"));
  expect(host.querySelector("[role=alert]")).not.toBeNull();
  expect(document.activeElement).toBe(name());
  await type(name(), "Christmas Day");
  await click(button("Add holiday"));
  expect(document.activeElement?.closest("[data-field]")?.getAttribute("data-field")).toBe("startsOn");
  expect(writes).toEqual([]);
});

it("adds one day, empties the form, and says which flags it cleared", async () => {
  await open();
  await type(name(), "  Christmas Day ");
  await pickToday("startsOn");
  await click(button("Add holiday"));
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ method: "POST", path: "/api/work-os/admin/holidays", body: { name: "Christmas Day" } });
  expect((writes[0].body as HolidayBody).endsOn).toBe((writes[0].body as HolidayBody).startsOn);
  expect(name().value).toBe("");
  expect(document.body.textContent).toContain("1 flag cleared.");
  expect(host.querySelector(".holiday-list")!.textContent).toContain("Christmas Day");
});
type HolidayBody = { startsOn: string; endsOn: string };

it("keeps what was typed when the server refuses", async () => {
  await open();
  await type(name(), "Christmas Day");
  await pickToday("startsOn");
  refusal = new Error("Winter break already covers one of those days.");
  await click(button("Add holiday"));
  expect(host.textContent).toContain("Winter break already covers one of those days.");
  expect(name().value).toBe("Christmas Day");
});

it("holds the form still while a holiday is being saved", async () => {
  await open();
  await type(name(), "Christmas Day");
  await pickToday("startsOn");
  let answer!: (value: unknown) => void;
  vi.mocked(apiRequest).mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
  await click(button("Add holiday"));
  expect(name().readOnly).toBe(true);
  for (const field of ["startsOn", "endsOn"]) {
    expect(host.querySelector<HTMLButtonElement>(`[data-field=${field}] button`)!.disabled, field).toBe(true);
  }
  await act(async () => answer({ holiday: { ...break_, id: "new", name: "Christmas Day" }, flags: { cleared: 0, restored: 0 } }));
  await settle();
  expect(name().readOnly).toBe(false);
});

it("confirms a saved holiday even when the answer could not be read", async () => {
  await open();
  await type(name(), "Christmas Day");
  await pickToday("startsOn");
  vi.mocked(apiRequest).mockResolvedValueOnce({});
  await click(button("Add holiday"));
  expect(name().value).toBe("");
  expect(document.body.textContent).toContain("Holiday added");
  await click(host.querySelector<HTMLButtonElement>("[data-holiday-edit=break]")!);
  vi.mocked(apiRequest).mockResolvedValueOnce({});
  await click(button("Save holiday"));
  expect(button("Save holiday")).toBeUndefined();
  expect(document.body.textContent).toContain("Holiday saved");
});

it("keeps a name typed before the list failed to load", async () => {
  let fail!: (error: Error) => void;
  vi.mocked(apiRequest).mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
  await open();
  await type(name(), "Christmas Day");
  await act(async () => fail(new Error("No connection.")));
  await settle();
  await click(button("Try again"));
  expect(host.textContent).toContain("Winter break");
  expect(name().value).toBe("Christmas Day");
});

it("edits a holiday in its row", async () => {
  await open();
  await click(host.querySelector<HTMLButtonElement>("[data-holiday-edit=break]")!);
  const row = host.querySelector<HTMLElement>(".holiday-list li")!;
  await type(name(row), "Year-end break");
  await click(button("Save holiday"));
  expect(writes).toEqual([{ method: "PUT", path: "/api/work-os/admin/holidays/break", body: { name: "Year-end break", startsOn: break_.startsOn, endsOn: break_.endsOn } }]);
  expect(host.textContent).toContain("Year-end break");
  expect(button("Save holiday")).toBeUndefined();
});

it("asks before removing, and Cancel removes nothing", async () => {
  await open();
  const remove = () => host.querySelectorAll<HTMLButtonElement>(".holiday-list li")[0].querySelectorAll<HTMLButtonElement>("button")[1];
  await click(remove());
  const dialog = () => document.querySelector<HTMLDialogElement>("dialog.admin-confirm-dialog");
  expect(dialog()!.textContent).toContain("Remove Winter break?");
  await act(async () => dialog()!.close("cancel"));
  await settle();
  expect(dialog()).toBeNull();
  expect(writes).toEqual([]);
  await click(remove());
  await act(async () => dialog()!.close("confirm"));
  await settle();
  expect(writes).toEqual([{ method: "DELETE", path: "/api/work-os/admin/holidays/break", body: undefined }]);
  expect(host.textContent).toContain("No holidays ahead.");
  expect(document.body.textContent).toContain("2 flags returned.");
});

it("offers another try when the list cannot load", async () => {
  refusal = new Error("Holidays are not available on this server yet.");
  await open();
  expect(host.textContent).toContain("Holidays are not available on this server yet.");
  expect(host.textContent).not.toContain("Coming up");
  refusal = null;
  await click(button("Try again"));
  expect(host.textContent).toContain("Winter break");
});

it("words the receipt from what moved", () => {
  expect(holidayReceipt("Saved.", { cleared: 0, restored: 0 })).toBe("Saved.");
  expect(holidayReceipt("Saved.", { cleared: 2, restored: 1 })).toBe("Saved. 2 flags cleared. 1 flag returned.");
  expect(holidayReceipt("Saved.")).toBe("Saved.");
});
