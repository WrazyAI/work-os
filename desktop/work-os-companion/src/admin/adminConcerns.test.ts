import { describe, expect, it } from "vitest";
import { concernTone } from "@wrazy/work-os-shared/admin-concerns";
import { adminPreviewConcernSummary, adminPreviewConcerns } from "./adminFixtures";
import { normalizeAdminConcernList, normalizeAdminConcernSummary } from "./data";

describe("administration concern normalizers", () => {
  it("keeps an absent or partial summary honest", () => {
    const absent = normalizeAdminConcernSummary(null);
    expect(absent.counts).toEqual({ pending: 0, pendingPeople: 0, resolvedLast30: 0 });
    expect(absent.pendingByKind.eod_missing).toBe(0);
    expect(absent.latest).toBeNull();
    expect(absent.notification).toBeNull();
    expect(absent.unread).toBe(0);

    const partial = normalizeAdminConcernSummary({
      counts: { pending: "3", pending_people: 2, resolved_last30: "4" },
      pending_by_kind: { eod_missing: "2" },
      latest_pending_at: "2026-12-09T11:00:00.000Z",
      acknowledged_at: "2026-12-09T10:00:00.000Z",
      unread: "3",
    });
    expect(partial.counts.pending).toBe(3);
    expect(partial.counts.pendingPeople).toBe(2);
    expect(partial.pendingByKind.eod_missing).toBe(2);
    expect(partial.latestPendingAt).toBe("2026-12-09T11:00:00.000Z");
    expect(partial.acknowledgedAt).toBe("2026-12-09T10:00:00.000Z");
    expect(partial.unread).toBe(3);
  });

  it("keeps the ledger rows and their severity tone", () => {
    const list = normalizeAdminConcernList(adminPreviewConcerns("dense", "pending"));
    expect(list.concerns).toHaveLength(3);
    expect(list.concerns.find((row) => row.kind === "no_clock_in_2h")?.tone).toBe("alert");
    expect(list.concerns.find((row) => row.kind === "inactivity")?.tone).toBe("watch");
    expect(list.counts.pending).toBe(3);
    expect(concernTone(list.counts.pending)).toBe("watch");
  });

  it("keeps the summary fixture aligned with the ledger fixture", () => {
    const summary = normalizeAdminConcernSummary(adminPreviewConcernSummary("dense"));
    expect(summary.counts.pending).toBe(3);
    expect(summary.pendingByKind.eod_missing).toBe(1);
    expect(summary.notification?.title).toBe("3 unresolved employee concerns");
  });
});
