import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Camera } from "lucide-react";
import type { PayrollFinding, PayrollReview, PayrollUsageStatus } from "@wrazy/work-os-shared/payroll/contracts";
import { payrollCorrectionOptions, type PayrollCorrectionCode } from "@wrazy/work-os-shared/payroll/corrections";
import { payrollFullDate, payrollFullDateTime, payrollTimeLabel } from "@wrazy/work-os-shared/payroll/dates";
import { ADMIN_DETAIL_STALE_MS, formatMinutes, statusLabel } from "../data";
import { AdminButton, AdminRowsSkeleton, Avatar, Drawer, Notice, Pill } from "../ui";
import { desktopPayroll, desktopPayrollKey } from "./api";
import { groupBreakFindings } from "@wrazy/work-os-shared/payroll/break-groups";
import { PayrollAuditSkeleton, PayrollProgress } from "./PayrollProgress";
import { PayrollAmount, PayrollDayChart, PayrollReportTabs } from "./PayrollReportChrome";
import { PayrollSources } from "./PayrollSources";
import { PayrollUseControl } from "./PayrollUseControl";
import { PayrollWeekBriefCard } from "./PayrollWeekBriefCard";
import "./payroll.css";

const FINDING_LABELS: Record<PayrollFinding["kind"], string> = {
  inactivity: "Inactivity",
  break: "Unpaid break",
  outside_window: "Outside schedule",
  unverified_gap: "Unverified coverage",
  low_evidence: "Low evidence",
  activity_during_break: "Activity during break",
  break_mismatch: "Conflicting break records",
  possible_work: "Possible work",
  manual_adjustment: "Manual adjustment",
  no_work: "No recorded work",
  no_schedule: "Schedule correction",
  no_session: "Missing session",
  timezone_changed: "Time zone changed",
  source_conflict: "Source conflict",
};

type Intent = { kind: "approve" } | { kind: "reopen" };
type FindingAction = "payable" | "excluded" | "acknowledged" | "corrected";

