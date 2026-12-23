import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Cable, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, ClipboardList, FileCheck2, FileClock, Files, Layers, MessagesSquare, Settings2, ShieldAlert, UserRoundSearch, type LucideIcon } from "lucide-react";
import { ADMIN_STALE_MS, adminKeys, fetchAdminEvidence, fetchAdminReports, isoDaysAgo, normalizeEvidence, normalizeReports, statusLabel } from "./data";
import { reportsFrom, type Decision, type DecisionKind, type MetricKey } from "./dispatchModel";
import type { AdminOverview } from "./types";

export const DECISION_ICON: Record<DecisionKind, LucideIcon> = {
  evidence: ShieldAlert,
  reports: FileCheck2,
  missing: FileClock,
  concerns: UserRoundSearch,
  tasks: ClipboardList,
  setup: Settings2,
  connection: Cable,
  other: CircleAlert,
};

export const METRIC_ICON: Record<MetricKey, LucideIcon> = {
  completed: CircleCheck,
  updates: MessagesSquare,
  recaps: Layers,
  evidence: Files,
};

/** Re-reads the clock twice a minute so "2m ago" keeps telling the truth
 * between snapshots. Only the label using it re-renders. */
export function useNow(interval = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), interval);
    return () => window.clearInterval(timer);
  }, [interval]);
  return Math.max(now, Date.now());
}

export const sourceName = (value: string) => value === "worktivity" ? "Worktivity" : value === "github" ? "GitHub" : value === "ghl" ? "GoHighLevel" : statusLabel(value);

/** The records behind the issue on the desk. Only two kinds need a read; each
 * uses the destination page's own cache entry, so opening that page next costs
 * nothing extra. Other issues are fully described by the snapshot. */
export function useDecisionRecords(decision: Decision | null, data: AdminOverview) {
  const evidenceFilters = {
    personId: "", unattributed: "", source: "", from: data.date, to: data.date,
    correction: "disputed", q: "", kind: "all", summary: "1", limit: "500",
  };
  const reportFilters = { status: "pending_review", personId: "", from: reportsFrom(data) ?? isoDaysAgo(30), to: isoDaysAgo(0) };
  const evidence = useQuery({
    queryKey: adminKeys.evidence(evidenceFilters),
    queryFn: () => fetchAdminEvidence(evidenceFilters),
    select: normalizeEvidence,
    staleTime: ADMIN_STALE_MS,
    enabled: decision?.kind === "evidence",
  });
  const reports = useQuery({
    queryKey: adminKeys.reports(reportFilters),
    queryFn: () => fetchAdminReports(reportFilters),
    select: normalizeReports,
    staleTime: ADMIN_STALE_MS,
    enabled: decision?.kind === "reports",
  });
  return { evidence, reports };
}

export type DecisionRecords = ReturnType<typeof useDecisionRecords>;

export function Pager({ index, total, onStep }: { index: number; total: number; onStep: (step: 1 | -1) => void }) {
  if (total < 2) return null;
  return (
    <div className="dp-pager">
      <button type="button" className="dp-round" aria-label="Previous issue" onClick={() => onStep(-1)}><ChevronLeft aria-hidden /></button>
      <span aria-hidden>{index + 1} / {total}</span><span className="dp-sr">Issue {index + 1} of {total}</span>
      <button type="button" className="dp-round" aria-label="Next issue" onClick={() => onStep(1)}><ChevronRight aria-hidden /></button>
    </div>
  );
}

