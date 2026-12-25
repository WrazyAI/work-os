// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NotificationProvider } from "../NotificationFlyouts";
import { ActivityDetailDrawer } from "./ActivityDetail";
import EvidencePage from "./EvidencePage";
import { installEvidencePreview, type EvidenceScenario } from "./evidencePreview";

/* The shipped page over the preview's scripted backend: the same reads, rules
 * and refusals as the real API, with invented people and records. */

let root: Root;
let host: HTMLElement;
let client: QueryClient;
let remove: (() => void) | null = null;

const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const one = (selector: string) => document.querySelector<HTMLElement>(selector);
const button = (label: string, scope: ParentNode = document) => [...scope.querySelectorAll<HTMLButtonElement>("button")].find((entry) => entry.textContent?.trim().startsWith(label));
const dialog = () => one('[role="dialog"]')!;
const log = (part = "") => (window.__evidenceRequests ?? []).filter((entry) => entry.path.includes(part));

async function until(done: () => unknown, what: string) {
  const deadline = Date.now() + 4000;
  while (!done() && Date.now() < deadline) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 15)); });
  expect(!!done(), what).toBe(true);
}
async function click(target: HTMLElement | undefined | null) {
  expect(target).toBeTruthy();
  await act(async () => { target!.click(); });
}
async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function open(props: Parameters<typeof EvidencePage>[0] = {}, scenario: EvidenceScenario = "dense") {
  remove = installEvidencePreview(scenario);
  await act(async () => {
    root.render(<QueryClientProvider client={client}><NotificationProvider><EvidencePage viewerPersonId="p-admin" {...props} /></NotificationProvider></QueryClientProvider>);
  });
}
const inspect = async (title: string) => {
  await click(all(".cf-queue .cf-row").find((row) => row.textContent?.includes(title)));
  await click(button("Inspect record"));
  await until(dialog, "record opens");
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  host.remove();
  remove?.();
  remove = null;
  vi.unstubAllGlobals();
});

describe("evidence casefile", () => {
  it("reads a linked filter first and never the whole team's record", async () => {
    await open({ initialPersonId: "p-4", initialSource: "ghl" });
    await until(() => all(".cf-queue .cf-row").length, "queue loads");
    expect(log("/evidence?").length).toBeGreaterThan(0);
    for (const entry of log("/evidence?")) {
      expect(entry.path).toContain("personId=p-4");
      expect(entry.path).toContain("source=ghl");
    }
  });

  it("moves the reading pane with the arrow keys without another request", async () => {
    await open();
    await until(() => all(".cf-queue .cf-row").length, "queue loads");
    const asked = log("/evidence?").length;
    for (let step = 0; step < 2; step += 1) {
      await act(async () => { one(".cf-queue [aria-current]")!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })); });
      expect(one(".cf-cover h2")!.textContent).toBe(one(".cf-queue [aria-current] b")!.textContent);
      expect(document.activeElement).toBe(one(".cf-queue [aria-current]"));
    }
    expect(log("/evidence?")).toHaveLength(asked);
    expect(log("/screenshots/")).toHaveLength(0);
  });

  it("opens a folder with the page's filters and comes back to it", async () => {
    await open({ initialSource: "ghl" });
    await click(button("By person"));
    await until(() => all("[data-folder]").length, "folders load");
    // Every folder's count comes from one read.
    expect(log("folders=1")).toHaveLength(1);
    const folder = all("[data-folder]").find((entry) => entry.textContent?.includes("Daniel Osei"))!;
    const key = folder.dataset.folder;
    await click(folder);
    await until(() => all(".cf-queue .cf-row").length, "folder records load");
    const asked = log("/evidence?").at(-1)!.path;
    expect(asked).toContain("personId=p-4");
    expect(asked).toContain("source=ghl");
    await click(button("All folders"));
    expect((document.activeElement as HTMLElement).dataset.folder).toBe(key);
  });

  it("keeps automation and assigned-only records out of people's folders", async () => {
    await open();
    await click(button("By person"));
    await until(() => all("[data-folder]").length, "folders load");
    const last = all("[data-folder]").at(-1)!;
    expect(last.textContent).toContain("Not attributed");
    await click(last);
    await until(() => all(".cf-queue .cf-row").length, "records load");
    expect(log("/evidence?").at(-1)!.path).toContain("unattributed=1");
    expect(one(".cf-queue")!.textContent).toContain("Assigned to Ben Sato");
  });

  it("opens a coverage count on that person and day, then returns to the cell", async () => {
    await open();
    await click(button("Coverage"));
    await until(() => all("button[data-cell]").length, "sheet loads");
    const cell = all('button[data-cell^="p-2:"]')[0]!;
    const [person, day] = cell.dataset.cell!.split(":");
    await click(cell);
    await until(() => all(".cf-queue .cf-row").length, "records load");
    const asked = log("/evidence?").at(-1)!.path;
    for (const part of [`personId=${person}`, `from=${day}`, `to=${day}`]) expect(asked).toContain(part);
    await click(button("Back to Coverage"));
    expect((document.activeElement as HTMLElement).dataset.cell).toBe(`${person}:${day}`);
  });
});