export function PayrollAuditDetail({ organizationId, userId, reviewId, personId, name, payDate, onBack }: {
  organizationId: string; userId: string; reviewId: string; personId: string; name: string; payDate: string; onBack: () => void;
}) {
  const back = useRef<HTMLDivElement>(null);
  const request = useRef<string | null>(null);
  const api = desktopPayroll(organizationId);
  const keys = desktopPayrollKey(organizationId, userId);
  const cache = useQueryClient();
  const review = useQuery({
    queryKey: [...keys, "review", reviewId],
    queryFn: ({ signal }) => api.review(reviewId, signal),
    staleTime: ADMIN_DETAIL_STALE_MS,
    refetchInterval: (query) => isRunning(query.state.data) ? 4000 : false,
    refetchIntervalInBackground: false,
    retry: false,
  });
  const runId = review.data?.run?.id;
  const running = isRunning(review.data);
  useEffect(() => {
    if (!runId || !running) return;
    let stopped = false;
    let inFlight = false;
    const tick = async () => {
      if (stopped || inFlight) return;
      inFlight = true;
      try {
        await desktopPayroll(organizationId).advance(runId);
        await review.refetch();
      } catch {
        // The cron or another window may own the lease; retry on the next poll.
      } finally { inFlight = false; }
    };
    void tick();
    const timer = window.setInterval(() => void tick(), 5_000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [organizationId, runId, running, review.refetch]);
  const restart = useMutation({
    mutationFn: async () => {
      request.current ??= crypto.randomUUID();
      const period = review.data?.period;
      const run = await api.start({
        personId, payDate: period?.payDate ?? payDate,
        from: period?.from, through: period?.through, requestKey: request.current,
      });
      request.current = null;
      return run;
    },
    onSuccess: (run) => {
      cache.setQueryData<PayrollReview>([...keys, "review", reviewId], (current) => current && run.reviewId === current.id ? { ...current, run } : current);
      void cache.invalidateQueries({ queryKey: keys });
    },
  });
  useEffect(() => { back.current?.querySelector("button")?.focus(); }, []);
  const record = review.data;
  return <div className="admin-grid payroll-native payroll-native-report">
    <div ref={back}><AdminButton icon={ArrowLeft} variant="ghost" onClick={onBack}>Back to payroll</AdminButton></div>
    <span className="sr-only" role="status">{review.isPending ? "Loading payroll audit" : ""}</span>
    {review.isPending ? <AdminRowsSkeleton label="Loading payroll audit" /> : null}
    {review.error ? <Notice tone="err" action={<AdminButton variant="ghost" onClick={() => void review.refetch()}>Retry</AdminButton>}>{review.error.message}</Notice> : null}
    {record && record.scope.organizationId === organizationId && record.scope.personId === personId ? (
      <AuditRecord key={`${record.id}:${record.token.analysisRevision}`} name={name} record={record} userId={userId}
        writesDisabled={Boolean(review.error) || restart.isPending} onRestart={() => restart.mutate()} restartError={restart.error?.message} />
    ) : record ? <Notice tone="err">This audit does not belong to the selected workspace and employee.</Notice> : null}
  </div>;
}

function isRunning(record: PayrollReview | undefined) {
  return record?.run?.progress.status === "queued" || record?.run?.progress.status === "running";
}

function AuditRecord({ record, name, userId, writesDisabled, onRestart, restartError }: {
  record: PayrollReview; name: string; userId: string; writesDisabled: boolean; onRestart: () => void; restartError?: string;
}) {
  const [pending, setPending] = useState<{ intent: Intent; reviewId: string; token: PayrollReview["token"] } | null>(null);
  const [deciding, setDeciding] = useState<{ key: string; action: FindingAction } | null>(null);
  const [usageBusy, setUsageBusy] = useState(false);
  const [attentionPage, setAttentionPage] = useState(0);
  const [view, setView] = useState("payroll-hours");
  const setIntent = (intent: Intent) => setPending({ intent, reviewId: record.id, token: record.token });
  const [frameFinding, setFrameFinding] = useState<PayrollFinding | null>(null);
  const [reviewFinding, setReviewFinding] = useState<PayrollFinding | null>(null);
  const org = record.scope.organizationId;
  const cache = useQueryClient();
  const keys = desktopPayrollKey(org, userId);
  const reviewKey = [...keys, "review", record.id] as const;
  const api = desktopPayroll(org);
  const revision = record.token.analysisRevision;
  const running = isRunning(record);
  const failed = record.run?.progress.status === "failed" || record.status === "failed";
  const stale = record.status === "stale" || record.evidenceChangedSinceApproval;
  const mutable = !writesDisabled && !running && !stale && !record.approval;
  useEffect(() => { if (running) { setFrameFinding(null); setReviewFinding(null); } }, [running]);
  const days = useQuery({
    queryKey: [...keys, "days", record.id, revision],
    queryFn: ({ signal }) => api.days(record.id, signal), enabled: revision > 0,
    staleTime: ADMIN_DETAIL_STALE_MS, retry: false,
  });
  const findings = useQuery({
    queryKey: [...keys, "findings", record.id, revision],
    queryFn: ({ signal }) => api.findingsAll(record.id, signal, revision), enabled: revision > 0,
    staleTime: ADMIN_DETAIL_STALE_MS, retry: false,
  });
  const canDecide = mutable && findings.isSuccess && !findings.isPlaceholderData;
  const canApprove = mutable && record.status === "ready" && !record.totals.held
    && !record.recapStats?.pending && !record.blockers.length
    && findings.isSuccess && !findings.isPlaceholderData && !findings.error;
  const cancel = useMutation({
    mutationFn: () => api.cancel(record.run!.id, record.token.rowVersion),
    onSuccess: async () => { await cache.invalidateQueries({ queryKey: keys }); },
  });
  const findingsKey = [...keys, "findings", record.id, revision] as const;
  const decide = useMutation({
    mutationFn: ({ finding, action, correction }: { finding: PayrollFinding; action: FindingAction; correction?: string }) =>
      api.decide(record.id, {
        ...record.token, requestKey: crypto.randomUUID(), findingIds: [finding.key], action, correction,
      }),
    onMutate: ({ finding, action, correction }) => {
      const previousReview = cache.getQueryData<PayrollReview>(reviewKey);
      const previousFindings = cache.getQueryData<{ items: PayrollFinding[]; total: number; nextCursor: string | null }>(findingsKey);
      if (previousReview) {
        const totals = { ...previousReview.totals };
        if (action === "payable" && finding.effect === "hold") {
          totals.held = Math.max(0, totals.held - finding.minutes);
          totals.recommended += finding.minutes;
        } else if (action === "excluded" && finding.effect === "hold") {
          totals.held = Math.max(0, totals.held - finding.minutes);
        } else if (action === "excluded" && finding.effect === "acknowledge" && finding.status === "needs_review") {
          totals.recommended = Math.max(0, totals.recommended - finding.minutes);
        }
        cache.setQueryData<PayrollReview>(reviewKey, { ...previousReview, totals, status: "needs_review" });
      }
      if (previousFindings) {
        const status: PayrollFinding["status"] = action === "corrected"
          ? (correction === "exclude_day" || correction === "mark_leave" ? "resolved_excluded" : "resolved_payable")
          : action === "payable" ? "resolved_payable" : action === "excluded" ? "resolved_excluded" : "acknowledged";
        cache.setQueryData(findingsKey, { ...previousFindings, items: previousFindings.items.map((item) => item.key === finding.key ? { ...item, status } : item) });
      }
      return { previousReview, previousFindings };
    },
    onError: (_error, _variables, context) => {
      if (context?.previousReview) cache.setQueryData(reviewKey, context.previousReview);
      if (context?.previousFindings) cache.setQueryData(findingsKey, context.previousFindings);
    },
    onSuccess: (updated) => {
      cache.setQueryData<PayrollReview>(reviewKey, updated);
      setReviewFinding(null);
    },
    onSettled: async () => { setDeciding(null); await cache.invalidateQueries({ queryKey: keys }); },
  });
  const applyFinding = (finding: PayrollFinding, action: FindingAction, correction?: string) => {
    if (decide.isPending) return;
    setDeciding({ key: finding.key, action });
    decide.mutate({ finding, action, correction });
  };
  const openReview = (finding: PayrollFinding) => {
    decide.reset();
    setReviewFinding(finding);
  };
  const closeReview = () => {
    if (decide.isPending) return;
    decide.reset();
    setReviewFinding(null);
  };
  // A refetch can resolve or replace the selected finding while the drawer is
  // open. Close on an external change so a decision never applies to content
  // the reviewer did not inspect; the optimistic update for our own decision
  // is skipped while `deciding` is set, and onError keeps the drawer open.
  useEffect(() => {
    if (!reviewFinding || !findings.data || deciding) return;
    const current = findings.data.items.find((item) => item.key === reviewFinding.key);
    if (!current || current.status !== reviewFinding.status || current.sourceHash !== reviewFinding.sourceHash) {
      setReviewFinding(null);
    }
  }, [deciding, findings.data, reviewFinding]);
  const attest = useMutation({
    mutationFn: (status: PayrollUsageStatus) => api.attestUsage(record.id, {
      ...record.token, requestKey: crypto.randomUUID(), status,
    }),
    onSuccess: (updated) => { cache.setQueryData<PayrollReview>(reviewKey, updated); },
    onSettled: async () => { setUsageBusy(false); await cache.invalidateQueries({ queryKey: keys }); },
  });
  const applyUsage = (status: PayrollUsageStatus) => {
    if (attest.isPending) return;
    setUsageBusy(true);
    attest.mutate(status);
  };
  const time = (ms: number) => Number.isFinite(ms)
    ? payrollTimeLabel(ms, record.period.timezone)
    : "Unavailable";
  const allFindings = findings.data?.items ?? [];
  const attention = allFindings.filter((finding) => finding.kind !== "low_evidence"
    && (finding.status === "needs_review" || finding.status === "needs_correction"));
  const pageSize = 50;
  const firstAttention = Math.min(attentionPage, Math.max(0, Math.ceil(attention.length / pageSize) - 1)) * pageSize;
  const lastAttention = Math.min(firstAttention + pageSize, attention.length);
  const lowEvidence = allFindings.filter((finding) => finding.kind === "low_evidence");
  const excluded = allFindings.filter((finding) => finding.status === "auto_excluded");
  const inactivity = excluded.filter((finding) => finding.kind === "inactivity");
  const breaks = groupBreakFindings(excluded.filter((finding) => finding.kind === "break"));
  const outside = excluded.filter((finding) => finding.kind === "outside_window");
  const otherExcluded = excluded.filter((finding) => finding.kind !== "break" && finding.kind !== "inactivity" && finding.kind !== "outside_window");
  const excludedMinutes = excluded.reduce((sum, finding) => sum + finding.minutes, 0);
  const excludedCount = inactivity.length + breaks.length + outside.length
    + excluded.filter((finding) => finding.kind !== "break" && finding.kind !== "inactivity" && finding.kind !== "outside_window").length;
  const appItems = record.apps?.items ?? [];
  const appTotal = appItems.reduce((sum, app) => sum + app.durationMs, 0);
  const topApps = appItems.slice(0, 8);
  const otherApps = appItems.slice(8);
  const otherMs = otherApps.reduce((sum, app) => sum + app.durationMs, 0);
  const appMax = Math.max(1, otherMs, ...appItems.map((app) => app.durationMs));
  const dayItems = days.data?.items ?? [];
  const dayMax = Math.max(1, ...dayItems.map((day) => day.minutes.recommended));
  const framed = inactivity.filter((finding) => (finding.frameSummaryIds?.length ?? 0) > 0).slice(0, 5);
  const range = (finding: PayrollFinding) => finding.span
    ? `${time(finding.span.startMs)}–${time(finding.span.endMs)}`
    : "All day";
  const amount = (finding: PayrollFinding) => finding.minutes === 0 && finding.durationMs > 0 ? "Under 1 min" : formatMinutes(finding.minutes);
  const binaryDecision = (finding: PayrollFinding) => finding.requiredAction === "decide"
    || (finding.requiredAction === "acknowledge" && (finding.minutes > 0 || finding.durationMs > 0));
  const stack = [
    { key: "payable", label: "Payable", minutes: record.totals.recommended, color: "var(--chart-1)" },
    { key: "break", label: "Break", minutes: record.totals.break, color: "var(--chart-3)" },
    { key: "inactivity", label: "Inactivity", minutes: record.totals.inactivity, color: "var(--chart-2)" },
    { key: "held", label: "Held", minutes: record.totals.held, color: "var(--warning)" },
    { key: "outside", label: "Outside", minutes: record.totals.outside, color: "var(--chart-8)" },
    { key: "manual", label: "Manual", minutes: record.totals.manualExcluded, color: "var(--chart-7)" },
  ].filter((row) => row.minutes > 0);

  const statusTone: "info" | "ok" | "warn" | "neutral" = running ? "info"
    : record.status === "approved" ? "ok"
      : record.status === "needs_review" ? "warn" : "neutral";
  const approvalHint = record.approval ? null
    : stale ? "Evidence changed after the last analysis. Re-analyze before approving."
      : record.totals.held ? `Resolve ${formatMinutes(record.totals.held)} of held time before approving.`
        : record.recapStats?.pending ? "Settle pending recaps before approving."
          : record.blockers.length ? "Resolve the blockers before approving."
            : record.status !== "ready" ? "Resolve the remaining findings before approving."
              : findings.error ? "Findings could not be loaded."
                : findings.isPending ? "Loading findings."
                  : null;
  const readOnlyNote = record.approval
    ? "This audit is approved and read-only. Reopen it before changing a finding."
    : stale
      ? "Evidence changed. Re-analyze before recording a decision."
      : running
        ? "The audit is running. Decisions return when it finishes."
        : findings.isPending
          ? "Findings are still loading."
          : "This review is read-only.";
  const reportSections = useMemo(() => {
    const sections: Array<{ id: string; label: string; count?: number }> = [
      { id: "payroll-hours", label: "Hours" },
      { id: "payroll-findings", label: "Findings", count: findings.isSuccess ? attention.length : undefined },
      { id: "payroll-excluded", label: "Excluded", count: findings.isSuccess ? excludedCount : undefined },
    ];
    if (framed.length) sections.push({ id: "payroll-evidence", label: "Evidence", count: framed.length });
    sections.push({ id: "payroll-daily", label: "Daily", count: days.isSuccess ? dayItems.length : undefined });
    if (record.briefs.length) sections.push({ id: "payroll-briefs", label: "Briefs", count: record.briefs.length });
    if (appItems.length) sections.push({ id: "payroll-apps", label: "Apps", count: appItems.length });
    return sections;
  }, [attention.length, excludedCount, dayItems.length, framed.length, record.briefs.length, appItems.length, findings.isSuccess, days.isSuccess]);
  // Data arrives tab by tab: if the open view is no longer offered (a brief
  // or app tab that became empty), fall back to the report overview.
  const activeView = reportSections.some((section) => section.id === view) ? view : reportSections[0]?.id ?? "payroll-hours";
  const selectView = (id: string) => {
    // Only reset the scroll when the tab row is stuck at the top. A reader at
    // the start of the report should not be yanked down just to switch tabs.
    const tabs = typeof document === "undefined" ? null : document.getElementById("payroll-report-tabs");
    const shell = typeof document === "undefined" ? null : document.querySelector<HTMLElement>(".window-chrome-content");
    const scroller = shell && shell.scrollHeight > shell.clientHeight ? shell : null;
    const rect = tabs?.getBoundingClientRect();
    const containerTop = scroller ? scroller.getBoundingClientRect().top : 0;
    const viewport = scroller ? scroller.clientHeight : window.innerHeight;
    const stuck = rect ? rect.top <= containerTop + 1 : false;
    // In the stacked narrow layout the tab row sits below the rail cards. A
    // tab press there should bring its view into view, not leave it below the
    // fold; in the wide layout the cover stays put.
    const belowFold = rect ? rect.top > containerTop + viewport * 0.6 : false;
    const shouldScroll = stuck || belowFold;
    setView(id);
    if (!shouldScroll) return;
    window.requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ block: "start" });
    });
  };
  // The fact buttons live inside the Hours panel, so switching views unmounts
  // the activated button. Move focus to the new panel for keyboard readers;
  // the tab buttons stay mounted and keep their own focus behavior.
  const focusView = (id: string) => {
    selectView(id);
    if (typeof document === "undefined") return;
    window.requestAnimationFrame(() => document.getElementById(id)?.focus({ preventScroll: true }));
  };

  return <>
    <div className="payroll-report" data-state={running ? "running" : record.status}>
      <header className="payroll-report-cover">
        <div className="payroll-report-cover-copy">
          <p className="payroll-eyebrow">Payroll audit</p>
          <h2 className="admin-name-mark"><Avatar name={name} personId={record.scope.personId} size={40} /><span>{name}</span></h2>
          <p className="payroll-report-period">
            {payrollFullDate(record.period.from)} – {payrollFullDate(record.period.through)}
            <span aria-hidden="true"> · </span>
            Pay date {payrollFullDate(record.period.payDate)}
          </p>
          <div className="payroll-report-cover-meta">
            <Pill tone={statusTone}>{running ? (revision > 0 ? "Re-analyzing" : "Analyzing") : statusLabel(record.status)}</Pill>
            <span>Analysis revision {revision || "—"}</span>
            {record.providerVerifiedAt && !running ? <span>Evidence checked {payrollFullDateTime(record.providerVerifiedAt, record.period.timezone)}</span> : null}
          </div>
        </div>
        <div className="payroll-report-cover-actions">
          {running && record.run
            ? <AdminButton disabled={writesDisabled || cancel.isPending} onClick={() => cancel.mutate()}>{cancel.isPending ? "Cancelling…" : "Cancel analysis"}</AdminButton>
            : !record.approval ? <AdminButton disabled={writesDisabled} onClick={onRestart}>{revision > 0 ? "Re-analyze" : "Run audit"}</AdminButton> : null}
        </div>
      </header>

      <div className="payroll-report-grid">
        <aside className="payroll-report-rail" aria-label="Payroll report actions">
          {!running && revision > 0 ? <PayrollUseControl record={record} onAttest={applyUsage} busy={usageBusy || writesDisabled || running} /> : null}
          {attest.error ? <Notice tone="err">{attest.error.message}</Notice> : null}
          <section className="panel payroll-rail-card payroll-status-card" aria-labelledby="payroll-status-title">
            <header className="payroll-rail-head">
              <span className="payroll-eyebrow" id="payroll-status-title">Review status</span>
              <Pill tone={statusTone}>{running ? (revision > 0 ? "Re-analyzing" : "Analyzing") : statusLabel(record.status)}</Pill>
            </header>
            {!running && revision > 0 ? <div className="payroll-rail-amount">
              <span className="payroll-eyebrow">Estimated payable</span>
              <b>{formatMinutes(record.totals.recommended)}</b>
              <small>of {formatMinutes(record.totals.recorded)} recorded</small>
            </div> : null}
            <p className="payroll-rail-expiry">Expires {payrollFullDate(record.retentionExpiresAt)}</p>
            {!running && record.blockers.length ? <ul className="payroll-rail-blockers">{record.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul> : null}
            {!running && revision > 0 ? (record.approval ? (
              <div className="payroll-receipt">
                <span className="payroll-eyebrow">Approved receipt</span>
                <b>{payrollFullDateTime(record.approval.approvedAt, record.period.timezone)}</b>
                <p className="payroll-rail-note">Receipt {record.approval.snapshotHash.slice(0, 12)}. Reopening does not change this receipt.</p>
                <AdminButton disabled={writesDisabled} onClick={() => setIntent({ kind: "reopen" })}>Reopen with reason</AdminButton>
              </div>
            ) : (
              <div className="payroll-rail-action">
                <AdminButton variant="primary" disabled={!canApprove || writesDisabled} title={!canApprove ? approvalHint ?? undefined : undefined} onClick={() => setIntent({ kind: "approve" })}>Approve payable hours</AdminButton>
                <p className="payroll-rail-note">{canApprove ? "Creates an immutable receipt for this revision." : approvalHint ?? "Finish the review before approving."}</p>
              </div>
            )) : null}
            {record.recapStats && !running ? <div className="payroll-rail-recaps">
              <span><b>{record.recapStats.employeeReviewed}</b> employee</span>
              <span><b>{record.recapStats.autoApproved}</b> system</span>
              <span data-tone={record.recapStats.pending ? "warn" : undefined}><b>{record.recapStats.pending}</b> pending</span>
            </div> : null}
            {running ? <p className="payroll-rail-note">The audit continues in the background. You can leave this page.</p> : null}
          </section>
          {!running ? <section className="panel payroll-rail-card payroll-ask-card">
            <span className="payroll-eyebrow">Ask about this report</span>
            <p>Ask Otto to explain a finding or summarize the period.</p>
            <div className="payroll-ask-preview" aria-hidden="true"><span>Ask anything about this report</span><span className="payroll-soon">Coming soon</span></div>
          </section> : null}
        </aside>

        <div className="payroll-report-main">
          {failed ? <Notice tone="warn">{record.status === "ready"
            ? `The latest re-analysis did not finish. The published analysis is unchanged. ${record.run?.progress.message}`
            : `This audit did not finish. Re-analyze to try again. ${record.run?.progress.message}`}</Notice> : null}
          {cancel.error ? <Notice tone="err">{cancel.error.message}</Notice> : null}
          {!running && stale ? <Notice tone="warn">{record.approval ? "The approved receipt is unchanged. Evidence changed after approval." : "Evidence changed. Re-analyze before recording decisions."}</Notice> : null}
          {restartError ? <Notice tone="err">{restartError}</Notice> : null}

          {running ? <>
            <PayrollProgress record={record} />
            <PayrollAuditSkeleton />
          </> : revision > 0 ? <>
            <PayrollReportTabs items={reportSections} active={activeView} onChange={selectView} />

            {activeView === "payroll-hours" ? <section className="panel payroll-report-card payroll-hero" id="payroll-hours" role="tabpanel" aria-labelledby="payroll-hours-title" tabIndex={0}>
              <header className="payroll-hero-head">
                <div className="payroll-hero-copy">
                  <p className="payroll-eyebrow" id="payroll-hours-title">Estimated payable</p>
                  <p className="payroll-hero-amount"><PayrollAmount minutes={record.totals.recommended} /><small>of {formatMinutes(record.totals.recorded)} recorded</small></p>
                  <p className="payroll-hero-caption">Recorded time reconciled against the schedule and evidence.</p>
                </div>
                <div className="payroll-hero-facts" aria-label="Report facts">
                  <button type="button" className="payroll-fact" onClick={() => focusView("payroll-findings")}>
                    <span>Flags</span><b>{findings.isSuccess ? allFindings.length : "—"}</b><small>{findings.isSuccess ? `${attention.length} need attention` : findings.error ? "Unavailable" : "Loading findings"}</small>
                  </button>
                  <button type="button" className="payroll-fact" onClick={() => focusView("payroll-excluded")}>
                    <span>Excluded</span><b>{findings.isSuccess ? excludedCount : "—"}</b><small>{findings.isSuccess ? `${formatMinutes(excludedMinutes)} removed` : findings.error ? "Unavailable" : "Loading rules"}</small>
                  </button>
                  <button type="button" className="payroll-fact" onClick={() => focusView("payroll-daily")}>
                    <span>Days</span><b>{days.isSuccess ? dayItems.length : "—"}</b><small>{days.isSuccess ? "with a daily record" : days.error ? "Unavailable" : "Loading days"}</small>
                  </button>
                </div>
              </header>
              <div className="payroll-composition">
                <div className="payroll-composition-head">
                  <span className="payroll-label">Pay composition</span>
                  <span>{formatMinutes(record.totals.recorded)} recorded</span>
                </div>
                <div className="payroll-stack" role="img" aria-label={`Recorded time split: ${stack.map((row) => `${row.label} ${formatMinutes(row.minutes)}`).join(", ")}`}>
                  {stack.map((row) => <i key={row.key} style={{ width: `${(row.minutes / Math.max(1, record.totals.recorded)) * 100}%`, background: row.color }} />)}
                </div>
                <div className="payroll-legend">
                  {stack.map((row) => <span key={row.key}><b style={{ background: row.color }} />{row.label} {formatMinutes(row.minutes)}</span>)}
                </div>
              </div>
              {days.isPending ? <p className="payroll-report-empty-line">Loading daily hours…</p>
                : days.error ? <p className="payroll-report-empty-line">Daily hours could not be loaded.</p>
                  : <PayrollDayChart days={dayItems} timezone={record.period.timezone} />}
            </section> : null}

            {activeView === "payroll-findings" ? <section className="panel payroll-report-card payroll-report-section" id="payroll-findings" role="tabpanel" aria-labelledby="payroll-findings-title" tabIndex={0}>
              <header className="payroll-section-head">
                <div>
                  <p className="payroll-eyebrow">Review queue</p>
                  <h3 id="payroll-findings-title">Needs attention</h3>
                </div>
                <p>{findings.isSuccess ? `${attention.length} of ${allFindings.length} flags require a person.` : findings.error ? "Findings unavailable." : "Loading findings…"}</p>
              </header>
              {findings.error ? <Notice tone="err" action={<AdminButton variant="ghost" onClick={() => void cache.invalidateQueries({ queryKey: keys })}>Retry</AdminButton>}>Findings could not be loaded. {findings.error.message}</Notice> : null}
              {findings.isPending ? <AdminRowsSkeleton label="Loading findings" rows={2} /> : null}
              {attention.length ? <div className="payroll-attention">
                {attention.slice(firstAttention, lastAttention).map((finding, index) => <section className="payroll-attention-row" key={finding.id}>
                  <span className="payroll-finding-index" aria-hidden="true">{String(firstAttention + index + 1).padStart(2, "0")}</span>
                  <div className="payroll-finding-body">
                    <div className="payroll-finding-title"><h4>{FINDING_LABELS[finding.kind]}</h4>
                      <Pill tone={finding.requiredAction === "correct" ? "err" : "warn"}>{statusLabel(finding.status)}</Pill>
                    </div>
                    <p className="payroll-finding-meta">{payrollFullDate(finding.date)} · {range(finding)} · {amount(finding)}</p>
                  </div>
                  <div className="payroll-attention-actions">
                    <AdminButton
                      ariaLabel={`Review ${FINDING_LABELS[finding.kind]} on ${payrollFullDate(finding.date)}`}
                      onClick={() => openReview(finding)}
                    >Review</AdminButton>
                  </div>
                </section>)}
              </div> : findings.isSuccess ? <p className="payroll-report-empty-line">Nothing needs a decision on this page.</p> : null}
              {attention.length > pageSize ? <div className="payroll-pager">
                <AdminButton disabled={firstAttention === 0} onClick={() => setAttentionPage(firstAttention / pageSize - 1)}>Previous findings</AdminButton>
                <span role="status">Showing {firstAttention + 1}–{lastAttention} of {attention.length} findings needing attention</span>
                <AdminButton disabled={lastAttention === attention.length} onClick={() => setAttentionPage(firstAttention / pageSize + 1)}>Next findings</AdminButton>
              </div> : null}
              {lowEvidence.length ? <p className="payroll-note">Low evidence on {lowEvidence.length} {lowEvidence.length === 1 ? "day" : "days"}: {lowEvidence.map((finding) => payrollFullDate(finding.date)).join(", ")}. Review the individual gaps to change payable time.</p> : null}
            </section> : null}

            {activeView === "payroll-excluded" ? <section className="panel payroll-report-card payroll-report-section" id="payroll-excluded" role="tabpanel" aria-labelledby="payroll-excluded-title" tabIndex={0}>
              <header className="payroll-section-head">
                <div>
                  <p className="payroll-eyebrow">Rules</p>
                  <h3 id="payroll-excluded-title">Excluded by rule</h3>
                </div>
                <p>{findings.isSuccess ? `${excludedCount} intervals · ${formatMinutes(excludedMinutes)} removed from pay` : findings.error ? "Exclusions unavailable" : "Loading exclusions"}</p>
              </header>
              {findings.isSuccess ? <>
                <ExcludedGroup title="Continuous inactivity · 3 minutes or more"
                  detail="Zero activity for 3 minutes or more is excluded unless meeting, training, reading, or work evidence covers it."
                  findings={inactivity} onFrame={setFrameFinding} formatTime={time} empty="No inactivity intervals were excluded." />
                <ExcludedGroup title="Unpaid break"
                  detail="Break time never counts as work. Worktivity captures no screenshots during a break."
                  findings={breaks} onFrame={setFrameFinding} formatTime={time} collapsed empty="No break intervals were excluded." />
                <ExcludedGroup title="Outside the eligible window"
                  detail="Recorded time before the shift or after its grace end is never payable."
                  findings={outside} onFrame={setFrameFinding} formatTime={time} empty="No outside-window intervals were excluded." />
                {otherExcluded.length ? <ExcludedGroup title="Other rule exclusions"
                  detail="These intervals were removed by a payroll rule and do not need a decision."
                  findings={otherExcluded} onFrame={setFrameFinding} formatTime={time} empty="No other rule exclusions." /> : null}
              </> : findings.isPending ? <AdminRowsSkeleton label="Loading exclusions" rows={2} /> : <p className="payroll-report-empty-line">Exclusions could not be loaded.</p>}
            </section> : null}

            {activeView === "payroll-evidence" && framed.length ? <section className="panel payroll-report-card payroll-report-section" id="payroll-evidence" role="tabpanel" aria-labelledby="payroll-evidence-title" tabIndex={0}>
              <header className="payroll-section-head">
                <div>
                  <p className="payroll-eyebrow">Guarded</p>
                  <h3 id="payroll-evidence-title">Evidence frames</h3>
                </div>
                <p>Linked to excluded inactivity intervals. Access is guarded.</p>
              </header>
              <div className="payroll-shots">
                {framed.map((finding) => <button type="button" className="payroll-shot payroll-shot-evidence" key={finding.id} onClick={() => setFrameFinding(finding)}>
                  <span className="payroll-shot-evidence-mark" aria-hidden="true"><Camera size={16} /></span>
                  <span className="payroll-shot-evidence-copy"><b>{payrollFullDate(finding.date)}</b><span>{finding.frameSummaryIds?.length ?? 0} frames · Open evidence</span></span>
                </button>)}
              </div>
              <p className="payroll-note">Opening frames records a reason and rechecks consent, expiry, and sensitive-content policy.</p>
            </section> : null}

            {activeView === "payroll-daily" ? <section className="panel payroll-report-card payroll-report-section" id="payroll-daily" role="tabpanel" aria-labelledby="payroll-daily-title" tabIndex={0}>
              <header className="payroll-section-head">
                <div>
                  <p className="payroll-eyebrow">Record</p>
                  <h3 id="payroll-daily-title">Daily evidence</h3>
                </div>
                <p>Times in {record.period.timezone}</p>
              </header>
              <span className="sr-only" role="status">{days.isPending ? "Loading daily evidence" : ""}</span>
              {days.isPending ? <AdminRowsSkeleton label="Loading daily evidence" rows={3} /> : null}
              {days.error ? <Notice tone="err" action={<AdminButton variant="ghost" onClick={() => void days.refetch()}>Retry</AdminButton>}>{days.error.message}</Notice> : null}
              {days.isSuccess && dayItems.length === 0 ? <p className="payroll-report-empty-line">No daily records were saved.</p> : null}
              <div className="payroll-day-list-head" aria-hidden="true">
                <span>Date</span><span>Payable</span><span>Recorded</span><span>Excluded</span><span />
              </div>
              <div className="payroll-day-list">
                {dayItems.map((day) => {
                  const excludedMinutes = day.minutes.break + day.minutes.inactivity + day.minutes.outside + day.minutes.manualExcluded;
                  return <details className="payroll-day-row" key={day.date}>
                    <summary className="payroll-day-summary">
                      <span className="payroll-day-date"><b>{payrollFullDate(day.date)}</b><small>{day.evidence?.sampledFrames ?? 0} frames analyzed</small></span>
                      <span className="payroll-day-value"><small>Payable</small><b>{formatMinutes(day.minutes.recommended)}</b></span>
                      <span className="payroll-day-value"><small>Recorded</small><b>{formatMinutes(day.minutes.recorded)}</b></span>
                      <span className="payroll-day-value"><small>Excluded</small><b>{formatMinutes(excludedMinutes)}</b></span>
                      <span className="payroll-day-chevron" aria-hidden="true" />
                    </summary>
                    <div className="payroll-day-detail">
                      <dl className="payroll-native-totals">
                        <div><dt>Recorded</dt><dd>{formatMinutes(day.minutes.recorded)}</dd></div>
                        <div><dt>Outside shift</dt><dd>{formatMinutes(day.minutes.outside)}</dd></div>
                        <div><dt>Unpaid break</dt><dd>{formatMinutes(day.minutes.break)}</dd></div>
                        <div><dt>Verified inactivity</dt><dd>{formatMinutes(day.minutes.inactivity)}</dd></div>
                        <div><dt>Held</dt><dd>{formatMinutes(day.minutes.held)}</dd></div>
                        <div><dt>Manual exclusions</dt><dd>{formatMinutes(day.minutes.manualExcluded)}</dd></div>
                      </dl>
                      {day.evidence ? <p className="admin-quiet">{day.evidence.sessions.length} session{day.evidence.sessions.length === 1 ? "" : "s"}, {day.evidence.sampledFrames} frames analyzed.</p> : null}
                      {day.evidence?.sessions.length ? <ul className="payroll-native-list">{day.evidence.sessions.map((session, i) => (
                        <li key={i}>Session {i + 1}: {session.recorded ? `${time(session.recorded.startMs)} to ${time(session.recorded.endMs)}` : "Recorded time unavailable"}</li>
                      ))}</ul> : null}
                      {day.blockers.length ? <ul className="payroll-native-list">{day.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul> : null}
                    </div>
                  </details>;
                })}
              </div>
            </section> : null}

            {activeView === "payroll-briefs" ? <section className="panel payroll-report-card payroll-report-section" id="payroll-briefs" role="tabpanel" aria-labelledby="payroll-briefs-title" tabIndex={0}>
              <header className="payroll-section-head">
                <div>
                  <p className="payroll-eyebrow">Memo</p>
                  <h3 id="payroll-briefs-title">Weekly briefs</h3>
                </div>
                <p>Grounded in recaps and evidence. This is not a productivity score.</p>
              </header>
              {record.briefs.length ? <div className="payroll-briefs">{record.briefs.map((brief) => (
                <PayrollWeekBriefCard key={brief.week} organizationId={org} reviewId={record.id} brief={brief} period={record.period} sourceLabels={record.sourceLabels} />
              ))}</div> : <p className="payroll-report-empty-line">No recap brief was recorded for this period.</p>}
            </section> : null}

            {activeView === "payroll-apps" ? <section className="panel payroll-report-card payroll-report-section" id="payroll-apps" role="tabpanel" aria-labelledby="payroll-apps-title" tabIndex={0}>
              <header className="payroll-section-head">
                <div>
                  <p className="payroll-eyebrow">Context</p>
                  <h3 id="payroll-apps-title">Apps and sites</h3>
                </div>
                <p>{appTotal ? `${formatMinutes(Math.round(appTotal / 60_000))} observed · Worktivity · context only` : "App usage unavailable for this period"}</p>
              </header>
              {appItems.length ? <div className="payroll-apps">
                {topApps.map((app, index) => {
                  const minutes = Math.round(app.durationMs / 60_000);
                  return <div className="payroll-app-row" key={`${app.name}-${index}`}>
                    <span className="payroll-app-name"><b style={{ background: `var(--chart-${(index % 8) + 1})` }} />{app.name}</span>
                    <span className="payroll-track"><i style={{ width: `${Math.max(2, (app.durationMs / appMax) * 100)}%`, background: `var(--chart-${(index % 8) + 1})` }} /></span>
                    <span className="payroll-app-time">{formatMinutes(minutes)} · {Math.round((app.durationMs / Math.max(1, appTotal)) * 100)}%</span>
                  </div>;
                })}
                {otherApps.length ? <div className="payroll-app-row">
                  <span className="payroll-app-name"><b style={{ background: "var(--chart-8)" }} />Other ({otherApps.length} apps)</span>
                  <span className="payroll-track"><i style={{ width: `${Math.max(2, (otherMs / appMax) * 100)}%`, background: "var(--chart-8)" }} /></span>
                  <span className="payroll-app-time">{formatMinutes(Math.round(otherMs / 60_000))} · {Math.round((otherMs / Math.max(1, appTotal)) * 100)}%</span>
                </div> : null}
              </div> : <p className="payroll-report-empty-line">No app distribution was captured. This does not change payable hours.</p>}
              {record.apps && !record.apps.complete ? <p className="payroll-note">App coverage is incomplete for this period.</p> : null}
            </section> : null}
          </> : <section className="panel payroll-report-card payroll-report-empty">
            <p className="payroll-eyebrow">No published analysis</p>
            <h3>This audit has not produced a payroll report yet.</h3>
            <p>{failed ? record.run?.progress.message : "Run the audit to read evidence and build the report."}</p>
          </section>}
        </div>

      </div>
    </div>

    {frameFinding ? <PayrollFrameDialog record={record} finding={frameFinding} onClose={() => setFrameFinding(null)} /> : null}

    {reviewFinding ? <PayrollFindingDrawer
      record={record}
      finding={reviewFinding}
      meta={`${payrollFullDate(reviewFinding.date)} · ${range(reviewFinding)} · ${amount(reviewFinding)}`}
      canDecide={canDecide}
      readOnlyNote={readOnlyNote}
      busy={deciding?.key === reviewFinding.key}
      error={decide.error?.message ?? null}
      onClose={closeReview}
      onResolve={(action, correction) => applyFinding(reviewFinding, action, correction)}
    /> : null}

    {pending && pending.reviewId === record.id && (pending.intent.kind === "reopen" ? !writesDisabled && Boolean(record.approval) : canApprove) ? (
      <PayrollDecision record={record} userId={userId} intent={pending.intent} token={pending.token} onClose={() => setPending(null)} />
    ) : null}
  </>;
}

function ExcludedGroup({ title, detail, findings, onFrame, formatTime, empty, collapsed = false }: {
  title: string; detail: string; findings: PayrollFinding[];
  onFrame: (finding: PayrollFinding) => void; formatTime: (ms: number) => string; empty: string; collapsed?: boolean;
}) {
  const total = findings.reduce((sum, finding) => sum + finding.minutes, 0);
  const head = <div className="payroll-rule-head"><div><h3>{title}</h3><p>{detail}</p></div><Pill>{findings.length} · {formatMinutes(total)}</Pill></div>;
  const body = findings.length ? <div className="payroll-rule-table">{findings.map((finding) => {
      const frames = finding.frameSummaryIds ?? [];
      return <div className="payroll-rule-row" key={finding.id}>
        <span>{payrollFullDate(finding.date)}</span>
        <span>{finding.span ? `${formatTime(finding.span.startMs)}–${formatTime(finding.span.endMs)}` : "—"}</span>
        <span>{finding.minutes === 0 && finding.durationMs > 0 ? "Under 1 min" : formatMinutes(finding.minutes)}</span>
        <span>{finding.kind === "break" ? "No frames by policy" : finding.kind === "inactivity"
          ? (frames.length ? <button type="button" className="admin-record-open" onClick={() => onFrame(finding)}>{frames.length} frame{frames.length === 1 ? "" : "s"}</button> : "No linked frames")
          : "Not reviewable by policy"}</span>
      </div>;
    })}</div> : <p className="admin-quiet">{empty}</p>;
  return collapsed ? <details className="payroll-rule"><summary>{head}</summary>{body}</details> : <section className="payroll-rule">{head}{body}</section>;
}

const FRAME_REASON = "Reviewing payroll evidence";

/** Load a finding's linked frames once and keep their object URLs alive for the
 * lifetime of the drawer that opened them. */
function usePayrollFrameUrls(record: PayrollReview, finding: PayrollFinding) {
  const [urls, setUrls] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const live = useRef<string[]>([]);
  const generation = useRef(0);
  const api = desktopPayroll(record.scope.organizationId);
  const summaries = finding.frameSummaryIds ?? [];

  const replace = (next: string[]) => {
    live.current.forEach((url) => URL.revokeObjectURL(url));
    live.current = next;
    setUrls(next);
  };
  const load = async (value: string, request = generation.current) => {
    if (!summaries.length) return;
    const trimmed = value.trim();
    if (!trimmed || busy) return;
    setBusy(true); setError(null);
    const next: string[] = [];
    try {
      for (const summaryId of summaries) {
        const url = URL.createObjectURL(await api.previewFrame(record.id, finding.key, summaryId, trimmed));
        if (request !== generation.current) {
          URL.revokeObjectURL(url);
          next.forEach((created) => URL.revokeObjectURL(created));
          return;
        }
        next.push(url);
      }
      if (request !== generation.current) {
        next.forEach((url) => URL.revokeObjectURL(url));
        return;
      }
      replace(next);
    } catch (issue) {
      next.forEach((url) => URL.revokeObjectURL(url));
      if (request !== generation.current) return;
      replace([]);
      setError((issue as Error).message);
    } finally {
      if (request === generation.current) setBusy(false);
    }
  };
  useEffect(() => {
    const request = generation.current + 1;
    generation.current = request;
    void load(FRAME_REASON, request);
    return () => {
      generation.current += 1;
      live.current.forEach((url) => URL.revokeObjectURL(url));
      live.current = [];
    };
    // The finding key identifies one immutable evidence set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finding.key, record.id]);
  return { urls, busy, error, load };
}

function PayrollFrameGallery({ urls, busy, error }: { urls: string[]; busy: boolean; error: string | null }) {
  const [index, setIndex] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => { if (index >= urls.length) setIndex(0); }, [index, urls.length]);
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.stopPropagation(); setFullscreen(false); }
      if (event.key === "ArrowRight" && urls.length > 1) setIndex((current) => (current + 1) % urls.length);
      if (event.key === "ArrowLeft" && urls.length > 1) setIndex((current) => (current - 1 + urls.length) % urls.length);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [fullscreen, urls.length]);
  const step = (direction: 1 | -1) => setIndex((current) => (current + direction + urls.length) % urls.length);

  return <>
    <div
      className="payroll-frame-stage"
      tabIndex={urls.length > 1 ? 0 : undefined}
      aria-label={urls.length > 1 ? "Evidence frames. Use the arrow keys to move between frames." : undefined}
      onKeyDown={(event) => {
        // The fullscreen viewer owns arrows while it is open; handling them
        // here too would advance two frames per press.
        if (fullscreen) return;
        if (event.key === "ArrowRight" && urls.length > 1) { event.preventDefault(); step(1); }
        if (event.key === "ArrowLeft" && urls.length > 1) { event.preventDefault(); step(-1); }
      }}
    >
      {urls.length
        ? <button type="button" className="payroll-frame-open" onClick={() => setFullscreen(true)} aria-label="Open evidence frame full screen">
          <img src={urls[index]} alt={`Evidence frame ${index + 1} of ${urls.length}`} />
        </button>
        : <p className="payroll-frame-state">{busy ? "Opening frames…" : error ? "Frames could not be opened." : "No frames linked."}</p>}
      {urls.length > 1 ? <>
        <button type="button" className="payroll-frame-nav prev" aria-label="Previous frame" onClick={() => step(-1)}>‹</button>
        <button type="button" className="payroll-frame-nav next" aria-label="Next frame" onClick={() => step(1)}>›</button>
        <span className="payroll-frame-counter">{index + 1} / {urls.length}</span>
      </> : null}
    </div>
    {urls.length > 1 ? <div className="payroll-frame-thumbs" aria-label="Evidence frames">
      {urls.map((url, thumb) => <button key={url} type="button" className={`payroll-frame-thumb${thumb === index ? " is-current" : ""}`} aria-label={`Show frame ${thumb + 1}`} aria-pressed={thumb === index} onClick={() => setIndex(thumb)}><img src={url} alt="" /></button>)}
    </div> : null}
    {fullscreen && urls.length && typeof document !== "undefined" ? createPortal(
      <div className="payroll-frame-fullscreen" role="dialog" aria-modal="true" aria-label="Evidence frame full screen" onClick={() => setFullscreen(false)}>
        <button type="button" className="payroll-frame-fullscreen-close" onClick={() => setFullscreen(false)}>Close</button>
        <img src={urls[index]} alt={`Evidence frame ${index + 1} of ${urls.length} full screen`} onClick={(event) => event.stopPropagation()} />
        {urls.length > 1 ? <>
          <button type="button" className="payroll-frame-nav prev" aria-label="Previous frame" onClick={(event) => { event.stopPropagation(); step(-1); }}>‹</button>
          <button type="button" className="payroll-frame-nav next" aria-label="Next frame" onClick={(event) => { event.stopPropagation(); step(1); }}>›</button>
          <span className="payroll-frame-counter">{index + 1} / {urls.length}</span>
        </> : null}
      </div>, document.body) : null}
  </>;
}

