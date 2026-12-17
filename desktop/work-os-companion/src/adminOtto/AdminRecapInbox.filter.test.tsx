// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { AdminRecapInbox } from "./AdminRecapInbox";
import { fixtureInboxPage } from "./fixtures";

const scope = { userId: "actor", organizationId: "org", mode: "admin" as const };

afterEach(() => {
  vi.unstubAllGlobals();
  document.querySelectorAll(".admin-recap-filter-menu").forEach((menu) => menu.remove());
});

it("asks the host to open a recap in Tasks & Recaps from the card footer", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const page = fixtureInboxPage({ count: 1, total: 1, nextCursor: null });
  const opened: string[] = [];
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(
      <AdminRecapInbox
        scope={scope}
        onOpenRecap={() => undefined}
        onListen={() => undefined}
        onViewInApp={(recap) => opened.push(recap.intervalId)}
        initialPage={page}
        previewOnly
      />,
    ));
    const button = host.querySelector<HTMLButtonElement>('[data-admin-recap-action="view-in-app"]')!;
    expect(button.textContent).toContain("View in App");
    await act(async () => button.click());
    expect(opened).toEqual([page.items[0]!.recap.intervalId]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("filters the reviewed inbox by employee and clears on a second press", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const page = fixtureInboxPage({ count: 2, total: 2, nextCursor: null });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(
      <AdminRecapInbox
        scope={scope}
        onOpenRecap={() => undefined}
        onListen={() => undefined}
        onViewInApp={() => undefined}
        initialPage={page}
        previewOnly
      />,
    ));

    const filter = host.querySelector<HTMLButtonElement>('button[aria-label="Filter recaps by employee"]')!;
    expect(filter.getAttribute("aria-pressed")).toBe("false");
    expect(host.textContent).toContain("Synthetic Ada");
    expect(host.textContent).toContain("Synthetic Teammate 2");

    await act(async () => filter.click());
    const menu = document.querySelector<HTMLElement>(".admin-recap-filter-menu")!;
    expect(menu).not.toBeNull();
    expect(filter.getAttribute("aria-expanded")).toBe("true");
    expect(menu.textContent).toContain("Synthetic Ada");
    expect(menu.textContent).toContain("Synthetic Teammate 2");
    expect(document.activeElement).toBe(menu.querySelector('[role="menuitemradio"]'));

    const teammate = [...menu.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')]
      .find((item) => item.textContent?.includes("Synthetic Teammate 2"))!;
    await act(async () => teammate.click());

    expect(document.querySelector(".admin-recap-filter-menu")).toBeNull();
    expect(filter.getAttribute("aria-pressed")).toBe("true");
    expect(filter.classList.contains("is-active")).toBe(true);
    expect(host.textContent).not.toContain("Synthetic Ada");
    expect(host.textContent).toContain("Synthetic Teammate 2");
    expect(host.textContent).toContain("1 recap from Synthetic Teammate 2 in this view");
    expect(host.textContent).toContain("Showing 1 from Synthetic Teammate 2 among 2 loaded recaps");

    await act(async () => filter.click());
    expect(filter.getAttribute("aria-pressed")).toBe("false");
    expect(filter.classList.contains("is-active")).toBe(false);
    expect(host.textContent).toContain("Synthetic Ada");
    expect(host.textContent).toContain("Synthetic Teammate 2");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("closes the employee menu with Escape and returns focus to its button", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(
      <AdminRecapInbox
        scope={scope}
        onOpenRecap={() => undefined}
        onListen={() => undefined}
        onViewInApp={() => undefined}
        initialPage={fixtureInboxPage({ count: 2, total: 2, nextCursor: null })}
        previewOnly
      />,
    ));
    const filter = host.querySelector<HTMLButtonElement>('button[aria-label="Filter recaps by employee"]')!;
    await act(async () => filter.click());
    expect(document.querySelector(".admin-recap-filter-menu")).not.toBeNull();
    await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(document.querySelector(".admin-recap-filter-menu")).toBeNull();
    expect(document.activeElement).toBe(filter);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("keeps the focused employee when a refresh adds another employee", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  let refresh: (() => Promise<void>) | null = null;
  let reads = 0;
  const transport = async () => {
    reads += 1;
    return reads === 1
      ? fixtureInboxPage({ count: 2, total: 2, nextCursor: null })
      : fixtureInboxPage({ count: 3, total: 3, nextCursor: null });
  };
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(
      <AdminRecapInbox
        scope={scope}
        onOpenRecap={() => undefined}
        onListen={() => undefined}
        onViewInApp={() => undefined}
        initialPage={fixtureInboxPage({ count: 2, total: 2, nextCursor: null })}
        transport={transport}
        controllerRef={(controller) => { refresh = controller ? controller.refresh : null; }}
      />,
    ));
    const filter = host.querySelector<HTMLButtonElement>('button[aria-label="Filter recaps by employee"]')!;
    await act(async () => filter.click());
    const menu = document.querySelector<HTMLElement>(".admin-recap-filter-menu")!;
    const items = [...menu.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')];
    expect(items).toHaveLength(2);
    await act(async () => items[1]!.focus());
    expect(document.activeElement).toBe(items[1]);

    await act(async () => { await refresh?.(); });
    expect(document.querySelector(".admin-recap-filter-menu")).not.toBeNull();
    expect(document.activeElement).toBe(items[1]);
    expect(menu.querySelectorAll('[role="menuitemradio"]')).toHaveLength(3);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("treats Tab and Shift+Tab as menu exits", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(
      <AdminRecapInbox
        scope={scope}
        onOpenRecap={() => undefined}
        onListen={() => undefined}
        onViewInApp={() => undefined}
        initialPage={fixtureInboxPage({ count: 2, total: 2, nextCursor: null })}
        previewOnly
      />,
    ));
    const filter = host.querySelector<HTMLButtonElement>('button[aria-label="Filter recaps by employee"]')!;

    await act(async () => filter.click());
    const forwardMenu = document.querySelector<HTMLElement>(".admin-recap-filter-menu")!;
    await act(async () => forwardMenu.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })));
    expect(document.querySelector(".admin-recap-filter-menu")).toBeNull();
    expect(document.activeElement).not.toBe(filter);
    expect(document.activeElement?.closest(".admin-recap-filter-menu")).toBeNull();

    await act(async () => filter.click());
    const backwardMenu = document.querySelector<HTMLElement>(".admin-recap-filter-menu")!;
    await act(async () => backwardMenu.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true })));
    expect(document.querySelector(".admin-recap-filter-menu")).toBeNull();
    expect(document.activeElement).toBe(filter);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
