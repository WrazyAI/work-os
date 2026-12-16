import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PayrollPage from "./PayrollPage";
import { seedPayrollPreview } from "./preview";

const SESSION = { organizationId: "org-preview", userId: "user-preview" };

function render() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  seedPayrollPreview(client, SESSION, false);
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client },
      createElement(PayrollPage, SESSION),),
  );
}

describe("native payroll audit history", () => {
  // The preview fixture derives its pay period from the real clock; pin it so
  // the December 2026 window assertions do not drift after the 15th.
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens on the single Audits page with every retained audit and no view toggle", () => {
    const markup = render();
    expect(markup).not.toContain('aria-label="Payroll view"');
    expect(markup).not.toContain(">Records<");
    expect(markup).toContain("Audits</span>");
    expect((markup.match(/>Open audit</g) ?? []).length).toBe(4);
    expect(markup).toContain('aria-label="Open Ada Okafor payroll audit for December 1, 2026 – December 11, 2026"');
    expect(markup).toContain('aria-label="Open Mei Tanaka payroll audit for December 1, 2026 – December 15, 2026"');
    expect(markup).toContain(">Audit period<");
    expect(markup).toContain(">Pay date<");
  });

  it("places employee, status and paired period filters in the card controls band", () => {
    const markup = render();
    expect(markup).toContain('class="admin-card-controls"');
    expect(markup).toContain('class="admin-controls payroll-audit-controls"');
    expect(markup).toContain("<span>Employee</span>");
    expect(markup).toContain("<span>Status</span>");
    expect(markup).toContain(">Period</span>");
    expect(markup).toContain('aria-label="Period from"');
    expect(markup).toContain('aria-label="Period through"');
    expect(markup).not.toContain("Clear filters");
  });

  it("offers the three-step delete on removable audits only", () => {
    const markup = render();
    expect((markup.match(/data-payroll-delete-trigger/g) ?? []).length).toBe(3);
    expect(markup).toContain('aria-label="Audit actions for Ada Okafor');
    expect(markup).not.toContain('aria-label="Audit actions for Luis Moreno');
  });

});