function PayrollFrameDialog({ record, finding, onClose }: { record: PayrollReview; finding: PayrollFinding; onClose: () => void }) {
  const [reason, setReason] = useState(FRAME_REASON);
  const { urls, busy, error, load } = usePayrollFrameUrls(record, finding);
  const summaries = finding.frameSummaryIds ?? [];
  return <Drawer open onClose={onClose} title={`Evidence · ${FINDING_LABELS[finding.kind]}`}
    footer={<AdminButton onClick={onClose} disabled={busy}>Close</AdminButton>}>
    <div className="admin-grid">
      <p className="admin-quiet">{payrollFullDate(finding.date)} · {summaries.length} same-day {summaries.length === 1 ? "frame" : "frames"}. Representative evidence, not a complete gallery; access is logged.</p>
      <PayrollFrameGallery urls={urls} busy={busy} error={error} />
      <label className="admin-field"><span>Access reason</span><input value={reason} maxLength={500} disabled={busy} onChange={(event) => setReason(event.target.value)} placeholder="Why are you reviewing this evidence?" /></label>
      <div><AdminButton onClick={() => void load(reason)} disabled={busy || !reason.trim()}>{busy ? "Opening…" : "Reload with this reason"}</AdminButton></div>
      {error ? <Notice tone="err">{error}</Notice> : null}
    </div>
  </Drawer>;
}

