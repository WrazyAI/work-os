import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { NotificationProvider } from "./NotificationFlyouts";
import { seedAdminFixtures } from "./admin/adminFixtures";
import { adminKeys, todayIso } from "./admin/data";
import PeoplePage from "./admin/PeoplePage";

function renderRecord(detail: Record<string, unknown>, concernCount?: number) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  seedAdminFixtures(client, "dense");
  client.setQueryData(adminKeys.person("p-1"), detail);
  if (concernCount != null) {
    client.setQueryData(adminKeys.concerns({ status: "pending", personId: "p-1", limit: "1" }), {
      generatedAt: "2026-12-10T12:00:00.000Z",
      status: "pending",
      from: null,
      to: null,
      counts: { pending: concernCount, pendingPeople: 1, resolved: 0, filtered: concernCount },
      pendingByKind: { late_clock_in: 0, no_clock_in_2h: 0, no_clock_in: 0, inactivity: 0, no_recap: 0, eod_missing: 0 },
      concerns: [],
      truncated: false,
    });
  }
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client },
      createElement(NotificationProvider, null,
        createElement(PeoplePage, {
          initialPersonId: "p-1",
          onOpenSection: () => undefined,
          onOpenRecaps: () => undefined,
        }))),
  );
}

function personDetail(overrides: Record<string, unknown> = {}) {
  const today = todayIso();
  return {
    person: {
      id: "p-1",
      display_name: "Amara Okafor",
      email: "amara@example.com",
      role_profile_id: "role-design",
      role_profile: { id: "role-design", name: "Design" },
      nifty_member_id: "nifty-p-1",
      worktivity_employee_id: "wt-p-1",
      active: true,
      excluded_from_concerns: false,
      concerns_excluded_at: null,
      concerns_excluded_by_name: null,
    },
    teams: [],
    schedules: [{ shift_start: "09:00", shift_end: "17:30", timezone: "Europe/Berlin", effective_from: "2026-08-14T00:00:00.000Z" }],
    exceptions: [],
    sessions: [
      { shift_date: today, state: "active", observed_seconds: 7200, clocked_in_at: `${today}T07:00:00Z` },
      { shift_date: today, state: "active", observed_seconds: 1800, clocked_in_at: `${today}T12:00:00Z` },
      { shift_date: "2026-11-03", state: "closed", observed_seconds: 5400, clocked_in_at: "2026-11-03T07:00:00Z" },
    ],
    recapDays: [
      { date: today, total: 3, reviewed: 1 },
      { date: "2026-11-03", total: 1, reviewed: 1 },
    ],
    reports: [
      { id: "report-today", report_date: today, status: "pending_review", submitted_at: `${today}T17:00:00Z`, title: "Shipped the settings review" },
    ],
    updates: [],
    intervals: [
      {
        id: "recap-1",
        local_date: today,
        window_start: `${today}T07:00:00Z`,
        window_end: `${today}T08:00:00Z`,
        generation_status: "ready",
        review_status: "confirmed",
        headline: "Reviewed the settings IA and the mapping states.",
        timezone: "Europe/Berlin",
      },
      {
        id: "recap-2",
        local_date: today,
        window_start: `${today}T08:00:00Z`,
        window_end: `${today}T09:00:00Z`,
        generation_status: "ready",
        review_status: "inferred",
        headline: "Worked through the provider mapping review.",
        timezone: "Europe/Berlin",
      },
    ],
    evidenceSummary: { total: 146, activity: 120, output: 26, ghl: 4, disputed: 0 },
    ...overrides,
  };
}

