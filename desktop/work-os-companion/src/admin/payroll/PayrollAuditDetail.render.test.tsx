import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import type { PayrollDayResult, PayrollFinding, PayrollReview } from "@wrazy/work-os-shared/payroll/contracts";
import { payrollFullDate } from "@wrazy/work-os-shared/payroll/dates";
import { desktopPayrollKey } from "./api";
import { PayrollAuditDetail } from "./PayrollAuditDetail";
import { findingResolutions } from "./PayrollFindingReview";
import { firstWorkedDay, reportDays } from "./PayrollHours";
import { PayrollReportTabs } from "./PayrollReportTabs";
import { PayrollWeekBriefCard } from "./PayrollWeekBriefCard";
import { seedPayrollPreview } from "./preview";
import { formatMinutes } from "../data";

const period = {
  payDate: "2026-11-16", from: "2026-11-01", through: "2026-11-15", timezone: "UTC",
  weeks: [{ week: 1 as const, from: "2026-11-01", through: "2026-11-07" }, { week: 2 as const, from: "2026-11-08", through: "2026-11-15" }] as [
    { week: 1; from: string; through: string }, { week: 2; from: string; through: string },
  ],
};

describe("native payroll week brief", () => {
  it("presents the week, dates, grounding and structured observations", () => {
    const markup = renderToStaticMarkup(createElement(PayrollWeekBriefCard, {
      organizationId: "org", reviewId: "review", period,
      brief: {
        week: 1, status: "ready", title: "Queue and review",
        summary: "Reviewed the support queue.", summaryCitations: [{ type: "interval", id: "recap-7", revision: 3 }],
        themes: [{ heading: "Support queue", detail: "Cleared the backlog.", citations: [{ type: "interval", id: "recap-7", revision: 3 }] }],
        openItems: [{ text: "Confirm staging.", citations: [] }], gaps: ["Friday coverage is incomplete."], sourceHash: "week-1",
      },
    }));
    expect(markup).toContain('class="pr-brief-week"');
    expect(markup).toContain("Week 1");
    expect(markup).toContain("November 1, 2026 – November 7, 2026");
    expect(markup).toContain("Grounded in 1 source");
    expect(markup).toContain('class="pr-brief-observation"');
    expect(markup).toContain("Confirm staging.");
    expect(markup).toContain("Friday coverage is incomplete.");
  });

  it("drops repeated week/date titles and inline citation plumbing", () => {
    const markup = renderToStaticMarkup(createElement(PayrollWeekBriefCard, {
      organizationId: "org", reviewId: "review", period,
      brief: {
        week: 1, status: "ready", title: "Week 1 progress brief — 2026-11-01 through 2026-11-07",
        summary: "Reviewed the queue [interval:recap-7@3; interval:recap-8@2] and documented the result.",
        summaryCitations: [], themes: [], openItems: [], gaps: ["Coverage is incomplete [interval:recap-9@1]."], sourceHash: "week-1",
      },
    }));
    expect(markup).toContain("<h3>Progress brief</h3>");
    expect(markup).not.toContain("[interval:");
    expect(markup).toContain("Reviewed the queue and documented the result.");
    expect(markup).toContain("Coverage is incomplete.");
  });
});

describe("native payroll draft state", () => {
  it("hides the previous revision while a new draft is building", () => {
    const session = { organizationId: "org-preview", userId: "user-preview" };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    seedPayrollPreview(client, session, false);
    const keys = desktopPayrollKey(session.organizationId, session.userId);
    const base = client.getQueryData<PayrollReview>([...keys, "review", "fixture-payroll-audit"])!;
    const record: PayrollReview = {
      ...base,
      blockers: ["Prior revision blocker"],
      run: {
        id: "fixture-run-rebuild",
        reviewId: base.id,
        scope: base.scope,
        targetRevision: base.token.analysisRevision + 1,
        asOf: "2026-12-04T12:00:00Z",
        rowVersion: "13",
        progress: {
          phase: "days", message: "Calculating daily hours.", days: 10, daysDone: 4,
          framesClassified: 0, framesReused: 0, findings: 0, remaining: 6,
          status: "running", nextAttemptAt: null,
        },
      },
    };
    client.setQueryData([...keys, "review", base.id], record);

    const markup = renderToStaticMarkup(createElement(QueryClientProvider, { client },
      createElement(PayrollAuditDetail, {
        organizationId: session.organizationId, userId: session.userId,
        reviewId: record.id, personId: record.scope.personId, name: "Ada Okafor",
        payDate: record.period.payDate, onBack: () => undefined,
      })));

    expect(markup).toContain("New draft in progress");
    expect(markup).toContain("Re-analyzing");
    expect(markup).toContain("Building payroll review");
    expect(markup).toContain("Cancel analysis");
    expect(markup).not.toContain("Estimated payable");
    expect(markup).not.toContain("Release readiness");
    expect(markup).not.toContain("employee reviewed");
    expect(markup).not.toContain("Prior revision blocker");
    expect(markup).not.toContain("Continuous verified zero activity");
    expect(markup).not.toContain('aria-label="Payroll use"');
  });
});