export type FindingResolution = {
  id: string; label: string; detail: string; cta: string;
  action: FindingAction; correction?: PayrollCorrectionCode;
};

/** The bounded choices a reviewer can record for one finding. The drawer shows
 * the consequence of each choice instead of putting two or three buttons on
 * every row in the queue. */
export function findingResolutions(finding: PayrollFinding): FindingResolution[] {
  if (finding.requiredAction === "correct") {
    return payrollCorrectionOptions(finding.kind).map((option) => ({
      id: option.code,
      label: option.label,
      detail: option.detail,
      cta: option.code === "keep_recorded" ? "Keep recorded time" : option.code === "exclude_day" ? "Exclude day" : "Mark as leave",
      action: "corrected",
      correction: option.code,
    }));
  }
  if (finding.requiredAction === "acknowledge" && finding.minutes === 0 && finding.durationMs === 0) {
    return [{
      id: "acknowledged", label: "Acknowledge this finding",
      detail: "Records that you reviewed it. It does not change payable time.",
      cta: "Acknowledge", action: "acknowledged",
    }];
  }
  return [
    {
      id: "payable", label: "Keep this time payable",
      detail: "Approves the interval and leaves it in the recommended payable total.",
      cta: "Approve time", action: "payable",
    },
    {
      id: "excluded", label: "Exclude this time from pay",
      detail: "Rejects the interval and removes it from the recommended payable total.",
      cta: "Exclude time", action: "excluded",
    },
  ];
}

