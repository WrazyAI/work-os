import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Camera, ChevronDown, ChevronLeft, ChevronRight, Clock3 } from "lucide-react";
import type { PayrollFinding, PayrollReview, PayrollUsageStatus } from "@wrazy/work-os-shared/payroll/contracts";
import { groupBreakFindings } from "@wrazy/work-os-shared/payroll/break-groups";
import { ADMIN_DETAIL_STALE_MS, statusLabel } from "../data";
import { Notice } from "../ui";
import { desktopPayroll, desktopPayrollKey } from "./api";
import { pageScroller, recordState, useCloseIfGone } from "../sectionMemory";
import { PayrollPanel, useSendOnce } from "./parts";
import { CoverPicture } from "./PayrollArt";
import { FINDING_LABELS, PayrollFindingDrawer, PayrollFrameDialog, type FindingAction } from "./PayrollFindingReview";
import { describeDay, firstWorkedDay, PayrollHours, reportDays } from "./PayrollHours";
import { PayrollAuditSkeleton, PayrollProgress } from "./PayrollProgress";
import { PayrollUseControl } from "./PayrollUseControl";
import { PayrollWeekBriefCard } from "./PayrollWeekBriefCard";
import { Button, IconButton } from "../../ui/Button";
import { Tabs } from "../../ui/Choice";
import { formatWorkOsDay, formatWorkOsRange, formatWorkOsTime, formatWorkOsDateTime, formatWorkOsDuration } from "../../dateFormat";

type Intent = { kind: "approve" } | { kind: "reopen" };
/** This audit's place in the list it was opened from. */
export type AuditWalk = {
  /** Null once a decision has moved the audit out of the list's filter. */
  position: number | null; total: number; error: string | null;
  previous: boolean; next: boolean; step: (direction: 1 | -1) => void;
};

/** One audit as a timecard: a printed cover, its place in the list, then the
 * report. The cover comes from the row that was opened, so it is there at once
 * and nothing moves when the report arrives under it. */
