import { Filters } from "./ui/Choice";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, CalendarDays, Check, ChevronDown, Search, X } from "lucide-react";
import { TASK_FINDER_STATUSES, type TaskFinderFilters } from "@wrazy/work-os-shared/task-finder";
import { formatWorkOsRange } from "./dateFormat";
import { useModalScrollLock } from "./modalScrollLock";
import { PaperRangePicker } from "./PaperDatePicker";
import type { TaskRow } from "./taskWorkspace";
import { taskFinderDatePreset } from "./taskFinderFilters";
import { TaskFinderResults } from "./TaskFinderResults";
import { useTaskFinderQuery, type TaskFinderSource } from "./workOsQueries";
import { Button, IconButton } from "./ui/Button";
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
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useModalScrollLock(true);
  const datePresets = ([["today", "Today"], ["this_week", "This week"], ["last_week", "Last week"]] as const).map(([preset, label]) => ({ label, ...taskFinderDatePreset(preset, currentDate) }));
  const dateLabel = datePresets.find(({ from, to }) => from === filters.from && to === filters.to)?.label ?? (filters.from || filters.to ? formatWorkOsRange(filters.from, filters.to) : "Any time");
  const waitingForText = composing || debounced !== filters.search.trim();
  const query = useTaskFinderQuery({ enabled: !waitingForText && !closing, currentDate, scope, source, filters: { ...filters, search: debounced } });
  const tasks = waitingForText ? [] : query.data?.pages.flatMap(page => page.tasks) ?? [];
  const total = waitingForText ? 0 : query.data?.pages[0]?.totalCount ?? 0;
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
    if (entry === "date") dateRef.current?.click(); else inputRef.current?.focus();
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
    if (composing || event.nativeEvent.isComposing || waitingForText) return;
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
      <header className="task-finder-heading"><div><h2 id={`${id}-title`}>Find a task</h2></div><IconButton icon={X} label="Close task search" onClick={dismiss} /></header>
      <div className="task-finder-controls">
        <label className="task-finder-search"><Search size={21} aria-hidden="true" /><span className="sr-only">Search all your tasks</span><input ref={inputRef} value={filters.search} maxLength={200} placeholder="What are you looking for?" autoComplete="off" onChange={event => setFilters(value => ({ ...value, search: event.target.value }))} onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)} onKeyDown={searchKeys} />{filters.search && <IconButton icon={X} label="Clear search" onClick={() => { setFilters(value => ({ ...value, search: "" })); inputRef.current?.focus(); }} />}</label>
        <Filters label="Task status" items={TASK_FINDER_STATUSES.map(item => ({ id: item.value, label: item.label }))} value={filters.status} onChange={status => setFilters(value => ({ ...value, status }))} />
        <div className="task-finder-date-row">
          <PaperRangePicker ref={dateRef} from={filters.from} to={filters.to} today={currentDate} presets={datePresets} openEnded clearLabel="Any time"
            label={`Task date: ${dateLabel}`} panelLabel="Task date" onChange={range => setFilters(value => ({ ...value, ...range }))}>
            <CalendarDays size={15} aria-hidden="true" /><span>{dateLabel}</span><ChevronDown size={14} aria-hidden="true" />
          </PaperRangePicker>
        </div>
        {filtered && <Button kind="quiet"
                       onClick={() => {
          setFilters(EMPTY);
          setDebounced("");
          inputRef.current?.focus();
        }}>Clear all filters</Button>}
      </div>
      <TaskFinderResults tasks={tasks} currentDate={currentDate} loading={query.isPending || waitingForText} error={query.isError && !query.isFetchNextPageError} filtered={filtered} total={total} hasMore={!!query.hasNextPage && !waitingForText} loadingMore={query.isFetchingNextPage} loadMoreError={query.isFetchNextPageError} onRetry={() => void query.refetch()} onReset={() => { setFilters(EMPTY); setDebounced(""); inputRef.current?.focus(); }} onLoadMore={() => { if (!query.isFetching) void query.fetchNextPage(); }} onOpen={task => finish(task)} />
      <footer className="task-finder-footer"><span><ArrowUp size={12} aria-hidden="true" /><ArrowDown size={12} aria-hidden="true" /> Navigate <kbd>Enter</kbd> Open</span><span><kbd>Esc</kbd> Close</span></footer>
    </section>
  </dialog>, document.body);
}
