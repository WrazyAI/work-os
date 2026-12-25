import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Cable, Camera, ChevronLeft, ChevronRight, ExternalLink, GitBranch, Search, X } from "lucide-react";
import {
  adminRecapCoverageLabel,
  adminRecapDayKey,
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
import { ClearPrint, LedgerPrint } from "./DocketArt";
import { formatDay, shiftDay, weekLabel, weekStart } from "./docketDates";
import { WeekCalendar, type DayCount, type DocketLayout } from "./DocketWeek";
import { PersonPrint } from "./DispatchArt";
import { FilterField, FilterSheet, useCompactAdmin } from "./FilterSheet";
import { Picker } from "./Picker";
import { useCloseIfGone, useKept, useSection, type SectionMemory } from "./sectionMemory";
import type { ActivityIntervalView } from "./types";
import { AdminButton, cycleFocus, Notice } from "./ui";
import { ScreenshotReel } from "../ScreenshotViewer";
import "./docket.css";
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

const RANGE_OPTIONS: Array<{ value: RecapRange; label: string }> = [
  { value: "30", label: "Last 30 days" },
  { value: "7", label: "Last 7 days" },
  { value: "today", label: "Today" },
];

function rangeFrom(today: string, range: RecapRange): string {
  return range === "today" ? today : shiftDay(today, 1 - Number(range));
}

const NARROW = "(max-width: 1180px)";

/** Whether the reading panel opens over the ledger instead of beside it. */
function useNarrow() {
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia?.(NARROW).matches === true);
  useEffect(() => {
    const media = window.matchMedia?.(NARROW);
    if (!media) return;
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return narrow;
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

export function toneClass(recap: AdminRecapRow): string {
  const key = adminRecapStatusKey(recap);
  return key === "awaiting" ? "tone-awaiting"
    : key === "auto" ? "tone-auto"
      : key === "amended" ? "tone-amended" : "tone-confirmed";
}

export function toRecapRow(row: ActivityIntervalView & { personId: string; personName: string | null }): AdminRecapRow {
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
  /** Every recap in the period on screen, before search, person and status. */
  rows: AdminRecapRow[];
  selected: AdminRecapRow | null;
  today: string;
  filters: RecapLedgerFilters;
  people: Array<{ id: string; name: string }>;
  /** The summary or week calendar above the ledger. */
  banner?: ReactNode;
  /** The calendar chooses the period itself, so the range control steps aside. */
  hideRange?: boolean;
  period?: string;
  day?: string;
  loading?: boolean;
  error?: string | null;
  stale?: string | null;
  selectedLoading?: boolean;
  selectedId?: string | null;
  onFilters: (patch: Partial<RecapLedgerFilters>) => void;
  onSelect: (recapId: string) => void;
  onClose: () => void;
  onDay?: (day: string) => void;
  onPrev?: () => void;
  onNext?: () => void;
  onRetry?: () => void;
  /** Who is reading: only a recap of their own shows its pictures. */
  viewerPersonId?: string;
};

/** Pure ledger and reading panel. The wrapper below owns fetching and selection. */
export function RecapLedgerView({ viewerPersonId = "", rows, selected, today, filters, people, banner, hideRange = false, period, day = "", loading = false, error = null, stale = null, selectedLoading = false, selectedId = null, onFilters, onSelect, onClose, onDay, onPrev, onNext, onRetry }: RecapLedgerViewProps) {
  const visible = useMemo(() => rows.filter((row) => row.generationStatus === "ready" && adminRecapMatches(row, filters)), [rows, filters]);
  const groups = useMemo(() => groupAdminRecaps(visible), [visible]);
  const narrow = useNarrow();
  const compact = useCompactAdmin();
  const panelRef = useRef<HTMLElement>(null);
  const over = narrow && !!selectedId;
  const filtersActive = Boolean(filters.search.trim() || filters.personId || filters.status !== "all" || (!hideRange && filters.range !== "30"));
  const clearFilters = () => onFilters({ search: "", personId: "", status: "all", range: hideRange ? filters.range : "30" });

  // Over the ledger the panel is modal, so it takes focus; beside it, the
  // reader keeps their place in the list. A new recap starts at its top.
  useEffect(() => {
    if (!selectedId) return;
    panelRef.current?.scrollTo?.(0, 0);
    if (over) panelRef.current?.focus({ preventScroll: true });
  }, [over, selectedId]);

  const panel = selectedId ? (
    <aside
      ref={panelRef}
      className="admin-recap-folio"
      aria-label={selected ? `Recap for ${selected.personName ?? "Unmapped person"}` : "Recap"}
      role={over ? "dialog" : undefined}
      aria-modal={over || undefined}
      tabIndex={-1}
      onKeyDown={(event) => { if (over && event.key === "Tab") cycleFocus(event.nativeEvent, panelRef.current); }}
    >
      {selected ? (
        <RecapFolio recap={selected} viewerPersonId={viewerPersonId} today={today} onClose={onClose} onPrev={onPrev} onNext={onNext} />
      ) : <>
        <header className="admin-recap-folio-head">
          <span />
          <button type="button" className="admin-recap-icon-button" aria-label="Close recap details" onClick={onClose}><X size={17} aria-hidden /></button>
        </header>
        {selectedLoading ? (
          <div className="admin-recap-loading" role="status" aria-label="Loading recap"><i /><i /><i /></div>
        ) : (
          <div className="admin-recap-folio-body">
            <h2 className="admin-recap-folio-headline">This recap isn’t available</h2>
            <p className="admin-recap-folio-detail">It may have been removed, or it belongs to another workspace.</p>
          </div>
        )}
      </>}
    </aside>
  ) : narrow ? null : (
    <aside className="admin-recap-empty-panel" aria-label="Recap details">
      <h2>Select a recap</h2>
      <p>Choose a recap to see its evidence.</p>
    </aside>
  );

  return <>
    {banner}
    <div className={`dk-toolbar is-recaps${compact ? " is-compact" : ""}`} role="search" aria-label="Filter recaps">
      <label className="dk-search">
        <Search size={16} aria-hidden />
        <input type="search" value={filters.search} onChange={(event) => onFilters({ search: event.target.value })} placeholder="Search recaps" aria-label="Search recaps" autoComplete="off" />
      </label>
      <FilterSheet compact={compact} count={[filters.personId, filters.status !== "all", !hideRange && filters.range !== "30"].filter(Boolean).length} onClear={clearFilters}>
      <FilterField label="Person"><Picker
        ariaLabel="Filter recaps by person"
        searchLabel="Find a person"
        value={filters.personId}
        options={[{ value: "", label: "All people" }, ...people.map((person) => ({ value: person.id, label: person.name, lead: <PersonPrint personId={person.id} name={person.name} /> }))]}
        onChange={(personId) => onFilters({ personId })}
      /></FilterField>
      <FilterField label="Status"><Picker ariaLabel="Filter recaps by status" value={filters.status} className={filters.status === "all" ? "is-default" : undefined} options={STATUS_OPTIONS} onChange={(status) => onFilters({ status })} /></FilterField>
      {hideRange ? null : <FilterField label="Dates"><Picker ariaLabel="Recap date range" align="right" value={filters.range} className={filters.range === "30" ? "is-default" : undefined} options={RANGE_OPTIONS} onChange={(range) => onFilters({ range })} /></FilterField>}
      </FilterSheet>
    </div>

    {loading || error ? null : (
      <div className="dk-result">
        <span role="status">{visible.length.toLocaleString("en-US")} {visible.length === 1 ? "recap" : "recaps"}{period ? ` · ${period}` : ""}</span>
        {day && onDay ? <button type="button" onClick={() => onDay("")}>Whole week <X size={14} aria-hidden /></button> : null}
        {filtersActive ? <button type="button" onClick={clearFilters}>Clear filters <X size={14} aria-hidden /></button> : null}
      </div>
    )}
    {stale ? <Notice tone="warn" action={<AdminButton onClick={onRetry}>Refresh</AdminButton>}>{stale}</Notice> : null}

    <div className="admin-recap-split">
      {error ? (
        <div className="dk-empty" role="alert">
          <h3>Couldn’t load recaps.</h3>
          <p>{error}</p>
          <AdminButton onClick={onRetry}>Retry</AdminButton>
        </div>
      ) : loading ? (
        <div className="admin-recap-ledger"><div className="admin-recap-loading" role="status" aria-label="Loading recaps">{Array.from({ length: 6 }, (_, index) => <i key={index} />)}</div></div>
      ) : !visible.length ? (
        <div className="dk-empty">
          <ClearPrint />
          <h3>{filtersActive ? "No recaps match these filters." : day ? `No recaps on ${formatDay(day, { weekday: "long", month: "long", day: "numeric" })}.` : hideRange ? "No recaps this week." : "No recaps in this range."}</h3>
          <p>{filtersActive ? "Try another person, status, or period." : "A recap appears here after a work interval is summarized."}</p>
          {filtersActive ? <AdminButton onClick={clearFilters}>Clear filters</AdminButton> : null}
        </div>
      ) : (
        <div className="admin-recap-ledger">
          {groups.map((group) => (
            <section key={group.date || "unknown"}>
              <h3 className="admin-recap-day">
                <span>{adminRecapDayLabel(group.date, today)}</span>
                <span>{group.items.length} {group.items.length === 1 ? "recap" : "recaps"}</span>
              </h3>
              <ul className="admin-recap-entries">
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
                      <PersonPrint personId={recap.personId ?? ""} name={recap.personName ?? "Unmapped person"} />
                      <span className="admin-recap-row-main">
                        <span className="admin-recap-row-top">
                          <span className="admin-recap-person">{recap.personName ?? "Unmapped person"}</span>
                          <span className="admin-recap-row-time">{recap.label}</span>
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
      {over && typeof document !== "undefined" ? createPortal(
        <div className="dk-panel dk-folio-layer" data-layout={hideRange ? "calendar" : "list"} onPointerDown={(event) => { if (event.target === event.currentTarget) { event.preventDefault(); onClose(); } }}>{panel}</div>,
        document.body,
      ) : panel}
    </div>
  </>;
}

export function EvidenceLine({ recap }: { recap: AdminRecapRow }) {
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

function RecapFolio({ recap, viewerPersonId, today, onClose, onPrev, onNext }: {
  recap: AdminRecapRow;
  viewerPersonId: string;
  today: string;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
}) {
  return (
    <>
      <header className="admin-recap-folio-head">
        <div>
          <button type="button" className="admin-recap-icon-button" aria-label="Previous recap" title="Previous recap" disabled={!onPrev} onClick={onPrev}><ChevronLeft size={17} aria-hidden /></button>
          <button type="button" className="admin-recap-icon-button" aria-label="Next recap" title="Next recap" disabled={!onNext} onClick={onNext}><ChevronRight size={17} aria-hidden /></button>
        </div>
        <span>{adminRecapDayLabel(adminRecapDayKey(recap), today)}</span>
        <button type="button" className="admin-recap-icon-button" aria-label="Close recap details" title="Close recap details" onClick={onClose}><X size={17} aria-hidden /></button>
      </header>
      <RecapReading key={recap.id} recap={recap} pictures={viewerPersonId && recap.personId === viewerPersonId ? "own" : "withheld"} />
    </>
  );
}

/** Everything a recap records, in reading order. Evidence sets its headline on
 * a printed cover; Tasks & Recaps reads it as plain text and, on the reader's
 * own recap, shows the pictures. A teammate's keep their descriptions: Evidence
 * is where one is opened, for a disputed or flagged record and with a reason. */
export function RecapReading({ recap, cover, pictures }: { recap: AdminRecapRow; cover?: ReactNode; pictures?: "own" | "withheld" }) {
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
  if (recap.evidenceExpired) provenance.push(["Screenshots", "Deleted after 30 days; the recap text is kept."]);

  return (
    <div className="admin-recap-folio-body">
      <div className="admin-recap-folio-person">
        <PersonPrint personId={recap.personId ?? ""} name={recap.personName ?? "Unmapped person"} />
        <span><b className="admin-recap-person">{recap.personName ?? "Unmapped person"}</b><small>{recap.label}{recap.timezone ? ` · ${recap.timezone.replaceAll("_", " ")}` : ""}</small></span>
        <span className={`admin-recap-status ${toneClass(recap)}`}>{adminRecapStatusLabel(recap)}</span>
      </div>
      {notReady ? (
        <p className="admin-recap-folio-detail" role="status">
          {recap.failureReason || (recap.generationStatus === "preparing" ? "This recap is still being prepared." : "This recap is not ready yet.")}
        </p>
      ) : (
        <>
          {cover ?? <h2 className="admin-recap-folio-headline">{recap.headline ?? "No headline recorded"}</h2>}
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
            <div className="admin-recap-gaps">
              <strong>Gaps noted</strong>
              <ul>{uncertainties.map((note) => <li key={note}>{note}</li>)}</ul>
            </div>
          ) : null}
          {frames.length ? (
            <Disclosure title="Screenshots" count={frames.length} defaultOpen>
              {pictures === "own" ? <ScreenshotReel
                label={`Screenshots from ${recap.label}`}
                frames={frames.map((frame, index) => ({
                  key: `${frame.summaryId ?? index}-${frame.capturedAt}`,
                  summaryId: frame.retained === false ? null : frame.summaryId ?? null,
                  time: formatFrameTime(frame.capturedAt, recap.timezone),
                  app: frame.visibleApp ?? null,
                  summary: [frame.usedInModel === false ? "Not used in recap." : null, frame.frameSummary ?? frame.summary].filter(Boolean).join(" ") || null,
                }))}
              /> : <ul className="admin-recap-frames">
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
                        <span className="admin-recap-frame-summary">{frame.frameSummary ?? frame.summary ?? "This screenshot has no text summary."}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>}
              {pictures === "withheld" ? <p className="admin-recap-section-note">Pictures from someone else’s recap aren’t shown here. A disputed or flagged one can be opened in Evidence.</p> : null}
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
            <Disclosure title="How this recap was made">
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

/** Fetching wrapper for the Tasks & Recaps ledger. Every figure it shows counts
 * the whole period: the read above pages until the period is complete. */
export default function RecapLedger({ viewerPersonId = "", layout = "list", initialRecapId = null, initialPersonId = "", onRecapChange, memory, returning = false }: {
  viewerPersonId?: string;
  layout?: DocketLayout;
  initialRecapId?: string | null;
  initialPersonId?: string;
  onRecapChange?: (recapId: string | null) => void;
  memory?: SectionMemory;
  returning?: boolean;
}) {
  const { slot } = useSection(memory);
  const today = todayIso();
  const calendar = layout === "calendar";
  const [filters, setFilters] = useKept<RecapLedgerFilters>(slot, "filters", { search: "", personId: initialPersonId, status: "all", range: "30" });
  const [week, setWeek] = useKept(slot, "week", () => weekStart(today));
  const [day, setDay] = useKept(slot, "day", "");
  const [selectedId, setSelectedId] = useKept<string | null>(slot, "selectedId", initialRecapId);
  const [previousRecapProp, setPreviousRecapProp] = useState(initialRecapId);
  if (initialRecapId !== previousRecapProp) {
    setPreviousRecapProp(initialRecapId);
    setSelectedId(initialRecapId ?? null);
  }
  const [previousPersonProp, setPreviousPersonProp] = useState(initialPersonId);
  if (initialPersonId !== previousPersonProp) {
    setPreviousPersonProp(initialPersonId);
    setFilters((current) => ({ ...current, personId: initialPersonId }));
  }

  const people = useQuery({ queryKey: adminKeys.people(), queryFn: fetchPeople, select: normalizePeople, staleTime: 60_000 });
  const from = calendar ? week : rangeFrom(today, filters.range);
  const to = calendar ? shiftDay(week, 6) : today;
  const queryFilters: Record<string, string> = { from, to, limit: String(RECAP_PAGE_SIZE) };
  if (filters.personId) queryFilters.personId = filters.personId;
  const intervals = useQuery({
    queryKey: adminKeys.intervals(queryFilters),
    queryFn: () => fetchAllAdminIntervals(queryFilters),
    staleTime: 30_000,
  });
  const loaded = useMemo(
    () => sortAdminRecaps((intervals.data?.intervals ?? []).filter((row) => row.generationStatus === "ready").map(toRecapRow)),
    [intervals.data],
  );
  // A linked recap can sit outside the period, or still be generating. It
  // opens in the panel without joining the ledger's list or its counts.
  const needsRecap = Boolean(selectedId && !loaded.some((row) => row.id === selectedId));
  const selectedLookup = useQuery({
    queryKey: adminKeys.recap(selectedId ?? ""),
    queryFn: () => fetchAdminIntervals({ intervalId: selectedId ?? "", limit: "1" }),
    enabled: needsRecap && !intervals.isPending,
    staleTime: 60_000,
  });
  const looked = selectedLookup.data?.intervals.find((row) => row.id === selectedId);
  const selected = loaded.find((row) => row.id === selectedId) ?? (looked ? toRecapRow(looked) : null);

  const missing = needsRecap && selectedLookup.isFetchedAfterMount && selectedLookup.isSuccess && !looked;
  useCloseIfGone(returning, selectedId, selected ? "here" : missing ? "gone" : "unknown", () => setSelectedId(null));

  const rows = useMemo(() => (calendar && day ? loaded.filter((row) => adminRecapDayKey(row) === day) : loaded), [calendar, day, loaded]);
  // In the order the ledger reads, so Previous and Next follow the page.
  const visible = useMemo(() => groupAdminRecaps(rows.filter((row) => adminRecapMatches(row, filters))).flatMap((group) => group.items), [filters, rows]);
  const awaiting = useMemo(() => rows.filter((row) => adminRecapStatusKey(row) === "awaiting" && adminRecapMatches(row, { ...filters, status: "all" })).length, [filters, rows]);
  const dayCounts = useMemo(() => {
    if (!intervals.data) return null;
    const counts = new Map<string, DayCount>();
    for (const row of loaded) {
      if (!adminRecapMatches(row, filters)) continue;
      const key = adminRecapDayKey(row);
      counts.set(key, { total: (counts.get(key)?.total ?? 0) + 1 });
    }
    return counts;
  }, [filters, intervals.data, loaded]);

  const chooseRecap = (id: string | null) => {
    setSelectedId(id);
    onRecapChange?.(id);
  };
  const closeRecap = () => {
    const id = selectedId;
    chooseRecap(null);
    if (id) window.requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-admin-recap-row="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }));
  };
  // The panel never reads out a recap the filters have just hidden.
  const updateFilters = (patch: Partial<RecapLedgerFilters>) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    if (!selectedId) return;
    // A linked recap still being looked up cannot be checked, so it goes too.
    if (!selected) { chooseRecap(null); return; }
    const key = adminRecapDayKey(selected);
    if (!adminRecapMatches(selected, next) || (!calendar && (key < rangeFrom(today, next.range) || key > today))) chooseRecap(null);
  };
  const offDay = (next: string) => Boolean(selectedId && next && (!selected || adminRecapDayKey(selected) !== next));
  const pickDay = (next: string) => {
    setDay(next);
    if (offDay(next)) chooseRecap(null);
  };
  const showWeek = (start: string, next = "") => {
    if (start !== week || offDay(next)) chooseRecap(null);
    setWeek(start);
    setDay(next);
  };
  const priorLayout = useRef(layout);
  useEffect(() => {
    if (priorLayout.current !== layout) { priorLayout.current = layout; setDay(""); }
  }, [layout]);

  const index = visible.findIndex((row) => row.id === selectedId);
  const step = (direction: -1 | 1) => {
    const next = visible[index + direction];
    return index >= 0 && next ? () => chooseRecap(next.id) : undefined;
  };

  const closeRef = useRef(closeRecap);
  closeRef.current = closeRecap;
  useEffect(() => {
    if (!selectedId) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      closeRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedId]);

  const paused = intervals.isPending && intervals.fetchStatus === "paused";
  const offline = "You’re offline. Recaps will load when the connection returns.";
  const rangeLabel = RANGE_OPTIONS.find((option) => option.value === filters.range)!.label;
  const banner = calendar ? (
    <WeekCalendar
      title="Recaps"
      unit={["recap", "recaps"]}
      start={week}
      today={today}
      day={day}
      counts={dayCounts}
      loading={intervals.isFetching && !intervals.data}
      onStart={(direction) => showWeek(shiftDay(week, direction * 7))}
      onPick={pickDay}
      onToday={() => showWeek(weekStart(today), today)}
    />
  ) : (
    <section className="dk-hero" aria-label="Activity recaps" aria-busy={intervals.isPending}>
      <LedgerPrint recaps />
      <div className="dk-hero-count">
        <strong>{intervals.data ? visible.length.toLocaleString("en-US") : "–"}</strong>
        <span>{visible.length === 1 && intervals.data ? "Activity recap" : "Activity recaps"}<small>{rangeLabel}</small></span>
      </div>
      {intervals.data ? (
        <button type="button" className="dk-hero-action" aria-pressed={filters.status === "awaiting"} onClick={() => updateFilters({ status: filters.status === "awaiting" ? "all" : "awaiting" })}>
          <span>
            <b>{awaiting.toLocaleString("en-US")} awaiting review</b>
            <small>{filters.status === "awaiting" ? "Back to every status" : awaiting ? "Not yet confirmed by the employee" : "Everyone has answered theirs"}</small>
          </span>
          <ArrowUpRight size={20} aria-hidden />
        </button>
      ) : null}
    </section>
  );

  return (
    <RecapLedgerView
      viewerPersonId={viewerPersonId}
      rows={rows}
      selected={selected}
      today={today}
      filters={filters}
      people={(people.data?.people ?? []).map((person) => ({ id: String(person.id), name: String(person.display_name ?? "Unnamed") })).sort((left, right) => left.name.localeCompare(right.name))}
      banner={banner}
      hideRange={calendar}
      period={calendar ? (day ? formatDay(day, { weekday: "long", month: "long", day: "numeric" }) : weekLabel(week, today)) : rangeLabel.toLowerCase()}
      day={day}
      onDay={pickDay}
      loading={intervals.isPending && !paused}
      error={paused ? offline : intervals.isLoadingError ? intervals.error.message : null}
      stale={intervals.isRefetchError ? "Couldn’t refresh the recaps. You’re seeing the last ones that loaded." : null}
      selectedLoading={Boolean(selectedId && !selected && (intervals.isPending || selectedLookup.isFetching))}
      selectedId={selectedId}
      onFilters={updateFilters}
      onSelect={chooseRecap}
      onClose={closeRecap}
      onPrev={step(-1)}
      onNext={step(1)}
      onRetry={() => void intervals.refetch()}
    />
  );
}