export function PayrollAuditDetail({ organizationId, userId, reviewId, personId, name, payDate, window: opened, section = "payroll-hours", onSection, arrive = "back", walk = null, onBack, onGone }: {
  organizationId: string; userId: string; reviewId: string; personId: string; name: string; payDate: string;
  window?: { from: string; through: string };
  section?: string; onSection?: (section: string) => void;
  arrive?: "back" | "previous" | "next"; walk?: AuditWalk | null; onBack: () => void;
  /** Set for an audit reopened from memory: it closes quietly if it was deleted. */
  onGone?: () => void;
}) {
  const page = useRef<HTMLDivElement>(null);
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
  useCloseIfGone(!!onGone, reviewId, recordState(review), () => onGone?.());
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
  const sendRestart = useSendOnce<void>(restart.mutateAsync);
  // Walking the list keeps focus on the control in use; at the end of the list
  // that control is disabled, so focus falls back to the way out.
  useEffect(() => {
    const target = page.current?.querySelector<HTMLButtonElement>(`[data-arrive="${arrive}"]:not(:disabled)`)
      ?? page.current?.querySelector<HTMLButtonElement>('[data-arrive="back"]');
    target?.focus({ preventScroll: true });
    // Only on arrival: later renders must not move focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const record = review.data;
  const mine = Boolean(record && record.scope.organizationId === organizationId && record.scope.personId === personId);
  const shown = mine ? record : undefined;
  const revision = shown?.token.analysisRevision ?? 0;
  const dates = shown?.period ?? opened;
  const paid = shown?.period.payDate ?? payDate;
  return <div className="dk pr" ref={page}>
    <Button kind="quiet" icon={ArrowLeft} data-arrive="back" onClick={onBack}>All audits</Button>
    <span className="sr-only" role="status">{review.isPending ? "Loading payroll audit" : ""}</span>
    <article className="pr-card" aria-label={`Payroll audit for ${name}`}>
      <header className="pr-cover">
        <div>
          <p className="pr-cover-state"><Clock3 size={16} aria-hidden />
            {!shown ? review.isPending ? "Opening audit" : "Audit unavailable"
              : running ? revision > 0 ? "Re-analyzing" : "Analyzing" : statusLabel(shown.status)}
            {revision > 0 && !running ? <span>Revision {revision}</span> : null}
          </p>
          <h2>{name}</h2>
          {dates ? <p>{formatWorkOsRange(dates.from, dates.through)}</p> : null}
        </div>
        <CoverPicture personId={personId} name={name} />
      </header>
      <div className="pr-walk">
        <b>Pay date · {formatWorkOsDay(paid)}</b>
        {walk ? <div role="group" aria-label="Audits in this list">
          <IconButton icon={ChevronLeft} label="Previous audit" data-arrive="previous" disabled={!walk.previous} onClick={() => walk.step(-1)} />
          <span aria-live="polite">{walk.position ? <><span className="sr-only">Audit </span>{walk.position} / {walk.total}</> : `${walk.total} in this list`}</span>
          <IconButton icon={ChevronRight} label="Next audit" data-arrive="next" disabled={!walk.next} onClick={() => walk.step(1)} />
        </div> : null}
      </div>
      {walk?.error ? <Notice tone="err">{walk.error}</Notice> : null}
      {review.isPending ? <PayrollAuditSkeleton label="Loading payroll audit" /> : null}
      {review.error ? <Notice tone="err" action={<Button kind="quiet" onClick={() => void review.refetch()}>Retry</Button>}>{review.error.message}</Notice> : null}
      {shown ? <AuditRecord key={`${shown.id}:${revision}`} record={shown} userId={userId}
        section={section} onSection={onSection}
        writesDisabled={Boolean(review.error) || restart.isPending} onRestart={() => sendRestart()} restarting={restart.isPending} restartError={restart.error?.message} />
        : record ? <Notice tone="err">This audit does not belong to the selected workspace and employee.</Notice> : null}
    </article>
  </div>;
}

function isRunning(record: PayrollReview | undefined) {
  return record?.run?.progress.status === "queued" || record?.run?.progress.status === "running";
}

function AuditRecord({ record, userId, section, onSection, writesDisabled, onRestart, restarting, restartError }: {
  record: PayrollReview; userId: string; section: string; onSection?: (section: string) => void;
  writesDisabled: boolean; onRestart: () => void; restarting: boolean; restartError?: string;
}) {
  const [pending, setPending] = useState<{ intent: Intent; reviewId: string; token: PayrollReview["token"] } | null>(null);
  const [deciding, setDeciding] = useState<{ key: string; action: FindingAction } | null>(null);
  const [usageBusy, setUsageBusy] = useState(false);
  const [attentionPage, setAttentionPage] = useState(0);
  const [view, setView] = useState(section);
  const [chosenDay, setChosenDay] = useState<string | null>(null);
  const [openDays, setOpenDays] = useState<ReadonlySet<string>>(new Set());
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
  const sendCancel = useSendOnce<void>(cancel.mutateAsync);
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
  const sendDecision = useSendOnce(decide.mutateAsync);
  const applyFinding = (finding: PayrollFinding, action: FindingAction, correction?: string) => {
    if (decide.isPending) return;
    setDeciding({ key: finding.key, action });
    sendDecision({ finding, action, correction });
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
  const sendUsage = useSendOnce(attest.mutateAsync);
  const applyUsage = (status: PayrollUsageStatus) => {
    if (attest.isPending) return;
    setUsageBusy(true);
    sendUsage(status);
  };
  const time = (ms: number) => Number.isFinite(ms)
    ? formatWorkOsTime(ms, record.period.timezone, "Unavailable")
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
  const dates = useMemo(() => reportDays(record.period, days.data?.items ?? []), [record.period, days.data]);
  const day = dates.some(({ date }) => date === chosenDay) ? chosenDay : firstWorkedDay(dates);
  const framed = inactivity.filter((finding) => (finding.frameSummaryIds?.length ?? 0) > 0).slice(0, 5);
  const range = (finding: PayrollFinding) => finding.span
    ? `${time(finding.span.startMs)}–${time(finding.span.endMs)}`
    : "All day";
  const amount = (finding: PayrollFinding) => finding.minutes === 0 && finding.durationMs > 0 ? "Under 1 min" : formatWorkOsDuration(finding.minutes);
  const approvalHint = record.approval ? null
    : stale ? "Evidence changed after the last analysis. Re-analyze before approving."
      : record.totals.held ? `Resolve ${formatWorkOsDuration(record.totals.held)} of held time before approving.`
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
    const scroller = pageScroller();
    const rect = tabs?.getBoundingClientRect();
    const containerTop = Math.max(0, scroller.getBoundingClientRect().top);
    const viewport = scroller.clientHeight;
    const stuck = rect ? rect.top <= containerTop + 1 : false;
    // In the stacked narrow layout the tab row sits below the rail cards. A
    // tab press there should bring its view into view, not leave it below the
    // fold; in the wide layout the cover stays put.
    const belowFold = rect ? rect.top > containerTop + viewport * 0.6 : false;
    const shouldScroll = stuck || belowFold;
    setView(id);
    onSection?.(id);
    if (!shouldScroll) return;
    window.requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ block: "start" });
    });
  };
  const openDay = () => {
    if (!day) return;
    setOpenDays((current) => new Set(current).add(day));
    setView("payroll-daily");
    onSection?.("payroll-daily");
    window.requestAnimationFrame(() => {
      const row = document.getElementById(`payroll-day-${day}`);
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "nearest" });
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

  const payable = record.approval ? record.totals.approved : record.totals.recommended;
  const payableLabel = record.approval ? "Approved payable" : "Estimated payable";
  const panel = (id: string) => ({ id, role: "tabpanel", "aria-labelledby": `${id}-tab`, tabIndex: 0 as const, className: "pr-panel-body" });
  const loadFailed = (query: { error: Error | null; refetch: () => unknown }, what: string) => query.error
    ? <Notice tone="err" action={<Button kind="quiet" onClick={() => void query.refetch()}>Retry</Button>}>{what} could not be loaded. {query.error.message}</Notice> : null;
  const rebuild = record.approval ? null : <Button kind={stale || failed || revision < 1 ? "primary" : "secondary"} disabled={writesDisabled} onClick={onRestart}>
    {restarting ? "Starting…" : revision > 0 ? "Re-analyze" : "Run audit"}
  </Button>;

  return <>
    <div className="pr-notices">
      {failed ? <Notice tone="warn">{revision > 0
        ? `The latest re-analysis did not finish. The published analysis is unchanged. ${record.run?.progress.message ?? ""}`
        : `This audit did not finish. Run it again to try once more. ${record.run?.progress.message ?? ""}`}</Notice> : null}
      {cancel.error ? <Notice tone="err">{cancel.error.message}</Notice> : null}
      {!running && stale ? <Notice tone="warn">{record.approval ? "The approved receipt is unchanged. Evidence changed after approval." : "Evidence changed. Re-analyze before recording decisions."}</Notice> : null}
      {restartError ? <Notice tone="err">{restartError}</Notice> : null}
      {attest.error ? <Notice tone="err">{attest.error.message}</Notice> : null}
    </div>

    <div className="pr-grid" data-state={running ? "running" : record.status}>
      <aside className="pr-rail" aria-label="Payroll report actions">
        <section className="pr-review" aria-labelledby="payroll-review-title">
          <h3 id="payroll-review-title">Review</h3>
          {running ? <>
            <p>Nothing to decide until the analysis finishes.</p>
            {record.run ? <Button disabled={writesDisabled || cancel.isPending} onClick={() => sendCancel()}>{cancel.isPending ? "Canceling…" : "Cancel analysis"}</Button> : null}
          </> : revision < 1 ? <>
            <p>{failed ? "Nothing was published for this window." : "This window has not been analyzed yet."}</p>
            {rebuild}
          </> : record.approval ? <>
            <p className="pr-receipt"><b>Approved {formatWorkOsDateTime(record.approval.approvedAt, record.period.timezone, { fallback: "Unavailable" })}</b>
              Receipt {record.approval.snapshotHash.slice(0, 12)}. Reopening does not change this receipt.</p>
            <Button disabled={writesDisabled} onClick={() => setIntent({ kind: "reopen" })}>Reopen with reason</Button>
          </> : <>
            {record.blockers.length ? <ul className="pr-blockers">{record.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul> : null}
            <p>{canApprove ? "Approving saves a receipt for this revision that cannot be changed." : approvalHint ?? "Finish the review before approving."}</p>
            {!canApprove && !stale && attention.length ? <Button kind="primary" onClick={() => focusView("payroll-findings")}>Review {attention.length} finding{attention.length === 1 ? "" : "s"}</Button> : null}
            <Button kind={canApprove ? "confirm" : "secondary"} disabled={!canApprove || writesDisabled} onClick={() => setIntent({ kind: "approve" })}>Approve payable hours</Button>
            {rebuild}
          </>}
        </section>
        {!running && revision > 0 ? <div className="pr-rail-more">
          <PayrollUseControl record={record} onAttest={applyUsage} busy={usageBusy || writesDisabled || running} />
          <section className="pr-facts-list" aria-labelledby="payroll-details-title">
            <h3 id="payroll-details-title">Review details</h3>
            <dl>
              <div><dt>Revision</dt><dd>{revision}</dd></div>
              {record.recapStats ? <>
                <div><dt>Recaps by employee</dt><dd>{record.recapStats.employeeReviewed}</dd></div>
                <div><dt>Recaps by system</dt><dd>{record.recapStats.autoApproved}</dd></div>
                <div data-tone={record.recapStats.pending ? "warn" : undefined}><dt>Recaps pending</dt><dd>{record.recapStats.pending}</dd></div>
              </> : null}
              {record.providerVerifiedAt ? <div className="is-wide"><dt>Evidence checked</dt><dd>{formatWorkOsDateTime(record.providerVerifiedAt, record.period.timezone, { fallback: "Unavailable" })}</dd></div> : null}
              <div className="is-wide"><dt>Kept until</dt><dd>{formatWorkOsDay(record.retentionExpiresAt)}</dd></div>
            </dl>
          </section>
        </div> : null}
      </aside>

      <div className="pr-main">
        {running ? <>
          <PayrollProgress record={record} />
          <PayrollAuditSkeleton />
        </> : revision > 0 ? <>
          <div id="payroll-report-tabs" className="pr-tabs"><Tabs label="Payroll report views" panelPrefix="payroll" items={reportSections.map((item) => ({ ...item, id: item.id.replace("payroll-", "") }))} value={activeView.replace("payroll-", "")} onChange={(id) => selectView(`payroll-${id}`)} /></div>

          {activeView === "payroll-hours" ? <section {...panel("payroll-hours")}>
            <div className="pr-total">
              <div><h3>{payableLabel}</h3><strong>{formatWorkOsDuration(payable)}</strong></div>
              <p><span>Recorded</span><b>{formatWorkOsDuration(record.totals.recorded)}</b></p>
            </div>
            <div className="pr-facts">
              <button type="button" onClick={() => focusView("payroll-findings")}>{findings.isSuccess ? `${attention.length} of ${allFindings.length} flags to review` : findings.error ? "Flags unavailable" : "Loading flags"}<ArrowRight size={15} aria-hidden /></button>
              <button type="button" onClick={() => focusView("payroll-excluded")}>{findings.isSuccess ? `${formatWorkOsDuration(excludedMinutes)} excluded by rule` : findings.error ? "Exclusions unavailable" : "Loading exclusions"}<ArrowRight size={15} aria-hidden /></button>
              <button type="button" onClick={() => focusView("payroll-daily")}>{days.isSuccess ? `${dayItems.length} day${dayItems.length === 1 ? "" : "s"} on record` : days.error ? "Days unavailable" : "Loading days"}<ArrowRight size={15} aria-hidden /></button>
            </div>
            {days.isPending ? <PayrollAuditSkeleton label="Loading daily hours" /> : loadFailed(days, "Daily hours")
              ?? (dayItems.length ? <PayrollHours record={record} days={dates} selected={day} onSelect={setChosenDay} onOpenDay={openDay} />
                : <p className="pr-empty">No daily hours were saved for this period.</p>)}
          </section> : null}

          {activeView === "payroll-findings" ? <section {...panel("payroll-findings")}>
            <SectionHead id="payroll-findings" title="Needs a decision">
              {findings.isSuccess ? <><b>{formatWorkOsDuration(payable)} payable</b> · {attention.length} of {allFindings.length} flags to review</> : findings.error ? "Findings unavailable" : "Loading findings…"}
            </SectionHead>
            {loadFailed(findings, "Findings")}
            {findings.isPending ? <PayrollAuditSkeleton label="Loading findings" /> : null}
            {findings.isSuccess && !canDecide && attention.length ? <p className="pr-note">{readOnlyNote}</p> : null}
            {attention.length ? <ul className="pr-findings">
              {attention.slice(firstAttention, lastAttention).map((finding) => <li key={finding.id} aria-busy={deciding?.key === finding.key || undefined}>
                <div>
                  <h4>{FINDING_LABELS[finding.kind]}{finding.minutes || finding.durationMs ? ` · ${amount(finding)}` : ""}
                    {finding.status === "needs_correction" ? <span className="pr-tag" data-tone="err">{statusLabel(finding.status)}</span> : null}</h4>
                  <small>{formatWorkOsDay(finding.date)} · {range(finding)}</small>
                  <p>{finding.reason}</p>
                </div>
                <Button aria-label={`Review ${FINDING_LABELS[finding.kind]} on ${formatWorkOsDay(finding.date)}`} onClick={() => openReview(finding)}>Review</Button>
              </li>)}
            </ul> : findings.isSuccess ? <p className="pr-empty">Nothing needs a decision.</p> : null}
            {attention.length > pageSize ? <div className="pr-pages">
              <span role="status">{firstAttention + 1}–{lastAttention} of {attention.length} findings</span>
              <Button icon={ChevronLeft} disabled={firstAttention === 0} onClick={() => setAttentionPage(firstAttention / pageSize - 1)}>Previous</Button>
              <Button trailingIcon={ChevronRight} disabled={lastAttention === attention.length} onClick={() => setAttentionPage(firstAttention / pageSize + 1)}>Next</Button>
            </div> : null}
            {lowEvidence.length ? <p className="pr-note">Low evidence on {lowEvidence.length} {lowEvidence.length === 1 ? "day" : "days"}: {lowEvidence.map((finding) => formatWorkOsDay(finding.date)).join(", ")}. Review the individual gaps to change payable time.</p> : null}
          </section> : null}

          {activeView === "payroll-excluded" ? <section {...panel("payroll-excluded")}>
            <SectionHead id="payroll-excluded" title="Excluded by rule">
              {findings.isSuccess ? `${excludedCount} intervals · ${formatWorkOsDuration(excludedMinutes)} removed from pay` : findings.error ? "Exclusions unavailable" : "Loading exclusions"}
            </SectionHead>
            {loadFailed(findings, "Exclusions")}
            {findings.isPending ? <PayrollAuditSkeleton label="Loading exclusions" /> : null}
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
            </> : null}
          </section> : null}

          {activeView === "payroll-evidence" && framed.length ? <section {...panel("payroll-evidence")}>
            <SectionHead id="payroll-evidence" title="Screenshots">Linked to excluded inactivity. Opening one needs a reason.</SectionHead>
            <ul className="pr-evidence-list">
              {framed.map((finding) => <li key={finding.id}><button type="button" onClick={() => setFrameFinding(finding)}>
                <Camera size={18} aria-hidden />
                <span><b>{formatWorkOsDay(finding.date)}</b><small>{range(finding)} · {amount(finding)} of inactivity</small></span>
                <span>Open {finding.frameSummaryIds?.length ?? 0} screenshot{finding.frameSummaryIds?.length === 1 ? "" : "s"}<ArrowRight size={15} aria-hidden /></span>
              </button></li>)}
            </ul>
            <p className="pr-note">Your reason is recorded. Consent, expiry and sensitive content are checked again before a screenshot opens.</p>
          </section> : null}

          {activeView === "payroll-daily" ? <section {...panel("payroll-daily")}>
            <SectionHead id="payroll-daily" title="Daily breakdown">Times in {record.period.timezone.replaceAll("_", " ")}</SectionHead>
            {days.isPending ? <PayrollAuditSkeleton label="Loading daily breakdown" /> : null}
            {loadFailed(days, "Daily breakdown")}
            {days.isSuccess && dayItems.length === 0 ? <p className="pr-empty">No daily records were saved.</p> : null}
            {dayItems.length ? <div className="pr-days">
              <div className="pr-days-head" aria-hidden="true"><span>Date</span><span>Payable</span><span>Recorded</span><span>Not paid</span></div>
              {dayItems.map((item) => {
                const open = openDays.has(item.date);
                const flags = attention.filter((finding) => finding.date === item.date);
                const unpaid = item.minutes.break + item.minutes.inactivity + item.minutes.outside + item.minutes.manualExcluded;
                return <div className="pr-day" key={item.date} data-selected={item.date === day || undefined}>
                  <button type="button" id={`payroll-day-${item.date}`} aria-expanded={open} aria-controls={`payroll-day-${item.date}-detail`}
                    aria-label={describeDay({ date: item.date, day: item })}
                    onClick={() => {
                      setChosenDay(item.date);
                      setOpenDays((current) => { const next = new Set(current); if (!next.delete(item.date)) next.add(item.date); return next; });
                    }}>
                    <span><b>{formatWorkOsDay(item.date)}</b>{flags.length || item.minutes.held ? <small>{[flags.length ? `${flags.length} to review` : "", item.minutes.held ? `${formatWorkOsDuration(item.minutes.held)} held` : ""].filter(Boolean).join(" · ")}</small> : null}</span>
                    <span><small>Payable</small><b>{formatWorkOsDuration(item.minutes.recommended)}</b></span>
                    <span><small>Recorded</small>{formatWorkOsDuration(item.minutes.recorded)}</span>
                    <span><small>Not paid</small>{formatWorkOsDuration(unpaid)}</span>
                    <ChevronDown size={17} aria-hidden />
                  </button>
                  <div className="pr-day-detail" id={`payroll-day-${item.date}-detail`} hidden={!open}>
                    <dl>
                      <div><dt>Unpaid break</dt><dd>{formatWorkOsDuration(item.minutes.break)}</dd></div>
                      <div><dt>Verified inactivity</dt><dd>{formatWorkOsDuration(item.minutes.inactivity)}</dd></div>
                      <div><dt>Outside shift</dt><dd>{formatWorkOsDuration(item.minutes.outside)}</dd></div>
                      <div><dt>Held</dt><dd>{formatWorkOsDuration(item.minutes.held)}</dd></div>
                      <div><dt>Manual exclusions</dt><dd>{formatWorkOsDuration(item.minutes.manualExcluded)}</dd></div>
                    </dl>
                    {item.evidence ? <p>{item.evidence.sessions.length} session{item.evidence.sessions.length === 1 ? "" : "s"}, {item.evidence.sampledFrames} screenshot{item.evidence.sampledFrames === 1 ? "" : "s"} analyzed.</p> : null}
                    {item.evidence?.sessions.length ? <ul className="pr-list">{item.evidence.sessions.map((session, index) => (
                      <li key={index}>Session {index + 1}: {session.recorded ? `${time(session.recorded.startMs)} to ${time(session.recorded.endMs)}` : "Recorded time unavailable"}</li>
                    ))}</ul> : null}
                    {item.blockers.length ? <ul className="pr-blockers">{item.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul> : null}
                    {flags.map((finding) => <Button kind="quiet" trailingIcon={ArrowRight} key={finding.id} onClick={() => openReview(finding)}>Review {FINDING_LABELS[finding.kind].toLowerCase()}</Button>)}
                  </div>
                </div>;
              })}
            </div> : null}
          </section> : null}

          {activeView === "payroll-briefs" ? <section {...panel("payroll-briefs")}>
            <SectionHead id="payroll-briefs" title="Weekly briefs">Grounded in recaps and evidence. This is not a productivity score.</SectionHead>
            {record.briefs.map((brief) => (
              <PayrollWeekBriefCard key={brief.week} organizationId={org} reviewId={record.id} brief={brief} period={record.period} sourceLabels={record.sourceLabels} />
            ))}
          </section> : null}

          {activeView === "payroll-apps" ? <section {...panel("payroll-apps")}>
            <SectionHead id="payroll-apps" title="Apps and sites">{formatWorkOsDuration(Math.round(appTotal / 60_000))} observed · Worktivity · context only</SectionHead>
            <ul className="pr-apps">
              {[...topApps.map((app) => ({ name: app.name, ms: app.durationMs })), ...(otherApps.length ? [{ name: `Other (${otherApps.length} app${otherApps.length === 1 ? "" : "s"})`, ms: otherMs }] : [])].map((app, index) => <li key={`${app.name}-${index}`}>
                <span>{app.name}</span>
                <i aria-hidden="true"><b style={{ width: `${Math.max(1, (app.ms / appMax) * 100)}%` }} /></i>
                <span>{formatWorkOsDuration(Math.round(app.ms / 60_000))} · {Math.round((app.ms / Math.max(1, appTotal)) * 100)}%</span>
              </li>)}
            </ul>
            <p className="pr-note">App time never changes payable hours.{record.apps && !record.apps.complete ? " App coverage is incomplete for this period." : ""}</p>
          </section> : null}
        </> : <section className="pr-empty">
          <h3>This audit has not produced a payroll report yet.</h3>
          <p>{failed ? record.run?.progress.message : "Run the audit to read evidence and build the report."}</p>
        </section>}
      </div>
    </div>

    {frameFinding ? <PayrollFrameDialog record={record} finding={frameFinding} onClose={() => setFrameFinding(null)} /> : null}

    {reviewFinding ? <PayrollFindingDrawer
      record={record}
      finding={reviewFinding}
      meta={`${formatWorkOsDay(reviewFinding.date)} · ${range(reviewFinding)} · ${amount(reviewFinding)}`}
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
  const head = <><span><b>{title}</b><small>{detail}</small></span><em>{findings.length ? `${findings.length} · ${formatWorkOsDuration(total)}` : "None"}</em></>;
  const body = findings.length ? <div className="pr-rule-rows">{findings.map((finding) => {
      const frames = finding.frameSummaryIds ?? [];
      return <div key={finding.id}>
        <span>{formatWorkOsDay(finding.date)}</span>
        <span>{finding.span ? `${formatTime(finding.span.startMs)}–${formatTime(finding.span.endMs)}` : "—"}</span>
        <b>{finding.minutes === 0 && finding.durationMs > 0 ? "Under 1 min" : formatWorkOsDuration(finding.minutes)}</b>
        {finding.kind === "inactivity" && frames.length
          ? <Button kind="quiet" aria-label={`Open ${frames.length} ${frames.length === 1 ? "screenshot" : "screenshots"} for ${formatWorkOsDay(finding.date)}`} onClick={() => onFrame(finding)}>{frames.length} screenshot{frames.length === 1 ? "" : "s"}</Button>
          : <small>{finding.kind === "break" ? "No screenshots for breaks" : finding.kind === "inactivity" ? "No linked screenshots" : "Not reviewable by policy"}</small>}
      </div>;
    })}</div> : <p className="pr-note">{empty}</p>;
  return collapsed && findings.length
    ? <details className="pr-rule"><summary>{head}<ChevronDown size={17} aria-hidden /></summary>{body}</details>
    : <section className="pr-rule"><header>{head}</header>{body}</section>;
}

function SectionHead({ id, title, children }: { id: string; title: string; children?: ReactNode }) {
  return <header className="pr-section-head"><h3 id={`${id}-title`}>{title}</h3>{children ? <p>{children}</p> : null}</header>;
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
  const send = useSendOnce(decision.mutateAsync);
  return <PayrollPanel confirm open onClose={() => { if (!decision.isPending) onClose(); }} title={title}
    footer={<div className="dk-foot">
      <Button disabled={decision.isPending} onClick={onClose}>Cancel</Button>
      <Button kind="primary" disabled={decision.isPending || changed || (needsReason && !note.trim())} onClick={() => send(needsReason ? note.trim() : "")}>{decision.isPending ? "Saving…" : title}</Button>
    </div>}>
    <div className="pr-stack">
      <p>{intent.kind === "approve" ? `Approve ${formatWorkOsDuration(record.totals.recommended)} and create an immutable receipt.`
        : "The existing receipt is kept. The review will need a new approval."}</p>
      {changed ? <Notice tone="warn">The review changed. Close this dialog and check the latest record before trying again.</Notice> : null}
      {needsReason ? <label className="pr-field"><span>Reason</span><input value={note} maxLength={500} disabled={decision.isPending} onChange={(event) => setNote(event.target.value)} /></label> : null}
      {decision.error ? <Notice tone="err">{decision.error.message}</Notice> : null}
    </div>
  </PayrollPanel>;
}
