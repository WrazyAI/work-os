import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { seedAdminFixtures } from "./adminFixtures";
import { TaskPreview } from "./TaskPreview";
import { TaskRecordViewProvider, type TaskRecordView } from "./TaskRecordView";

function render(view: TaskRecordView, initialRecapId: string | null = null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  seedAdminFixtures(client, "dense");
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client, children:
      createElement(TaskRecordViewProvider, { view, onChange: () => undefined, children:
        createElement(TaskPreview, {
          state: "dense",
          initialId: null,
          initialView: null,
          initialRecapId,
          retry: () => undefined,
          openEvidence: () => undefined,
        }) }) }),
  );
}

describe("overhauled tasks preview with Tasks & Recaps", () => {
  it("keeps the overhauled task queue when Tasks is selected", () => {
    const markup = render("tasks");
    expect(markup).toContain("overdue</strong> with a recorded due date");
    expect(markup).toContain('aria-label="Task views"');
    expect(markup).toContain("Retry handling for failed billing webhooks");
    expect(markup).not.toContain("Search recaps");
  });

  it("shows the shared read-only recap ledger with its deep-linked detail when Recaps is selected", () => {
    const markup = render("recaps", "11111111-1111-4111-8111-111111111111");
    expect(markup).toContain("tq-recaps");
    expect(markup).toContain("Search recaps");
    expect(markup).toContain("Worked through the webhook retry test suite and left review comments.");
    expect(markup).toContain("Screenshots");
    expect(markup).toContain("How this recap was made");
    expect(markup).not.toContain('aria-label="Task views"');
  });
});
