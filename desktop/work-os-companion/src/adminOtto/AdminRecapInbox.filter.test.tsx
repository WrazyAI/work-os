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
