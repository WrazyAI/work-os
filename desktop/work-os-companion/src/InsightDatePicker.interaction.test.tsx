// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { InsightDatePicker } from "./InsightDatePicker";

const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 30)); });

it("keeps month navigation focus and restores the trigger after selection or Escape", async () => {
  const select = vi.fn();
  await act(async () => root.render(
    <InsightDatePicker value="2026-12-21" maxDate="2026-12-21" label="Dec 15 – Dec 21, 2026" onSelect={select} />,
  ));
  const trigger = host.querySelector<HTMLButtonElement>(".ip-period-label")!;
  expect(trigger.getAttribute("aria-label")).toContain("Choose period end date");
  expect(trigger.getAttribute("aria-label")).toContain("Dec 15 – Dec 21, 2026");

  trigger.focus();
  await act(async () => trigger.click());
  await settle();
  expect(host.querySelector(".ip-calendar")).not.toBeNull();
  expect(document.activeElement).toBe(host.querySelector('button[data-calendar-date="2026-12-21"]'));

  const previousMonth = host.querySelector<HTMLButtonElement>('button[aria-label="Previous month"]')!;
  previousMonth.focus();
  await act(async () => previousMonth.click());
  await settle();
  expect(host.querySelector(".ip-calendar-head strong")?.textContent).toBe("November 2026");
  expect(document.activeElement).toBe(previousMonth);

  const day = host.querySelector<HTMLButtonElement>('button[data-calendar-date="2026-11-30"]')!;
  await act(async () => day.click());
  await settle();
  expect(select).toHaveBeenCalledWith("2026-11-30");
  expect(host.querySelector(".ip-calendar")).toBeNull();
  expect(document.activeElement).toBe(trigger);

  await act(async () => trigger.click());
  await settle();
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  await settle();
  expect(host.querySelector(".ip-calendar")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it("supports in-grid arrow, Home and End keyboard navigation and month paging", async () => {
  const select = vi.fn();
  await act(async () => root.render(
    <InsightDatePicker value="2026-12-21" maxDate="2026-12-21" label="Dec 15 – Dec 21, 2026" onSelect={select} />,
  ));
  const trigger = host.querySelector<HTMLButtonElement>(".ip-period-label")!;
  await act(async () => trigger.click());
  await settle();
  const grid = host.querySelector<HTMLElement>(".ip-calendar-grid")!;
  const active = () => document.activeElement as HTMLButtonElement | null;
  await act(async () => {
    active()!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
  });
  expect(active()?.dataset.calendarDate).toBe("2026-12-20");
  await act(async () => {
    active()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
  });
  expect(active()?.dataset.calendarDate).toBe("2026-12-14");
  await act(async () => {
    active()!.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
  });
  expect(active()?.dataset.calendarDate).toBe("2026-12-20");
  await act(async () => {
    active()!.dispatchEvent(new KeyboardEvent("keydown", { key: "PageUp", bubbles: true }));
  });
  await settle();
  expect(host.querySelector(".ip-calendar-head strong")?.textContent).toBe("November 2026");
  expect(active()?.dataset.calendarDate).toBe("2026-11-20");
  expect(grid).not.toBeNull();
});

it("clamps paging past the latest day and keeps focus on the month button at the limit", async () => {
  await act(async () => root.render(
    <InsightDatePicker value="2026-11-30" maxDate="2026-12-21" label="Nov 24 – Nov 30, 2026" onSelect={vi.fn()} />,
  ));
  await act(async () => host.querySelector<HTMLButtonElement>(".ip-period-label")!.click());
  await settle();
  await act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "PageDown", bubbles: true })); });
  await settle();
  expect((document.activeElement as HTMLElement).dataset.calendarDate).toBe("2026-12-21");
  const previous = host.querySelector<HTMLButtonElement>('button[aria-label="Previous month"]')!;
  const next = host.querySelector<HTMLButtonElement>('button[aria-label="Next month"]')!;
  await act(async () => previous.click());
  next.focus();
  await act(async () => next.click());
  await settle();
  expect(next.getAttribute("aria-disabled")).toBe("true");
  expect(document.activeElement).toBe(next);
  await act(async () => next.click());
  expect(host.querySelector(".ip-calendar-head strong")?.textContent).toBe("December 2026");
});

it("closes when focus leaves the calendar and leaves focus where it went", async () => {
  const after = document.createElement("button");
  document.body.append(after);
  await act(async () => root.render(<InsightDatePicker value="2026-12-21" maxDate="2026-12-21" label="Dec 21, 2026" onSelect={vi.fn()} />));
  await act(async () => host.querySelector<HTMLButtonElement>(".ip-period-label")!.click());
  await settle();
  await act(async () => after.focus());
  await settle();
  expect(host.querySelector(".ip-calendar")).toBeNull();
  expect(document.activeElement).toBe(after);
  after.remove();
});
