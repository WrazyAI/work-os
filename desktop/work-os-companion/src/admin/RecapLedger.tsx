import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Cable,
  CalendarDays,
  Camera,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GitBranch,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import {
  adminRecapCoverageLabel,
  adminRecapDayLabel,
  adminRecapEvidenceCounts,
  adminRecapMatches,
  adminRecapStatusKey,
  adminRecapStatusLabel,
  groupAdminRecaps,
  sortAdminRecaps,
  type AdminRecapRow,
  type AdminRecapStatusFilter,
} from "@wrazy/work-os-shared/admin-recap-ledger";
import { adminKeys, fetchAdminIntervals, fetchPeople, normalizePeople, todayIso, type AdminIntervalListResponse } from "./data";
import type { ActivityIntervalView } from "./types";
import { Avatar } from "./ui";
import "./recap-ledger.css";

export type RecapRange = "30" | "7" | "today";

export type RecapLedgerFilters = {
  search: string;
  personId: string;
  status: AdminRecapStatusFilter;
  range: RecapRange;
};

const STATUS_OPTIONS: Array<{ value: AdminRecapStatusFilter; label: string }> = [
  { value: "all", label: "All statuses" },
  { value: "awaiting", label: "Awaiting review" },
  { value: "confirmed", label: "Confirmed" },
  { value: "amended", label: "Corrected" },
  { value: "auto", label: "Auto-approved" },
];

function addDaysIso(iso: string, delta: number): string {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function rangeFrom(today: string, range: RecapRange): string {
  if (range === "today") return today;
  return addDaysIso(today, -(Number(range) - 1));
}

function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function formatFrameTime(value: string, timezone: string | null | undefined): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: timezone || undefined, hour: "numeric", minute: "2-digit" }).format(date);
  } catch {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
}

function fullStamp(value: string | null | undefined, timezone: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: timezone || undefined, month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

function dateOnlyLabel(value: string | null | undefined): string {
  const text = String(value ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return "—";
  const date = new Date(`${text}T12:00:00Z`);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date);
}

function toneClass(recap: AdminRecapRow): string {
  const key = adminRecapStatusKey(recap);
  return key === "awaiting" ? "tone-awaiting"
    : key === "auto" ? "tone-auto"
      : key === "amended" ? "tone-amended" : "tone-confirmed";
}

function toRecapRow(row: ActivityIntervalView & { personId: string; personName: string | null }): AdminRecapRow {
  return {
    id: row.id,
    personId: row.personId,
    personName: row.personName,
    label: row.label,
    windowStart: row.windowStart,
    windowEnd: row.windowEnd,
    localDate: row.localDate ?? (row.windowStart ? row.windowStart.slice(0, 10) : null),
    timezone: row.timezone ?? null,
    generationStatus: row.generationStatus,
    reviewStatus: row.reviewStatus,
    reviewSource: row.reviewSource ?? null,
    payrollDate: row.payrollDate ?? null,
    headline: row.headline,
    detail: row.detail,
    activities: row.activities ?? [],
    workflow: row.workflow ?? [],
    uncertainties: row.uncertainties ?? [],
    employeeFeedback: row.employeeFeedback,
    recordedActivity: row.recordedActivity ?? [],
    evidence: (row.evidence ?? []).map((frame) => ({
      summaryId: frame.summaryId ?? frame.id ?? null,
      capturedAt: frame.capturedAt,
      visibleApp: frame.visibleApp ?? null,
      frameSummary: frame.frameSummary ?? frame.summary ?? null,
      usedInModel: frame.usedInModel !== false,
      retained: frame.retained !== false,
    })),
    evidenceCount: row.evidenceCount,
    evidenceExpired: row.evidenceExpired,
    coverage: row.coverage ?? null,
    generatedAt: row.generatedAt,
    reviewedAt: row.reviewedAt,
    failureReason: row.failureReason,
  };
}

function Disclosure({ title, count, defaultOpen = false, children }: {
  title: string;
  count?: number;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details
      className="admin-recap-disclosure"
      open={open}
      onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}
    >
      <summary>
        {title}
        {typeof count === "number" ? <span className="admin-recap-disclosure-count">{count}</span> : null}
      </summary>
      <div className="admin-recap-disclosure-body">{children}</div>
    </details>
  );
}