function PayrollFindingDrawer({ record, finding, meta, canDecide, readOnlyNote, busy, error, onClose, onResolve }: {
  record: PayrollReview; finding: PayrollFinding; meta: string; canDecide: boolean; readOnlyNote: string;
  busy: boolean; error: string | null; onClose: () => void;
  onResolve: (action: FindingAction, correction?: PayrollCorrectionCode) => void;
}) {
  const options = findingResolutions(finding);
  const [selected, setSelected] = useState(options[0]?.id ?? "");
  const choice = options.find((option) => option.id === selected) ?? options[0];
  const summaries = finding.frameSummaryIds ?? [];
  const frames = usePayrollFrameUrls(record, finding);

  return <Drawer
    open
    onClose={onClose}
    title={`Review · ${FINDING_LABELS[finding.kind]}`}
    width={640}
    footer={<>
      <AdminButton onClick={onClose} disabled={busy}>Close</AdminButton>
      <AdminButton variant="primary" disabled={!canDecide || busy || !choice} onClick={() => choice && onResolve(choice.action, choice.correction)}>
        {busy ? "Saving…" : choice?.cta ?? "Apply"}
      </AdminButton>
    </>}
  >
    <div className="admin-grid payroll-review">
      <div className="payroll-review-meta">
        <Pill tone={finding.requiredAction === "correct" ? "err" : "warn"}>{statusLabel(finding.status)}</Pill>
        <span>{meta}</span>
      </div>
      <p className="payroll-review-reason">{finding.reason}</p>

      {summaries.length ? <section className="payroll-review-frames" aria-labelledby="payroll-review-frames-title">
        <div className="payroll-review-frame-head">
          <h3 id="payroll-review-frames-title">Evidence frames</h3>
          <span>{summaries.length} same-day {summaries.length === 1 ? "frame" : "frames"}</span>
        </div>
        <PayrollFrameGallery urls={frames.urls} busy={frames.busy} error={frames.error} />
        <p className="admin-quiet">Representative evidence, not a complete gallery. Opening frames is logged.</p>
      </section> : null}

      <PayrollSources organizationId={record.scope.organizationId} reviewId={record.id} citations={finding.citations} labels={record.sourceLabels} />

      <fieldset className="payroll-review-choices">
        <legend>{finding.requiredAction === "correct" ? "Choose a correction" : "Choose a resolution"}</legend>
        {options.map((option) => <label key={option.id} className="payroll-review-choice" data-selected={choice?.id === option.id || undefined}>
          <input
            type="radio"
            name={`resolution-${finding.key}`}
            value={option.id}
            checked={choice?.id === option.id}
            disabled={!canDecide || busy}
            onChange={() => setSelected(option.id)}
          />
          <span><b>{option.label}</b><small>{option.detail}</small></span>
        </label>)}
      </fieldset>

      {!canDecide ? <Notice tone="warn">{readOnlyNote}</Notice> : null}
      {error ? <Notice tone="err">{error}</Notice> : null}
    </div>
  </Drawer>;
}

