import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, BriefcaseBusiness, Plus } from "lucide-react";
import { currentPayrollWindowForDate, payrollIsStandardWindow, payrollPayDateForThrough, payrollStandardWindow, payrollWindowDayCount } from "@wrazy/work-os-shared/payroll/window";
import { payrollDateRange, payrollFullDate } from "@wrazy/work-os-shared/payroll/dates";
import type { PayrollAuditFilters, PayrollAuditPage, PayrollAuditRow, PayrollReviewStatus } from "@wrazy/work-os-shared/payroll/contracts";
import { ADMIN_STALE_MS, statusLabel } from "../data";
import { AdminButton, AdminCard, AdminControls, AdminControlsGroup, AdminRowsSkeleton, Avatar, Drawer, Empty, Notice, Pill, SelectField, TextField } from "../ui";
import { desktopPayroll, desktopPayrollKey } from "./api";
import { PayrollAuditDetail } from "./PayrollAuditDetail";
import { PayrollDeleteControl, type PayrollDeleteStage } from "./PayrollDeleteControl";

export function defaultPayDate() {
  const date = new Date();
  const today = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return currentPayrollWindowForDate(today).payDate;
}

/** A retry after a transport failure must not queue a second audit. The key is
 * reused only for the same employee and the same window until the server
 * accepts the submission; changing either starts a fresh request. */
export function auditRequestKey(previous: { personId: string; from: string; through: string; key: string } | null, input: {
  personId: string; from: string; through: string;
}) {
  return previous?.personId === input.personId && previous.from === input.from && previous.through === input.through
    ? previous
    : { ...input, key: crypto.randomUUID() };
}

type StartedAudit = { reviewId: string; personId: string; name: string; payDate: string };
type Selection = { reviewId: string; personId: string; name: string; payDate: string };

const STATUS_OPTIONS = [
  { value: "needs_review", label: "Needs review" }, { value: "approved", label: "Approved" },
  { value: "analyzing", label: "Analyzing" }, { value: "ready", label: "Ready" },
  { value: "draft", label: "Draft" }, { value: "reopened", label: "Reopened" },
  { value: "failed", label: "Failed" }, { value: "stale", label: "Stale" },
];

function analysisTone(status: string | null | undefined) {
  if (status === "done") return "ok";
  if (status === "failed") return "err";
  return status ? "warn" : "quiet";
}

/** The retained-audit history is the companion's single payroll page: one row
 * per audit window across every pay period. The browser workspace also keeps a
 * pay-period roster, but the two lists answer the same question for a desktop
 * operator, so the companion drops the duplicate view and its view toggle. */
