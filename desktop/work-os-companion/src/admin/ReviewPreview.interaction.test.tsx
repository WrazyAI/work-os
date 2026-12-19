// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { seedAdminFixtures } from "./adminFixtures";
import { ReviewPreview, useReviewDrafts } from "./ReviewPreview";
import { reviewSamples, seedReviewRecaps } from "./reviewSamples";
import { isoDaysAgo, todayIso } from "./data";

// The admin fixtures date their newest reports on the latest working day and
// resolve it at import time, so "today" only has reports Monday to Friday. Pin
// a Wednesday before the imports run; only Date is faked, timers stay real.
vi.hoisted(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-14T12:00:00Z") }));

const noop = () => undefined;
const links = { retry: noop, openEvidence: noop, openRecaps: noop, openConcerns: noop };
type Props = Omit<Parameters<typeof ReviewPreview>[0], "drafts">;

function PreviewSession({ navigation, ...props }: Props & { navigation: number }) {
  const drafts = useReviewDrafts();
  return <ReviewPreview key={navigation} {...props} drafts={drafts} />;
}

function changeValue(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const prototype = element instanceof HTMLSelectElement
    ? HTMLSelectElement.prototype
    : element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(element, value);
  element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

async function mount(state: "dense" | "sparse" | "empty", overrides: Partial<Props> = {}) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  if (state === "dense" || state === "sparse") seedAdminFixtures(client, state);
  else seedAdminFixtures(client, "empty");
  if (state === "dense") seedReviewRecaps(client);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const props: Props = {
    samples: state === "dense" ? reviewSamples("dense") : [],
    scenario: state === "dense" ? null : state,
    initialView: null,
    ...links,
    ...overrides,
  };
  async function render(next: Partial<Props> = {}, navigation = 0) {
    Object.assign(props, next);
    await act(async () => {
      root.render(<QueryClientProvider client={client}><PreviewSession {...props} navigation={navigation} /></QueryClientProvider>);
    });
  }
  await render();
  async function cleanup() {
    await act(async () => root.unmount());
    client.clear();
    host.remove();
  }
  return { host, client, render, cleanup, fetchSpy, props };
}

function click(node: Element | null | undefined) {
  expect(node).toBeTruthy();
  return act(async () => { (node as HTMLElement).click(); });
}

function buttonByText(scope: ParentNode, text: string) {
  return [...scope.querySelectorAll<HTMLButtonElement>("button")].find((button) =>
    button.textContent?.replace(/\s+/g, " ").trim().includes(text));
}

afterEach(() => vi.unstubAllGlobals());

describe("ReviewPreview interactions", () => {
  it("restores the manager version after navigating away but excludes it while unchecked", async () => {
    const view = await mount("dense");
    try {
      const toggle = () => document.querySelector<HTMLInputElement>(".er-dialog input[type=checkbox]")!;
      const version = () => document.querySelectorAll<HTMLTextAreaElement>(".er-dialog textarea")[1];
      await click(view.host.querySelector(".er-decision .secondary"));
      await click(toggle());
      expect(document.querySelector<HTMLButtonElement>(".er-dialog .primary")?.disabled).toBe(true);
      await act(async () => { changeValue(version(), "Revised copy"); });
      await click(toggle());
      await click(document.querySelector(".er-dialog .primary"));
      expect(document.querySelector(".er-form")?.textContent).not.toContain("Revised copy");
      await click(buttonByText(document.querySelector(".er-dialog")!, "Close preview"));

      await view.render({}, 1);
      await click(view.host.querySelector(".er-decision .secondary"));
      expect(toggle().checked).toBe(false);
      await click(toggle());
      expect(version().value).toBe("Revised copy");
    } finally {
      await view.cleanup();
    }
  });

  it("moves focus from disappearing recovery and boundary controls", async () => {
    const view = await mount("dense", { initialId: "unavailable" });
    try {
      await click(view.host.querySelector(".er-message button"));
      expect(document.activeElement).toBe(view.host.querySelector(".er-row"));
      await click(view.host.querySelector(".er-pager button:last-child"));
      await click(view.host.querySelector(".er-pager button:first-of-type"));
      expect(document.activeElement).toBe(view.host.querySelector(".er-pager button:last-child"));
      expect(view.host.querySelector(".er-list")?.textContent).toContain("Changes requested");
    } finally {
      await view.cleanup();
    }
  });

  it("keeps notes isolated by report and preserves draft state through refresh", async () => {
    const view = await mount("dense");
    try {
      expect(view.host.querySelectorAll(".er-row")).toHaveLength(5);
      expect(view.host.querySelector(".er-heading h2")?.textContent).toBe("Ben Sato");
      expect(view.host.querySelector(".er-decision")).not.toBeNull();

      await click(view.host.querySelector(".er-decision .admin-button.secondary"));
      let dialog = document.querySelector(".er-dialog");
      expect(dialog).not.toBeNull();
      let notes = dialog!.querySelector<HTMLTextAreaElement>(".er-form textarea");
      expect(notes).not.toBeNull();
      await act(async () => { changeValue(notes!, "Ben needs a clearer rollout note."); });
      await click(dialog!.querySelector(".admin-drawer-head .icon"));
      expect(document.querySelector(".er-dialog")).toBeNull();

      await click(view.host.querySelectorAll(".er-row")[1]);
      expect(view.host.querySelector(".er-heading h2")?.textContent).toBe("Amara Okafor");
      await click(view.host.querySelector(".er-decision .admin-button.secondary"));
      dialog = document.querySelector(".er-dialog");
      notes = dialog!.querySelector<HTMLTextAreaElement>(".er-form textarea");
      expect(notes!.value).toBe("");
      await act(async () => { changeValue(notes!, "Amara needs a manager version."); });
      const includeVersion = dialog!.querySelector<HTMLInputElement>(".er-form input[type=checkbox]");
      await click(includeVersion);
      const manager = dialog!.querySelectorAll<HTMLTextAreaElement>(".er-form textarea")[1];
      expect(manager).toBeDefined();
      await act(async () => { changeValue(manager, "Tighten the closing section."); });

      // A page refresh keeps the open drawer and the typed decision.
      await view.render({ samples: reviewSamples("dense") });
      expect(document.querySelector(".er-dialog")).toBe(dialog);
      expect(dialog!.querySelector<HTMLTextAreaElement>(".er-form textarea")!.value).toBe("Amara needs a manager version.");
      expect(dialog!.querySelectorAll<HTMLTextAreaElement>(".er-form textarea")[1]!.value).toBe("Tighten the closing section.");
      expect(dialog!.querySelector<HTMLInputElement>(".er-form input[type=checkbox]")!.checked).toBe(true);
      await click(dialog!.querySelector(".admin-drawer-head .icon"));
      expect(view.host.querySelector(".er-decision small")?.textContent).toContain("Local draft");

      await click(view.host.querySelectorAll(".er-row")[0]);
      await click(view.host.querySelector(".er-decision .admin-button.secondary"));
      dialog = document.querySelector(".er-dialog");
      expect(dialog!.querySelector<HTMLTextAreaElement>(".er-form textarea")!.value).toBe("Ben needs a clearer rollout note.");
      expect(dialog!.querySelector<HTMLInputElement>(".er-form input[type=checkbox]")!.checked).toBe(false);
      await click(dialog!.querySelector(".admin-drawer-head .icon"));

      // Filters survive the refresh and every status count stays scoped.
      await click(view.host.querySelector(".er-tabs button:last-child"));
      const personSelect = view.host.querySelector<HTMLSelectElement>(".er-filters select");
      await act(async () => { changeValue(personSelect!, "p-1"); });
      expect([...view.host.querySelectorAll(".er-tabs button")].map((button) => button.textContent?.replace(/\s+/g, " ").trim())).toEqual([
        "Awaiting review 1", "Drafts 1", "Changes requested 1", "Approved 1", "All 4",
      ]);
      await view.render({ samples: reviewSamples("dense") });
      expect(view.host.querySelector<HTMLSelectElement>(".er-filters select")!.value).toBe("p-1");
      expect(view.host.querySelectorAll(".er-row")).toHaveLength(4);
      await click(view.host.querySelectorAll(".er-row")[0]);
      await click(view.host.querySelector(".er-decision .admin-button.secondary"));
      dialog = document.querySelector(".er-dialog");
      expect(dialog!.querySelector<HTMLTextAreaElement>(".er-form textarea")!.value).toBe("Amara needs a manager version.");
      expect(dialog!.querySelector<HTMLInputElement>(".er-form input[type=checkbox]")!.checked).toBe(true);
      expect(view.fetchSpy).not.toHaveBeenCalled();
    } finally {
      await view.cleanup();
    }
  }, 20_000);

  it("guards existing reports in Draft report and previews decisions with notes and manager text", async () => {
    const view = await mount("dense");
    try {
      await click(view.host.querySelector(".er-filters .admin-button"));
      let dialog = document.querySelector(".er-dialog");
      expect(dialog).not.toBeNull();
      const person = dialog!.querySelector<HTMLSelectElement>(".er-form select");
      await act(async () => { changeValue(person!, "p-2"); });
      const date = dialog!.querySelector<HTMLInputElement>(".er-form input[type=date]");
      await act(async () => { changeValue(date!, todayIso()); });
      await view.render({ samples: reviewSamples("dense") });
      expect(dialog!.querySelector(".er-form")?.textContent).toContain("already exists");
      expect(dialog!.querySelector<HTMLSelectElement>(".er-form select")!.value).toBe("p-2");
      expect(dialog!.querySelector<HTMLInputElement>(".er-form input[type=date]")!.value).toBe(todayIso());
      expect(dialog!.querySelector(".admin-button.primary")?.textContent).toBe("Open existing report");
      await click(dialog!.querySelector(".admin-button.primary"));
      expect(document.querySelector(".er-dialog")).toBeNull();
      expect(view.host.querySelector(".er-heading h2")?.textContent).toBe("Ben Sato");

      await click(view.host.querySelector(".er-filters .admin-button"));
      dialog = document.querySelector(".er-dialog");
      await act(async () => { changeValue(dialog!.querySelector<HTMLSelectElement>(".er-form select")!, "p-2"); });
      await act(async () => { changeValue(dialog!.querySelector<HTMLInputElement>(".er-form input[type=date]")!, isoDaysAgo(3)); });
      expect(dialog!.querySelector(".admin-button.primary")?.textContent).toBe("Preview draft");
      await click(dialog!.querySelector(".admin-button.primary"));
      expect(dialog!.querySelector(".er-form")?.textContent).toContain("Draft preview");
      expect(dialog!.querySelector(".er-form")?.textContent).toContain("No report was generated or saved.");
      await click(buttonByText(dialog!, "Back"));
      expect(dialog!.querySelector(".er-form select")).not.toBeNull();
      await click(dialog!.querySelector(".admin-drawer-head .icon"));

      await click(view.host.querySelector(".er-decision .admin-button.primary"));
      dialog = document.querySelector(".er-dialog");
      await act(async () => { changeValue(dialog!.querySelector<HTMLTextAreaElement>(".er-form textarea")!, "Strong week."); });
      await click(dialog!.querySelector(".er-form input[type=checkbox]"));
      await act(async () => { changeValue(dialog!.querySelectorAll<HTMLTextAreaElement>(".er-form textarea")[1], "Manager summary."); });
      await click(dialog!.querySelector(".admin-button.primary"));
      const approve = dialog!.querySelector(".er-form")?.textContent ?? "";
      expect(approve).toContain("Decision preview");
      expect(approve).toContain("Would approve this report.");
      expect(approve).toContain("Strong week.");
      expect(approve).toContain("Manager summary.");
      expect(approve).not.toContain("Approved.");
      await click(buttonByText(dialog!, "Close preview"));
      expect(document.querySelector(".er-dialog")).toBeNull();

      await click(view.host.querySelector(".er-decision .admin-button.secondary"));
      dialog = document.querySelector(".er-dialog");
      await click(dialog!.querySelector(".admin-button.primary"));
      expect(dialog!.querySelector(".er-form")?.textContent).toContain("Would request changes.");
      expect(dialog!.querySelector(".er-form")?.textContent).not.toContain("Strong week.");
      expect(dialog!.querySelector(".er-form")?.textContent).not.toContain("Manager summary.");
      expect(view.fetchSpy).not.toHaveBeenCalled();
    } finally {
      await view.cleanup();
    }
  }, 20_000);

  it("shows coherent recap detail, evidence counts, notes and provenance", async () => {
    const view = await mount("dense");
    try {
      await click(view.host.querySelectorAll(".er-row")[2]);
      await click(buttonByText(view.host, "Recaps"));
      let text = view.host.querySelector(".er-content")?.textContent ?? "";
      expect(text).toContain("Dry-ran the release checklist");
      expect(text).toContain("4 evidence items");
      expect(text).toContain("Triggered by their work");
      expect(text).toContain("Generated");
      expect(text).toContain("Reviewed");

      await click(view.host.querySelectorAll(".er-row")[3]);
      await click(buttonByText(view.host, "Recaps"));
      text = view.host.querySelector(".er-content")?.textContent ?? "";
      expect(text).toContain("Amended");
      expect(text).toContain("Employee note");
      expect(text).toContain("The first pass missed the dark-mode focus ring");

      await click(view.host.querySelectorAll(".er-row")[0]);
      await click(buttonByText(view.host, "Recaps"));
      text = view.host.querySelector(".er-content")?.textContent ?? "";
      expect(text).toContain("Confirmed");
      expect(text).toContain("Worked through the webhook retry test suite");
      expect(view.fetchSpy).not.toHaveBeenCalled();
    } finally {
      await view.cleanup();
    }
  }, 20_000);

  it("handles unavailable deep links, sparse reports, and the empty view honestly", async () => {
    const missing = await mount("dense", { initialId: "r-missing" });
    try {
      expect(missing.host.querySelector(".er-message")?.textContent).toContain("isn’t in the preview");
      await click(missing.host.querySelector(".er-message button"));
      expect(missing.host.querySelectorAll(".er-row")).toHaveLength(12);
    } finally {
      await missing.cleanup();
    }

    const sparse = await mount("sparse", { scenario: "sparse", initialId: "r-s1" });
    try {
      expect(sparse.host.querySelector(".er-heading h2")?.textContent).toBe("Ben Sato");
      expect(sparse.host.querySelector(".er-content")?.textContent).toContain("Completed work");
      expect(sparse.host.querySelector(".er-content")?.textContent).toContain("Shipped retry handling");
      expect([...sparse.host.querySelectorAll(".er-tabs button")].map((button) => button.textContent?.replace(/\s+/g, " ").trim())).toEqual([
        "Awaiting review 1", "Drafts 0", "Changes requested 0", "Approved 1", "All 2",
      ]);
      await click(buttonByText(sparse.host, "Evidence"));
      expect(sparse.host.querySelector(".er-content")?.textContent).toContain("GitHub");
      expect(sparse.host.querySelector(".er-content")?.textContent).toContain("Activity gives context");
      expect(sparse.host.querySelector(".er-content .eod-reading")).toBeNull();
      await click(buttonByText(sparse.host, "Recaps"));
      expect(sparse.host.querySelector(".er-content")?.textContent).toContain("Interval");
      await click(buttonByText(sparse.host, "History"));
      expect(sparse.host.querySelector(".er-content")?.textContent).toContain("Raw report text");
      expect(sparse.fetchSpy).not.toHaveBeenCalled();
    } finally {
      await sparse.cleanup();
    }

    const empty = await mount("empty", { scenario: "empty" });
    try {
      expect(empty.host.querySelector(".er-empty")?.textContent).toContain("No reports in this view");
      await click(empty.host.querySelector(".er-filters .admin-button"));
      const dialog = document.querySelector(".er-dialog");
      expect(dialog?.textContent).toContain("No people available to draft for.");
      expect(dialog?.querySelector<HTMLButtonElement>(".admin-button.primary")?.disabled).toBe(true);
    } finally {
      await empty.cleanup();
    }
  });
});