describe("admin person record", () => {
  it("renders the day's measures as real destinations and the workday record", () => {
    const markup = renderRecord(personDetail());

    expect(markup).toContain('aria-label="Open recaps in Admin Otto: 3"');
    expect(markup).toContain('aria-label="Open completed tasks for this person: 2"');
    expect(markup).toContain('aria-label="Open evidence for this person: 0"');
    expect(markup).toContain("Open today&#x27;s EOD report: Pending review");
    expect(markup).toContain("Recaps</h3>");
    expect(markup).not.toContain("Updates</h3>");
    expect(markup).toContain("View all recaps");
    expect(markup).toContain("View all reports");
    expect(markup).toContain("GoHighLevel");
    expect(markup).toContain("Open GoHighLevel evidence");
    expect(markup).toContain("Reviewed the settings IA and the mapping states.");
    expect(markup).toContain("Worked through the provider mapping review.");
    expect(markup).toContain('aria-label="Open EOD report for');
    // The report row carries the day, its title, and its review state on one
    // stable line, with a count line above the list.
    expect(markup).toContain("admin-report-date");
    expect(markup).toContain("admin-report-title");
    expect(markup).toContain("Shipped the settings review");
    expect(markup).toContain("1 recent report · 1 awaiting review");

    // The workday is grouped: three sessions across two days become two rows,
    // with the day's observed time and exact recap count.
    expect(markup).toContain("2h 30m");
    expect(markup).toContain("1h 30m");
    expect(markup).toContain("3 recaps · 1 reviewed");
    expect(markup).toContain("1 recap · 1 reviewed");
  });

  it("shows when the person is excluded from concern detection", () => {
    const base = personDetail();
    const markup = renderRecord({
      ...base,
      person: {
        ...(base.person as Record<string, unknown>),
        excluded_from_concerns: true,
        concerns_excluded_at: "2026-12-10T12:00:00.000Z",
        concerns_excluded_by_name: "Amara Okafor",
      },
    });
    expect(markup).toContain("Detect attendance, recap, and EOD concerns");
    expect(markup).toContain('title="Excluded from concern detection"');
    expect(markup).toContain("Excluded by Amara Okafor");
    expect(markup).toContain("admin-check");
  });

  it("puts the person's unresolved concern count beside the drawer close control", () => {
    const markup = renderRecord(personDetail(), 4);
    expect(markup).toContain("admin-drawer-head-actions");
    expect(markup).toContain("admin-concern-flag is-watch");
    expect(markup).toContain("4 concerns");
    expect(markup).toContain('aria-label="Open 4 unresolved concerns for Amara Okafor"');
  });

  it("reads observed time and recap counts from the older payload shape", () => {
    const today = todayIso();
    const markup = renderRecord(personDetail({
      sessions: [
        { shift_date: today, state: "clocked_out", clocked_in_at: `${today}T07:00:00Z`, clocked_out_at: `${today}T09:00:00Z`, paused_seconds: 0 },
      ],
      recapDays: [],
      reports: [],
      intervals: [
        { id: "older-shape", local_date: today, generation_status: "ready", review_status: "confirmed", headline: "A confirmed interval from the older payload." },
      ],
    }));

    expect(markup).toContain("2h");
    expect(markup).toContain('title="1 recap · 1 reviewed"');
    expect(markup).toContain("A confirmed interval from the older payload.");
  });

  it("renders the seven-day delivery record and the morning-plan origin", () => {
    const markup = renderRecord(personDetail());

    expect(markup).toContain("Engagement (7 days)");
    expect(markup).toContain("Done counts reviewed recaps, submitted EOD reports, and confirmed morning plans.");
    // The prompt table keeps the three families on one axis; the facts below
    // state the channel, presence, and plan record without becoming a KPI wall.
    expect(markup).toContain("Morning plan");
    expect(markup).toContain("5 confirmed");
    expect(markup).toContain("4 opens · 6 read");
    expect(markup).toContain("Open now · 1h 30m visible");
    expect(markup).toContain("Bell last opened");
    expect(markup).toContain("Otto last seen");
    expect(markup).toContain("2 self-authored · 2 AI-drafted · 1 accepted suggestion");
  });

  it("keeps EOD blank when no report exists and names an empty recap day", () => {
    const markup = renderRecord(personDetail({
      intervals: [],
      recapDays: [],
      reports: [],
    }));

    expect(markup).not.toContain("Open today&#x27;s EOD report");
    expect(markup).not.toContain("Outstanding");
    expect(markup).toContain("No recaps recorded today.");
  });
});
