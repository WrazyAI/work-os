"use client";

import { adminFetch } from "../api";
import type {
  Page, PayrollAuditFilters, PayrollAuditPage, PayrollCitation, PayrollDayResult, PayrollDeleteResult, PayrollEvidenceCard,
  PayrollFinding, PayrollReview, PayrollRosterPage, PayrollRun,
} from "@/modules/work-os/payroll/contracts";

/** The roster endpoint remains for the new-audit employee picker and legacy
 * callers. The payroll page itself reads the retained-audit history through
 * `payrollApi.audits`; `null` lists every eligible employee. */
export type PayrollListView = "records" | "audits" | null;

export const payrollKeys = {
  roster: (payDate: string) => ["work-os", "admin", "payroll", "roster", payDate] as const,
  rosterPages: (payDate: string, view: PayrollListView) => ["work-os", "admin", "payroll", "roster-pages", payDate, view] as const,
  audits: (filters: PayrollAuditFilters) => ["work-os", "admin", "payroll", "audits",
    filters.q ?? "", filters.status ?? "", filters.from ?? "", filters.through ?? "", filters.payDate ?? ""] as const,
  auditsRoot: ["work-os", "admin", "payroll", "audits"] as const,
  review: (reviewId: string) => ["work-os", "admin", "payroll", "review", reviewId] as const,
  days: (reviewId: string) => ["work-os", "admin", "payroll", "days", reviewId] as const,
  findings: (reviewId: string, revision: number, status: string, cursor: string | null) => ["work-os", "admin", "payroll", "findings", reviewId, revision, status, cursor] as const,
  run: (runId: string) => ["work-os", "admin", "payroll", "run", runId] as const,
};

export const payrollApi = {
  roster: (payDate: string, cursor: string | null = null, view: PayrollListView = null) =>
    adminFetch<PayrollRosterPage>(`/api/work-os/admin/payroll?payDate=${encodeURIComponent(payDate)}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}${view ? `&view=${view}` : ""}`),
  audits: (filters: PayrollAuditFilters = {}, cursor: string | null = null) => {
    const query = new URLSearchParams({ view: "audits", limit: "25" });
    for (const key of ["q", "status", "from", "through", "payDate"] as const) {
      const value = filters[key];
      if (value) query.set(key, value);
    }
    if (cursor) query.set("cursor", cursor);
    return adminFetch<PayrollAuditPage>(`/api/work-os/admin/payroll?${query}`);
  },
  review: (reviewId: string) => adminFetch<PayrollReview>(`/api/work-os/admin/payroll/reviews/${encodeURIComponent(reviewId)}`),
  days: (reviewId: string, cursor: string | null = null) =>
    adminFetch<Page<PayrollDayResult>>(`/api/work-os/admin/payroll/reviews/${encodeURIComponent(reviewId)}/days?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
  findings: (reviewId: string, status: string, cursor: string | null, revision?: number, signal?: AbortSignal) => {
    const query = new URLSearchParams();
    if (status) query.set("status", status);
    if (cursor) query.set("cursor", cursor);
    if (revision !== undefined) query.set("revision", String(revision));
    query.set("limit", "100");
    return adminFetch<Page<PayrollFinding>>(`/api/work-os/admin/payroll/reviews/${encodeURIComponent(reviewId)}/findings?${query}`, { signal });
  },
  citation: (reviewId: string, citation: PayrollCitation, signal?: AbortSignal) => {
    const query = new URLSearchParams({ type: citation.type, id: citation.id, revision: String(citation.revision) });
    return adminFetch<PayrollEvidenceCard>(`/api/work-os/admin/payroll/reviews/${encodeURIComponent(reviewId)}/citations?${query}`, { signal });
  },
  findingsAll: async (reviewId: string, revision?: number, signal?: AbortSignal) => {
    const items: PayrollFinding[] = [];
    let cursor: string | null = null;
    let total = 0;
    const seen = new Set<string>();
    do {
      const result = await payrollApi.findings(reviewId, "", cursor, revision, signal);
      items.push(...result.items);
      total = result.total;
      cursor = result.nextCursor;
      if (cursor && seen.has(cursor)) throw new Error("Findings could not be fully loaded. Retry the review.");
      if (cursor) seen.add(cursor);
    } while (cursor);
    return { items, total, nextCursor: cursor };
  },
  decide: (reviewId: string, body: Record<string, unknown>) =>
    adminFetch<PayrollReview>(`/api/work-os/admin/payroll/reviews/${encodeURIComponent(reviewId)}/decisions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  deleteAudit: (reviewId: string, requestKey: string) =>
    adminFetch<PayrollDeleteResult>(`/api/work-os/admin/payroll/reviews/${encodeURIComponent(reviewId)}/delete`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestKey }) }),
  approve: (reviewId: string, body: Record<string, unknown>) =>
    adminFetch(`/api/work-os/admin/payroll/reviews/${encodeURIComponent(reviewId)}/approve`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  reopen: (reviewId: string, body: Record<string, unknown>) =>
    adminFetch<PayrollReview>(`/api/work-os/admin/payroll/reviews/${encodeURIComponent(reviewId)}/reopen`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  attestUsage: (reviewId: string, body: Record<string, unknown>) =>
    adminFetch<PayrollReview>(`/api/work-os/admin/payroll/reviews/${encodeURIComponent(reviewId)}/usage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  run: (runId: string) => adminFetch<{ id: string; status: string; phase: string; progress: Record<string, unknown> }>(`/api/work-os/admin/payroll/runs/${encodeURIComponent(runId)}`),
  advance: (runId: string) => adminFetch(`/api/work-os/admin/payroll/runs/${encodeURIComponent(runId)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "advance" }) }),
  cancel: (runId: string, rowVersion: string) => adminFetch(`/api/work-os/admin/payroll/runs/${encodeURIComponent(runId)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "cancel", rowVersion }) }),
  start: (personId: string, payDate: string, requestKey: string, from?: string, through?: string) =>
    adminFetch<PayrollRun>(`/api/work-os/admin/payroll`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ personId, payDate, requestKey, ...(from && through ? { from, through } : {}) }),
    }),
  previewFrame: async (reviewId: string, findingKey: string, summaryId: string, reason: string) => {
    const response = await fetch(`/api/work-os/admin/payroll/reviews/${encodeURIComponent(reviewId)}/findings/${encodeURIComponent(findingKey)}/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ summary_id: summaryId, reason, request_key: crypto.randomUUID() }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as { error?: string };
      throw new Error(body.error || "The evidence frame could not be opened.");
    }
    return response.blob();
  },
};