describe("evidence reading details", () => {
  const press = async (key: string) => { await act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); }); };

  it("closes a call group from one of its calls and lands on the heading", async () => {
    await open();
    await until(() => one(".cf-row.is-group"), "calls are grouped");
    const heading = one(".cf-row.is-group")!;
    await click(heading);
    await act(async () => { one(".cf-calls .cf-row")!.focus(); });
    await press("ArrowLeft");
    expect(heading.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(heading);
  });

  it("opens a recap's day without the recap search, and gives the search back", async () => {
    await open({ initialTab: "recaps" });
    await until(() => all(".cf-queue .cf-row").length, "recaps load");
    const search = () => one('input[type="search"]') as HTMLInputElement;
    await type(search(), "delivery log");
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 300)); });
    await until(() => button("Open this day"), "a recap matches its detail");
    await click(button("Open this day"));
    await until(() => log("/evidence?").length && all(".cf-queue .cf-row").length, "that day's records load");
    for (const { path } of log("/evidence?")) expect(new URL(path, "http://preview").searchParams.get("q") ?? "").toBe("");
    expect(search().value).toBe("");
    await click(button("Back to Recaps"));
    expect(search().value).toBe("delivery log");
  });

  it("keeps stepping from the inspected record when a newer one arrives", async () => {
    await open();
    await until(() => all(".cf-queue .cf-row").length, "queue loads");
    const title = one(".cf-queue .cf-row b")!.textContent!;
    await click(button("Inspect record"));
    await until(dialog, "record opens");
    await act(async () => {
      client.setQueriesData({ queryKey: ["work-os", "admin", "evidence"] }, (data: any) => data?.evidence?.length && ({ ...data, evidence: [{ ...data.evidence[0], id: "newer", title: "A newer record", recorded_at: new Date(Date.parse(data.evidence[0].recorded_at) + 60_000).toISOString() }, ...data.evidence] }));
    });
    await until(() => one(".cf-queue .cf-row b")!.textContent === "A newer record", "the newer record arrives");
    expect(one('.cf-queue [aria-current="true"] b')!.textContent).toBe(title);
  });

  it("returns everyone when a linked person's folder is widened to all people", async () => {
    await open({ initialPersonId: "p-4" });
    await click(button("By person"));
    await until(() => all("[data-folder]").length === 1, "one folder");
    await click(one("[data-folder]"));
    await click(one('[aria-label^="Employee:"]'));
    await click(all('[role="option"]').find((option) => option.textContent?.includes("All people")));
    await until(() => all("[data-folder]").length > 1, "every folder returns");
  });
});

