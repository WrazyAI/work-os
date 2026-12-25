import { useState } from "react";
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import type { PayrollAuditRow, PayrollReviewStatus } from "@wrazy/work-os-shared/payroll/contracts";
import { payrollDateRange, payrollFullDate } from "@wrazy/work-os-shared/payroll/dates";
import { Skeleton } from "../../LoadingUi";
import { formatMinutes, statusLabel, todayIso } from "../data";
import { PersonPrint } from "../DispatchArt";
import { FilterField, FilterSheet, useCompactAdmin } from "../FilterSheet";
import { AdminButton, Notice } from "../ui";
import { AUDIT_PAGE_SIZE } from "./api";
import { RegisterPrint } from "./PayrollArt";
import { PayrollCalendar } from "./PayrollCalendar";
import { PayrollDeleteControl, type PayrollDeleteStage } from "./PayrollDeleteControl";
import type { AuditView } from "./PayrollPage";
import { PayrollPanel, periodText, ReviewState } from "./parts";

type Period = { from: string; through: string };

// The everyday states always have a place. The others appear with their count
// when an audit is actually in them, so the strip never lists empty buckets.
const EVERYDAY: PayrollReviewStatus[] = ["needs_review", "ready", "approved", "failed"];
const OCCASIONAL: PayrollReviewStatus[] = ["draft", "analyzing", "reopened", "stale"];

const isRunning = (row: PayrollAuditRow) => row.analysisStatus === "queued" || row.analysisStatus === "running";

/** What a row may claim about its hours. A first run, or a new draft on its
 * way, has no figure to show: the old one belongs to a superseded revision. */
export function auditHours(row: PayrollAuditRow): { value: string; note: string } {
  if (isRunning(row)) return { value: "—", note: row.analysisRevision > 0 ? "Re-analyzing" : "Analyzing" };
  if (row.analysisRevision < 1) return { value: "—", note: row.analysisStatus === "failed" ? "Analysis failed" : row.analysisStatus === "canceled" ? "Analysis canceled" : "No analysis yet" };
  if (row.status === "approved") return { value: formatMinutes(row.totals.approved), note: `Approved · revision ${row.analysisRevision}` };
  const interrupted = row.analysisStatus === "failed" ? " · last run failed" : row.analysisStatus === "canceled" ? " · last run canceled" : "";
  return { value: formatMinutes(row.totals.recommended), note: `Estimate · revision ${row.analysisRevision}${interrupted}` };
}

const periodLabel = ({ from, through }: Period) => from && through ? periodText(from, through)
  : from ? `From ${payrollFullDate(from)}` : through ? `Through ${payrollFullDate(through)}` : "";

