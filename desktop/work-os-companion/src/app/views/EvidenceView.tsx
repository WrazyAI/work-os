import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import type { TaskEvidenceRecord } from "@wrazy/work-os-shared/completion-evidence";
import { EvidencePreviewDialog, type EvidenceLoader } from "../../EvidencePreview";
import { EvidenceRecordDialog } from "../../EvidenceRecordDialog";
import { EvidenceSourceIcon } from "../../EvidencePrints";
import { EvidenceByline, EvidenceSlip } from "../../EvidenceSlip";
import { PaperDatePicker } from "../../PaperDatePicker";
import { formatWorkOsLetterDate, shiftWorkOsDate } from "../../dateFormat";
import {
  arrangeEvidence,
  buildEvidenceRecords,
  countEvidence,
  EVIDENCE_DAY_LIMIT,
  EVIDENCE_FILTERS,
  evidenceTimeLabel,
  searchEvidence,
  type EvidenceFilter,
  type EvidenceOrder,
  type EvidenceRecord,
  type EvidenceRow,
} from "../../evidenceJournal";
import "../../styles/evidence-postmark.css";

export type EvidenceStatus = "loading" | "error" | "ready";

export interface EvidenceViewProps {
  /** The day on screen and the workspace's current day, as YYYY-MM-DD. */
  date: string;
  today: string;
  timezone?: string | undefined;
  rows: EvidenceRow[] | null;
  status: EvidenceStatus;
  /** Records are on screen but the latest refresh failed. */
  stale?: boolean;
  onDate: (date: string) => void;
  onRetry: () => void;
  onOpenTask?: ((task: { id: string; title: string }) => void) | undefined;
  loadFile: EvidenceLoader;
  onDownloadFile: (attachment: TaskEvidenceRecord) => void;
  /** A record another page asked to show, such as an Insights reference. */
  focusRecordId?: string | null;
}

/** The slip needs room beside a readable list. The rail can be open or closed
 * at one window width, so the page measures itself, not the viewport. */
const SLIP_MIN_WIDTH = 680;

function useHasSlip() {
  const ref = useRef<HTMLElement | null>(null);
  const [hasSlip, setHasSlip] = useState(true);
  useLayoutEffect(() => {
    const page = ref.current;
    if (!page) return;
    const measure = () => { if (page.clientWidth) setHasSlip(page.clientWidth >= SLIP_MIN_WIDTH); };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(page);
    return () => observer.disconnect();
  }, []);
  return { ref, hasSlip };
}

