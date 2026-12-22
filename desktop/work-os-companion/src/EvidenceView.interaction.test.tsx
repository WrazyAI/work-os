// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EvidenceView, type EvidenceViewProps } from "./app/views/EvidenceView";
import { evidenceDayRows, evidenceEdgeRows, evidencePreviousRows, FIXTURE_DAY, FIXTURE_TIMEZONE } from "./evidenceFixtures";

let root: Root;
let host: HTMLElement;
let width = 1100;
const spies = { onDate: vi.fn(), onRetry: vi.fn(), onOpenTask: vi.fn(), loadFile: vi.fn(), onDownloadFile: vi.fn() };

function render(props: Partial<EvidenceViewProps> = {}) {
  act(() => root.render(<EvidenceView date={FIXTURE_DAY} today={FIXTURE_DAY} timezone={FIXTURE_TIMEZONE} rows={evidenceDayRows} status="ready" {...spies} {...props} />));
}
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector);
const rows = () => Array.from(document.querySelectorAll<HTMLButtonElement>(".evidence-entry"));
const row = (id: string) => $<HTMLButtonElement>(`[data-evidence-id="${id}"]`)!;
const slipTitle = () => $(".evidence-slip h2")?.textContent;
const dialog = () => $(".evidence-folio");
const button = (name: string, scope: ParentNode = document) => Array.from(scope.querySelectorAll<HTMLElement>("button, a")).find((node) => (node.getAttribute("aria-label") ?? node.textContent ?? "").includes(name))!;
const click = (node: Element) => act(() => { node.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); });
const key = (node: EventTarget, name: string, init: KeyboardEventInit = {}) => act(() => { node.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init })); });
const type = (value: string) => act(() => {
  const input = $<HTMLInputElement>(".evidence-finder input")!;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
});
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { callback(0); return 1; });
  width = 1100;
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => width });
  HTMLElement.prototype.scrollIntoView = vi.fn();
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:fixture") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  Object.values(spies).forEach((spy) => spy.mockReset());
  spies.loadFile.mockResolvedValue(new Blob(["# Notes"], { type: "text/markdown" }));
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

describe("selecting records", () => {
  it("updates the slip at once and marks one row as current", () => {
    render();
    expect(slipTitle()).toBe("Portal checks");
    click(row("loom-1"));
    expect(slipTitle()).toBe("Portal walkthrough");
    expect(document.querySelectorAll('[aria-current="true"]')).toHaveLength(1);
    expect(row("loom-1").getAttribute("aria-current")).toBe("true");
    expect($(".evidence-slip-foot")!.textContent).toContain("Record 3 of 11");
  });

  it("moves through the list with the arrow, Home, and End keys using one tab stop", () => {
    render();
    row("ci-91").focus();
    key(document.activeElement!, "ArrowDown");
    expect(document.activeElement).toBe(row("pr-482"));
    key(document.activeElement!, "End");
    expect(slipTitle()).toBe("App and site activity");
    key(document.activeElement!, "Home");
    expect(document.activeElement).toBe(row("ci-91"));
    expect(rows().filter((node) => node.tabIndex === 0)).toHaveLength(1);
  });

  it("stops at both ends of the filtered results", () => {
    render();
    const slip = $(".evidence-slip")!;
    expect(button("Previous record", slip).getAttribute("aria-disabled")).toBe("true");
    click(button("Previous record", slip));
    expect(slipTitle()).toBe("Portal checks");
    click(button("Next record", slip));
    expect(slipTitle()).toBe("Client portal revisions");
  });

  it("never leaves a record on the slip that a filter, search, or refresh removed", () => {
    render();
    click(row("loom-1"));
    click(button("Activity"));
    expect(slipTitle()).toBe("Screen activity summary");
    click(button("All"));
    type("validation");
    expect(rows()).toHaveLength(1);
    expect(slipTitle()).toBe("Pushed 2 commits to example/portal");
    type("");
    click(row("loom-1"));
    render({ rows: evidenceDayRows.filter((item) => item.id !== "loom-1") });
    expect(slipTitle()).toBe("Portal checks");
  });

  it("opens on a record another page linked to", () => {
    render({ focusRecordId: "push-7" });
    expect(row("push-7").getAttribute("aria-current")).toBe("true");
    expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalled();
  });
});

