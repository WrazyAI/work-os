import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PayrollPage from "./PayrollPage";
import { auditHours } from "./PayrollRegister";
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
    expect((markup.match(/data-audit-open=/g) ?? []).length).toBe(4);
    expect(markup).toContain("4 audits");
    expect(markup).toContain('aria-label="Open Ada Okafor payroll audit for December 1, 2026 – December 11, 2026"');
    expect(markup).toContain('aria-label="Open Mei Tanaka payroll audit for December 1, 2026 – December 15, 2026"');
    expect(markup).toContain(">Audit period<");
    expect(markup).toContain(">Pay date<");
  });

  it("keeps search, period and every status with its count above the rows", () => {
    const markup = render();
    expect(markup).toContain('aria-label="Search employees"');
    expect(markup).toContain('aria-label="Audit period: any dates"');
    expect(markup).toContain('aria-pressed="true">All <span>4</span>');
    expect(markup).toContain("Needs review <span>2</span>");
    expect(markup).toContain("Approved <span>1</span>");
    expect(markup).toContain("Failed <span>1</span>");
    expect(markup).not.toContain("Clear filters");
  });

  it("totals approved hours only, and says what the total covers", () => {
    const markup = render();
    const ticket = markup.slice(markup.indexOf('class="pr-ticket"'), markup.indexOf('class="pr-states"'));
    // Three of the four audits carry an estimate. None of it is approved time:
    // 3,596 recorded - 5 outside - 270 break - 17 inactivity = 3,304 minutes.
    expect(ticket).toContain("<strong>55h 4m</strong>");
    expect(ticket).toContain("1 of 4 audits approved");
    expect(ticket).toContain("All pay periods");
    expect(ticket).toContain("Review audits");
  });

  it("never prints an estimate as an approval, or a figure for a failed first run", () => {
    const base = { reviewId: "r", personId: "p", displayName: "Ada", active: true, payDate: "2026-12-16",
      window: { from: "2026-12-01", through: "2026-12-15" }, canDelete: true, analysisRevision: 2,
      totals: { recorded: 500, eligibleTracked: 500, outside: 0, break: 0, inactivity: 0, held: 0, manualExcluded: 0, recommended: 480, approved: 0 } };
    expect(auditHours({ ...base, status: "needs_review", analysisStatus: "done" })).toEqual({ value: "8h", note: "Estimate · revision 2" });
    expect(auditHours({ ...base, status: "approved", analysisStatus: "done", totals: { ...base.totals, approved: 450 } })).toEqual({ value: "7h 30m", note: "Approved · revision 2" });
    expect(auditHours({ ...base, status: "needs_review", analysisStatus: "running" }).value).toBe("—");
    expect(auditHours({ ...base, status: "failed", analysisStatus: "failed", analysisRevision: 0 })).toEqual({ value: "—", note: "Analysis failed" });
    expect(auditHours({ ...base, status: "needs_review", analysisStatus: "failed" }).note).toContain("last run failed");
  });

  it("offers the three-step delete on removable audits only", () => {
    const markup = render();
    expect((markup.match(/data-payroll-delete-trigger/g) ?? []).length).toBe(3);
    expect(markup).toContain('aria-label="Audit actions for Ada Okafor');
    expect(markup).not.toContain('aria-label="Audit actions for Luis Moreno');
  });

});
