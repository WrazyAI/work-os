import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type SyntheticEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FilePlus2 } from "lucide-react";
import { formatWorkOsFullDate } from "../dateFormat";
import { useNotifications } from "../NotificationFlyouts";
import {
  adminKeys,
  ADMIN_STALE_MS,
  draftAdminReport,
  fetchAdminReports,
  fetchPeople,
  isoDaysAgo,
  normalizePeople,
  normalizeReports,
  reviewAdminReport,
  todayIso,
} from "./data";
import { DayPrint } from "./DaybookArt";
import { PersonPrint } from "./DispatchArt";
import { formatDay } from "./docketDates";
import { FilterField, FilterSheet, useCompactAdmin } from "./FilterSheet";
import { Picker } from "./Picker";
import { ReportDays } from "./ReportDays";
import { ReportRangeControl } from "./ReportRange";
import { ReportReader } from "./ReportReader";
import { DecisionDialog, DraftDialog, decisionBody, hasNote, noteKey, type DecisionNotes } from "./ReviewDialogs";
import {
  applyDecision,
  cachedScope,
  countDays,
  neighbourOf,
  NO_DAY,
  personIdOf,
  personNameOf,
  placeholderReports,
  REPORT_LIMIT,
  reportDay,
  reportExcerpt,
  reportStatusText,
  sortReportsNewestFirst,
  submittedLabel,
  type Decision,
  type StatusFilter,
} from "./reviewModel";
import { useKept, useSection, type SectionMemory } from "./sectionMemory";
import type { ReportsResponse, WorkOsReportRow } from "./types";
import { AdminButton, Notice } from "./ui";
import "./dispatch.css";
import "./docket.css";
import "./daybook.css";

const VIEWS: Array<{ value: StatusFilter; label: string; count: keyof ReportsResponse["counts"] }> = [
  { value: "pending_review", label: "Awaiting review", count: "pending_review" },
  { value: "draft", label: "Drafts", count: "draft" },
  { value: "rejected", label: "Changes requested", count: "rejected" },
  { value: "approved", label: "Approved", count: "approved" },
  { value: "all", label: "All", count: "total" },
];
/** Under this page width the notebook shows one page at a time. It matches the
 * container breakpoint in daybook.css. */
const ONE_PAGE = 780;

type OpenDialog = { kind: "draft" } | { kind: "decide"; decision: Decision; report: WorkOsReportRow };
type DecisionRequest = { report: WorkOsReportRow; decision: Decision; body: ReturnType<typeof decisionBody> };

/** EOD review: a daybook. The left page is the queue for a day, the right page
 * is the open report with its evidence, recaps, history and decision. */
const newDay = (values: SectionMemory["values"]) => { values.delete("range"); values.delete("day"); };

