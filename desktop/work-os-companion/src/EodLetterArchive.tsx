import { WaitElapsed, WaitNoteLine } from "./EodWait";
import { archiveLoadNotes } from "./eodLoadingProgress";
import { useMemo } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, CalendarClock, ChevronRight, FileCheck2, Plus, RefreshCw } from "lucide-react";
import { formatWorkOsDate, formatWorkOsLetterDate } from "./dateFormat";
import { EodDateJump } from "./EodDateJump";
import { EodLetterStamp } from "./EodLetterArt";
import { OUTSTANDING_STATUS_META, outstandingRowMeta } from "./NotificationsBell";
import { EodShiftOpenNotice } from "./taskSurfaces";
import { EOD_SHIFT_OPEN_PREFIX, EOD_SHIFT_OPEN_SUFFIX } from "@wrazy/work-os-shared/shift-gate";
import type { DayData, EodHistoryStatus, EodReportHistoryRow, EodReportsData, OutstandingEodDay } from "./types";
import type { View } from "./app/types";
import "./styles/eod-letter.css";

const STATUS_LABEL: Record<EodHistoryStatus, string> = {
  draft: "Draft",
  pending_review: "Pending review",
  approved: "Approved",
  rejected: "Changes requested",
};

const STATUS_ACTION: Record<EodHistoryStatus, string> = {
  draft: "Continue draft",
  pending_review: "Read report",
  approved: "Read report",
  rejected: "Address feedback",
};

function monthKey(date: string) {
  return /^\d{4}-\d{2}/.test(date) ? date.slice(0, 7) : "earlier";
}

