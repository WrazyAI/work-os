import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { reviewQueue } from "./ReviewPreview";
import { reviewSamples, seedReviewRecaps } from "./reviewSamples";
import { adminKeys, isoDaysAgo, todayIso } from "./data";

// The admin fixtures date their newest reports on the latest working day and
// resolve it at import time, so "today" only has reports Monday to Friday. Pin
// a Wednesday before the imports run; only Date is faked, timers stay real.
vi.hoisted(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-14T12:00:00Z") }));

describe("EOD review preview queue", () => {
  const samples = reviewSamples("dense");

  it("scopes every status count to the same person and report-day range", () => {
    const today = todayIso();
    const from = isoDaysAgo(30);
    const all = reviewQueue(samples, "", from, today, "all");
    expect(all.rows).toHaveLength(12);
    expect(all.counts).toEqual([
      { key: "pending_review", label: "Awaiting review", count: 5 },
      { key: "draft", label: "Drafts", count: 2 },
      { key: "rejected", label: "Changes requested", count: 2 },
      { key: "approved", label: "Approved", count: 3 },
      { key: "all", label: "All", count: 12 },
    ]);
    const pending = reviewQueue(samples, "", from, today, "pending_review");
    expect(pending.counts).toEqual(all.counts);
    const amara = reviewQueue(samples, "p-1", from, today, "pending_review");
    expect(amara.rows.map((row) => row.id)).toEqual(["r-2"]);
    expect(amara.counts).toEqual([
      { key: "pending_review", label: "Awaiting review", count: 1 },
      { key: "draft", label: "Drafts", count: 1 },
      { key: "rejected", label: "Changes requested", count: 1 },
      { key: "approved", label: "Approved", count: 1 },
      { key: "all", label: "All", count: 4 },
    ]);
    const oneDay = reviewQueue(samples, "", today, today, "all");
    expect(oneDay.rows.map((row) => row.id)).toEqual(["r-1", "r-2"]);
    expect(oneDay.counts.find((entry) => entry.key === "all")?.count).toBe(2);
  });

  it("keeps newest report day first even when an older day was submitted late", () => {
    const today = todayIso();
    const queue = reviewQueue(samples, "", isoDaysAgo(30), today, "all");
    // One deliberate order: report day descending, then submission time
    // descending with drafts last, then id.
    for (let index = 1; index < queue.rows.length; index += 1) {
      const previous = queue.rows[index - 1];
      const current = queue.rows[index];
      expect(previous.report_date >= current.report_date).toBe(true);
      if (previous.report_date === current.report_date) {
        if (previous.submitted_at === null || current.submitted_at === null) {
          expect(previous.submitted_at).not.toBeNull();
          expect(current.submitted_at).toBeNull();
        } else if (previous.submitted_at === current.submitted_at) {
          expect(previous.id.localeCompare(current.id)).toBeLessThan(0);
        } else {
          expect(previous.submitted_at > current.submitted_at).toBe(true);
        }
      }
    }
    const late = queue.rows.at(-1)!;
    expect(late.id).toBe("r-12");
    expect(late.submitted_at).toBe(`${today}T07:15:00.000Z`);
    expect(late.report_date < queue.rows[0].report_date).toBe(true);
    // Same-day submissions order newest first; unsubmitted drafts stay after them.
    const order = queue.rows.map((row) => row.id);
    expect(order.indexOf("r-1")).toBeLessThan(order.indexOf("r-2"));
    expect(order.indexOf("r-6")).toBeLessThan(order.indexOf("r-5"));
  });

  it("keeps one report per person and day with coherent timestamps and distinct content", () => {
    const keys = samples.map((row) => `${row.person_id}/${row.report_date}`);
    expect(new Set(keys).size).toBe(keys.length);
    const filed = samples.filter((row) => row.status !== "draft");
    expect(new Set(filed.map((row) => row.submitted_markdown)).size).toBe(filed.length);
    for (const row of samples) {
      expect(row.report_date <= todayIso()).toBe(true);
      expect(row.created_at <= (row.submitted_at ?? row.created_at)).toBe(true);
      if (row.status === "draft") {
        expect(row.submitted_at).toBeNull();
        expect(row.submitted_markdown).toBeNull();
        expect(row.reviewed_at).toBeNull();
      }
      if (row.reviewed_at) {
        expect(row.submitted_at).not.toBeNull();
        expect(row.reviewed_at >= (row.submitted_at ?? "")).toBe(true);
      }
      const structured = row.structured_report as {
        preparedAt: string;
        loomUrl: string | null;
        evidence: Array<{ items: Array<{ at: string }> }>;
      };
      expect(structured.preparedAt).toBe(row.created_at);
      for (const group of structured.evidence) {
        for (const item of group.items) {
          expect(item.at <= (row.submitted_at ?? item.at)).toBe(true);
        }
      }
      const versions = row.versions ?? [];
      expect(versions[0]).toMatchObject({ version_kind: "generated", created_at: row.created_at });
      if (row.submitted_at) {
        expect(versions.at(-1)).toMatchObject({ version_kind: "submitted", created_at: row.submitted_at });
      }
    }
    expect((samples.find((row) => row.id === "r-11")?.structured_report as { loomUrl: string | null }).loomUrl)
      .toMatch(/^https:\/\/www\.loom\.com\/share\/[0-9a-f]{32}$/);
    expect(samples.filter((row) => ["r-10", "r-11", "r-12"].includes(row.id)).every((row) => row.status === "pending_review")).toBe(true);
  });

  it("seeds coherent report-day recaps for every pending sample", () => {
    const client = new QueryClient();
    seedReviewRecaps(client);
    for (const row of samples.filter((entry) => entry.status === "pending_review")) {
      const seeded = client.getQueryData<{ intervals: Array<{ id: string; generatedAt: string; reviewedAt: string | null; windowEnd: string; evidenceCount: number }> }>(
        adminKeys.reportIntervals(row.person_id!, row.report_date),
      );
      expect(seeded?.intervals.length, row.id).toBeGreaterThan(0);
      for (const interval of seeded!.intervals) {
        expect(interval.windowEnd <= interval.generatedAt, row.id).toBe(true);
        expect(interval.generatedAt <= (row.submitted_at ?? ""), row.id).toBe(true);
        if (interval.reviewedAt) expect(interval.reviewedAt <= (row.submitted_at ?? ""), row.id).toBe(true);
        expect(interval.evidenceCount).toBeGreaterThan(0);
      }
    }
    client.clear();
  });

  it("has no invented samples for empty or sparse payloads", () => {
    expect(reviewSamples("empty")).toEqual([]);
    expect(reviewSamples("sparse")).toEqual([]);
  });
});
