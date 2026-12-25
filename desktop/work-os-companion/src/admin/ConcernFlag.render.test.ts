import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import ConcernFlag from "./ConcernFlag";
import { adminKeys } from "./data";
import type { AdminConcernList } from "./types";

// The fixtures are from 2026, and a date leaves out only the current year.
vi.setSystemTime("2026-12-23T12:00:00Z");

function ledger(filtered: number): AdminConcernList {
  return {
    generatedAt: "2026-12-10T12:00:00.000Z",
    status: "pending",
    from: null,
    to: null,
    counts: { pending: filtered, pendingPeople: 1, resolved: 0, filtered },
    pendingByKind: { late_clock_in: 0, no_clock_in_2h: 0, no_clock_in: 0, inactivity: 0, no_recap: 0, eod_missing: 0 },
    concerns: [],
    truncated: false,
  };
}

function render(filters: Record<string, string>, filtered: number, props: { personName?: string; date?: string } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(adminKeys.concerns(filters), ledger(filtered));
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client },
      createElement(ConcernFlag, {
        personId: filters.personId,
        personName: props.personName ?? "Amara Okafor",
        date: props.date,
        onOpen: () => undefined,
      })),
  );
}

describe("ConcernFlag", () => {
  it("names the person's unresolved count and uses the watch tone below ten", () => {
    const markup = render({ status: "pending", personId: "p-1", limit: "1" }, 3);
    expect(markup).toContain("admin-concern-flag is-watch");
    expect(markup).toContain("3 concerns");
    expect(markup).toContain('aria-label="Open 3 unresolved concerns for Amara Okafor"');
  });

  it("uses the alert tone at ten or more", () => {
    const markup = render({ status: "pending", personId: "p-1", limit: "1" }, 10);
    expect(markup).toContain("admin-concern-flag is-alert");
    expect(markup).toContain("10 concerns");
  });

  it("scopes the read and the label to one report day", () => {
    const markup = render(
      { status: "pending", personId: "p-1", from: "2026-12-08", to: "2026-12-08", limit: "1" },
      2,
      { date: "2026-12-08T00:00:00.000Z" },
    );
    expect(markup).toContain('aria-label="Open 2 unresolved concerns for Amara Okafor on Dec 8"');
  });

  it("renders nothing when the record has no unresolved concerns", () => {
    expect(render({ status: "pending", personId: "p-1", limit: "1" }, 0)).toBe("");
  });
});