describe("native payroll report chrome", () => {
  it("leads with the payable cover, daily strip, and action rail", () => {
    const session = { organizationId: "org-preview", userId: "user-preview" };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    seedPayrollPreview(client, session, false);
    const keys = desktopPayrollKey(session.organizationId, session.userId);
    const record = client.getQueryData<PayrollReview>([...keys, "review", "fixture-payroll-audit"])!;

    const markup = renderToStaticMarkup(createElement(QueryClientProvider, { client },
      createElement(PayrollAuditDetail, {
        organizationId: session.organizationId, userId: session.userId,
        reviewId: record.id, personId: record.scope.personId, name: "Ada Okafor",
        payDate: record.period.payDate, onBack: () => undefined,
      })));

    expect(markup).toContain('class="pr-cover"');
    expect(markup).toContain('class="pr-total"');
    expect(markup).toContain('class="pr-chart"');
    expect(markup).toContain('role="tablist"');
    expect(markup).toContain('aria-selected="true"');
    expect(markup).toContain('aria-label="Payroll report actions"');
    expect(markup).toContain("Estimated payable");
    expect(markup).toContain("Daily hours");
    expect(markup).toContain("Approve payable hours");
    expect(markup).toContain("Settle pending recaps before approving.");
    // Each tab is a view, so only Hours is mounted on the first tab.
    expect(markup).not.toContain("Needs a decision");
    expect(markup).not.toContain("Excluded by rule");
    expect(markup).not.toContain("Daily breakdown");
  });

  it("renders the report tabs as a controlled tablist, not anchor links", () => {
    const markup = renderToStaticMarkup(createElement(PayrollReportTabs, {
      items: [
        { id: "payroll-hours", label: "Hours" },
        { id: "payroll-findings", label: "Findings", count: 21 },
      ],
      active: "payroll-findings",
      onChange: () => undefined,
    }));
    expect(markup).toContain('role="tablist"');
    expect(markup.match(/role="tab"/g)).toHaveLength(2);
    expect(markup.match(/aria-selected="true"/g)).toHaveLength(1);
    expect(markup).toContain('aria-controls="payroll-findings"');
    expect(markup).not.toContain('href="#');
    expect(markup).toContain("Findings");
  });

  it("turns each finding into explicit, bounded resolutions", () => {
    const session = { organizationId: "org-preview", userId: "user-preview" };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    seedPayrollPreview(client, session, false);
    const keys = desktopPayrollKey(session.organizationId, session.userId);
    const record = client.getQueryData<PayrollReview>([...keys, "review", "fixture-payroll-audit"])!;
    const findings = client.getQueryData<{ items: PayrollFinding[] }>([...keys, "findings", record.id, record.token.analysisRevision])!.items;

    const coverage = findingResolutions(findings.find((finding) => finding.kind === "unverified_gap")!);
    expect(coverage.map((option) => option.label)).toEqual(["Keep this time payable", "Exclude this time from pay"]);
    expect(coverage.map((option) => option.cta)).toEqual(["Approve time", "Exclude time"]);

    const structural = findingResolutions(findings.find((finding) => finding.kind === "no_schedule")!);
    expect(structural.map((option) => option.action)).toEqual(["corrected", "corrected", "corrected"]);
    expect(structural.map((option) => option.correction)).toContain("exclude_day");
  });

  it("keeps exact daily values available without a hover", () => {
    const session = { organizationId: "org-preview", userId: "user-preview" };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    seedPayrollPreview(client, session, false);
    const keys = desktopPayrollKey(session.organizationId, session.userId);
    const record = client.getQueryData<PayrollReview>([...keys, "review", "fixture-payroll-audit"])!;

    const markup = renderToStaticMarkup(createElement(QueryClientProvider, { client },
      createElement(PayrollAuditDetail, {
        organizationId: session.organizationId, userId: session.userId,
        reviewId: record.id, personId: record.scope.personId, name: "Ada Okafor",
        payDate: record.period.payDate, onBack: () => undefined,
      })));

    const days = client.getQueryData<{ items: PayrollDayResult[] }>([...keys, "days", record.id, record.token.analysisRevision])!;
    const first = days.items[0];
    expect(markup).toContain(`${payrollFullDate(first.date)}: ${formatMinutes(first.minutes.recommended)} payable of ${formatMinutes(first.minutes.recorded)} recorded.`);
    expect(markup).toContain('aria-label="Daily hours for');
  });

  it("draws every date in the window, with a gap where no day was recorded", () => {
    const day = (date: string, recorded: number) => ({ date, minutes: { recorded } }) as PayrollDayResult;
    const dates = reportDays({ from: "2026-12-30", through: "2027-01-03" }, [day("2027-01-02", 300), day("2026-12-31", 0)]);
    expect(dates.map(({ date }) => date)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(dates.map((entry) => entry.day?.minutes.recorded ?? null)).toEqual([null, 0, null, 300, null]);
    // The chart opens on time that was worked, never on an empty day.
    expect(firstWorkedDay(dates)).toBe("2027-01-02");
  });
});