function PayrollDecision({ record, userId, intent, token, onClose }: { record: PayrollReview; userId: string; intent: Intent; token: PayrollReview["token"]; onClose: () => void }) {
  const [note, setNote] = useState("");
  const request = useRef<{ note: string; key: string } | null>(null);
  const api = desktopPayroll(record.scope.organizationId);
  const keys = desktopPayrollKey(record.scope.organizationId, userId);
  const cache = useQueryClient();
  const changed = token.rowVersion !== record.token.rowVersion || token.sourceHash !== record.token.sourceHash
    || token.analysisRevision !== record.token.analysisRevision;
  const title = intent.kind === "approve" ? "Approve payable hours" : "Reopen payroll review";
  const needsReason = intent.kind === "reopen";
  const decision = useMutation({
    mutationFn: async (reason: string) => {
      if (request.current?.note !== reason) request.current = { note: reason, key: crypto.randomUUID() };
      const command = { ...token, requestKey: request.current.key };
      if (intent.kind === "approve") return api.approve(record.id, { ...command, note: reason });
      return api.reopen(record.id, { ...command, reason });
    },
    onSuccess: async () => { await cache.invalidateQueries({ queryKey: keys }); onClose(); },
  });
  return <Drawer open onClose={() => { if (!decision.isPending) onClose(); }} title={title}
    footer={<>
      <AdminButton disabled={decision.isPending} onClick={onClose}>Cancel</AdminButton>
      <AdminButton variant="primary" disabled={decision.isPending || changed || (needsReason && !note.trim())} onClick={() => decision.mutate(needsReason ? note.trim() : "")}>{decision.isPending ? "Saving…" : title}</AdminButton>
    </>}>
    <div className="admin-grid">
      <p>{intent.kind === "approve" ? `Approve ${formatMinutes(record.totals.recommended)} and create an immutable receipt.`
        : "The existing receipt is kept. The review will need a new approval."}</p>
      {changed ? <Notice tone="warn">The review changed. Close this dialog and check the latest record before trying again.</Notice> : null}
      {needsReason ? <label className="admin-field"><span>Reason</span><input value={note} maxLength={500} disabled={decision.isPending} onChange={(event) => setNote(event.target.value)} /></label> : null}
      {decision.error ? <Notice tone="err">{decision.error.message}</Notice> : null}
    </div>
  </Drawer>;
}