export type RecapLedgerViewProps = {
  rows: AdminRecapRow[];
  selected: AdminRecapRow | null;
  today: string;
  filters: RecapLedgerFilters;
  people: Array<{ id: string; name: string }>;
  loading?: boolean;
  error?: string | null;
  selectedLoading?: boolean;
  selectedId?: string | null;
  refreshing?: boolean;
  onFilters: (patch: Partial<RecapLedgerFilters>) => void;
  onSelect: (recapId: string) => void;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onRefresh?: () => void;
};

/** Pure ledger/detail view. The data wrapper below owns fetching and selection. */
export function RecapLedgerView({
  rows,
  selected,
  today,
  filters,
  people,
  loading = false,
  error = null,
  selectedLoading = false,
  selectedId = null,
  refreshing = false,
  onFilters,
  onSelect,
  onClose,
  onPrev,
  onNext,
  onRefresh,
}: RecapLedgerViewProps) {
  const visible = useMemo(
    () => rows.filter((row) => row.generationStatus === "ready" && adminRecapMatches(row, filters)),
    [rows, filters],
  );
  const awaitingCount = useMemo(() => {
    if (filters.status === "awaiting") return visible.length;
    return rows.filter((row) => adminRecapStatusKey(row) === "awaiting"
      && adminRecapMatches(row, { search: filters.search, personId: filters.personId, status: "all" })).length;
  }, [filters.personId, filters.search, filters.status, rows, visible.length]);
  const groups = useMemo(() => groupAdminRecaps(visible), [visible]);
  const filtersActive = Boolean(filters.search.trim() || filters.personId || filters.status !== "all" || filters.range !== "30");
  const countText = loading
    ? ""
    : `${visible.length} ${visible.length === 1 ? "recap" : "recaps"}${filters.status === "all" && awaitingCount > 0 ? ` · ${awaitingCount} awaiting review` : ""}`;

  const clearFilters = () => onFilters({ search: "", personId: "", status: "all", range: "30" });

  return (
    <div>
      <div className="admin-recap-toolbar" role="search" aria-label="Filter recaps">
        <label className="admin-recap-search">
          <Search size={14} aria-hidden />
          <input
            type="search"
            value={filters.search}
            onChange={(event) => onFilters({ search: event.target.value })}
            placeholder="Search recaps"
            aria-label="Search recaps"
            autoComplete="off"
          />
        </label>
        <select
          className={`admin-recap-select${filters.personId ? " is-active" : ""}`}
          value={filters.personId}
          onChange={(event) => onFilters({ personId: event.target.value })}
          aria-label="Filter recaps by person"
        >
          <option value="">All people</option>
          {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
        <select
          className={`admin-recap-select${filters.status !== "all" ? " is-active" : ""}`}
          value={filters.status}
          onChange={(event) => onFilters({ status: event.target.value as AdminRecapStatusFilter })}
          aria-label="Filter recaps by status"
        >
          {STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <select
          className={`admin-recap-select${filters.range !== "30" ? " is-active" : ""}`}
          value={filters.range}
          onChange={(event) => onFilters({ range: event.target.value as RecapRange })}
          aria-label="Recap date range"
        >
          <option value="30">Last 30 days</option>
          <option value="7">Last 7 days</option>
          <option value="today">Today</option>
        </select>
        {filtersActive ? <button type="button" className="admin-recap-clear" onClick={clearFilters}>Clear</button> : null}
        <span style={{ flex: "1 1 12px" }} />
        <span className="admin-recap-count" role="status">{countText}</span>
        <button
          type="button"
          className="admin-recap-icon-button"
          aria-label="Refresh recaps"
          title="Refresh recaps"
          disabled={refreshing || !onRefresh}
          onClick={onRefresh}
        >
          <RefreshCw size={15} className={refreshing ? "admin-recap-spin" : undefined} aria-hidden />
        </button>
      </div>

      <div className="admin-recap-split">
        <div>
          {error ? (
            <p className="admin-recap-notice" role="alert">{error}</p>
          ) : loading ? (
            <div className="admin-recap-ledger" aria-busy="true">
              <div className="admin-recap-loading" aria-hidden="true">
                {Array.from({ length: 6 }).map((_, index) => <div key={index} className="admin-recap-skeleton" />)}
              </div>
            </div>
          ) : !visible.length ? (
            <div className="admin-recap-empty">
              <h3>{filtersActive ? "No recaps match these filters" : "No recaps in this range"}</h3>
              <p>{filtersActive ? "Try another person, status, or date range." : "Activity recaps appear here after a work interval is summarized."}</p>
              {filtersActive ? <button type="button" className="admin-recap-clear" onClick={clearFilters}>Clear filters</button> : null}
            </div>
          ) : (
            <div className="admin-recap-ledger">
              {groups.map((group) => (
                <section key={group.date || "unknown"}>
                  <h3 className="admin-recap-day">
                    <span>{adminRecapDayLabel(group.date, today)}</span>
                    <span>{group.items.length} {group.items.length === 1 ? "recap" : "recaps"}</span>
                  </h3>
                  <ul className="admin-recap-list">
                    {group.items.map((recap) => (
                      <li key={recap.id}>
                        <button
                          type="button"
                          className="admin-recap-row"
                          aria-current={selectedId === recap.id ? "true" : undefined}
                          data-admin-recap-row={recap.id}
                          aria-label={`Open recap for ${recap.personName ?? "Unmapped person"}: ${recap.headline ?? recap.label}`}
                          onClick={() => onSelect(recap.id)}
                        >
                          <span className="admin-recap-row-time">{recap.label}</span>
                          <span className="admin-recap-row-main">
                            <span className="admin-recap-row-top">
                              <span className="admin-recap-person admin-name-mark"><Avatar name={recap.personName ?? "?"} personId={recap.personId} size={20} /><span>{recap.personName ?? "Unmapped person"}</span></span>
                              <span className={`admin-recap-status ${toneClass(recap)}`}>{adminRecapStatusLabel(recap)}</span>
                            </span>
                            <span className="admin-recap-headline">{recap.headline ?? "No headline recorded"}</span>
                            {recap.detail ? <span className="admin-recap-row-detail">{recap.detail}</span> : null}
                            <EvidenceLine recap={recap} />
                          </span>
                          <ChevronRight size={16} className="admin-recap-row-chevron" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>

        {selectedId && selected ? (
          <button type="button" className="admin-recap-scrim" aria-label="Close recap details" onClick={onClose} />
        ) : null}
        {selectedId ? (
          <aside className="admin-recap-folio" aria-label={selected ? `Recap for ${selected.personName ?? "Unmapped person"}` : "Recap"} tabIndex={-1}>
            {selected ? (
              <RecapFolio recap={selected} today={today} onClose={onClose} onPrev={onPrev} onNext={onNext} />
            ) : selectedLoading ? (
              <div className="admin-recap-folio-loading" aria-busy="true" aria-hidden="true">
                <div className="admin-recap-skeleton" />
                <div className="admin-recap-skeleton" />
                <div className="admin-recap-skeleton" />
              </div>
            ) : (
              <div className="admin-recap-folio-loading">
                <p className="admin-recap-provenance-note" style={{ borderTop: 0, paddingTop: 0, marginTop: 0 }}>This recap is not available in this workspace.</p>
                <button type="button" className="admin-recap-icon-button is-quiet" aria-label="Close recap details" onClick={onClose}><X size={15} aria-hidden /></button>
              </div>
            )}
          </aside>
        ) : (
          <aside className="admin-recap-empty-panel" aria-label="Recap details">
            <h2>Select a recap</h2>
            <p>Choose a recap from the ledger to see its evidence.</p>
          </aside>
        )}
      </div>
    </div>
  );
}

function EvidenceLine({ recap }: { recap: AdminRecapRow }) {
  const counts = adminRecapEvidenceCounts(recap);
  if (!counts.total) return null;
  return (
    <span className="admin-recap-evidence-line">
      {counts.screenshots ? <span><Camera size={12} aria-hidden /> {counts.screenshots}<span className="sr-only"> {counts.screenshots === 1 ? "screenshot" : "screenshots"}</span></span> : null}
      {counts.github ? <span><GitBranch size={12} aria-hidden /> {counts.github}<span className="sr-only"> {counts.github === 1 ? "GitHub event" : "GitHub events"}</span></span> : null}
      {counts.ghl ? <span><Cable size={12} aria-hidden /> {counts.ghl}<span className="sr-only"> {counts.ghl === 1 ? "GoHighLevel action" : "GoHighLevel actions"}</span></span> : null}
    </span>
  );
}

function RecapFolio({ recap, today, onClose, onPrev, onNext }: {
  recap: AdminRecapRow;
  today: string;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
}) {
  const frames = recap.evidence ?? [];
  const recorded = recap.recordedActivity ?? [];
  const github = recorded.filter((entry) => entry.source !== "ghl");
  const ghl = recorded.filter((entry) => entry.source === "ghl");
  const coverage = adminRecapCoverageLabel(recap.coverage);
  const activities = recap.activities ?? [];
  const workflow = recap.workflow ?? [];
  const uncertainties = recap.uncertainties ?? [];
  const notReady = Boolean(recap.generationStatus && recap.generationStatus !== "ready");
  const provenance: Array<[string, string]> = [];
  if (recap.reviewedAt) provenance.push(["Reviewed", fullStamp(recap.reviewedAt, recap.timezone)]);
  if (recap.generatedAt) provenance.push(["Generated", fullStamp(recap.generatedAt, recap.timezone)]);
  if (coverage) provenance.push(["Coverage", coverage]);
  if (recap.reviewSource === "payroll_auto" && recap.payrollDate) provenance.push(["Payroll approval", dateOnlyLabel(recap.payrollDate)]);
  if (recap.evidenceExpired) provenance.push(["Retention", "Screenshots expired after 30 days; the recap text is kept."]);
  const canStep = Boolean(onPrev && onNext);

  return (
    <>
      <header className="admin-recap-folio-head">
        <div style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
          <button type="button" className="admin-recap-icon-button is-quiet" aria-label="Previous recap" title="Previous recap" disabled={!canStep} onClick={onPrev}><ChevronLeft size={15} aria-hidden /></button>
          <button type="button" className="admin-recap-icon-button is-quiet" aria-label="Next recap" title="Next recap" disabled={!canStep} onClick={onNext}><ChevronRight size={15} aria-hidden /></button>
        </div>
        <button type="button" className="admin-recap-icon-button is-quiet" aria-label="Close recap details" title="Close recap details" onClick={onClose}><X size={15} aria-hidden /></button>
      </header>
      <div className="admin-recap-folio-body">
        <div className="admin-recap-folio-person">
          <span className="admin-recap-person admin-name-mark"><Avatar name={recap.personName ?? "?"} personId={recap.personId} size={28} /><span>{recap.personName ?? "Unmapped person"}</span></span>
          <span className={`admin-recap-status ${toneClass(recap)}`}>{adminRecapStatusLabel(recap)}</span>
        </div>
        <p className="admin-recap-window">
          <CalendarDays size={13} aria-hidden />
          <span>{adminRecapDayLabel(recap.localDate ?? recap.windowStart.slice(0, 10), today)} · {recap.label}</span>
        </p>
        {notReady ? (
          <p className="admin-recap-notice" style={{ marginTop: 12 }}>
            {recap.failureReason || (recap.generationStatus === "preparing" ? "This recap is still being prepared." : "This recap is not ready yet.")}
          </p>
        ) : (
          <>
            <h2 className="admin-recap-folio-headline">{recap.headline ?? "No headline recorded"}</h2>
            {recap.detail ? <p className="admin-recap-folio-detail">{recap.detail}</p> : null}
            {activities.length ? (
              <ul className="admin-recap-activities" aria-label="Observed activity">
                {activities.map((activity, index) => <li key={`${index}-${activity.slice(0, 24)}`}>{activity}</li>)}
              </ul>
            ) : null}
            {workflow.length > 1 ? <p className="admin-recap-meta-line"><strong>Flow</strong> · {workflow.join(" → ")}</p> : null}
            {recap.employeeFeedback ? (
              <div className="admin-recap-correction">
                <strong>Employee correction</strong>
                <p>{recap.employeeFeedback}</p>
              </div>
            ) : null}
            {uncertainties.length ? (
              <ul className="admin-recap-gaps" aria-label="Gaps noted in this recap">
                <strong>Gaps noted</strong>
                {uncertainties.map((note) => <li key={note}>· {note}</li>)}
              </ul>
            ) : null}
            {frames.length ? (
              <Disclosure title="Screenshots" count={frames.length} defaultOpen>
                <ul className="admin-recap-frames">
                  {frames.map((frame, index) => {
                    const expired = frame.retained === false;
                    return (
                      <li key={`${frame.summaryId ?? frame.id ?? index}-${frame.capturedAt}`} className="admin-recap-frame">
                        <span className="admin-recap-frame-time">{formatFrameTime(frame.capturedAt, recap.timezone)}</span>
                        <span className="admin-recap-frame-copy">
                          <span className="admin-recap-frame-meta">
                            {frame.visibleApp ? <span className="admin-recap-frame-app">{frame.visibleApp}</span> : null}
                            {frame.usedInModel === false ? <span className="admin-recap-frame-warning">Not used in recap</span> : null}
                            {expired ? <span className="admin-recap-frame-warning">Image expired</span> : null}
                          </span>
                          <span className="admin-recap-frame-summary">{frame.frameSummary ?? frame.summary ?? "Frame retained without a text summary."}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {coverage ? <p className="admin-recap-section-note">{coverage}</p> : null}
              </Disclosure>
            ) : null}
            {github.length ? (
              <Disclosure title="GitHub" count={github.length} defaultOpen>
                <RecordedList entries={github} />
              </Disclosure>
            ) : null}
            {ghl.length ? (
              <Disclosure title="GoHighLevel" count={ghl.length}>
                <RecordedList entries={ghl} />
              </Disclosure>
            ) : null}
            {provenance.length ? (
              <Disclosure title="Provenance">
                <dl className="admin-recap-provenance">
                  {provenance.map(([label, value]) => (
                    <div key={label} style={{ display: "contents" }}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="admin-recap-provenance-note">Observed activity is context, not task completion or attendance.</p>
              </Disclosure>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}

function RecordedList({ entries }: { entries: NonNullable<AdminRecapRow["recordedActivity"]> }) {
  return (
    <ul className="admin-recap-provider-list">
      {entries.map((entry, index) => {
        const href = safeHttpUrl(entry.url);
        return (
          <li key={`${entry.eventId ?? index}-${entry.description}`} className="admin-recap-provider-item">
            <span className="admin-recap-provider-copy">
              <span className={`admin-recap-relation${entry.relation === "performed" ? " is-performed" : ""}`}>
                {entry.relation === "performed" ? "Performed" : "Triggered by their work"}
              </span>
              <span className="admin-recap-provider-title">{entry.description}</span>
            </span>
            {href ? <a className="admin-recap-provider-open" href={href} target="_blank" rel="noreferrer">Open <ExternalLink size={11} aria-hidden /></a> : null}
          </li>
        );
      })}
    </ul>
  );
}

const RECAP_PAGE_SIZE = 200;

async function fetchAllAdminIntervals(filters: Record<string, string>): Promise<AdminIntervalListResponse> {
  const intervals: AdminIntervalListResponse["intervals"] = [];
  let offset = 0;
  for (;;) {
    const page = await fetchAdminIntervals({ ...filters, limit: String(RECAP_PAGE_SIZE), offset: String(offset) });
    intervals.push(...page.intervals);
    if (page.intervals.length < RECAP_PAGE_SIZE) return { intervals };
    offset += page.intervals.length;
  }
}

/** Fetching wrapper for the Tasks & Recaps ledger. */
export default function RecapLedger({ initialRecapId = null, initialPersonId = "", onRecapChange }: {
  initialRecapId?: string | null;
  initialPersonId?: string;
  onRecapChange?: (recapId: string | null) => void;
}) {
  const [today] = useState(todayIso);
  const [filters, setFilters] = useState<RecapLedgerFilters>({ search: "", personId: initialPersonId, status: "all", range: "30" });
  const [selectedId, setSelectedId] = useState<string | null>(initialRecapId);
  const [previousRecapProp, setPreviousRecapProp] = useState(initialRecapId);
  if (initialRecapId !== previousRecapProp) {
    setPreviousRecapProp(initialRecapId);
    setSelectedId(initialRecapId ?? null);
  }
  useEffect(() => {
    setFilters((current) => current.personId === initialPersonId ? current : { ...current, personId: initialPersonId });
  }, [initialPersonId]);
  const restoreRowId = useRef<string | null>(null);

  const people = useQuery({
    queryKey: adminKeys.people(),
    queryFn: fetchPeople,
    select: normalizePeople,
    staleTime: 60_000,
  });
  const from = rangeFrom(today, filters.range);
  const queryFilters: Record<string, string> = { from, to: today, limit: "200" };
  if (filters.personId) queryFilters.personId = filters.personId;
  if (filters.status === "awaiting") queryFilters.review_status = "inferred";
  const intervals = useQuery({
    queryKey: adminKeys.intervals(queryFilters),
    queryFn: () => fetchAllAdminIntervals(queryFilters),
    staleTime: 30_000,
  });

  const loaded = useMemo(
    () => (intervals.data?.intervals ?? []).filter((row) => row.generationStatus === "ready"),
    [intervals.data],
  );
  const needsRecap = Boolean(selectedId && !loaded.some((row) => row.id === selectedId));
  const selectedLookup = useQuery({
    queryKey: adminKeys.recap(selectedId ?? ""),
    queryFn: () => fetchAdminIntervals({ intervalId: selectedId ?? "", limit: "1" }),
    enabled: needsRecap && !intervals.isPending,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (restoreRowId.current) {
      const id = restoreRowId.current;
      restoreRowId.current = null;
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLElement>(`[data-admin-recap-row="${id}"]`)?.focus();
      });
    }
  }, [selectedId]);

  const rows = useMemo(() => {
    const byId = new Map<string, AdminRecapRow>();
    for (const row of loaded) byId.set(row.id, toRecapRow(row));
    for (const row of selectedLookup.data?.intervals ?? []) {
      if (!byId.has(row.id)) byId.set(row.id, toRecapRow(row));
    }
    return sortAdminRecaps([...byId.values()]);
  }, [loaded, selectedLookup.data]);

  const selected = useMemo(() => rows.find((row) => row.id === selectedId) ?? null, [rows, selectedId]);
  const selectedLoading = Boolean(selectedId && !selected && (intervals.isPending || selectedLookup.isPending));

  const chooseRecap = (id: string | null) => {
    setSelectedId(id);
    onRecapChange?.(id);
  };

  const closeRecap = () => {
    if (selectedId) restoreRowId.current = selectedId;
    chooseRecap(null);
  };

  const filteredRows = useMemo(() => {
    const matchIndex = rows.findIndex((row) => row.id === selectedId && adminRecapMatches(row, filters));
    return matchIndex >= 0 ? rows.filter((row) => row.generationStatus === "ready" && adminRecapMatches(row, filters)) : rows.filter((row) => row.generationStatus === "ready");
  }, [filters, rows, selectedId]);

  const updateFilters = (patch: Partial<RecapLedgerFilters>) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    if (selectedId) {
      const current = rows.find((row) => row.id === selectedId);
      const selectedDay = current ? (current.localDate ?? current.windowStart.slice(0, 10)) : null;
      const nextFrom = rangeFrom(today, next.range);
      const inRange = !selectedDay || (selectedDay >= nextFrom && selectedDay <= today);
      if (current && (!adminRecapMatches(current, next) || !inRange)) {
        setSelectedId(null);
        onRecapChange?.(null);
      }
    }
  };

  const stepRecap = (direction: -1 | 1) => {
    const currentIndex = filteredRows.findIndex((row) => row.id === selectedId);
    if (filteredRows.length < 2 || currentIndex < 0) return;
    const next = filteredRows[(currentIndex + direction + filteredRows.length) % filteredRows.length];
    if (next) chooseRecap(next.id);
  };

  useEffect(() => {
    if (!selectedId) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeRecap();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- closeRecap reads current selection each render
  }, [selectedId]);

  const peopleOptions = (people.data?.people ?? [])
    .map((person) => ({ id: String(person.id), name: String(person.display_name ?? "Unnamed") }))
    .sort((left, right) => left.name.localeCompare(right.name));

  return (
    <RecapLedgerView
      rows={rows}
      selected={selected}
      today={today}
      filters={filters}
      people={peopleOptions}
      loading={intervals.isPending && !intervals.data}
      error={intervals.error ? (intervals.error as Error).message : null}
      selectedLoading={selectedLoading}
      selectedId={selectedId}
      refreshing={intervals.isFetching || selectedLookup.isFetching}
      onFilters={updateFilters}
      onSelect={chooseRecap}
      onClose={closeRecap}
      onPrev={() => stepRecap(-1)}
      onNext={() => stepRecap(1)}
      onRefresh={() => {
        void intervals.refetch();
        if (selectedId && needsRecap) void selectedLookup.refetch();
      }}
    />
  );
}
