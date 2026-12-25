import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { NotificationProvider } from "../NotificationFlyouts";
import PeopleConcerns, { concernShift, groupConcernDays } from "./PeopleConcerns";
import { adminPreviewConcerns } from "./adminFixtures";
import { adminKeys, isoDaysAgo, todayIso } from "./data";
import type { AdminConcernRow } from "./types";

const filtersFor = (status: "pending" | "resolved", personId?: string): Record<string, string> => ({
  status,
  ...(personId ? { personId } : {}),
  ...(status === "resolved" ? { from: isoDaysAgo(29), to: todayIso() } : {}),
  limit: "500",
});

function render(status: "pending" | "resolved" = "pending", state: "dense" | "empty" = "dense", personId?: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const data = adminPreviewConcerns(state, status);
  if (personId) {
    const concerns = data.concerns.filter((row) => row.personId === personId);
    data.concerns = concerns;
    data.counts = { ...data.counts, filtered: concerns.length };
  }
  client.setQueryData(adminKeys.concerns(filtersFor(status, personId)), data);
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client },
      createElement(NotificationProvider, null,
        createElement(PeopleConcerns, {
          initialStatus: status,
          initialPersonId: personId,
          onBack: () => undefined,
          onOpenPerson: () => undefined,
        }))),
  );
}

function concern(id: string, concernDate: string): AdminConcernRow {
  return {
    id,
    personId: "person-1",
    personName: "Aden Badon",
    personEmail: "aden@example.com",
    kind: "inactivity",
    kindLabel: "Inactivity",
    severity: "warn",
    tone: "watch",
    status: "pending",
    concernDate,
    timezone: "UTC",
    occurredAt: `${concernDate}T09:30:00.000Z`,
    detectedAt: `${concernDate}T09:30:00.000Z`,
    conditionClearedAt: null,
    label: "22 minutes without activity",
    title: "Aden has been inactive for 22 minutes",
    detail: "Last Worktivity sample at 9:08 AM.",
    evidence: {},
    resolvedAt: null,
    resolvedByName: null,
    resolution: null,
    resolutionNote: null,
    supersededById: null,
  };
}

describe("PeopleConcerns", () => {
  it("renders the pending queue by day with one open concern to resolve", () => {
    const markup = render("pending");
    expect(markup).toContain("Concerns");
    expect(markup).toContain("Pending");
    expect(markup).toContain("Resolved");
    expect(markup).toContain("3 unresolved");
    expect(markup).toContain("2 teammates");
    expect(markup).toContain("No clock-in after 2 hours");
    expect(markup).toContain("Ben Sato");
    expect(markup).toContain("EOD not submitted");
    expect(markup).toContain("Resolve Amara Okafor: 22 minutes without activity");
    expect(markup).toContain('aria-label="Choose a concern"');
    expect(markup.match(/data-concern-id=/g)).toHaveLength(3);
    expect(markup.match(/data-kind="confirm"/g)).toHaveLength(1);
  });

  it("renders the resolved history with the resolver and the original concern", () => {
    const markup = render("resolved");
    expect(markup).toContain("Clocked in 42 minutes late");
    expect(markup).toContain("Resolved by Hugo Berg");
    expect(markup).toContain("Open Ben Sato&#x27;s record");
    expect(markup).toContain("No recaps reviewed");
    expect(markup).not.toContain('data-kind="confirm"');
  });

  it("filters the ledger to one person and names the reversible filter", () => {
    const markup = render("pending", "dense", "p-1");
    expect(markup).toContain("2 unresolved concerns for Amara Okafor");
    expect(markup).toContain("Showing concerns for");
    expect(markup).toContain("Amara Okafor");
    expect(markup).toContain("Show everyone");
    expect(markup).toContain("22 minutes without activity");
    expect(markup).toContain("EOD not submitted");
    expect(markup).not.toContain("Ben Sato");
    expect(markup).not.toContain("Ben is 2 hours late");
  });

  it("renders the preview ledger read-only when writes are disabled", () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(adminKeys.concerns(filtersFor("pending")), adminPreviewConcerns("dense", "pending"));
    const markup = renderToStaticMarkup(
      createElement(QueryClientProvider, { client },
        createElement(NotificationProvider, null,
          createElement(PeopleConcerns, {
            writesDisabled: true,
            onBack: () => undefined,
            onOpenPerson: () => undefined,
          }))),
    );
    expect(markup).toContain("Preview only: resolving concerns is disabled.");
    expect(markup).toMatch(/disabled=""[^>]*data-kind="confirm"/);
    expect(markup).toContain("Resolving concerns is disabled in this preview");
  });

  it("states the honest empty pending and resolved records", () => {
    const pending = render("pending", "empty");
    expect(pending).toContain("No unresolved concerns");
    expect(pending).toContain("Back to People");
    const resolved = render("resolved", "empty");
    expect(resolved).toContain("Nothing resolved in this range");
  });

  it("groups the newest concern date first and preserves the API order inside a day", () => {
    const days = groupConcernDays([
      concern("newer-a", "2026-12-09"),
      concern("newer-b", "2026-12-09"),
      concern("older", "2026-12-08"),
    ]);
    expect(days.map((day) => day.date)).toEqual(["2026-12-09", "2026-12-08"]);
    expect(days[0]?.rows.map((row) => row.id)).toEqual(["newer-a", "newer-b"]);
    expect(days[1]?.rows.map((row) => row.id)).toEqual(["older"]);
  });

  it("draws a missing stretch only from recorded times", () => {
    const at = (clock: string) => `2026-12-09T${clock}:00.000Z`;
    const minutes = (from: number, to: number) => (to - from) / 60_000;
    const schedule = { startsAt: at("15:00"), endsAt: at("21:00"), timezone: "UTC", scheduleId: null };
    const shift = (kind: AdminConcernRow["kind"], evidence: Record<string, unknown>) => concernShift({ kind, evidence });

    // The attendance sync records an inactivity gap without a schedule.
    const quiet = shift("inactivity", { schedule: null, session: { id: "s", clockedInAt: at("15:00") }, attendance: { observedAt: at("19:25") }, quietMinutes: 70 })!;
    expect(quiet.scheduled).toBeNull();
    expect(minutes(quiet.gap.from, quiet.gap.to)).toBe(70);
    expect(quiet.worked!.to).toBe(quiet.gap.from);

    const late = shift("no_clock_in_2h", { schedule, session: { id: "s", clockedInAt: at("19:39") }, lateMinutes: 279 })!;
    expect([late.gap.label, minutes(late.gap.from, late.gap.to), late.worked]).toEqual(["Late", 279, null]);
    const absent = shift("no_clock_in_2h", { schedule, session: null, lateMinutes: 120 })!;
    expect([absent.gap.label, minutes(absent.gap.from, absent.gap.to)]).toEqual(["No clock-in", 120]);
    const missed = shift("no_clock_in", { schedule, session: null })!;
    expect(minutes(missed.gap.from, missed.gap.to)).toBe(360);

    expect(shift("eod_missing", { schedule, session: { id: "s", clockedInAt: at("15:00") } })).toBeNull();
    expect(shift("inactivity", { attendance: { observedAt: at("19:25") } })).toBeNull();
    expect(shift("inactivity", { quietMinutes: 70 })).toBeNull();
    expect(shift("late_clock_in", {})).toBeNull();
  });
});