export default function PayrollPage({ organizationId, userId }: {
  organizationId: string; userId: string;
}) {
  const [payDate] = useState(defaultPayDate);
  const [newAudit, setNewAudit] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditQuery, setAuditQuery] = useState("");
  const [auditStatus, setAuditStatus] = useState<PayrollReviewStatus | "">("");
  const [auditFrom, setAuditFrom] = useState("");
  const [auditThrough, setAuditThrough] = useState("");
  const [armed, setArmed] = useState<{ reviewId: string; stage: Exclude<PayrollDeleteStage, 0> } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteAnnouncement, setDeleteAnnouncement] = useState("");
  const cursor = cursors.at(-1) ?? null;
  const api = desktopPayroll(organizationId);
  const keys = desktopPayrollKey(organizationId, userId);
  const cache = useQueryClient();
  const auditKey = [...keys, "audits", auditQuery, auditStatus, auditFrom, auditThrough, cursor] as const;
  useEffect(() => {
    const timer = setTimeout(() => setAuditQuery(auditSearch.trim()), 250);
    return () => clearTimeout(timer);
  }, [auditSearch]);
  const auditFilters: PayrollAuditFilters = {
    q: auditQuery || null, status: auditStatus || null, from: auditFrom || null, through: auditThrough || null,
  };
  const auditRangeError = auditFrom && auditThrough && auditFrom > auditThrough
    ? "The period end must not precede the period start." : null;
  const audits = useQuery({
    queryKey: auditKey,
    queryFn: ({ signal }) => api.audits(auditFilters, cursor, signal),
    enabled: !auditRangeError,
    staleTime: ADMIN_STALE_MS,
    retry: false,
  });
  const auditRows = audits.data?.items ?? [];
  const auditFiltered = Boolean(auditQuery || auditSearch.trim() || auditStatus || auditFrom || auditThrough);
  const clearAuditFilters = () => {
    setAuditSearch(""); setAuditQuery(""); setAuditStatus(""); setAuditFrom(""); setAuditThrough("");
    setCursors([null]);
  };

  async function removeAudit(row: PayrollAuditRow) {
    await api.deleteAudit(row.reviewId, crypto.randomUUID());
    cache.setQueryData<PayrollAuditPage>(auditKey, (current) => current ? {
      ...current,
      items: current.items.filter((item) => item.reviewId !== row.reviewId),
      total: Math.max(0, current.total - 1),
    } : current);
    void cache.invalidateQueries({ queryKey: keys });
    if (auditRows.length === 1 && cursors.length > 1) setCursors((current) => current.slice(0, -1));
  }

  function cancelDelete() {
    if (deletingId) return;
    setArmed(null);
    setDeleteAnnouncement("Delete canceled.");
  }

  async function advanceDelete(row: PayrollAuditRow) {
    if (deletingId) return;
    setDeleteError(null);
    if (!armed || armed.reviewId !== row.reviewId) {
      setArmed({ reviewId: row.reviewId, stage: 1 });
      setDeleteAnnouncement("Trash selected. Activate again to choose Delete.");
      return;
    }
    if (armed.stage === 1) {
      setArmed({ reviewId: row.reviewId, stage: 2 });
      setDeleteAnnouncement("Delete armed. Activate again to confirm.");
      return;
    }
    const index = auditRows.findIndex((item) => item.reviewId === row.reviewId);
    setDeletingId(row.reviewId);
    setDeleteAnnouncement(`Deleting audit for ${row.displayName}.`);
    try {
      await removeAudit(row);
      setArmed(null);
      setDeleteAnnouncement("Audit deleted. The record stays until retention expires.");
      requestAnimationFrame(() => {
        const triggers = [...document.querySelectorAll<HTMLButtonElement>("[data-payroll-delete-trigger]")];
        triggers[Math.min(index, triggers.length - 1)]?.focus();
      });
    } catch (issue) {
      setDeleteError((issue as Error).message || "The audit could not be deleted.");
      setArmed({ reviewId: row.reviewId, stage: 2 });
      setDeleteAnnouncement("The audit could not be deleted.");
    } finally {
      setDeletingId(null);
    }
  }

  if (selection) return <PayrollAuditDetail key={selection.reviewId} organizationId={organizationId} userId={userId}
    {...selection} onBack={() => setSelection(null)} />;
  return (
    <div className="admin-grid payroll-native">
      <AdminCard
        icon={BriefcaseBusiness}
        title="Audits"
        detail={audits.data
          ? `${audits.data.total} ${auditFiltered ? "matching" : "retained"} audit${audits.data.total === 1 ? "" : "s"}`
          : "Every retained audit across pay periods, newest first."}
        action={<AdminButton variant="primary" icon={Plus} onClick={() => setNewAudit(true)}>New audit</AdminButton>}
        controls={<AdminControls className="payroll-audit-controls">
          <AdminControlsGroup className="payroll-filter-search">
            <TextField label="Employee" value={auditSearch}
              onChange={(value) => { setAuditSearch(value); setCursors([null]); }}
              placeholder="Search employees" />
          </AdminControlsGroup>
          <AdminControlsGroup className="payroll-filter-status">
            <SelectField label="Status" value={auditStatus}
              onChange={(next) => { setAuditStatus(next as PayrollReviewStatus | ""); setCursors([null]); }}
              placeholder="All statuses" options={STATUS_OPTIONS} />
          </AdminControlsGroup>
          <AdminControlsGroup className="payroll-filter-period">
            <PeriodRange from={auditFrom} through={auditThrough}
              onFrom={(value) => { setAuditFrom(value); setCursors([null]); }}
              onThrough={(value) => { setAuditThrough(value); setCursors([null]); }} />
          </AdminControlsGroup>
          {auditFiltered ? <AdminControlsGroup end>
            <AdminButton variant="ghost" onClick={clearAuditFilters}>Clear filters</AdminButton>
          </AdminControlsGroup> : null}
        </AdminControls>}
        padded={false}
      >
        {auditRangeError ? <div className="admin-card-body is-padded"><Notice tone="warn">{auditRangeError}</Notice></div> : null}
        <span className="sr-only" role="status">{audits.isPending && !auditRangeError ? "Loading payroll audits" : ""}</span>
        {audits.isPending && !auditRangeError ? <AdminRowsSkeleton label="Loading payroll audits" /> : null}
        {audits.error ? <div className="admin-card-body is-padded"><Notice tone="err" action={<AdminButton variant="ghost" onClick={() => void audits.refetch()}>Retry</AdminButton>}>{audits.error.message}</Notice></div> : null}
        {audits.data && auditRows.length === 0 ? <Empty
          title={auditFiltered ? "No audits match these filters" : "No retained audits yet"}
          body={auditFiltered ? "Clear the filters or start a new audit." : "Start a new audit to create one."} /> : null}
        {auditRows.length > 0 ? (
          <div className="admin-table-wrap">
            <table className="admin-table payroll-records-table">
              <thead><tr><th scope="col">Employee</th><th scope="col">Audit period</th><th scope="col">Pay date</th><th scope="col">Review status</th><th scope="col">Analysis</th><th scope="col" className="actions">Open</th></tr></thead>
              <tbody>{auditRows.map((row) => {
                const dates = payrollDateRange(row.window.from, row.window.through);
                const open = () => setSelection({ reviewId: row.reviewId, personId: row.personId, name: row.displayName, payDate: row.payDate });
                return (
                  <tr key={row.reviewId} className="payroll-open-row" onClick={open}>
                    <td data-label="Employee">
                      <span className="payroll-employee">
                        <Avatar name={row.displayName} size={30} />
                        <span>
                          <b>{row.displayName}</b>
                          {row.active ? null : <small className="admin-quiet">Inactive</small>}
                        </span>
                      </span>
                    </td>
                    <td data-label="Audit period" title={dates}>{dates}</td>
                    <td data-label="Pay date">{payrollFullDate(row.payDate)}</td>
                    <td data-label="Review status"><Pill tone={row.status === "approved" ? "ok" : row.status === "needs_review" ? "warn" : "neutral"}>{statusLabel(row.status)}</Pill></td>
                    <td data-label="Analysis"><span className="payroll-analysis" data-tone={analysisTone(row.analysisStatus)}><i />{row.analysisStatus ? statusLabel(row.analysisStatus) : "Not available"}{row.analysisRevision > 0 ? ` · rev ${row.analysisRevision}` : ""}</span></td>
                    <td data-label="Open" className="actions">
                      <span className="payroll-row-actions">
                        <button type="button" className="admin-record-open payroll-open-action"
                          aria-label={`Open ${row.displayName} payroll audit for ${dates}`}
                          onClick={(event) => { event.stopPropagation(); open(); }}>
                          <span>Open audit</span><ArrowRight size={12} aria-hidden />
                        </button>
                        {row.canDelete ? <PayrollDeleteControl
                          stage={armed?.reviewId === row.reviewId ? armed.stage : 0}
                          busy={deletingId === row.reviewId}
                          label={`${row.displayName}, ${dates}`}
                          onAdvance={() => void advanceDelete(row)}
                          onCancel={cancelDelete}
                        /> : null}
                      </span>
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        ) : null}
        {deleteError ? <div className="admin-card-body is-padded"><Notice tone="err">{deleteError}</Notice></div> : null}
        <span className="sr-only" role="status">{deleteAnnouncement}</span>
        {audits.data && (cursors.length > 1 || audits.data.nextCursor) ? <div className="admin-card-body is-padded">
          <AdminControls>
            <AdminControlsGroup>
              <span className="admin-quiet" role="status">Showing {auditRows.length} of {audits.data.total} audits</span>
              <AdminButton disabled={cursors.length === 1} onClick={() => setCursors((current) => current.slice(0, -1))}>Previous</AdminButton>
              <AdminButton disabled={!audits.data.nextCursor} onClick={() => {
                const next = audits.data?.nextCursor;
                if (next) setCursors((current) => [...current, next]);
              }}>Next</AdminButton>
            </AdminControlsGroup>
          </AdminControls>
        </div> : null}
      </AdminCard>
      {newAudit ? <NewPayrollAudit organizationId={organizationId} userId={userId} payDate={payDate} onClose={() => setNewAudit(false)} onStarted={(audit) => {
        setNewAudit(false);
        setCursors([null]);
        setSelection(audit);
      }} /> : null}
    </div>
  );
}

function PeriodRange({ from, through, onFrom, onThrough }: {
  from: string; through: string; onFrom: (value: string) => void; onThrough: (value: string) => void;
}) {
  return <div className="admin-field payroll-period-field">
    <span id="payroll-period-label">Period</span>
    <div className="payroll-period-inputs" role="group" aria-labelledby="payroll-period-label">
      <input type="date" aria-label="Period from" value={from} max={through || undefined}
        onChange={(event) => onFrom(event.target.value)} />
      <span className="payroll-period-separator" aria-hidden="true">–</span>
      <input type="date" aria-label="Period through" value={through} min={from || undefined}
        onChange={(event) => onThrough(event.target.value)} />
    </div>
  </div>;
}

function NewPayrollAudit({ organizationId, userId, payDate, onClose, onStarted }: {
  organizationId: string; userId: string; payDate: string; onClose: () => void;
  onStarted: (audit: StartedAudit) => void;
}) {
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const standard = payrollStandardWindow(payDate);
  const [personId, setPersonId] = useState("");
  const [from, setFrom] = useState(standard.from);
  const [through, setThrough] = useState(standard.through < todayKey ? standard.through : todayKey);
  const [pages, setPages] = useState<(string | null)[]>([null]);
  const windowError = !from || !through ? "Choose a start and end date."
    : from > through ? "The end date must not precede the start date."
      : through > todayKey ? "The end date cannot be in the future."
        : from > todayKey ? "The start date cannot be in the future."
          : payrollWindowDayCount(from, through) > 31 ? "Choose a window of 31 days or fewer."
            : null;
  const request = useRef<{ personId: string; from: string; through: string; key: string } | null>(null);
  const cache = useQueryClient();
  const api = desktopPayroll(organizationId);
  const keys = desktopPayrollKey(organizationId, userId);
  const effectivePayDate = /^\d{4}-\d{2}-\d{2}$/.test(through) ? payrollPayDateForThrough(through) : payDate;
  const cursor = pages.at(-1) ?? null;
  const roster = useQuery({
    queryKey: [...keys, "candidates", effectivePayDate, cursor],
    queryFn: ({ signal }) => api.roster(effectivePayDate, cursor, null, signal),
    staleTime: ADMIN_STALE_MS,
    retry: false,
  });
  const standardRequest = /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(through)
    ? payrollIsStandardWindow(effectivePayDate, from, through)
    : true;
  const candidates = roster.data?.items.filter((row) => row.active && row.mapped && (row.status !== "approved" || !standardRequest)) ?? [];
  const selected = candidates.find((person) => personId === person.personId);
  useEffect(() => { setPages([null]); setPersonId(""); }, [effectivePayDate]);
  const start = useMutation({
    mutationFn: async (person: { personId: string; displayName: string }) => {
      request.current = auditRequestKey(request.current, { personId: person.personId, from, through });
      const run = await api.start({ personId: person.personId, payDate: effectivePayDate, from, through, requestKey: request.current.key });
      return { reviewId: run.reviewId, personId: person.personId, name: person.displayName, payDate: effectivePayDate };
    },
    onSuccess: (record) => {
      request.current = null;
      void cache.invalidateQueries({ queryKey: keys });
      onStarted(record);
    },
  });
  return (
    <Drawer open onClose={() => { if (!start.isPending) onClose(); }} title="New audit" subtitle={through ? `Pay date ${payrollFullDate(effectivePayDate)}` : "Choose a review window"}
      footer={<>
        <AdminButton onClick={onClose} disabled={start.isPending}>Cancel</AdminButton>
        <AdminButton variant="primary" disabled={!selected || start.isPending || Boolean(windowError)} onClick={() => { if (selected) start.mutate(selected); }}>
          {start.isPending ? "Starting audit…" : "Run audit"}
        </AdminButton>
      </>}>
      <div className="admin-grid">
        <p className="admin-quiet">Choose the window to review. It defaults to this pay period through today when the period is incomplete. Running an audit does not approve hours.</p>
        <span className="sr-only" role="status">{roster.isPending ? "Loading eligible employees" : ""}</span>
        {roster.isPending ? <AdminRowsSkeleton label="Loading eligible employees" leading rows={3} /> : null}
        {roster.error ? <Notice tone="err" action={<AdminButton variant="ghost" onClick={() => void roster.refetch()}>Retry</AdminButton>}>{roster.error.message}</Notice> : null}
        {roster.data && !candidates.length ? <Empty title="No eligible employees on this page" body="The employee needs an active, verified mapping and an unapproved period. Check the next page before closing this window." /> : null}
        {candidates.length ? <fieldset disabled={start.isPending}>
          <SelectField label="Employee" placeholder="Choose an employee" value={personId} onChange={setPersonId} options={candidates.map((person) => ({ value: person.personId, label: person.displayName }))} />
        </fieldset> : null}
        <div className="admin-inline-fields">
          <TextField label="From" type="date" value={from} onChange={setFrom} />
          <TextField label="Through" type="date" value={through} onChange={setThrough} />
        </div>
        <p className="admin-quiet">Reviewing {from ? payrollFullDate(from) : "…"} – {through ? payrollFullDate(through) : "…"}{through ? ` · pay date ${payrollFullDate(effectivePayDate)}` : ""}.</p>
        {windowError ? <Notice tone="warn">{windowError}</Notice> : null}
        {roster.data && (pages.length > 1 || roster.data.nextCursor) ? <AdminControls>
          <span className="admin-quiet" role="status">Showing {candidates.length} of {roster.data.total} employees</span>
          <AdminButton disabled={start.isPending || pages.length === 1} onClick={() => { setPersonId(""); setPages((current) => current.slice(0, -1)); }}>Previous</AdminButton>
          <AdminButton disabled={start.isPending || !roster.data.nextCursor} onClick={() => {
            const next = roster.data?.nextCursor;
            if (next) { setPersonId(""); setPages((current) => [...current, next]); }
          }}>Next</AdminButton>
        </AdminControls> : null}
        {start.error ? <Notice tone="err">{start.error.message}</Notice> : null}
      </div>
    </Drawer>
  );
}