export default function ReviewPage({ initialReportId, initialPersonId, initialFrom, initialTo, notes: keptNotes, memory, onOpenEvidence, onOpenRecaps, onOpenConcerns }: {
  initialReportId?: string;
  initialPersonId?: string;
  initialFrom?: string;
  initialTo?: string;
  /** Unsent decision notes, held by the workspace so they survive a visit to
   * another section. */
  notes?: DecisionNotes;
  memory?: SectionMemory;
  onOpenEvidence?: (personId: string) => void;
  onOpenRecaps?: () => void;
  onOpenConcerns?: (personId: string, personName?: string | null) => void;
}) {
  const queryClient = useQueryClient();
  const notifications = useNotifications();
  // A deep link (a report opened from a person's record) starts on the full
  // list so the requested record is present whatever its status; the queue
  // keeps its awaiting-review default otherwise. A closed period does the same:
  // it is opened from a count that includes approved and returned reports.
  const deepLinked = Boolean(initialReportId || initialPersonId);
  const { slot, returning } = useSection(memory, newDay);
  const [status, setStatus] = useKept<StatusFilter>(slot, "status", deepLinked || initialTo ? "all" : "pending_review");
  const [personId, setPersonId] = useKept(slot, "personId", initialPersonId ?? "");
  // A person's "View all reports" action reaches past the queue's default
  // thirty-day window so it can show every report the drawer listed.
  const [range, setRange] = useKept(slot, "range", () => ({ from: initialFrom ?? isoDaysAgo(deepLinked ? 365 : 30), to: initialTo ?? todayIso() }));
  const [day, setDay] = useKept<string | null>(slot, "day", null);
  // A pinned report was asked for by name. If it leaves the view the page says
  // so instead of quietly showing someone else's.
  const [selection, setSelection] = useKept<{ id: string | null; pinned: boolean }>(slot, "selection", { id: initialReportId ?? null, pinned: Boolean(initialReportId) });
  const [left] = useState(returning ? selection : null);
  const [reading, setReading] = useKept(slot, "reading", Boolean(initialReportId));
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [ownNotes] = useState<DecisionNotes>(() => new Map());
  const notes = keptNotes ?? ownNotes;
  const [, showNotes] = useState(0);
  const [saving, setSaving] = useState<Record<string, Decision>>({});
  const [refusals, setRefusals] = useState<Record<string, { decision: Decision; message: string }>>({});
  const root = useRef<HTMLDivElement | null>(null);
  const rows = useRef<HTMLUListElement | null>(null);
  // What is on screen when a slow answer arrives, not when it was asked for.
  const live = useRef({ dialog, currentId: null as string | null, status, visible: [] as WorkOsReportRow[] });
  const inFlight = useRef(new Set<string>());

  const filters = useMemo(() => ({ status: status === "all" ? "" : status, personId, ...range }), [status, personId, range]);
  const reports = useQuery<ReportsResponse>({
    queryKey: adminKeys.reports(filters),
    queryFn: () => fetchAdminReports(filters),
    select: normalizeReports,
    placeholderData: () => placeholderReports(queryClient, filters),
    staleTime: 30_000,
  });
  const people = useQuery({
    queryKey: adminKeys.people(),
    queryFn: fetchPeople,
    select: normalizePeople,
    staleTime: ADMIN_STALE_MS,
  });

  const list = useMemo(() => sortReportsNewestFirst(reports.data?.reports ?? []), [reports.data]);
  const days = useMemo(() => countDays(list), [list]);
  // A chosen day with nothing in this view shows every day, and applies again
  // when a view that has it returns.
  const activeDay = day !== null && days.some((entry) => entry.day === day) ? day : null;
  const visible = useMemo(() => activeDay === null ? list : list.filter((report) => (reportDay(report) ?? NO_DAY) === activeDay), [activeDay, list]);
  const found = visible.find((report) => report.id === selection.id) ?? null;
  // The report left open last time was not asked for on this visit.
  const pinned = selection.pinned && !(selection === left && reports.isSuccess && !reports.isFetching);
  const current = found ?? (pinned ? null : visible[0] ?? null);
  const currentId = current?.id ?? null;
  const missing = pinned && !found && reports.isSuccess && !reports.isFetching;
  const loading = reports.isPending || (pinned && !found && reports.isFetching);
  const counts = reports.data?.counts ?? cachedScope(queryClient, filters)?.counts;
  const total = status === "all" ? counts?.total : counts?.[status];
  live.current = { dialog, currentId, status, visible };

  // The report that opened by itself stays open when a newer one arrives above it.
  useEffect(() => {
    if (currentId && currentId !== selection.id) setSelection({ id: currentId, pinned: false });
  }, [currentId, selection.id]);
  // The queue follows the reader without moving the page.
  useLayoutEffect(() => {
    const box = rows.current;
    const row = box?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!box || !row || box.scrollHeight <= box.clientHeight) return;
    if (row.offsetTop < box.scrollTop) box.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = row.offsetTop + row.offsetHeight - box.clientHeight;
  }, [currentId, visible]);

  const onePage = () => { const width = root.current?.clientWidth ?? 0; return width > 0 && width < ONE_PAGE; };
  const focusReader = () => window.requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(".db-page h2, .db-message h2")?.focus({ preventScroll: true }));
  const focusRow = () => window.requestAnimationFrame(() => {
    const row = rows.current?.querySelector<HTMLElement>('[aria-current="true"]') ?? rows.current?.querySelector<HTMLElement>("button");
    row?.focus({ preventScroll: true });
    if (onePage()) row?.scrollIntoView({ block: "center" });
  });
  const open = (id: string) => {
    setSelection({ id, pinned: true });
    if (!onePage()) return;
    setReading(true);
    root.current?.scrollIntoView({ block: "start" });
    focusReader();
  };
  const backToQueue = () => {
    setReading(false);
    if (!found) setSelection({ id: null, pinned: false });
    focusRow();
  };
  /** A new view keeps the open report when it is still there. */
  const unpin = () => { setSelection((value) => ({ ...value, pinned: false })); setReading(false); };
  const step = (offset: 1 | -1) => {
    const next = visible[visible.findIndex((report) => report.id === currentId) + offset];
    if (next) setSelection({ id: next.id, pinned: true });
  };
  const standardRange = range.from === isoDaysAgo(30) && range.to === todayIso();
  const compact = useCompactAdmin();
  const narrowed = Boolean(personId) || activeDay !== null || !standardRange;
  const clearFilters = () => {
    setPersonId("");
    setDay(null);
    setRange({ from: isoDaysAgo(30), to: todayIso() });
    unpin();
  };
  /** Opens one report from outside the queue, widening only the filters that hide it. */
  const reveal = (report: WorkOsReportRow) => {
    const date = reportDay(report);
    const owner = personIdOf(report);
    setStatus("all");
    setDay(null);
    if (personId && personId !== owner) setPersonId("");
    if (date) setRange((value) => ({ from: date < value.from ? date : value.from, to: date > value.to ? date : value.to }));
    setSelection({ id: report.id, pinned: true });
    setReading(true);
    focusReader();
  };

  const review = useMutation({
    mutationFn: ({ report, body }: DecisionRequest) => reviewAdminReport(report.id, body),
    onMutate: ({ report, decision }) => {
      setSaving((value) => ({ ...value, [report.id]: decision }));
      setRefusals(({ [report.id]: _, ...rest }) => rest);
    },
    onSuccess: (result, { report, decision }) => {
      notes.delete(noteKey(report.id, "approved"));
      notes.delete(noteKey(report.id, "rejected"));
      // The queue moves on only for someone still looking at this report.
      if (live.current.currentId === report.id) {
        const next = live.current.status === "pending_review" ? neighbourOf(live.current.visible, report.id) : report.id;
        setSelection({ id: next, pinned: next !== null });
        if (next === null) setReading(false);
      }
      const { dialog: shown } = live.current;
      if (shown?.kind === "decide" && shown.report.id === report.id) setDialog(null);
      applyDecision(queryClient, report, { ...result.report, status: decision });
      void queryClient.invalidateQueries({ queryKey: ["work-os", "admin"] });
      const name = result.report?.person?.display_name ?? report.person?.display_name ?? null;
      if (decision === "approved") notifications.success(name ? `${name}'s EOD report was approved.` : "The EOD report was approved.", "Report approved");
      else notifications.success(name ? `Changes were requested from ${name}.` : "Changes were requested from the employee.", "Changes requested");
      // The button that opened the dialog may be gone with the decided report.
      window.requestAnimationFrame(() => { if (document.activeElement === document.body) focusReader(); });
    },
    onError: (error, { report, decision }) => setRefusals((value) => ({ ...value, [report.id]: { decision, message: (error as Error).message } })),
    onSettled: (_result, _error, { report }) => {
      inFlight.current.delete(report.id);
      setSaving(({ [report.id]: _, ...rest }) => rest);
    },
  });
  const decide = (report: WorkOsReportRow, decision: Decision) => {
    // Two quick presses land before the button can render as disabled.
    if (inFlight.current.has(report.id)) return;
    inFlight.current.add(report.id);
    review.mutate({ report, decision, body: decisionBody(report, decision, notes.get(noteKey(report.id, decision))) });
  };

  // The dialog that asked for the draft now being prepared, if any.
  const drafting = useRef<OpenDialog | null>(null);
  const draft = useMutation({
    mutationFn: (request: { person: string; date: string; asked: OpenDialog }) => draftAdminReport(request.person, request.date),
    onSettled: () => { drafting.current = null; },
    onSuccess: async (result, { person, date, asked }) => {
      await queryClient.invalidateQueries({ queryKey: ["work-os", "admin"] });
      notifications.success(`A draft for ${formatWorkOsFullDate(date)} is ready to review.`, "EOD draft created");
      // Closed, or closed and opened again for someone else: leave the reviewer where they are.
      if (live.current.dialog !== asked) return;
      setDialog(null);
      if (result.report?.id) reveal({ ...result.report, person_id: result.report.person_id ?? person, report_date: result.report.report_date ?? date });
    },
  });

  const personOptions = useMemo(() => {
    const options = (people.data?.people ?? []).map((person) => ({
      value: String(person.id),
      label: String(person.display_name ?? "Unnamed"),
      lead: <PersonPrint personId={String(person.id)} name={String(person.display_name ?? "")} />,
    }));
    if (personId && !options.some((option) => option.value === personId)) {
      const name = list.find((report) => personIdOf(report) === personId)?.person?.display_name ?? "Selected person";
      options.unshift({ value: personId, label: name, lead: <PersonPrint personId={personId} name={name} /> });
    }
    return options;
  }, [list, people.data, personId]);
  const setNote = useCallback((key: string, note: Parameters<DecisionNotes["set"]>[1]) => { notes.set(key, note); showNotes((value) => value + 1); }, [notes]);

  const rowOf = (event: SyntheticEvent) => {
    const id = (event.target as Element).closest<HTMLElement>("[data-report]")?.dataset.report;
    const index = visible.findIndex((report) => report.id === id);
    return index < 0 ? null : { index, report: visible[index]! };
  };
  const onRowKey = (event: KeyboardEvent, index: number) => {
    const last = visible.length - 1;
    const target = ({ ArrowUp: Math.max(0, index - 1), ArrowDown: Math.min(last, index + 1), Home: 0, End: last } as Record<string, number>)[event.key];
    if (target === undefined) return;
    event.preventDefault();
    rows.current?.querySelectorAll<HTMLElement>("button")[target]?.focus({ preventScroll: !onePage() });
    if (!onePage()) setSelection({ id: visible[target]!.id, pinned: true });
  };

  const calendarDay = current ? reportDay(current) ?? NO_DAY : activeDay ?? range.to;
  const failed = reports.isError && !reports.data;
  const capped = total !== undefined && list.length >= REPORT_LIMIT && total > list.length;
  const decisionNote = dialog?.kind === "decide" ? noteKey(dialog.report.id, dialog.decision) : null;
  const refusal = current ? refusals[current.id] : undefined;

  return (
    <div className="dk db" data-reading={reading} ref={root}>
      <div className="db-tools">
        <div className="dk-views" role="group" aria-label="Report status">
          {VIEWS.map((view) => (
            <button key={view.value} type="button" aria-pressed={status === view.value} onClick={() => { if (view.value !== status) { setStatus(view.value); unpin(); } }}>
              {view.label}<span>{counts?.[view.count] ?? ""}</span>
            </button>
          ))}
        </div>
        <div className="db-filters">
          <FilterSheet compact={compact} count={[!standardRange, personId].filter(Boolean).length} onClear={clearFilters}>
          <FilterField label="Dates"><ReportRangeControl named={compact} from={range.from} to={range.to} onChange={(next) => { setRange(next); unpin(); }} /></FilterField>
          <FilterField label="Person"><Picker ariaLabel="Filter by person" value={personId} align="right" placeholder="All people" searchLabel="Search people" options={[{ value: "", label: "All people" }, ...personOptions]} onChange={(next) => { setPersonId(next); unpin(); }} /></FilterField>
          </FilterSheet>
          <button type="button" className="dk-add" aria-label="Draft report" onClick={() => { if (!draft.isPending) draft.reset(); setDialog({ kind: "draft" }); }}><FilePlus2 size={16} aria-hidden /><b>Draft<span> report</span></b></button>
        </div>
      </div>
      <ReportDays
        days={days}
        total={reports.isPending ? null : capped ? total : list.length}
        value={activeDay}
        current={current ? reportDay(current) ?? NO_DAY : null}
        onChange={(next) => {
          setDay(next);
          const kept = current && (next === null || (reportDay(current) ?? NO_DAY) === next);
          setSelection(kept ? { id: current.id, pinned: false } : { id: null, pinned: false });
        }}
      />
      {reports.isError && reports.data ? (
        <Notice tone="warn" action={<AdminButton onClick={() => void reports.refetch()}>Try again</AdminButton>}>The latest reports did not load. You are reading the last copy.</Notice>
      ) : capped ? <Notice>Showing the newest {list.length} of {total} reports. Choose a person or a shorter range to reach the rest.</Notice> : null}

      <div className="db-book" aria-busy={loading || undefined}>
        <section className="db-queue" aria-label="Report queue">
          <header>
            <DayPrint day={calendarDay} />
            <div>
              <b>{calendarDay === NO_DAY ? "No date" : formatDay(calendarDay, { weekday: "long" })}</b>
              <span>{calendarDay === NO_DAY ? "This report has no day" : formatWorkOsFullDate(calendarDay)}</span>
            </div>
          </header>
          {reports.isPending ? <QueueSkeleton /> : visible.length ? (
            // One listener for the list, so moving through a long queue redraws two rows.
            <ul
              ref={rows}
              onClick={(event) => { const row = rowOf(event); if (row) open(row.report.id); }}
              onKeyDown={(event) => { const row = rowOf(event); if (row) onRowKey(event, row.index); }}
            >
              {visible.map((report, index) => (
                <QueueRow key={report.id} report={report} selected={report.id === currentId} tabbable={report.id === currentId || (!current && index === 0)} named={status === "all"} />
              ))}
            </ul>
          ) : <p className="db-quiet">{failed ? "Reports are unavailable." : "No reports in this view."}</p>}
        </section>
        <div className="db-rings" aria-hidden="true" />
        <div className="db-reader" onKeyDown={(event) => { if (event.key === "Escape" && !event.defaultPrevented) { event.preventDefault(); backToQueue(); } }}>
          {current ? (
            <ReportReader
              report={current}
              memory={slot}
              position={visible.indexOf(current) + 1}
              total={visible.length}
              drafts={(["approved", "rejected"] as const).filter((decision) => hasNote(current, notes.get(noteKey(current.id, decision))))}
              saving={saving[current.id] ?? null}
              error={refusal && !dialog ? `${refusal.decision === "approved" ? "Not approved" : "Changes not requested"}: ${refusal.message}` : null}
              onStep={step}
              onBack={backToQueue}
              onDecide={(decision) => setDialog({ kind: "decide", decision, report: current })}
              onOpenConcerns={onOpenConcerns}
              onOpenEvidence={onOpenEvidence}
              onOpenRecaps={onOpenRecaps}
            />
          ) : loading ? <ReaderSkeleton />
            : failed ? <Message title="The reports did not load" body={(reports.error as Error).message}><AdminButton variant="primary" onClick={() => void reports.refetch()}>Try again</AdminButton></Message>
              : missing ? <Message title="This report is not in this view" body="It may have been decided, fall outside these filters, or no longer exist.">
                {status === "all" ? null : <AdminButton onClick={() => setStatus("all")}>Look in All</AdminButton>}
                <AdminButton variant="primary" onClick={backToQueue}>Back to the queue</AdminButton>
              </Message>
                : status === "pending_review" && !narrowed ? <Message title="Nothing is waiting for review" body="New reports appear here as soon as they are submitted.">{counts?.total ? <AdminButton onClick={() => setStatus("all")}>See all reports</AdminButton> : null}</Message>
                  : <Message title="No reports here" body="Nothing matches this view and its filters.">{narrowed ? <AdminButton onClick={clearFilters}>Clear filters</AdminButton> : null}</Message>}
        </div>
      </div>

      {dialog?.kind === "decide" && decisionNote ? (
        <DecisionDialog
          key={decisionNote}
          report={dialog.report}
          decision={dialog.decision}
          note={notes.get(decisionNote)}
          saving={Boolean(saving[dialog.report.id])}
          error={refusals[dialog.report.id]?.decision === dialog.decision ? refusals[dialog.report.id]!.message : null}
          onNote={(note) => setNote(decisionNote, note)}
          onConfirm={() => decide(dialog.report, dialog.decision)}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === "draft" ? (
        <DraftDialog
          people={personOptions}
          peopleError={people.isError}
          initialPersonId={personId}
          saving={draft.isPending}
          error={draft.error ? (draft.error as Error).message : null}
          onDraft={(person, date) => {
            if (drafting.current) return;
            drafting.current = dialog;
            draft.mutate({ person, date, asked: dialog });
          }}
          onOpenReport={(report) => { setDialog(null); reveal(report); }}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  );
}

const QueueRow = memo(function QueueRow({ report, selected, tabbable, named }: {
  report: WorkOsReportRow;
  selected: boolean;
  tabbable: boolean;
  /** The All view mixes statuses, so each row says its own. */
  named: boolean;
}) {
  const name = personNameOf(report);
  return (
    <li>
      <button type="button" data-report={report.id} aria-current={selected || undefined} tabIndex={tabbable ? 0 : -1}>
        <PersonPrint personId={personIdOf(report) ?? ""} name={name} />
        <span>
          <span className="db-row-top"><b>{name}</b><small>{formatWorkOsFullDate(report.report_date, "No date")}</small></span>
          <span className="db-row-line">{reportExcerpt(report)}</span>
          <small>{named ? `${reportStatusText(report.status)} · ` : ""}{submittedLabel(report)}</small>
        </span>
      </button>
    </li>
  );
});

function Message({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return <div className="db-message"><h2 tabIndex={-1}>{title}</h2><p>{body}</p><div>{children}</div></div>;
}

function QueueSkeleton() {
  return <ul className="db-loading" aria-label="Loading EOD reports">{Array.from({ length: 5 }, (_, index) => <li key={index}><i className="skeleton db-bone" /><span><i className="skeleton db-bone" /><i className="skeleton db-bone" /></span></li>)}</ul>;
}

function ReaderSkeleton() {
  return <div className="db-page db-loading" role="status" aria-label="Loading the report">{["is-name", "", "is-lead", "is-lead", "", ""].map((size, index) => <i key={index} className={`skeleton db-bone ${size}`} />)}</div>;
}