describe("links into evidence", () => {
  it("opens the whole range a link carries, for that person only", async () => {
    await open({ initialPersonId: "p-1", initialDate: "2026-11-02", initialThrough: "2026-12-04" });
    await until(() => log("/api/work-os/evidence?").length, "records are read");
    for (const { path } of log("/api/work-os/evidence?")) {
      const asked = new URL(path, "http://preview").searchParams;
      expect([asked.get("personId"), asked.get("from"), asked.get("to")]).toEqual(["p-1", "2026-11-02", "2026-12-04"]);
    }
  });

  it("takes one person's activity to that person's evidence", async () => {
    const opened = vi.fn();
    await act(async () => {
      root.render(<QueryClientProvider client={client}><ActivityDetailDrawer record={{ id: "a1", kind: "evidence", title: "Evidence recorded", at: new Date().toISOString(), personId: "p-4", personName: "Daniel Osei" } as never} onClose={() => undefined} onOpenSection={opened} /></QueryClientProvider>);
    });
    await click(button("Open evidence"));
    expect(opened).toHaveBeenCalledWith("evidence", { personId: "p-4" });
  });
});

describe("evidence screenshots", () => {
  it("asks for a reason before a flagged frame, and drops it on the next record", async () => {
    await open();
    await until(() => all(".cf-queue .cf-row").length, "queue loads");
    await inspect("Long browsing block");
    const view = () => button("View screenshot", dialog())!;
    const reason = dialog().querySelector<HTMLInputElement>("input")!;
    expect(view().disabled).toBe(true);
    await type(reason, "   ");
    expect(view().disabled).toBe(true);
    expect(log("/screenshots/")).toHaveLength(0);
    await type(reason, "Employee disputed this block");
    await click(view());
    await until(() => dialog().querySelector("img.cf-shot"), "frame arrives");
    expect(log("/screenshots/")).toMatchObject([{ method: "POST", status: 200, body: { reason: "Employee disputed this block" } }]);
    await click(dialog().querySelector<HTMLElement>('[aria-label="Next record"]'));
    expect(dialog().querySelector("img.cf-shot")).toBeNull();
  });

  it("offers no frame for a restricted or deleted one, and waits to be asked for your own", async () => {
    await open();
    await until(() => all(".cf-queue .cf-row").length, "queue loads");
    for (const [title, text] of [["Editor and terminal", "only its summary is shown"], ["Design canvas", "flagged as sensitive and deleted"]] as const) {
      await inspect(title);
      expect(dialog().textContent).toContain(text);
      expect(button("View screenshot", dialog())).toBeUndefined();
      await click(dialog().querySelector<HTMLElement>('[aria-label="Close"], [aria-label^="Close"]'));
      await until(() => !dialog(), "record closes");
    }
    await inspect("Planning board");
    expect(button("View screenshot", dialog())).toBeDefined();
    expect(log("/screenshots/")).toHaveLength(0);
  });
});

describe("evidence connections", () => {
  it("never offers a bot for mapping", async () => {
    await open();
    await click(button("Connections"));
    await until(() => one('[aria-label="Unmapped GitHub accounts"] .cf-accounts'), "accounts load");
    const section = one('[aria-label="Unmapped GitHub accounts"]')!;
    expect([...section.querySelectorAll(".cf-accounts b")].map((entry) => entry.textContent)).toEqual(["farid-builds", "hb-side"]);
    expect(section.textContent).toContain("Bots are never mapped to a person");
  });

  it("asks twice before removing a repository webhook", async () => {
    await open();
    await click(button("Connections"));
    await until(() => button("Manage repositories"), "connections load");
    await click(button("Manage repositories"));
    await until(() => dialog()?.querySelector('[aria-label="Remove example-org/storefront"]'), "repositories load");
    await click(dialog().querySelector<HTMLElement>('[aria-label="Remove example-org/storefront"]'));
    expect(log("/repos").filter((entry) => entry.method === "DELETE")).toHaveLength(0);
    await click(dialog().querySelector<HTMLElement>('[aria-label="Disconnect example-org/storefront"]'));
    await until(() => log("/repos").some((entry) => entry.method === "DELETE"), "webhook removed");
  });
});
