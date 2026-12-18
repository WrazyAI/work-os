import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { NotificationProvider } from "../NotificationFlyouts";
import { seedAdminFixtures } from "./adminFixtures";
import TasksPage from "./TasksPage";

type TasksPageProps = { initialRecapView?: boolean; initialRecapId?: string | null; initialPersonId?: string };

function render(props: TasksPageProps = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  seedAdminFixtures(client, "dense");
  const Component: ComponentType<TasksPageProps> = TasksPage;
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client },
      createElement(NotificationProvider, null, createElement(Component, props))),
  );
}

describe("desktop Tasks & Recaps page", () => {
  it("opens the recap ledger with its deep-linked evidence detail", () => {
    const markup = render({ initialRecapView: true, initialRecapId: "11111111-1111-4111-8111-111111111111" });
    expect(markup).toContain('aria-label="Tasks and recaps view"');
    expect(markup).toContain("Recaps");
    expect(markup).toContain("Search recaps");
    expect(markup).toContain("Worked through the webhook retry test suite and left review comments.");
    expect(markup).toContain("Screenshots");
    expect(markup).toContain("GitHub");
    expect(markup).toContain("Employee correction");
    expect(markup).not.toContain("Organization tasks");
    expect(markup).not.toMatch(/>\s*(Recap folio|Recap detail|Details &amp; evidence|Work record|Source &amp; provenance)/);
  });

  it("keeps the organization task record as the default view", () => {
    const markup = render();
    expect(markup).toContain("Organization tasks");
    expect(markup).not.toContain("Search recaps");
  });

  it("opens the recap ledger filtered to the focused person", () => {
    const markup = render({ initialRecapView: true, initialPersonId: "p-1" });
    expect(markup).toContain('aria-label="Filter recaps by person"');
    expect(markup).toContain('<option value="p-1" selected="">Amara Okafor</option>');
    expect(markup).toContain("Clear");
  });
});