export function PayrollRegister({
  page, pending, settling, error, approvedMinutes, approvedError, onRetry, search, onSearch, query, status, onStatus, period, onPeriod,
  onClear, onOpen, onNewAudit, pageIndex, onPage, armed, deletingId, deleteError, announcement, onDelete, onCancelDelete,
}: {
  page: AuditView | undefined; pending: boolean; settling: boolean; error: Error | null;
  approvedMinutes: number | null; approvedError: boolean; onRetry: () => void;
  search: string; onSearch: (value: string) => void; query: string;
  status: PayrollReviewStatus | ""; onStatus: (value: PayrollReviewStatus | "") => void;
  period: Period; onPeriod: (value: Period) => void;
  onClear: () => void; onOpen: (row: PayrollAuditRow, at: number) => void; onNewAudit: () => void;
  pageIndex: number; onPage: (step: 1 | -1) => void;
  armed: { reviewId: string; stage: Exclude<PayrollDeleteStage, 0> } | null;
  deletingId: string | null; deleteError: string | null; announcement: string;
  onDelete: (row: PayrollAuditRow) => void; onCancelDelete: () => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const compact = useCompactAdmin();
  const rows = page?.items ?? [];
  const counts = page && !page.figures ? page.counts : null;
  const count = (key: PayrollReviewStatus) => counts?.[key] ?? 0;
  const all = counts ? Object.values(counts).reduce((sum, value) => sum + value, 0) : null;
  const filtered = Boolean(search.trim() || query || status || period.from || period.through);
  const dates = periodLabel(period);
  const scope = [query ? `“${query}”` : "", dates || "All pay periods"].filter(Boolean).join(" · ");
  const waiting = counts ? count("needs_review") : null;
  const shown = [...EVERYDAY, ...OCCASIONAL.filter((key) => key === status || count(key) > 0)];
  const states = <div className="pr-states" role="group" aria-label="Filter audits by review status">
    <button type="button" aria-pressed={status === ""} onClick={() => onStatus("")}>All <span>{all ?? "–"}</span></button>
    {shown.map((key) => <button type="button" key={key} aria-pressed={status === key} onClick={() => onStatus(key)}>
      {statusLabel(key)} <span>{counts ? count(key) : "–"}</span>
    </button>)}
  </div>;
  const first = pageIndex * AUDIT_PAGE_SIZE + 1;
  const total = page && !page.figures ? page.total : null;

  return <div className="dk pr">
    <div className="pr-tools">
      <label className="dk-search">
        <Search size={16} aria-hidden />
        <input type="search" value={search} maxLength={80} placeholder="Search employees" aria-label="Search employees"
          onChange={(event) => onSearch(event.target.value)} />
      </label>
      <FilterSheet compact={compact} count={[dates, status].filter(Boolean).length} onClear={onClear}>
        <FilterField label="Period"><button type="button" className={`dk-picker pr-period${dates ? " is-set" : ""}`} aria-haspopup="dialog"
          aria-label={dates ? `Audit period: ${dates}` : "Audit period: any dates"} onClick={() => setChoosing(true)}>
          <CalendarDays size={16} aria-hidden /><span>{dates || (compact ? "Any dates" : "Period")}</span>
        </button></FilterField>
        {compact ? <FilterField label="Status">{states}</FilterField> : null}
      </FilterSheet>
      <button type="button" className="pr-new" onClick={onNewAudit}><Plus size={17} aria-hidden />New audit</button>
    </div>

    <section className="pr-ticket" aria-label="Payroll summary">
      <div className="pr-ticket-hours">
        <h2>Approved hours</h2>
        <strong>{approvedMinutes === null ? "—" : formatMinutes(approvedMinutes)}</strong>
        <p>{approvedError ? "Approved hours could not be loaded."
          : counts ? `${count("approved")} of ${all} audit${all === 1 ? "" : "s"} approved`
            : error ? "Unavailable" : "Loading…"}</p>
        <small>{scope}</small>
      </div>
      <RegisterPrint />
      <div className="pr-stub">
        <h2>Needs review</h2>
        <strong>{waiting ?? "—"}</strong>
        {waiting || status === "needs_review"
          ? <button type="button" onClick={() => onStatus(status === "needs_review" ? "" : "needs_review")}>
            {status === "needs_review" ? "Show all" : "Review audits"}<ArrowUpRight size={16} aria-hidden />
          </button>
          : <p>{counts ? "Nothing is waiting." : error ? "Unavailable" : "Loading…"}</p>}
      </div>
    </section>

    {compact ? null : states}

    <div className="pr-count">
      <span role="status">{pending ? "Loading payroll audits" : error && !page ? "Audits unavailable"
        : settling ? "Updating audits…"
          : `${total}${filtered ? " matching" : ""} audit${total === 1 ? "" : "s"}`}</span>
      {filtered ? <button type="button" onClick={onClear}>Clear filters</button> : null}
    </div>

    {error ? <Notice tone="err" action={<AdminButton variant="ghost" onClick={onRetry}>Retry</AdminButton>}>{error.message}</Notice> : null}
    {!error && approvedError ? <Notice tone="err" action={<AdminButton variant="ghost" onClick={onRetry}>Retry</AdminButton>}>Approved hours could not be loaded. The audits below are complete.</Notice> : null}
    {deleteError ? <Notice tone="err">{deleteError}</Notice> : null}
    <span className="sr-only" role="status">{announcement}</span>

    {pending ? <div className="pr-sheet pr-sheet-loading" role="group" aria-label="Loading payroll audits" aria-busy="true">
      {[0, 1, 2, 3, 4, 5].map((row) => <div key={row}>{["name", "period", "status", "hours"].map((cell) => <Skeleton key={cell} className="pr-line" />)}</div>)}
    </div> : null}

    {page && rows.length === 0 && !settling ? <div className="dk-empty">
      <h3>{filtered ? "No audits match these filters" : "No audits yet"}</h3>
      <p>{filtered ? "Clear the filters or start a new audit." : "Start an audit to review one person’s hours for a pay period."}</p>
      {filtered ? <AdminButton onClick={onClear}>Clear filters</AdminButton> : <AdminButton variant="primary" onClick={onNewAudit}>New audit</AdminButton>}
    </div> : null}

    {rows.length ? <div className="pr-sheet" aria-busy={settling || undefined}>
      <table>
        <thead><tr>
          <th scope="col">Employee</th><th scope="col">Audit period</th><th scope="col">Pay date</th>
          <th scope="col">Review status</th><th scope="col">Payable hours</th><th scope="col"><span className="sr-only">Actions</span></th>
        </tr></thead>
        <tbody>{rows.map((row, at) => {
          const range = payrollDateRange(row.window.from, row.window.through);
          const hours = auditHours(row);
          return <tr key={row.reviewId} onClick={() => { if (!settling) onOpen(row, at); }}>
            <td className="pr-person">
              <PersonPrint personId={row.personId} name={row.displayName} />
              <span>
                <button type="button" className="pr-open" title={row.displayName} data-audit-open={row.reviewId} disabled={settling}
                  aria-label={`Open ${row.displayName} payroll audit for ${range}${row.active ? "" : ", inactive"}`} onClick={(event) => { event.stopPropagation(); onOpen(row, at); }}><span>{row.displayName}</span>{row.active ? null : <small>Inactive</small>}</button>
              </span>
            </td>
            <td className="pr-window">{periodText(row.window.from, row.window.through)}<small>Pay date {payrollFullDate(row.payDate)}</small></td>
            <td className="pr-paydate">{payrollFullDate(row.payDate)}</td>
            <td className="pr-status"><ReviewState status={row.status} /></td>
            <td className="pr-hours"><b>{hours.value}</b><small>{hours.note}</small></td>
            <td className="pr-actions" onClick={row.canDelete ? (event) => event.stopPropagation() : undefined}><div>
              <ChevronRight size={16} aria-hidden />
              {row.canDelete ? <PayrollDeleteControl
                stage={armed?.reviewId === row.reviewId ? armed.stage : 0}
                busy={deletingId === row.reviewId}
                label={`${row.displayName}, ${range}`}
                onAdvance={() => onDelete(row)}
                onCancel={onCancelDelete}
              /> : null}
            </div></td>
          </tr>;
        })}</tbody>
      </table>
    </div> : null}

    {page && (pageIndex > 0 || page.nextCursor) ? <nav className="pr-pages" aria-label="Audit pages">
      <span role="status">{total !== null && rows.length ? `${first}–${first + rows.length - 1} of ${total}` : ""}</span>
      <button type="button" disabled={pageIndex === 0 || settling} onClick={() => onPage(-1)}><ChevronLeft size={16} aria-hidden />Previous</button>
      <button type="button" disabled={!page.nextCursor || settling} onClick={() => onPage(1)}>Next<ChevronRight size={16} aria-hidden /></button>
    </nav> : null}

    {choosing ? <PeriodPanel period={period} onClose={() => setChoosing(false)} onApply={(value) => { onPeriod(value); setChoosing(false); }} /> : null}
  </div>;
}

function PeriodPanel({ period, onApply, onClose }: { period: Period; onApply: (value: Period) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(period);
  const same = draft.from === period.from && draft.through === period.through;
  return <PayrollPanel open width={450} onClose={onClose} title="Audit period" subtitle="Show audits that overlap these dates."
    footer={<div className="dk-foot">
      <AdminButton disabled={!draft.from && !draft.through && same} onClick={() => onApply({ from: "", through: "" })}>Clear period</AdminButton>
      <AdminButton variant="primary" disabled={same} onClick={() => onApply(draft)}>Apply dates</AdminButton>
    </div>}>
    <PayrollCalendar today={todayIso()} from={draft.from} through={draft.through} update={(from, through) => setDraft({ from, through })} />
  </PayrollPanel>;
}
