import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { NotificationProvider } from "../NotificationFlyouts";
import PeopleConcerns, { groupConcernDays } from "./PeopleConcerns";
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
  it("renders the pending ledger with day bands, people, and a resolve action", () => {
    const markup = render("pending");
    expect(markup).toContain("Concerns");
    expect(markup).toContain("Pending");
    expect(markup).toContain("Resolved");
    expect(markup).toContain("3 unresolved");
    expect(markup).toContain("2 teammates");
    expect(markup).toContain("No clock-in after 2 hours");
    expect(markup).toContain("Ben Sato");
    expect(markup).toContain("EOD not submitted");
    expect(markup).toContain("concern-resolve");
    expect(markup).toContain("concern-day-head");
    expect(markup).toContain("concern-ledger");
  });

  it("renders the resolved history with the resolver and the original concern", () => {
    const markup = render("resolved");
    expect(markup).toContain("Clocked in 42 minutes late");
    expect(markup).toContain("Resolved by Hugo Berg");
    expect(markup).toContain("No recaps reviewed");
    expect(markup).not.toContain("concern-resolve");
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
    expect(markup).toMatch(/class="concern-resolve"[^>]*disabled/);
    expect(markup).toContain("Resolving concerns is disabled in this preview");
  });

  it("states the honest empty pending and resolved records", () => {
    const pending = render("pending", "empty");
    expect(pending).toContain("No unresolved concerns");
    expect(pending).toContain("Back to roster");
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
});