const JournalRow = memo(function JournalRow({ record, day, timezone, selected, hasSlip, onSelect, onOpen }: {
  record: EvidenceRecord;
  day: string;
  timezone?: string | undefined;
  selected: boolean;
  hasSlip: boolean;
  onSelect: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const flags = [record.attribution.kind === "automated" ? record.attribution.label : null, record.correction?.label].filter(Boolean);
  return <li>
    <button
      type="button"
      className="evidence-entry"
      data-evidence-id={record.id}
      aria-current={hasSlip && selected ? "true" : undefined}
      aria-haspopup={hasSlip ? undefined : "dialog"}
      tabIndex={selected ? 0 : -1}
      onClick={() => (hasSlip ? onSelect(record.id) : onOpen(record.id))}
      onDoubleClick={() => { if (hasSlip) onOpen(record.id); }}
      onKeyDown={(event) => { if (hasSlip && event.key === "Enter") { event.preventDefault(); onOpen(record.id); } }}
    >
      <EvidenceSourceIcon record={record} />
      <span className="evidence-row-copy">
        <strong>{record.title}</strong>
        <span className="evidence-row-meta"><EvidenceByline record={record} />{flags.map((flag) => <span key={flag} className="evidence-row-flag">{flag}</span>)}</span>
      </span>
      <time dateTime={record.time.kind === "at" ? record.time.iso : undefined}>{evidenceTimeLabel(record, day, timezone)}</time>
      <ChevronRight className="evidence-row-go" size={16} aria-hidden="true" />
    </button>
  </li>;
});

function JournalSkeleton({ hasSlip }: { hasSlip: boolean }) {
  return <div className="evidence-body" aria-busy="true">
    <p className="sr-only" role="status">Loading evidence</p>
    <div className="evidence-journal" aria-hidden="true">
      <div className="evidence-skeleton-filters">{[58, 74, 104, 80].map((width) => <i key={width} style={{ width }} />)}</div>
      <div className="evidence-rows">{[62, 48, 70, 54, 44, 60].map((width, index) => <div key={index} className="evidence-skeleton-row"><i /><span><i style={{ width: `${width}%` }} /><i style={{ width: `${width * 0.55}%` }} /></span><i /></div>)}</div>
    </div>
    {hasSlip && <div className="evidence-slip" aria-hidden="true"><div className="evidence-ticket evidence-skeleton-ticket"><i /><span><i /><i /><i /></span></div></div>}
  </div>;
}

function Notice({ title, body, action, onAction, alert = false }: { title: string; body?: string; action?: string; onAction?: () => void; alert?: boolean }) {
  return <section className="evidence-blank" role={alert ? "alert" : "status"}>
    <svg viewBox="0 0 96 64" width="96" height="64" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" focusable="false">
      <rect x="6" y="12" width="56" height="40" rx="3" strokeDasharray="3 3" />
      <circle cx="66" cy="30" r="17" /><circle cx="66" cy="30" r="12" />
      <path d="M14 24h22M14 31h16M78 20q6-3 12 0M81 28q5-3 10 0M81 36q5-3 10 0" />
    </svg>
    <h2>{title}</h2>
    {body && <p>{body}</p>}
    {action && <button type="button" className="evidence-solid" onClick={onAction}>{action}</button>}
  </section>;
}

export function EvidenceView({ date, today, timezone, rows, status, stale = false, onDate, onRetry, onOpenTask, loadFile, onDownloadFile, focusRecordId = null }: EvidenceViewProps) {
  const { ref: pageRef, hasSlip } = useHasSlip();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<EvidenceFilter>("all");
  const [order, setOrder] = useState<EvidenceOrder>("newest");
  const [picked, setPicked] = useState<{ day: string; id: string } | null>(() => (focusRecordId ? { day: date, id: focusRecordId } : null));
  const [openId, setOpenId] = useState<string | null>(null);
  const [preview, setPreview] = useState<TaskEvidenceRecord | null>(null);
  const [settle, setSettle] = useState(false);
  const openedFromSlip = useRef(false);
  const listRef = useRef<HTMLUListElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const records = useMemo(() => (status === "ready" ? buildEvidenceRecords(rows, timezone) : []), [rows, status, timezone]);
  const found = useMemo(() => searchEvidence(records, query), [records, query]);
  const counts = useMemo(() => countEvidence(found), [found]);
  const list = useMemo(() => arrangeEvidence(found, filter, order), [found, filter, order]);

  // Selection is always read from the visible list. A record that a search, a
  // refresh, or another day removed can therefore never stay on the slip.
  const pickedIndex = picked && picked.day === date ? list.findIndex((record) => record.id === picked.id) : -1;
  const index = pickedIndex >= 0 ? pickedIndex : 0;
  const selected = list[index] ?? null;
  const opened = openId && selected?.id === openId ? selected : null;

  const rowFor = useCallback((id: string | undefined) => (id
    ? Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>("[data-evidence-id]") ?? []).find((row) => row.dataset.evidenceId === id) ?? null
    : null), []);

  // A linked record can sit far down a dense day.
  const revealId = useRef(focusRecordId);
  useEffect(() => {
    if (!revealId.current || selected?.id !== revealId.current) return;
    revealId.current = null;
    rowFor(selected.id)?.scrollIntoView?.({ block: "center" });
  }, [rowFor, selected?.id]);

  const choose = useCallback((id: string, viaPointer: boolean) => {
    setSettle(viaPointer);
    setPicked({ day: date, id });
  }, [date]);
  const selectRow = useCallback((id: string) => choose(id, true), [choose]);
  const openRow = useCallback((id: string) => { openedFromSlip.current = false; choose(id, false); setOpenId(id); }, [choose]);
  const closePreview = useCallback(() => setPreview(null), []);

  const step = (delta: -1 | 1) => {
    const next = list[index + delta];
    if (!next) return;
    choose(next.id, false);
    if (openId) setOpenId(next.id);
    else rowFor(next.id)?.scrollIntoView?.({ block: "nearest" });
  };

  const closeRecord = useCallback(() => {
    setOpenId(null);
    const id = selected?.id;
    // After the scroll lock has put the page back where it was.
    window.requestAnimationFrame(() => {
      const target = (openedFromSlip.current ? pageRef.current?.querySelector<HTMLElement>("[data-evidence-view]") : null) ?? rowFor(id) ?? searchRef.current;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView?.({ block: "nearest" });
    });
  }, [pageRef, rowFor, selected?.id]);

  // A refresh can remove the open record. Close it, rather than show another
  // one, and return focus to the journal as an ordinary close does.
  useEffect(() => {
    if (!openId || opened) return;
    openedFromSlip.current = false;
    closeRecord();
  }, [closeRecord, openId, opened]);

  const openTaskFromRecord = onOpenTask ? (task: { id: string; title: string }) => {
    if (!openId) { onOpenTask(task); return; }
    closeRecord();
    // Focus is back on the row first, so the task drawer returns it there.
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => onOpenTask(task)));
  } : undefined;

  const onListKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const current = list.findIndex((record) => record.id === (event.target as HTMLElement).closest<HTMLElement>("[data-evidence-id]")?.dataset.evidenceId);
    if (current < 0) return;
    const next = event.key === "ArrowDown" ? Math.min(current + 1, list.length - 1)
      : event.key === "ArrowUp" ? Math.max(current - 1, 0)
        : event.key === "Home" ? 0
          : event.key === "End" ? list.length - 1
            : null;
    if (next === null) return;
    event.preventDefault();
    const record = list[next]!;
    choose(record.id, false);
    rowFor(record.id)?.focus();
  };

  const changeDay = (next: string) => {
    if (!next || next === date || next > today) return;
    setPicked(null);
    setOpenId(null);
    setPreview(null);
    setSettle(false);
    onDate(next);
  };
  const clearSearch = () => { setQuery(""); setFilter("all"); searchRef.current?.focus({ preventScroll: true }); };

  const isToday = date === today;
  const previousDay = shiftWorkOsDate(date, -1);
  const ready = status === "ready";
  const filtered = query.trim() !== "" || filter !== "all";
  const orderLabel = order === "newest" ? "Newest first" : "Oldest first";

  // An empty day that couldn't refresh is not a confirmed empty day.
  const staleNotice = stale ? <p className="evidence-stale" role="status">{records.length ? "Couldn’t refresh. These records may be out of date." : "Couldn’t refresh. Newer evidence may be missing."}<button type="button" className="evidence-quiet" onClick={onRetry}>Try again</button></p> : null;

  return <main ref={pageRef} className="page evidence-page" data-slip={hasSlip || undefined}>
    <div className="evidence-controls">
      <nav className="evidence-days" aria-label="Evidence date">
        <button type="button" className="evidence-round" aria-label="Previous day" title="Previous day" disabled={!previousDay} onClick={() => changeDay(previousDay)}><ChevronLeft size={18} aria-hidden="true" /></button>
        <PaperDatePicker value={date} max={today} today={today} label={`Evidence date: ${formatWorkOsLetterDate(date)}`} onChange={changeDay} triggerClassName="evidence-day-trigger" triggerContent={<span>{formatWorkOsLetterDate(date)}</span>} />
        <button type="button" className="evidence-round" aria-label="Next day" title="Next day" disabled={date >= today} onClick={() => changeDay(shiftWorkOsDate(date, 1))}><ChevronRight size={18} aria-hidden="true" /></button>
        {!isToday && <button type="button" className="evidence-quiet" onClick={() => changeDay(today)}>Today</button>}
      </nav>
      <div className="evidence-find">
        <label className="evidence-finder">
          <Search size={17} aria-hidden="true" />
          <input ref={searchRef} type="search" aria-label="Search evidence" placeholder="Search evidence" value={query} autoComplete="off" spellCheck={false}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Escape" && query) { event.preventDefault(); event.stopPropagation(); setQuery(""); } }} />
          {query && <button type="button" aria-label="Clear search" onClick={() => { setQuery(""); searchRef.current?.focus(); }}><X size={15} aria-hidden="true" /></button>}
        </label>
        <button type="button" className="evidence-round evidence-order" aria-label={`Sort: ${orderLabel.toLowerCase()}`} title={orderLabel} onClick={() => setOrder((current) => (current === "newest" ? "oldest" : "newest"))}>
          {order === "newest" ? <ArrowDownWideNarrow size={18} aria-hidden="true" /> : <ArrowUpNarrowWide size={18} aria-hidden="true" />}
        </button>
      </div>
    </div>

    {status === "loading" && <JournalSkeleton hasSlip={hasSlip} />}
    {status === "error" && <Notice alert title="Couldn’t load evidence" body="Check your connection, then try again." action="Try again" onAction={onRetry} />}
    {ready && records.length === 0 && staleNotice}
    {ready && records.length === 0 && <Notice
      title={isToday ? "No evidence yet today" : "No evidence for this day"}
      body={isToday ? "Work from your connected sources and task files will appear here." : "Nothing was recorded on this date."}
      action={isToday ? "View previous day" : "Back to today"}
      onAction={() => changeDay(isToday ? previousDay : today)}
    />}
    {ready && records.length > 0 && <div className="evidence-body">
      <div className="evidence-journal">
        <div className="evidence-filters" role="group" aria-label="Show">
          {EVIDENCE_FILTERS.map(({ id, label }) => <button key={id} type="button" className="evidence-tab" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}<span>{counts[id]}</span></button>)}
        </div>
        {staleNotice}
        <p className="sr-only" role="status">{filtered ? `${list.length} of ${records.length} records shown` : ""}</p>
        {selected ? <ul ref={listRef} className="evidence-rows" aria-label="Evidence records. Use the up and down arrow keys to move between records." onKeyDown={onListKeyDown}>
          {list.map((record) => <JournalRow key={record.id} record={record} day={date} timezone={timezone} selected={record.id === selected.id} hasSlip={hasSlip} onSelect={selectRow} onOpen={openRow} />)}
        </ul> : <Notice title="No matching records" action="Clear search and filters" onAction={clearSearch} />}
        {(rows?.length ?? 0) >= EVIDENCE_DAY_LIMIT && selected && <p className="evidence-limit">Only the latest {EVIDENCE_DAY_LIMIT} records are shown for this day.</p>}
      </div>
      {hasSlip && selected && <EvidenceSlip record={selected} day={date} timezone={timezone} index={index} total={list.length} onStep={step} onView={() => { openRow(selected.id); openedFromSlip.current = true; }} animate={settle} onPreview={setPreview} onOpenTask={openTaskFromRecord} />}
    </div>}
    {opened && <EvidenceRecordDialog record={opened} day={date} timezone={timezone} index={index} total={list.length} onStep={step} onClose={closeRecord} onOpenTask={openTaskFromRecord} loadFile={loadFile} onDownloadFile={onDownloadFile} />}
    {preview && <EvidencePreviewDialog evidence={preview} loadEvidence={loadFile} onDownload={onDownloadFile} onClose={closePreview} />}
  </main>;
}
