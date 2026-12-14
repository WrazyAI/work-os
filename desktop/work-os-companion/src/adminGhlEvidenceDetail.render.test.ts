import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { NotificationProvider } from "./NotificationFlyouts";
import EvidenceDetailDrawer from "./admin/EvidenceDetailDrawer";
import { todayIso } from "./admin/data";
import type { EvidenceRow } from "./admin/types";

describe("desktop GHL opportunity detail", () => {
  it("shows deal context without presenting ownership as the acting employee", () => {
    const today = todayIso();
    const row: EvidenceRow = {
      id: "e-ghl-deal",
      person_id: null,
      task_id: null,
      evidence_date: today,
      source: "ghl",
      title: "Opportunity Saifo Towing — Green Light (open)",
      summary: "Opportunity Saifo Towing in Google Ads Checkup/Green Light; value $2,500; status open.",
      url: null,
      metrics: { relation: "assigned_only" },
      created_at: `${today}T12:00:00.000Z`,
      recorded_at: `${today}T12:00:00.000Z`,
      person: null,
      task: null,
      event: { correction_status: "original", evidence_class: "activity_observation", metadata: {}, screenshot: null },
      ghl: {
        eventId: "e-ghl-deal",
        relation: "assigned_only",
        actorLabel: "Assigned contact only — actor unknown",
        assigneeLabels: ["Ben Sato"],
        pipelineName: "Google Ads Checkup",
        stageName: "Green Light",
        value: 2500,
        forecastProbability: 60,
        forecastExpectedCloseDate: "2026-12-31",
      },
    };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const markup = renderToStaticMarkup(
      createElement(QueryClientProvider, { client },
        createElement(NotificationProvider, null,
          createElement(EvidenceDetailDrawer, { row, onClose: () => undefined }))),
    );
    expect(markup).toContain("Google Ads Checkup");
    expect(markup).toContain("Green Light");
    expect(markup).toContain("$2,500.00");
    expect(markup).toContain("60%");
    expect(markup).toContain("2026-12-31");
    expect(markup).toContain("Assigned to Ben Sato");
    expect(markup).toContain("do not establish which employee changed the record");
  });
});
