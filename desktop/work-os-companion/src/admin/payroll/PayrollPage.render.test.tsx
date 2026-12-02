import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { payrollDateRange } from "@wrazy/work-os-shared/payroll/dates";
import type { PayrollAuditPage } from "@wrazy/work-os-shared/payroll/contracts";
import PayrollPage from "./PayrollPage";
import { desktopPayrollKey } from "./api";
import { seedPayrollPreview } from "./preview";

const SESSION = { organizationId: "org-preview", userId: "user-preview" };

function render(initialTab?: "records" | "audits") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  seedPayrollPreview(client, SESSION, false);
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client },
      createElement(PayrollPage, { ...SESSION, initialTab }),),
  );
}

describe("native payroll record list", () => {
  it("opens on Records and gives every existing audit a visible, labelled action", () => {
    const markup = render();
    expect(markup).toContain('aria-pressed="true">Records');
    expect((markup.match(/>Open review</g) ?? []).length).toBe(3);
    expect(markup.match(/class="payroll-open-row"/g) ?? []).toHaveLength(3);
    expect(markup).toContain('aria-label="Open Ada Okafor payroll review"');
    expect(markup).toContain('aria-label="Open Luis Moreno payroll review"');
    expect(markup).toContain('aria-label="Open Mei Tanaka payroll review"');
  });

  it("lists every audit on the Audits tab, including two overlapping windows for one employee", () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    seedPayrollPreview(client, SESSION, false);
    const markup = renderToStaticMarkup(createElement(QueryClientProvider, { client },
      createElement(PayrollPage, { ...SESSION, initialTab: "audits" })));
    const audits = client.getQueryData<PayrollAuditPage>([...desktopPayrollKey(SESSION.organizationId, SESSION.userId), "audits", "", "", "", "", null])!;
    const ada = audits.items.filter((item) => item.displayName === "Ada Okafor");
    expect(ada).toHaveLength(2);
    expect(ada[0].window.from).toBe(ada[1].window.from);
    expect(ada[0].window.through).not.toBe(ada[1].window.through);
    expect(markup).toContain('aria-pressed="true">Audits');
    expect(markup).toContain(">Audit period<");
    expect(markup).toContain(">Pay date<");
    for (const item of ada) {
      expect(markup).toContain(`aria-label="Open Ada Okafor payroll audit for ${payrollDateRange(item.window.from, item.window.through)}"`);
    }
    expect((markup.match(/>Open audit</g) ?? []).length).toBe(audits.items.length);
  });
});
