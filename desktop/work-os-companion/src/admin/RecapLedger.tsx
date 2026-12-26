import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Cable, Camera, ChevronLeft, ChevronRight, ExternalLink, GitBranch, Search, X } from "lucide-react";
import {
  adminRecapCoverageLabel,
  adminRecapDayKey,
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
import { namedDay, shiftDay, weekStart } from "./docketDates";
import { WeekCalendar, type DayCount, type DocketLayout } from "./DocketWeek";
import { PersonPrint } from "./DispatchArt";
import { FilterField, FilterSheet, useCompactAdmin } from "./FilterSheet";
import { Picker } from "./Picker";
import { useCloseIfGone, useKept, useSection, type SectionMemory } from "./sectionMemory";
import type { ActivityIntervalView } from "./types";
import { cycleFocus, Notice } from "./ui";
import { ScreenshotReel } from "../ScreenshotViewer";
import { Button, IconButton } from "../ui/Button";
import "./docket.css";
import "./recap-ledger.css";
import { formatWorkOsDay, formatWorkOsRange, formatWorkOsDateTime, formatWorkOsTime } from "../dateFormat";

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

export const RANGE_OPTIONS: Array<{ value: RecapRange; label: string }> = [
  { value: "30", label: "Last 30 days" },
  { value: "7", label: "Last 7 days" },
  { value: "today", label: "Today" },
];

export function rangeFrom(today: string, range: RecapRange): string {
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

export function toneClass(recap: AdminRecapRow): string {
  const key = adminRecapStatusKey(recap);
  return key === "awaiting" ? "tone-awaiting"
    : key === "auto" ? "tone-auto"
      : key === "amended" ? "tone-amended" : "tone-confirmed";
}

export function toRecapRow(row: Omit<ActivityIntervalView, "evidence"> & {
  personId: string;
  personName: string | null;
  evidence: Array<Partial<ActivityIntervalView["evidence"][number]> & { capturedAt: string }>;
}): AdminRecapRow {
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
  /** Every row belongs to the reader, so no name or person filter is shown. */
  own?: boolean;
  /** The selected recap, when the page reads more than the ledger holds. */
  renderReading?: (recap: AdminRecapRow) => ReactNode;
  /** The linked recap could not be read, which is not the same as gone. */
  selectedError?: string | null;
  onSelectedRetry?: () => void;
};

/** Pure ledger and reading panel. The wrapper below owns fetching and selection. */
export function RecapLedgerView({ viewerPersonId = "", own = false, renderReading, selectedError = null, onSelectedRetry, rows, selected, today, filters, people, banner, hideRange = false, period, day = "", loading = false, error = null, stale = null, selectedLoading = false, selectedId = null, onFilters, onSelect, onClose, onDay, onPrev, onNext, onRetry }: RecapLedgerViewProps) {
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
      aria-label={!selected ? "Recap" : own ? `Your recap for ${selected.label}` : `Recap for ${selected.personName ?? "Unmapped person"}`}
      role={over ? "dialog" : undefined}
      aria-modal={over || undefined}
      tabIndex={-1}
      onKeyDown={(event) => { if (over && event.key === "Tab") cycleFocus(event.nativeEvent, panelRef.current); }}
    >
      {selected ? (
        <RecapFolio recap={selected} today={today} onClose={onClose} onPrev={onPrev} onNext={onNext}>
          {renderReading?.(selected) ?? <RecapReading key={selected.id} recap={selected} pictures={viewerPersonId && selected.personId === viewerPersonId ? "own" : "withheld"} />}
        </RecapFolio>
      ) : <>
        <header className="admin-recap-folio-head">
          <span />
          <IconButton icon={X} label="Close recap details" onClick={onClose} />
        </header>
        {selectedLoading ? (
          <div className="admin-recap-loading" role="status" aria-label="Loading recap"><i /><i /><i /></div>
        ) : (
          <div className="admin-recap-folio-body" role={selectedError ? "alert" : undefined}>
            <h2 className="admin-recap-folio-headline">{selectedError ? "Couldn’t load this recap" : "This recap isn’t available"}</h2>
            <p className="admin-recap-folio-detail">{selectedError ?? "It may have been removed, or it belongs to another workspace."}</p>
            {selectedError && onSelectedRetry ? <Button className="admin-recap-retry" onClick={onSelectedRetry}>Retry</Button> : null}
          </div>
        )}
      </>}
    </aside>
  ) : narrow ? null : (
    <aside className="admin-recap-empty-panel" aria-label="Recap details">
      <h2>Select a recap</h2>
      <p>{own ? "Choose a recap to see everything recorded in it." : "Choose a recap to see its evidence."}</p>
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
      {own ? null : <FilterField label="Person"><Picker
        ariaLabel="Filter recaps by person"
        searchLabel="Find a person"
        value={filters.personId}
        options={[{ value: "", label: "All people" }, ...people.map((person) => ({ value: person.id, label: person.name, lead: <PersonPrint personId={person.id} name={person.name} /> }))]}
        onChange={(personId) => onFilters({ personId })}
      /></FilterField>}
      <FilterField label="Status"><Picker ariaLabel="Filter recaps by status" value={filters.status} className={filters.status === "all" ? "is-default" : undefined} options={STATUS_OPTIONS} onChange={(status) => onFilters({ status })} /></FilterField>
      {hideRange ? null : <FilterField label="Dates"><Picker ariaLabel="Recap date range" align="right" value={filters.range} className={filters.range === "30" ? "is-default" : undefined} options={RANGE_OPTIONS} onChange={(range) => onFilters({ range })} /></FilterField>}
      </FilterSheet>
    </div>

    {loading || error ? null : (
      <div className="dk-result">
        <span role="status">{visible.length.toLocaleString("en-US")} {visible.length === 1 ? "recap" : "recaps"}{period ? ` · ${period}` : ""}</span>
        {day && onDay ? <Button kind="quiet" trailingIcon={X} onClick={() => onDay("")}>Whole week</Button> : null}
        {filtersActive ? <Button kind="quiet" trailingIcon={X} onClick={clearFilters}>Clear filters</Button> : null}
      </div>
    )}
    {stale ? <Notice tone="warn" action={<Button onClick={onRetry}>Refresh</Button>}>{stale}</Notice> : null}

    <div className="admin-recap-split">
      {error ? (
        <div className="dk-empty" role="alert">
          <h3>Couldn’t load recaps.</h3>
          <p>{error}</p>
          <Button onClick={onRetry}>Retry</Button>
        </div>
      ) : loading ? (
        <div className="admin-recap-ledger"><div className="admin-recap-loading" role="status" aria-label="Loading recaps">{Array.from({ length: 6 }, (_, index) => <i key={index} />)}</div></div>
      ) : !visible.length ? (
        <div className="dk-empty">
          <ClearPrint />
          <h3>{filtersActive ? "No recaps match these filters." : day ? `No recaps on ${formatWorkOsDay(day, { weekday: "long" })}.` : hideRange ? "No recaps this week." : "No recaps in this range."}</h3>
          <p>{!filtersActive ? "A recap appears here after a work interval is summarized." : own ? "Try another status or period." : "Try another person, status, or period."}</p>
          {filtersActive ? <Button onClick={clearFilters}>Clear filters</Button> : null}
        </div>
      ) : (
        <div className="admin-recap-ledger">
          {groups.map((group) => (
            <section key={group.date || "unknown"}>
              <h3 className="admin-recap-day">
                <span>{namedDay(group.date, today)}</span>
                <span>{group.items.length} {group.items.length === 1 ? "recap" : "recaps"}</span>
              </h3>
              <ul className="admin-recap-entries">
                {group.items.map((recap) => (
                  <li key={recap.id}>
                    <button
                      type="button"
                      className={`admin-recap-row${own ? " is-own" : ""}`}
                      aria-current={selectedId === recap.id ? "true" : undefined}
                      data-admin-recap-row={recap.id}
                      aria-label={own ? `Open recap for ${recap.label}: ${recap.headline ?? adminRecapStatusLabel(recap)}` : `Open recap for ${recap.personName ?? "Unmapped person"}: ${recap.headline ?? recap.label}`}
                      onClick={() => onSelect(recap.id)}
                    >
                      {own ? null : <PersonPrint personId={recap.personId ?? ""} name={recap.personName ?? "Unmapped person"} />}
                      <span className="admin-recap-row-main">
                        <span className="admin-recap-row-top">
                          {own ? null : <span className="admin-recap-person">{recap.personName ?? "Unmapped person"}</span>}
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

function RecapFolio({ recap, today, onClose, onPrev, onNext, children }: {
  recap: AdminRecapRow;
  today: string;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  children: ReactNode;
}) {
  return (
    <>
      <header className="admin-recap-folio-head">
        <div>
          <IconButton icon={ChevronLeft} label="Previous recap" disabled={!onPrev} onClick={onPrev} />
          <IconButton icon={ChevronRight} label="Next recap" disabled={!onNext} onClick={onNext} />
        </div>
        <span>{namedDay(adminRecapDayKey(recap), today)}</span>
        <IconButton icon={X} label="Close recap details" onClick={onClose} />
      </header>
      {children}
    </>
  );
}

/** Everything recorded in a recap's window, not only what the recap cites. */
export type RecapWindowEvidence = {
  status: "loading" | "failed" | "ready";
  recorded: NonNullable<AdminRecapRow["recordedActivity"]>;
  github: { state: "ready" | "off" | "failed"; capped: boolean };
  ghl: { state: "ready" | "off" | "failed"; capped: boolean };
  onRetry: () => void;
};

/** Everything a recap records, in reading order. Evidence sets its headline on
 * a printed cover; Tasks & Recaps reads it as plain text and, on the reader's
 * own recap, shows the pictures. A teammate's keep their descriptions: Evidence
 * is where one is opened, for a disputed or flagged record and with a reason.
 * `own` is the employee's page: it speaks to the reader, lists the `window`'s
 * whole record, and holds the review. */
export function RecapReading({ recap, cover, pictures, own = false, window: whole, review }: {
  recap: AdminRecapRow;
  cover?: ReactNode;
  pictures?: "own" | "withheld";
  own?: boolean;
  window?: RecapWindowEvidence;
  review?: ReactNode;
}) {
  const frames = recap.evidence ?? [];
  const recorded = whole?.status === "ready" ? whole.recorded : recap.recordedActivity ?? [];
  const github = recorded.filter((entry) => entry.source !== "ghl");
  const ghl = recorded.filter((entry) => entry.source === "ghl");
  const coverage = adminRecapCoverageLabel(recap.coverage);
  const activities = recap.activities ?? [];
  const workflow = recap.workflow ?? [];
  const uncertainties = recap.uncertainties ?? [];
  const notReady = Boolean(recap.generationStatus && recap.generationStatus !== "ready");
  const provenance: Array<[string, string]> = [];
  if (recap.reviewedAt) provenance.push(["Reviewed", formatWorkOsDateTime(recap.reviewedAt, recap.timezone)]);
  if (recap.generatedAt) provenance.push(["Generated", formatWorkOsDateTime(recap.generatedAt, recap.timezone)]);
  if (coverage) provenance.push(["Coverage", coverage]);
  if (recap.reviewSource === "payroll_auto" && recap.payrollDate) provenance.push(["Payroll approval", formatWorkOsDay(recap.payrollDate)]);
  if (recap.evidenceExpired) provenance.push(["Screenshots", "Deleted after 30 days; the recap text is kept."]);

  return (
    <div className="admin-recap-folio-body">
      <div className="admin-recap-folio-person">
        {own ? null : <PersonPrint personId={recap.personId ?? ""} name={recap.personName ?? "Unmapped person"} />}
        <span><b className="admin-recap-person">{own ? recap.label : recap.personName ?? "Unmapped person"}</b><small>{own ? recap.timezone?.replaceAll("_", " ") : `${recap.label}${recap.timezone ? ` · ${recap.timezone.replaceAll("_", " ")}` : ""}`}</small></span>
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
              <strong>{own ? "Your note" : "Employee correction"}</strong>
              <p>{recap.employeeFeedback}</p>
            </div>
          ) : null}
          {uncertainties.length ? (
            <div className="admin-recap-gaps">
              <strong>Gaps noted</strong>
              <ul>{uncertainties.map((note) => <li key={note}>{note}</li>)}</ul>
            </div>
          ) : null}
          {review}
          {frames.length ? (
            <Disclosure title="Screenshots" count={frames.length} defaultOpen>
              {pictures === "own" ? <ScreenshotReel
                label={`Screenshots from ${recap.label}`}
                frames={frames.map((frame, index) => ({
                  key: `${frame.summaryId ?? index}-${frame.capturedAt}`,
                  summaryId: frame.retained === false ? null : frame.summaryId ?? null,
                  time: formatWorkOsTime(frame.capturedAt, recap.timezone),
                  app: frame.visibleApp ?? null,
                  summary: [frame.usedInModel === false ? "Not used in recap." : null, frame.frameSummary ?? frame.summary].filter(Boolean).join(" ") || null,
                }))}
              /> : <ul className="admin-recap-frames">
                {frames.map((frame, index) => {
                  const expired = frame.retained === false;
                  return (
                    <li key={`${frame.summaryId ?? frame.id ?? index}-${frame.capturedAt}`} className="admin-recap-frame">
                      <span className="admin-recap-frame-time">{formatWorkOsTime(frame.capturedAt, recap.timezone)}</span>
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
          <RecordedSection title="GitHub" entries={github} timezone={recap.timezone} own={own} source={whole?.github} onRetry={whole?.onRetry} defaultOpen />
          <RecordedSection title="GoHighLevel" entries={ghl} timezone={recap.timezone} own={own} source={whole?.ghl} onRetry={whole?.onRetry} defaultOpen={own} />
          {whole ? <WindowNote whole={whole} /> : null}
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

/** What the whole window says when it adds no list of its own: still loading,
 * unreadable, or truly empty. A source that is off is never called empty. */
function WindowNote({ whole }: { whole: RecapWindowEvidence }) {
  if (whole.status === "loading") return <p className="admin-recap-section-note" role="status">Loading everything recorded in this window…</p>;
  if (whole.status === "failed") return (
    <div className="admin-recap-window-failed" role="alert">
      <p>Couldn’t load everything recorded in this window.</p>
      <Button onClick={whole.onRetry}>Retry</Button>
    </div>
  );
  const quiet = [
    whole.github.state === "ready" && !whole.recorded.some((entry) => entry.source !== "ghl") ? "GitHub" : null,
    whole.ghl.state === "ready" && !whole.recorded.some((entry) => entry.source === "ghl") ? "GoHighLevel" : null,
  ].filter(Boolean);
  return quiet.length ? <p className="admin-recap-section-note">Nothing was recorded for you on {quiet.join(" or ")} in this window.</p> : null;
}

function RecordedSection({ title, entries, timezone, own, source, onRetry, defaultOpen = false }: {
  title: string;
  entries: NonNullable<AdminRecapRow["recordedActivity"]>;
  timezone?: string | null;
  own: boolean;
  source?: RecapWindowEvidence["github"];
  onRetry?: () => void;
  defaultOpen?: boolean;
}) {
  const failed = source?.state === "failed";
  if (!entries.length && !failed) return null;
  const cited = entries.filter((entry) => entry.used).length;
  const unused = entries.some((entry) => entry.used === false);
  return (
    <Disclosure title={title} count={failed ? undefined : entries.length} defaultOpen={defaultOpen}>
      {failed ? (
        <div className="admin-recap-window-failed" role="alert">
          <p>{title} activity couldn’t be loaded.</p>
          <Button onClick={onRetry}>Retry</Button>
        </div>
      ) : null}
      {unused ? <p className="admin-recap-section-note is-lead">{cited ? `${cited} of ${entries.length} went into this recap.` : "None of this went into the recap."}</p> : null}
      {entries.length ? <RecordedList entries={entries} timezone={timezone} own={own} /> : null}
      {source?.capped ? <p className="admin-recap-section-note">This window holds more than one page can list.</p> : null}
    </Disclosure>
  );
}

const RECORDED_PREVIEW = 12;

function RecordedList({ entries, timezone, own }: { entries: NonNullable<AdminRecapRow["recordedActivity"]>; timezone?: string | null; own: boolean }) {
  const [all, setAll] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  // What the recap used leads, so a long hour never hides it.
  const ordered = [...entries.filter((entry) => entry.used), ...entries.filter((entry) => !entry.used)];
  const shown = all ? ordered : ordered.slice(0, RECORDED_PREVIEW);
  const showAll = () => {
    setAll(true);
    window.requestAnimationFrame(() => listRef.current?.children[RECORDED_PREVIEW]?.querySelector<HTMLElement>("[tabindex], a")?.focus({ preventScroll: true }));
  };
  return <>
    <ul className="admin-recap-provider-list" ref={listRef}>
      {shown.map((entry, index) => {
        const href = safeHttpUrl(entry.url);
        return (
          <li key={`${entry.eventId ?? index}-${entry.description}`} className="admin-recap-provider-item">
            <span className="admin-recap-provider-copy">
              <span className="admin-recap-provider-meta">
                <span className={`admin-recap-relation${entry.relation === "performed" ? " is-performed" : ""}`}>
                  {own ? (entry.relation === "performed" ? "You" : "Your work") : entry.relation === "performed" ? "Performed" : "Triggered by their work"}
                </span>
                {entry.at ? <span>{formatWorkOsTime(entry.at, timezone)}</span> : null}
                {entry.used ? <span className="admin-recap-used">In this recap</span> : null}
              </span>
              <span className="admin-recap-provider-title" tabIndex={index === RECORDED_PREVIEW ? -1 : undefined}>{entry.description}</span>
            </span>
            {href ? <a className="admin-recap-provider-open" href={href} target="_blank" rel="noreferrer">Open <ExternalLink size={11} aria-hidden /></a> : null}
          </li>
        );
      })}
    </ul>
    {shown.length < ordered.length ? <Button kind="quiet" onClick={showAll}>Show all {ordered.length}</Button> : null}
  </>;
}

/** The ledger's lime summary: what the period holds, and the one button that
 * narrows it to the recaps still waiting. */
export function RecapSummary({ total, awaiting, range, pressed, busy, own = false, onAwaiting }: {
  /** Null until the first read lands. */
  total: number | null;
  awaiting: number;
  range: string;
  pressed: boolean;
  busy: boolean;
  own?: boolean;
  onAwaiting: () => void;
}) {
  return (
    <section className="dk-hero" aria-label="Activity recaps" aria-busy={busy}>
      <LedgerPrint recaps />
      <div className="dk-hero-count">
        <strong>{total === null ? "–" : total.toLocaleString("en-US")}</strong>
        <span>{total === 1 ? "Activity recap" : "Activity recaps"}<small>{range}</small></span>
      </div>
      {total === null ? null : (
        <button type="button" className="dk-hero-action" aria-pressed={pressed} onClick={onAwaiting}>
          <span>
            <b>{awaiting.toLocaleString("en-US")} awaiting review</b>
            <small>{pressed ? "Back to every status" : own ? (awaiting ? "Not yet confirmed by you" : total ? "You have answered them all" : "Nothing to review") : awaiting ? "Not yet confirmed by the employee" : "Everyone has answered theirs"}</small>
          </span>
          <ArrowUpRight size={20} aria-hidden />
        </button>
      )}
    </section>
  );
}

/** Reading one recap from the ledger: Escape and Close return focus to its row,
 * and Previous and Next follow the order on the page. */
export function useRecapReading(visible: AdminRecapRow[], selectedId: string | null, choose: (id: string | null) => void) {
  const close = () => {
    const id = selectedId;
    choose(null);
    if (id) window.requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-admin-recap-row="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }));
  };
  const closeRef = useRef(close);
  closeRef.current = close;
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
  const index = visible.findIndex((row) => row.id === selectedId);
  // Reviewing a recap can drop it out of the filtered list. The neighbours it
  // last had keep Previous and Next working, so a queue can be read straight
  // through even when newer recaps arrive above it.
  const place = useRef<{ id: string | null; before: string[]; after: string[] }>({ id: null, before: [], after: [] });
  if (index >= 0) place.current = { id: selectedId, before: visible.slice(0, index).map((row) => row.id).reverse(), after: visible.slice(index + 1).map((row) => row.id) };
  const nearest = (ids: string[]) => {
    if (place.current.id !== selectedId) return undefined;
    const byId = new Map(visible.map((row) => [row.id, row]));
    return byId.get(ids.find((id) => byId.has(id)) ?? "");
  };
  const target = (row: AdminRecapRow | undefined) => (row ? () => choose(row.id) : undefined);
  return {
    close,
    previous: target(index >= 0 ? visible[index - 1] : nearest(place.current.before)),
    next: target(index >= 0 ? visible[index + 1] : nearest(place.current.after)),
  };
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

  const reading = useRecapReading(visible, selectedId, chooseRecap);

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
    <RecapSummary
      total={intervals.data ? visible.length : null}
      awaiting={awaiting}
      range={rangeLabel}
      pressed={filters.status === "awaiting"}
      busy={intervals.isPending}
      onAwaiting={() => updateFilters({ status: filters.status === "awaiting" ? "all" : "awaiting" })}
    />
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
      period={calendar ? (day ? formatWorkOsDay(day, { weekday: "long" }) : formatWorkOsRange(week, shiftDay(week, 6))) : rangeLabel.toLowerCase()}
      day={day}
      onDay={pickDay}
      loading={intervals.isPending && !paused}
      error={paused ? offline : intervals.isLoadingError ? intervals.error.message : null}
      stale={intervals.isRefetchError ? "Couldn’t refresh the recaps. You’re seeing the last ones that loaded." : null}
      selectedLoading={Boolean(selectedId && !selected && (intervals.isPending || selectedLookup.isFetching))}
      selectedId={selectedId}
      onFilters={updateFilters}
      onSelect={chooseRecap}
      onClose={reading.close}
      onPrev={reading.previous}
      onNext={reading.next}
      onRetry={() => void intervals.refetch()}
    />
  );
}