describe("finding and ordering", () => {
  it("counts matches per category and offers a way back from no results", () => {
    render();
    type("portal");
    const counts = Array.from(document.querySelectorAll(".evidence-tab span")).map((node) => Number(node.textContent));
    expect(counts[0]).toBe(rows().length);
    expect(counts[1]! + counts[2]! + counts[3]!).toBe(counts[0]);
    type("nothing like this");
    expect($(".evidence-slip")).toBeNull();
    expect($(".evidence-blank")!.textContent).toContain("No matching records");
    click(button("Clear search and filters"));
    expect(rows()).toHaveLength(11);
    expect(document.activeElement).toBe($(".evidence-finder input"));
  });

  it("reverses the order without renumbering or losing the selection", () => {
    render();
    click(row("loom-1"));
    const number = $(".evidence-slip .evidence-number .sr-only")!.textContent;
    click(button("Sort: newest first"));
    expect(rows()[0]!.dataset.evidenceId).toBe("ghl-1");
    expect(slipTitle()).toBe("Portal walkthrough");
    expect($(".evidence-slip .evidence-number .sr-only")!.textContent).toBe(number);
  });
});

describe("days", () => {
  it("moves by calendar day, weekends included, and never past today", () => {
    render();
    expect(button("Next day").hasAttribute("disabled")).toBe(true);
    click(button("Previous day"));
    expect(spies.onDate).toHaveBeenLastCalledWith("2026-12-20");
    render({ date: "2026-12-20", rows: evidencePreviousRows });
    click(button("Today"));
    expect(spies.onDate).toHaveBeenLastCalledWith(FIXTURE_DAY);
  });

  it("closes the open record and drops the old day's selection while the next day loads", () => {
    function Page() {
      const [date, setDate] = useState(FIXTURE_DAY);
      const other = date !== FIXTURE_DAY;
      return <><button type="button" onClick={() => setDate(FIXTURE_DAY)}>back</button><EvidenceView {...spies} date={date} today={FIXTURE_DAY} rows={other ? null : evidenceDayRows} status={other ? "loading" : "ready"} onDate={setDate} /></>;
    }
    act(() => root.render(<Page />));
    click(row("loom-1"));
    key(row("loom-1"), "Enter");
    expect(dialog()).not.toBeNull();
    click(button("Previous day"));
    expect(dialog()).toBeNull();
    expect(rows()).toHaveLength(0);
    expect($('[aria-busy="true"]')).not.toBeNull();
    click(button("back"));
    expect(slipTitle()).toBe("Portal checks");
  });
});

describe("the full record", () => {
  it("adds what the slip leaves out and returns focus to the row the reader ended on", () => {
    render();
    row("pr-482").focus();
    key(row("pr-482"), "Enter");
    expect(dialog()!.getAttribute("aria-modal")).toBe("true");
    expect(dialog()!.textContent).toContain("example/portal");
    expect(dialog()!.textContent).not.toContain("Added to Work OS");
    key(document, "ArrowRight");
    expect(dialog()!.querySelector("h2")!.textContent).toBe("Portal walkthrough");
    key(document, "Escape");
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(row("loom-1"));
    expect(slipTitle()).toBe("Portal walkthrough");
  });

  it("says when a record was added only if that differs from when it happened", () => {
    render();
    key(row("screen-1"), "Enter");
    expect(dialog()!.textContent).toMatch(/Happened.*2:30 PM.*Added to Work OS.*2:40 PM/);
  });

  it("returns focus to View record when that is what opened it", () => {
    render();
    click($("[data-evidence-view]")!);
    click(button("Close record"));
    expect(document.activeElement).toBe($("[data-evidence-view]"));
  });

  it("keeps Tab inside the dialog", () => {
    render();
    click($("[data-evidence-view]")!);
    const stops = Array.from(dialog()!.querySelectorAll<HTMLElement>("button, a, [tabindex='0']"));
    stops.at(-1)!.focus();
    key(document, "Tab");
    expect(document.activeElement).toBe(stops[0]);
    key(document, "Tab", { shiftKey: true });
    expect(document.activeElement).toBe(stops.at(-1));
  });

  it("closes when a refresh removes it, instead of swapping in another record", () => {
    render();
    key(row("loom-1"), "Enter");
    render({ rows: evidenceDayRows.filter((item) => item.id !== "loom-1") });
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(row("ci-91"));
  });

  it("returns focus to search when a refresh removes the last record", () => {
    render();
    key(row("loom-1"), "Enter");
    render({ rows: [] });
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe($(".evidence-finder input"));
  });

  it("is the way to read a record when there is no room for the slip", () => {
    width = 360;
    render();
    expect($(".evidence-slip")).toBeNull();
    expect(row("loom-1").getAttribute("aria-haspopup")).toBe("dialog");
    click(row("loom-1"));
    expect(dialog()!.querySelector(".evidence-print")).not.toBeNull();
    key(document, "Escape");
    expect(document.activeElement).toBe(row("loom-1"));
  });
});

