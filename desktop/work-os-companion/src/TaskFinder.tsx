import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, CalendarDays, Check, ChevronDown, Info, Search, X } from "lucide-react";
import { TASK_FINDER_STATUSES, type TaskFinderFilters } from "@wrazy/work-os-shared/task-finder";
import { formatWorkOsFullDate } from "./dateFormat";
import { useModalScrollLock } from "./modalScrollLock";
import { PaperDatePicker } from "./PaperDatePicker";
import type { TaskRow } from "./taskWorkspace";
import { taskFinderDatePreset, taskFinderRangeError } from "./taskFinderFilters";
import { TaskFinderResults } from "./TaskFinderResults";
import { useTaskFinderQuery, type TaskFinderSource } from "./workOsQueries";
import "./task-finder.css";

const EMPTY: TaskFinderFilters = { search: "", status: "all", from: "", to: "" };

export function TaskFinder({ entry, currentDate, scope, source, onClose, onOpenTask }: {
  entry: "search" | "date"; currentDate: string; scope?: string; source?: TaskFinderSource;
  onClose: () => void; onOpenTask: (task: TaskRow) => void;
}) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLButtonElement>(null);
  const originRef = useRef<HTMLElement | null>(null);
  const [filters, setFilters] = useState<TaskFinderFilters>(EMPTY);
  const [debounced, setDebounced] = useState("");
  const [composing, setComposing] = useState(false);
  const [datesOpen, setDatesOpen] = useState(entry === "date");
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useModalScrollLock(true);
  const dateError = taskFinderRangeError(filters.from, filters.to);
  const datePresets = ([ ["today", "Today"], ["this_week", "This week"], ["last_week", "Last week"] ] as const).map(([preset, label]) => {
    const range = taskFinderDatePreset(preset, currentDate);
    return { preset, label, range, active: filters.from === range.from && filters.to === range.to };
  });
  const activePreset = datePresets.find((item) => item.active);
  const dateModeLabel = activePreset?.label ?? (filters.from || filters.to ? "Custom range" : "Any time");
  const waitingForText = composing || debounced !== filters.search.trim();
  const query = useTaskFinderQuery({ enabled: !dateError && !waitingForText && !closing, currentDate, scope, source, filters: { ...filters, search: debounced, ...(dateError ? { from: "", to: "" } : {}) } });
  const tasks = dateError || waitingForText ? [] : query.data?.pages.flatMap(page => page.tasks) ?? [];
  const total = dateError || waitingForText ? 0 : query.data?.pages[0]?.totalCount ?? 0;
  const filtered = !!filters.search.trim() || filters.status !== "all" || !!filters.from || !!filters.to;

  useEffect(() => {
    if (composing) return;
    const timer = window.setTimeout(() => setDebounced(filters.search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [filters.search, composing]);

  useEffect(() => {
    const dialog = dialogRef.current;
    originRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.showModal();
    (entry === "date" ? dateRef.current : inputRef.current)?.focus();
    return () => { dialog?.close(); if (closeTimer.current) clearTimeout(closeTimer.current); };
  }, [entry]);

  function completeClose(task?: TaskRow) {
    dialogRef.current?.close();
    originRef.current?.focus({ preventScroll: true });
    onClose();
    // Let the finder unmount and its scroll lock release before opening the
    // existing task drawer, whose own focus lifecycle then becomes the owner.
    if (task) requestAnimationFrame(() => onOpenTask(task));
  }
  function finish(task?: TaskRow) {
    if (closing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { completeClose(task); return; }
    setClosing(true);
    closeTimer.current = setTimeout(() => { closeTimer.current = null; completeClose(task); }, 160);
  }
  const dismiss = () => finish();
  function searchKeys(event: KeyboardEvent<HTMLInputElement>) {
    if (composing || event.nativeEvent.isComposing || waitingForText || dateError) return;
    if (event.key === "ArrowDown") {
      const first = dialogRef.current?.querySelector<HTMLButtonElement>(".task-finder-result");
      if (first) { event.preventDefault(); first.focus(); }
    }
    if (event.key === "Enter" && tasks[0]) { event.preventDefault(); finish(tasks[0]); }
  }
  return createPortal(<dialog ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} className={`task-finder-dialog${closing ? " is-closing" : ""}`}
    onCancel={event => { event.preventDefault(); dismiss(); }}
    onClick={event => { if (event.target === event.currentTarget) dismiss(); }}
    onKeyDown={event => { if (event.key === "Escape" && !event.nativeEvent.isComposing) { event.preventDefault(); event.stopPropagation(); dismiss(); } }}>
    <section className="task-finder-panel">
      <header className="task-finder-heading"><div><h2 id={`${id}-title`}>Find a task</h2><p>Across all your tasks</p></div><button type="button" className="task-finder-close" aria-label="Close task search" title="Close task search" onClick={dismiss}><X size={18} /></button></header>
      <div className="task-finder-controls">
        <label className="task-finder-search"><Search size={21} aria-hidden="true" /><span className="sr-only">Search all your tasks</span><input ref={inputRef} value={filters.search} maxLength={200} placeholder="What are you looking for?" autoComplete="off" onChange={event => setFilters(value => ({ ...value, search: event.target.value }))} onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)} onKeyDown={searchKeys} />{filters.search && <button type="button" aria-label="Clear search" title="Clear search" onClick={() => { setFilters(value => ({ ...value, search: "" })); inputRef.current?.focus(); }}><X size={16} /></button>}</label>
        <div className="task-finder-statuses" role="group" aria-label="Task status">{TASK_FINDER_STATUSES.map(item => <button type="button" key={item.value} aria-pressed={filters.status === item.value} onClick={() => setFilters(value => ({ ...value, status: item.value }))}>{filters.status === item.value && <Check size={12} aria-hidden="true" />}{item.label}</button>)}</div>
        <div className="task-finder-date-row">
          <button type="button" className="task-finder-date-toggle" aria-expanded={datesOpen} aria-controls={`${id}-dates`} onClick={() => setDatesOpen(value => !value)}>
            <span className="task-finder-date-toggle-icon" aria-hidden="true"><CalendarDays size={15} /></span>
            <span className="task-finder-date-toggle-label">Task date</span>
            <span className="task-finder-date-toggle-value">{dateModeLabel}</span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          {(filters.from || filters.to) && <button type="button" className="task-finder-date-chip" aria-label="Clear date range" title="Clear date range" onClick={() => setFilters(value => ({ ...value, from: "", to: "" }))}>
            <span>{filters.from ? formatWorkOsFullDate(filters.from) : "Any start"} – {filters.to ? formatWorkOsFullDate(filters.to) : "Any end"}</span>
            <X size={12} aria-hidden="true" />
          </button>}
        </div>
        {filtered && <button type="button" className="finder-clear-all" onClick={() => {
          setFilters(EMPTY);
          setDebounced("");
          setDatesOpen(false);
          inputRef.current?.focus();
        }}>Clear all filters</button>}
        <div id={`${id}-dates`} className="task-finder-dates" hidden={!datesOpen}>
          <div className="task-finder-presets-row">
            <span className="task-finder-date-kicker">Quick range</span>
            <div className="task-finder-presets" role="group" aria-label="Date shortcuts">
              {datePresets.map(({ preset, label, range, active }) => <button type="button" key={preset} className={active ? "is-active" : ""} aria-pressed={active} onClick={() => setFilters(value => ({ ...value, ...range }))}>{label}</button>)}
              <button type="button" className="task-finder-custom" onClick={() => dateRef.current?.focus()}>Custom range</button>
            </div>
          </div>
          <div className="task-finder-date-fields">
            <div className="task-finder-date-field">
              <span className="task-finder-field-label" aria-hidden="true">From</span>
              <PaperDatePicker ref={dateRef} value={filters.from} onChange={from => setFilters(value => ({ ...value, from }))} label="From" placeholder="Any start" today={currentDate} clearable clearLabel="Clear start" showIcon triggerClassName={`task-finder-date-trigger${filters.from ? " has-value" : ""}`} aria-invalid={!!dateError} aria-describedby={dateError ? `${id}-date-error` : `${id}-date-note`} />
            </div>
            <span className="task-finder-date-dash" aria-hidden="true"><i /></span>
            <div className="task-finder-date-field">
              <span className="task-finder-field-label" aria-hidden="true">To</span>
              <PaperDatePicker value={filters.to} onChange={to => setFilters(value => ({ ...value, to }))} label="To" placeholder="Any end" today={currentDate} clearable clearLabel="Clear end" showIcon triggerClassName={`task-finder-date-trigger${filters.to ? " has-value" : ""}`} aria-invalid={!!dateError} aria-describedby={dateError ? `${id}-date-error` : `${id}-date-note`} />
            </div>
          </div>
          <p id={`${id}-date-note`} className="task-finder-date-note"><Info size={12} aria-hidden="true" />Uses the task’s attributed workday: its due date, recorded completion or creation date.</p>
          {dateError && <p id={`${id}-date-error`} className="task-finder-date-error" role="alert">{dateError}</p>}
        </div>
      </div>
      {dateError ? <div className="task-finder-empty"><p>Adjust your dates to see matching tasks.</p></div> : <TaskFinderResults tasks={tasks} currentDate={currentDate} loading={query.isPending || waitingForText} error={query.isError && !query.isFetchNextPageError} filtered={filtered} total={total} hasMore={!!query.hasNextPage && !waitingForText} loadingMore={query.isFetchingNextPage} loadMoreError={query.isFetchNextPageError} onRetry={() => void query.refetch()} onReset={() => { setFilters(EMPTY); setDebounced(""); inputRef.current?.focus(); }} onLoadMore={() => { if (!query.isFetching) void query.fetchNextPage(); }} onOpen={task => finish(task)} />}
      <footer className="task-finder-footer"><span><ArrowUp size={12} aria-hidden="true" /><ArrowDown size={12} aria-hidden="true" /> Navigate <kbd>Enter</kbd> Open</span><span><kbd>Esc</kbd> Close</span></footer>
    </section>
  </dialog>, document.body);
}
