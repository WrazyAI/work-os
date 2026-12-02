"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { PayrollAuditFilters, PayrollReviewStatus } from "@/modules/work-os/payroll/contracts";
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

export function PayrollAuditsView({ payDate }: { payDate: string }) {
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
  const filtered = Boolean(search.trim() || status || from || through);
  const clear = () => {
    setSearch(""); setQuery(""); setStatus(""); setFrom(""); setThrough("");
  };
  return (
    <section className="payroll-shell">
      <header className="payroll-header">
        <div>
          <h2>Payroll audits</h2>
          <p>Every retained audit across pay periods, newest first. Filter by employee, period or review status.</p>
        </div>
        <div className="payroll-actions"><Link className="primary" href={payrollWorkspaceHref("audits", payDate, true)}>New audit</Link></div>
      </header>
      <div className="payroll-controls">
        <label>Employee <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search employees" /></label>
        <label>Status <select value={status} onChange={(event) => setStatus(event.target.value as PayrollReviewStatus | "")}>
          <option value="">All statuses</option>
          {STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select></label>
        <label>Period from <input type="date" value={from} max={through || undefined} onChange={(event) => setFrom(event.target.value)} /></label>
        <label>Period through <input type="date" value={through} min={from || undefined} onChange={(event) => setThrough(event.target.value)} /></label>
        {filtered ? <button type="button" onClick={clear}>Clear filters</button> : null}
      </div>
      {rangeError ? <p className="payroll-blocker" role="alert">{rangeError}</p> : null}
      {audits.isPending && !rangeError ? <div className="payroll-panel payroll-roster-skeleton" role="status" aria-label="Loading payroll audits">
        <span className="sr-only">Loading payroll audits</span>
        {[0, 1, 2, 3, 4].map((row) => <div className="payroll-roster-skeleton-row" key={row}>
          <Skeleton className="h-3 w-40" /><Skeleton className="h-3 w-24" /><Skeleton className="h-3 w-20" /><Skeleton className="h-8 w-24" />
        </div>)}
      </div> : null}
      {audits.error ? <div className="payroll-blocker" role="alert">{audits.error.message} <button type="button" onClick={() => void audits.refetch()}>Retry</button></div> : null}
      {page ? <PayrollAuditsTable page={{ ...page, items, nextCursor: audits.data?.pages.at(-1)?.nextCursor ?? null }} filtered={filtered} /> : null}
      {audits.hasNextPage ? <div className="payroll-actions">
        <button type="button" disabled={audits.isFetchingNextPage} onClick={() => void audits.fetchNextPage()}>
          {audits.isFetchingNextPage ? "Loading…" : `Load more audits (${items.length} of ${page?.total ?? items.length} loaded)`}
        </button>
      </div> : null}
    </section>
  );
}