describe("sources, files, and tasks", () => {
  it("opens only safe source links, in a new window without a referrer", () => {
    render({ rows: [...evidenceDayRows, ...evidenceEdgeRows] });
    const link = button("Open in GitHub") as HTMLAnchorElement;
    expect([link.getAttribute("href"), link.target, link.rel]).toEqual(["https://github.test/example/portal/ci-91", "_blank", "noopener noreferrer"]);
    click(row("unsafe-1"));
    expect($(".evidence-slip a")).toBeNull();
    expect(document.body.innerHTML).not.toContain("javascript:");
  });

  it("does not request any file until someone opens one, and releases it afterwards", async () => {
    render();
    click(row("file-notes"));
    expect(spies.loadFile).not.toHaveBeenCalled();
    expect(document.body.innerHTML).not.toContain("/api/work-os/evidence/");
    spies.loadFile.mockResolvedValue(new Blob(["png"], { type: "image/png" }));
    click(row("file-shot"));
    click(button("Preview file", $(".evidence-slip")!));
    await settle();
    expect(spies.loadFile).toHaveBeenCalledTimes(1);
    expect(spies.loadFile.mock.calls[0]![0]).toMatchObject({ id: "file-shot", fileName: "handoff-checklist.png" });
    click(button("Close evidence preview"));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:fixture");
  });

  it("closes a file preview before the record underneath it", async () => {
    render();
    key(row("file-notes"), "Enter");
    await settle();
    click(button("Preview file", dialog()!));
    await settle();
    expect($(".evidence-preview-modal")).not.toBeNull();
    key(document, "Escape");
    expect($(".evidence-preview-modal")).toBeNull();
    expect(dialog()).not.toBeNull();
  });

  it("explains a missing file and still offers the download", async () => {
    spies.loadFile.mockRejectedValue(new Error("This file is no longer available."));
    render({ rows: evidenceEdgeRows });
    click(row("file-missing"));
    click(button("Preview file", $(".evidence-slip")!));
    await settle();
    expect($('.evidence-preview-modal [role="alert"]')).not.toBeNull();
    click(button("Download", $(".evidence-preview-modal")!));
    expect(spies.onDownloadFile).toHaveBeenCalledWith(expect.objectContaining({ id: "file-missing" }));
  });

  it("closes the record before opening its task", () => {
    render();
    key(row("agent-1"), "Enter");
    click(button("Open task", dialog()!));
    expect(dialog()).toBeNull();
    expect(spies.onOpenTask).toHaveBeenCalledWith({ id: "task-handoff", title: "Prepare the client handoff" });
  });

  it("labels automation and activity in words, on the row and on the slip", () => {
    render();
    expect(row("ci-91").textContent).toContain("Automated");
    expect($(".evidence-tear")!.textContent).toContain("isn’t work you performed");
    click(row("worktivity-day"));
    expect($(".evidence-tear")!.textContent).toContain("doesn’t confirm");
    expect($(".evidence-postmark")!.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("states", () => {
  it("shows the final layout while loading, without old records", () => {
    render({ rows: null, status: "loading" });
    expect($('[role="status"]')!.textContent).toBe("Loading evidence");
    expect(rows()).toHaveLength(0);
  });

  it("recovers from a failed load", () => {
    render({ rows: null, status: "error" });
    expect($('[role="alert"]')!.textContent).toContain("Couldn’t load evidence");
    click(button("Try again"));
    expect(spies.onRetry).toHaveBeenCalledOnce();
    render();
    expect(rows()).toHaveLength(11);
  });

  it("keeps records on screen when only the refresh failed", () => {
    render({ stale: true });
    expect($(".evidence-stale")!.textContent).toContain("may be out of date");
    expect(rows()).toHaveLength(11);
  });

  it("does not call a day empty without saying the refresh failed", () => {
    render({ rows: [], stale: true });
    expect($(".evidence-stale")!.textContent).toContain("Newer evidence may be missing");
    click(button("Try again"));
    expect(spies.onRetry).toHaveBeenCalledOnce();
  });

  it("speaks for an empty day and offers another", () => {
    render({ rows: [] });
    expect($(".evidence-blank")!.textContent).toContain("No evidence yet today");
    click(button("View previous day"));
    expect(spies.onDate).toHaveBeenCalledWith("2026-12-20");
  });

  it("renders sparse, legacy, and unknown records without inventing details", () => {
    render({ rows: evidenceEdgeRows });
    click(row("unknown-1"));
    expect(slipTitle()).toBe("Untitled record");
    expect($(".evidence-slip")!.textContent).toContain("No summary was recorded.");
    expect($(".evidence-slip time")!.textContent).toBe("No time");
  });
});
