import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AdminRecapRow } from "@wrazy/work-os-shared/admin-recap-ledger";
import { RecapLedgerView } from "./RecapLedger";

const recap: AdminRecapRow = {
  id: "00000000-0000-4000-8000-000000000001",
  personId: "person-1",
  personName: "Synthetic Ada",
  label: "1:30–2:30 PM",
  windowStart: "2026-12-17T13:30:00.000Z",
  windowEnd: "2026-12-17T14:30:00.000Z",
  localDate: "2026-12-17",
  timezone: "UTC",
  generationStatus: "ready",
  reviewStatus: "confirmed",
  reviewSource: "employee",
  payrollDate: null,
  headline: "Reviewed the reconciliation queue",
  detail: "Frames show the reconciliation sheet.",
  activities: ["1:34 PM Highlighted three unmatched rows"],
  workflow: ["Review queue", "Check runbook"],
  uncertainties: ["Whether the export was submitted"],
  employeeFeedback: null,
  recordedActivity: [
    { description: "Opened pull request #482", relation: "performed", url: "https://github.com/WrazyAI/work-os/pull/482", source: "github" },
    { description: "Logged a call", relation: "performed", url: null, source: "ghl" },
  ],
  evidence: [
    { summaryId: "s-1", capturedAt: "2026-12-17T13:34:00.000Z", visibleApp: "Chrome", frameSummary: "Reconciliation sheet with three highlighted rows.", usedInModel: true, retained: true },
  ],
  evidenceCount: 1,
  evidenceExpired: false,
  coverage: { framesRecorded: 7, framesAnalyzed: 4 },
  generatedAt: "2026-12-17T14:31:00.000Z",
  reviewedAt: "2026-12-17T14:41:00.000Z",
  failureReason: null,
};

const props = {
  rows: [recap],
  selected: recap as AdminRecapRow | null,
  selectedId: recap.id as string | null,
  today: "2026-12-17",
  filters: { search: "", personId: "", status: "all" as const, range: "30" as const },
  people: [{ id: "person-1", name: "Synthetic Ada" }],
  onFilters() {},
  onSelect() {},
  onClose() {},
  onPrev() {},
  onNext() {},
  onCopy() {},
};

describe("desktop recap ledger", () => {
  it("renders a quiet ledger and evidence detail without extra section chrome", () => {
    const markup = renderToStaticMarkup(createElement(RecapLedgerView, props));
    expect(markup).toContain("Reviewed the reconciliation queue");
    expect(markup).toContain("Confirmed");
    expect(markup).toContain("Screenshots");
    expect(markup).toContain("Reconciliation sheet with three highlighted rows.");
    expect(markup).toContain("GitHub");
    expect(markup).toContain("GoHighLevel");
    expect(markup).toContain("How this recap was made");
    expect(markup).toContain("4 of 7 frames analyzed");
    expect(markup).not.toMatch(/>\s*(Recap folio|Recap detail|Details &amp; evidence|Work record|Source &amp; provenance)/);
  });

  it("shows the pictures of the viewer's own recap, and says why a teammate's are not there", () => {
    const evidence = [recap.evidence![0], { summaryId: "s-2", capturedAt: "2026-12-17T13:50:00.000Z", visibleApp: "Slack", frameSummary: "A thread.", usedInModel: true, retained: false }];
    const selected = { ...recap, evidence };
    const own = renderToStaticMarkup(createElement(RecapLedgerView, { ...props, selected, viewerPersonId: "person-1" }));
    expect(own.match(/class="shot-tile"/g)).toHaveLength(2);
    // The one whose image is gone keeps its place without asking for a picture.
    expect(own.match(/is-gone/g)).toHaveLength(1);
    expect(own).not.toContain("admin-recap-frame-summary");
    // A teammate's picture opens only in Evidence, from a disputed or flagged record.
    for (const viewerPersonId of ["person-2", "", undefined]) {
      const other = renderToStaticMarkup(createElement(RecapLedgerView, { ...props, selected, viewerPersonId }));
      expect(other).not.toContain("shot-tile");
      expect(other).toContain("Reconciliation sheet with three highlighted rows.");
      expect(other).toContain("Pictures from someone else’s recap aren’t shown here.");
    }
    const unmapped = renderToStaticMarkup(createElement(RecapLedgerView, { ...props, selected: { ...selected, personId: "" }, viewerPersonId: "" }));
    expect(unmapped).not.toContain("shot-tile");
  });

  it("keeps the detail panel empty until a recap is picked", () => {
    const markup = renderToStaticMarkup(createElement(RecapLedgerView, { ...props, selected: null, selectedId: null }));
    expect(markup).toContain("Select a recap");
    expect(markup).not.toContain("How this recap was made");
  });
});
