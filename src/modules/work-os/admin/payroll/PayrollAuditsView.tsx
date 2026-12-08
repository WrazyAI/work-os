"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useInfiniteQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import type { PayrollAuditFilters, PayrollAuditPage, PayrollAuditRow, PayrollReviewStatus } from "@/modules/work-os/payroll/contracts";
import { payrollApi, payrollKeys } from "./api";
import { payrollWorkspaceHref } from "./paths";
import { PayrollAuditsTable } from "./PayrollAuditsTable";
import { Skeleton } from "../ui";

const STATUS_OPTIONS: Array<{ value: PayrollReviewStatus; label: string }> = [
  { value: "needs_review", label: "Needs review" },
  { value: "approved", label: "Approved" },
  { value: "analyzing", label: "Analyzing" },
  { value: "ready", label: "Ready" },
  { value: "draft", label: "Draft" },
  { value: "reopened", label: "Reopened" },
  { value: "failed", label: "Failed" },
  { value: "stale", label: "Stale" },
];

export function PayrollAuditFilterBar({ search, onSearch, status, onStatus, from, onFrom, through, onThrough, filtered, onClear }: {
  search: string; onSearch: (value: string) => void;
  status: PayrollReviewStatus | ""; onStatus: (value: PayrollReviewStatus | "") => void;
  from: string; onFrom: (value: string) => void;
  through: string; onThrough: (value: string) => void;
  filtered: boolean; onClear: () => void;
}) {
  return <div className="payroll-audit-filters">
    <label className="payroll-filter-field payroll-filter-employee">
      <span>Employee</span>
      <input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Search employees" />
    </label>
    <label className="payroll-filter-field payroll-filter-status">
      <span>Status</span>
      <select value={status} onChange={(event) => onStatus(event.target.value as PayrollReviewStatus | "")}>
        <option value="">All statuses</option>
        {STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
    <div className="payroll-filter-field payroll-filter-period">
      <span id="payroll-period-label">Period</span>
      <div className="payroll-period-range" role="group" aria-labelledby="payroll-period-label">
        <input type="date" aria-label="Period from" value={from} max={through || undefined} onChange={(event) => onFrom(event.target.value)} />
        <span className="payroll-period-separator" aria-hidden="true">–</span>
        <input type="date" aria-label="Period through" value={through} min={from || undefined} onChange={(event) => onThrough(event.target.value)} />
      </div>
    </div>
    {filtered ? <button type="button" className="payroll-filter-clear" onClick={onClear}>Clear filters</button> : null}
  </div>;
}

export function PayrollAuditsView({ payDate }: { payDate: string }) {
  const cache = useQueryClient();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<PayrollReviewStatus | "">("");
  const [from, setFrom] = useState("");
  const [through, setThrough] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const rangeError = from && through && from > through ? "The period end must not precede the period start." : null;
  const filters: PayrollAuditFilters = {
    q: query || null, status: status || null, from: from || null, through: through || null,
  };
  const audits = useInfiniteQuery({
    queryKey: payrollKeys.audits(filters),
    queryFn: ({ pageParam }) => payrollApi.audits(filters, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: 30_000,
    enabled: !rangeError,
  });
  const page = audits.data?.pages[0];
  const items = audits.data?.pages.flatMap((entry) => entry.items) ?? [];
  const filtered = Boolean(query || search.trim() || status || from || through);
  const clear = () => {
    setSearch(""); setQuery(""); setStatus(""); setFrom(""); setThrough("");
  };
  const removeAudit = async (audit: PayrollAuditRow) => {
    await payrollApi.deleteAudit(audit.reviewId, crypto.randomUUID());
    cache.setQueryData<InfiniteData<PayrollAuditPage>>(payrollKeys.audits(filters), (current) => {
      if (!current) return current;
      return {
        ...current,
        pages: current.pages.map((entry) => ({
          ...entry,
          items: entry.items.filter((item) => item.reviewId !== audit.reviewId),
          total: Math.max(0, entry.total - 1),
          counts: { ...entry.counts, [audit.status]: Math.max(0, (entry.counts[audit.status] ?? 0) - 1) },
        })),
      };
    });
    // Reconcile with the server after the row leaves; the local edit keeps the
    // control immediate, the refetch keeps the counts authoritative.
    void cache.invalidateQueries({ queryKey: payrollKeys.auditsRoot });
  };
  return (
    <section className="payroll-shell">
      <header className="payroll-header">
        <div>
          <h2>Payroll audits</h2>
          <p>Every retained audit across pay periods, newest first. Filter by employee, period or review status.</p>
        </div>
        <div className="payroll-actions"><Link className="primary" href={payrollWorkspaceHref(payDate, true)}>New audit</Link></div>
      </header>
      <PayrollAuditFilterBar search={search} onSearch={setSearch} status={status} onStatus={setStatus}
        from={from} onFrom={setFrom} through={through} onThrough={setThrough} filtered={filtered} onClear={clear} />
      {rangeError ? <p className="payroll-blocker" role="alert">{rangeError}</p> : null}
      {audits.isPending && !rangeError ? <div className="payroll-panel payroll-roster-skeleton" role="status" aria-label="Loading payroll audits">
        <span className="sr-only">Loading payroll audits</span>
        {[0, 1, 2, 3, 4].map((row) => <div className="payroll-roster-skeleton-row" key={row}>
          <Skeleton className="h-3 w-40" /><Skeleton className="h-3 w-24" /><Skeleton className="h-3 w-20" /><Skeleton className="h-8 w-24" />
        </div>)}
      </div> : null}
      {audits.error ? <div className="payroll-blocker" role="alert">{audits.error.message} <button type="button" onClick={() => void audits.refetch()}>Retry</button></div> : null}
      {page ? <PayrollAuditsTable page={{ ...page, items, nextCursor: audits.data?.pages.at(-1)?.nextCursor ?? null }} filtered={filtered} onDelete={removeAudit} /> : null}
      {audits.hasNextPage ? <div className="payroll-actions">
        <button type="button" disabled={audits.isFetchingNextPage} onClick={() => void audits.fetchNextPage()}>
          {audits.isFetchingNextPage ? "Loading…" : `Load more audits (${items.length} of ${page?.total ?? items.length} loaded)`}
        </button>
      </div> : null}
    </section>
  );
}