function monthLabel(key: string) {
  if (!/^\d{4}-\d{2}$/.test(key)) return "Earlier";
  const date = new Date(`${key}-01T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return "Earlier";
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" }).format(date);
}

function countSummary(row: EodReportHistoryRow): string {
  const parts = [
    row.completed ? `${row.completed} completed` : null,
    row.inProgress ? `${row.inProgress} in progress` : null,
    row.next ? `${row.next} next` : null,
  ].filter(Boolean);
  return parts.join(" · ");
}

export type EodLetterArchiveProps = {
  todayDate: string;
  selectedDate: string | null;
  todayReportStatus: EodHistoryStatus | null;
  history: EodReportsData | null;
  historyLoading: boolean;
  historyError: boolean;
  historyRetrying?: boolean;
  historyHasMore?: boolean;
  historyMoreLoading?: boolean;
  onLoadMoreHistory?: () => void;
  outstandingDays: OutstandingEodDay[];
  outstandingLoading: boolean;
  outstandingError: boolean;
  shiftOpen: boolean;
  busy: boolean;
  redrafting: boolean;
  authorName: string | null;
  onRetryHistory: () => void;
  onRetryOutstanding: () => void;
  onSelectReport: (row: EodReportHistoryRow) => void;
  onSelectOutstandingDay: (date: string) => void;
  onSelectDate: (date: string) => void;
  onCreateDraft: () => void;
  onOpenToday: () => void;
  onOpenView: (view: View) => void;
  onOpenNotifications: () => void;
};

/** The employee's correspondence archive. It is the landing view for "All
 * EODs": today's state, the date control, every report the server has, and
 * the earlier days that still need one. */
export function EodLetterArchive({
  todayDate,
  selectedDate,
  todayReportStatus,
  history,
  historyLoading,
  historyError,
  historyRetrying = false,
  historyHasMore = false,
  historyMoreLoading = false,
  onLoadMoreHistory = () => undefined,
  outstandingDays,
  outstandingLoading,
  outstandingError,
  shiftOpen,
  busy,
  redrafting,
  authorName,
  onRetryHistory,
  onRetryOutstanding,
  onSelectReport,
  onSelectOutstandingDay,
  onSelectDate,
  onCreateDraft,
  onOpenToday,
  onOpenView,
  onOpenNotifications,
}: EodLetterArchiveProps) {
  const reports = history?.reports ?? [];
  const groups = useMemo(() => {
    const byMonth = new Map<string, EodReportHistoryRow[]>();
    for (const report of reports) {
      const key = monthKey(report.date);
      const list = byMonth.get(key) ?? [];
      list.push(report);
      byMonth.set(key, list);
    }
    return [...byMonth.entries()];
  }, [reports]);

  const selectedLabel = selectedDate ? formatWorkOsDate(selectedDate, selectedDate) : "";
  const todayFiled = todayReportStatus === "pending_review" || todayReportStatus === "approved";
  const todayOpen = todayReportStatus === "draft" || todayReportStatus === "rejected";

  return <section className="eod-letter eod-letter-archive" aria-label="Your EOD reports">
    <div className="eod-letter-grid">
      <article className="eod-letter-sheet eod-letter-archive-sheet">
        <header className="eod-letter-head">
          <div className="eod-letter-titleblock">
            <h2 className="eod-letter-date" id="eod-letter-archive-title">Your EODs</h2>
            <p className="eod-letter-byline">
              {authorName ? <><span>{authorName}</span><span aria-hidden>→</span><span>Manager</span></> : <span>Reports to your manager</span>}
            </p>
          </div>
          <EodLetterStamp />
        </header>

        <div className="eod-letter-archive-tools">
          <span className="eod-letter-archive-date-label">Report date</span>
          <EodDateJump
            value={selectedDate ?? todayDate}
            today={todayDate}
            label="Report date"
            onChange={onSelectDate}
          />
        </div>

        {historyError && !history ? <div className="eod-letter-notice" role="status">
          <span>Your reports could not be loaded. Check your connection and try again.</span>
          <button type="button" onClick={onRetryHistory}><RefreshCw size={13} aria-hidden /> Try again</button>
        </div> : <>
          {historyError ? <div className="eod-letter-notice eod-letter-archive-inline" role="status">
            <span>Your reports could not be refreshed. Showing the last loaded list.</span>
            <button type="button" onClick={onRetryHistory}><RefreshCw size={13} aria-hidden /> Try again</button>
          </div> : null}
          {historyLoading && !history ? <div className="eod-letter-archive-loading" role="status">
            <p>Loading your reports…</p>
            <WaitNoteLine key={historyRetrying ? "retry" : "first"} notes={archiveLoadNotes(historyRetrying)} />
            <WaitElapsed />
            <div aria-hidden><i /><i /><i /></div>
          </div> : reports.length === 0 ? <div className="eod-letter-archive-empty">
            <FileCheck2 size={22} aria-hidden />
            <strong>No EOD reports yet.</strong>
            <p>Your prepared drafts and submitted reports will collect here, newest workday first.</p>
          </div> : <div className="eod-letter-archive-months">
            {groups.map(([key, rows]) => <section key={key} className="eod-letter-archive-month" aria-label={monthLabel(key)}>
              <h3>{monthLabel(key)}</h3>
              <ul className="eod-letter-archive-list">
                {rows.map((row) => {
                  const isToday = row.date === todayDate;
                  const selected = selectedDate === row.date;
                  const summary = row.summary.trim();
                  const counts = countSummary(row);
                  return <li key={row.id}>
                    <button
                      type="button"
                      className={`eod-letter-archive-row${selected ? " is-selected" : ""}`}
                      aria-current={selected ? "date" : undefined}
                      onClick={() => onSelectReport(row)}
                    >
                      <span className="eod-letter-archive-row-main">
                        <span className="eod-letter-archive-row-date">
                          <strong>{formatWorkOsLetterDate(row.date, row.title || "Report")}</strong>
                          {isToday ? <em>Today</em> : null}
                        </span>
                        {summary ? <span className="eod-letter-archive-row-summary">{summary}</span> : null}
                        {row.status === "rejected" && row.managerNotes ? <span className="eod-letter-archive-row-feedback">
                          <AlertCircle size={13} aria-hidden /> Manager: {row.managerNotes}
                        </span> : null}
                        <span className="eod-letter-archive-row-meta">
                          {counts ? <span>{counts}</span> : null}
                          {row.hasLoom ? <span>Loom attached</span> : null}
                        </span>
                      </span>
                      <span className="eod-letter-archive-row-side">
                        <span className="eod-letter-status" data-status={row.status}>{STATUS_LABEL[row.status]}</span>
                        <span className="eod-letter-archive-row-action">{STATUS_ACTION[row.status]} <ChevronRight size={14} aria-hidden /></span>
                      </span>
                    </button>
                  </li>;
                })}
              </ul>
            </section>)}
            {historyHasMore ? <button type="button" className="eod-letter-archive-more" disabled={historyMoreLoading} onClick={onLoadMoreHistory}>
              {historyMoreLoading ? "Loading older reports…" : "Load older reports"} <ChevronRight size={14} aria-hidden />
            </button> : null}
          </div>}
        </>}
      </article>

      <aside className="eod-letter-aside eod-letter-archive-aside" aria-label="Today and earlier days">
        <section className="eod-letter-ticket" aria-label="Today’s report">
          {selectedDate ? <>
            <h2>Draft the EOD for {selectedLabel}</h2>
            <p className="eod-letter-ticket-note">Build the report from that day’s recorded work, review every line, then submit it. Drafting does not submit anything.</p>
            <button type="button" className="eod-letter-cta eod-letter-structured-submit" disabled={busy || redrafting} onClick={onCreateDraft}>
              {redrafting ? "Preparing…" : "Create draft for this day"} <ArrowRight aria-hidden />
            </button>
            <button type="button" className="eod-letter-archive-back" onClick={() => onSelectDate(todayDate)}>
              <ArrowLeft size={14} aria-hidden /> Back to today
            </button>
          </> : todayFiled ? <>
            <h2>Today’s report is filed</h2>
            <p className="eod-letter-ticket-note">{todayReportStatus === "approved" ? "Approved by your manager." : "Submitted and with your manager for review."}</p>
            <button type="button" className="eod-letter-cta" onClick={onOpenToday}>
              Read today’s report <ArrowRight aria-hidden />
            </button>
          </> : todayOpen ? <>
            <h2>{todayReportStatus === "rejected" ? "Today’s report needs changes" : "Today’s draft is in progress"}</h2>
            <p className="eod-letter-ticket-note">{todayReportStatus === "rejected" ? "Your manager requested changes. Update the report and resubmit it." : "Your day is still open for editing. Your words save as you write."}</p>
            <button type="button" className="eod-letter-cta" onClick={onOpenToday}>
              {todayReportStatus === "rejected" ? "Address feedback" : "Continue draft"} <ArrowRight aria-hidden />
            </button>
          </> : <>
            <h2>Prepare today’s EOD</h2>
            <p className="eod-letter-ticket-note">Build the report from today’s recorded work, review every line, then submit it. Drafting does not submit anything.</p>
            {shiftOpen ? <div className="eod-letter-ticket-shift">
              <EodShiftOpenNotice prefix={EOD_SHIFT_OPEN_PREFIX} suffix={EOD_SHIFT_OPEN_SUFFIX.companion} onClockOut={() => onOpenView("day")} />
            </div> : <button type="button" className="eod-letter-cta" disabled={busy || redrafting} onClick={onCreateDraft}>
              {redrafting ? "Preparing…" : "Draft today’s EOD"} <ArrowRight aria-hidden />
            </button>}
          </>}
        </section>

        <section className="eod-letter-record eod-letter-archive-outstanding" aria-labelledby="eod-letter-archive-earlier">
          <h3 id="eod-letter-archive-earlier">Earlier days</h3>
          {outstandingError && outstandingDays.length === 0 ? <div className="eod-letter-archive-side-state" role="status">
            <span>Earlier days could not be loaded.</span>
            <button type="button" onClick={onRetryOutstanding}><RefreshCw size={13} aria-hidden /> Try again</button>
          </div> : <>
            {outstandingError ? <div className="eod-letter-archive-side-state" role="status">
              <span>Earlier days could not be refreshed. Showing the last loaded list.</span>
              <button type="button" onClick={onRetryOutstanding}><RefreshCw size={13} aria-hidden /> Try again</button>
            </div> : null}
            {outstandingLoading && outstandingDays.length === 0 ? <p className="eod-letter-record-empty" role="status">Loading earlier days…</p> : outstandingDays.length === 0 ? <p className="eod-letter-record-empty">Nothing is outstanding from earlier days.</p> : <>
              <p className="eod-letter-archive-outstanding-count">{outstandingDays.length} {outstandingDays.length === 1 ? "day still needs" : "days still need"} an EOD</p>
              <ul className="eod-letter-record-list">
                {outstandingDays.slice(0, 5).map((day) => {
                  const status = OUTSTANDING_STATUS_META[day.status];
                  return <li key={day.date}>
                    <button type="button" className="eod-letter-record-row eod-letter-outstanding-row" onClick={() => onSelectOutstandingDay(day.date)}>
                      <CalendarClock aria-hidden />
                      <span className="eod-letter-outstanding-main">
                        <strong>{formatWorkOsDate(day.date, day.date)}</strong>
                        <small>{outstandingRowMeta(day) || "Recorded workday"}</small>
                      </span>
                      <span className={`eod-letter-status is-outstanding ${status.className}`}>{status.label}</span>
                      <ChevronRight aria-hidden />
                    </button>
                  </li>;
                })}
              </ul>
              {outstandingDays.length > 5 ? <button type="button" className="eod-letter-archive-more" onClick={onOpenNotifications}>
                Show all {outstandingDays.length} days <ArrowRight size={13} aria-hidden />
              </button> : null}
            </>}
          </>}
        </section>
      </aside>
    </div>
  </section>;
}
