import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChartNoAxesColumn, Files, Flag, FolderOpen, Grid2X2, NotebookText, Plug, Rows3 } from "lucide-react";
import { formatWorkOsFullDate } from "../dateFormat";
import { Skeleton } from "../LoadingUi";
import type { AdminRecapStatusFilter } from "@wrazy/work-os-shared/admin-recap-ledger";
import { adminRecapDayKey } from "@wrazy/work-os-shared/admin-recap-ledger";
import { adminKeys, ADMIN_STALE_MS, fetchAdminEvidence, fetchPeople, normalizeEvidence, normalizePeople, todayIso } from "./data";
import EvidenceCabinet, { FOLDER_PAGE, FolderFace, folderCount } from "./EvidenceCabinet";
import EvidenceCasefile, { CasefileSkeleton, EvidenceEmpty } from "./EvidenceCasefile";
import EvidenceConnections, { useUnmappedAccounts } from "./EvidenceConnections";
import EvidenceCoverageView from "./EvidenceCoverageView";
import { defaultEvidenceRange, EvidenceKinds, EvidenceToolbar } from "./EvidenceFilters";
import EvidenceRecaps, { RECAP_STATUS_OPTIONS } from "./EvidenceRecaps";
import { shiftDay } from "./docketDates";
import { FilterField, FilterSheet, useCompactAdmin } from "./FilterSheet";
import { Picker } from "./Picker";
import { newSectionMemory, pageScroller, useKept, useKeptRef, useSection, type SectionMemory } from "./sectionMemory";
import { AdminButton, Notice } from "./ui";
import {
  buildDateRange,
  buildEvidenceFolders,
  COVERAGE_DAY_LIMIT,
  daySpan,
  evidenceCounts,
  evidenceMatchesKind,
  evidenceShortDate,
  evidenceSourceLabel,
  UNATTRIBUTED,
  type EvidenceFilters,
  type EvidenceFolder,
  type EvidenceKindFilter,
} from "./evidenceModel";
import type { EvidenceSummary } from "./types";
import "./docket.css";
import "./daybook.css";
import "./evidence.css";

type Section = "records" | "coverage" | "recaps" | "connections";
type Browse = "records" | "employees";

/** Records opened from somewhere else: a folder, a coverage count or a recap.
 * The scope sits over the page's filters and Back lifts it, so the view the
 * reader came from is exactly as they left it. */
type Scope = {
  from: "employees" | "coverage" | "recaps";
  personId: string;
  name: string;
  date?: string;
  kind?: EvidenceKindFilter;
  /** A recap search reads other text, so its day opens with a search of its own. */
  search?: string;
};

const SECTIONS = [
  { value: "records", label: "Records", icon: Files },
  { value: "coverage", label: "Coverage", icon: Grid2X2 },
  { value: "recaps", label: "Recaps", icon: NotebookText },
  { value: "connections", label: "Connections", icon: Plug },
] as const;

/** What the server is asked for, before kind: the counts, folders and coverage
 * of one set of filters all come from the same bounded read. */
const readFilters = (filters: EvidenceFilters, search: string): Record<string, string> => ({
  personId: filters.personId === UNATTRIBUTED ? "" : filters.personId,
  unattributed: filters.personId === UNATTRIBUTED ? "1" : "",
  source: filters.source,
  from: filters.from,
  to: filters.to,
  correction: filters.disputed ? "disputed" : "",
  q: search,
});

const newDay = (values: SectionMemory["values"]) => {
  const filters = values.get("filters") as EvidenceFilters | undefined;
  if (filters) values.set("filters", { ...filters, ...defaultEvidenceRange() });
  if ((values.get("scope") as Scope | null | undefined)?.date) values.set("scope", null);
};

/** Administration Evidence: the organization's recorded activity, read as a
 * casefile, by employee folder, by day, or as recaps. Observation, output and
 * recaps stay separate records, and none of them claims work was finished. */
export default function EvidencePage({ initialTab = "evidence", initialPersonId = "", initialSource = "", initialDisputed = false, initialDate = "", initialThrough = "", viewerPersonId = "", memory }: {
  initialTab?: "evidence" | "recaps";
  initialPersonId?: string;
  initialSource?: string;
  initialDisputed?: boolean;
  /** One workday to open on, instead of the default two weeks. */
  initialDate?: string;
  /** The last day, when a link opens a longer range than one workday. */
  initialThrough?: string;
  viewerPersonId?: string;
  memory?: SectionMemory;
} = {}) {
  const { slot, returning } = useSection(memory, newDay);
  const today = todayIso();
  const [section, setSection] = useKept<Section>(slot, "section", initialTab === "recaps" ? "recaps" : "records");
  const [browse, setBrowse] = useKept<Browse>(slot, "browse", "records");
  const [filters, setFilters] = useKept<EvidenceFilters>(slot, "filters", () => ({
    personId: initialPersonId,
    source: initialSource,
    ...(initialDate ? { from: initialDate, to: initialThrough || initialDate } : defaultEvidenceRange()),
    search: "",
    kind: "all",
    disputed: initialDisputed,
  }));
  const [scope, setScope] = useKept<Scope | null>(slot, "scope", null);
  const [recapStatus, setRecapStatus] = useKept<AdminRecapStatusFilter>(slot, "recapStatus", "all");
  const [recapId, setRecapId] = useKept<string | null>(slot, "recapId", null);
  const [folderLimit, setFolderLimit] = useKept(slot, "folderLimit", FOLDER_PAGE);
  const [activity, setActivity] = useKept(slot, "activity", false);
  const typed = (scope?.search ?? filters.search).trim();
  const [search, setSearch] = useState(typed);
  useEffect(() => {
    // Clearing answers at once; typing waits for a pause.
    const timer = window.setTimeout(() => setSearch(typed), typed ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [typed]);

  const people = useQuery({ queryKey: adminKeys.people(), queryFn: fetchPeople, select: normalizePeople, staleTime: ADMIN_STALE_MS });
  const directory = useMemo(() => (people.data?.people ?? []).map((person) => ({
    id: String(person.id),
    name: String(person.display_name ?? "Unnamed"),
    role: person.role_profile?.name ? String(person.role_profile.name) : null,
  })).sort((left, right) => left.name.localeCompare(right.name)), [people.data]);
  const roles = useMemo(() => new Map(directory.map((person) => [person.id, person.role])), [directory]);
  const unmapped = useUnmappedAccounts();

  const view: EvidenceFilters = scope ? {
    ...filters,
    personId: scope.personId,
    search: scope.search ?? filters.search,
    ...(scope.date ? { from: scope.date, to: scope.date, kind: scope.kind ?? "all" } : {}),
  } : filters;
  const folders = section === "records" && browse === "employees" && !scope;
  const reading = section === "records" && !folders;

  const base = readFilters(view, search);
  const recordFilters = { ...base, kind: view.kind, summary: "1", limit: "500" };
  const evidence = useQuery({
    queryKey: adminKeys.evidence(recordFilters),
    queryFn: () => fetchAdminEvidence(recordFilters),
    select: normalizeEvidence,
    staleTime: ADMIN_STALE_MS,
    enabled: reading,
  });
  const limited = daySpan(filters.from, filters.to) > COVERAGE_DAY_LIMIT;
  const sheetFrom = section === "coverage" && limited ? shiftDay(filters.to, 1 - COVERAGE_DAY_LIMIT) : filters.from;
  // Folders and coverage are one read, so moving between them asks nothing new.
  const totalsFilters = { ...readFilters({ ...filters, from: sheetFrom }, search), summary: "1", coverage: "1", folders: "1", limit: "1" };
  const totals = useQuery({
    queryKey: adminKeys.evidence(totalsFilters),
    queryFn: () => fetchAdminEvidence(totalsFilters),
    select: normalizeEvidence,
    staleTime: ADMIN_STALE_MS,
    enabled: folders || section === "coverage",
  });

  const active = folders ? totals : evidence;
  const loadedSummary = active.data?.summary;
  // Kind never changes the counts, so they hold still while a kind loads.
  const countKey = JSON.stringify(base);
  const held = useRef<{ key: string; summary: EvidenceSummary } | null>(null);
  useEffect(() => { if (loadedSummary) held.current = { key: countKey, summary: loadedSummary }; }, [countKey, loadedSummary]);
  const summary = loadedSummary ?? (!active.data && held.current?.key === countKey ? held.current.summary : undefined);
  const loaded = useMemo(() => evidence.data?.evidence ?? [], [evidence.data]);
  const rows = useMemo(() => loaded.filter((row) => evidenceMatchesKind(row, view.kind)), [loaded, view.kind]);
  const counts = active.data || summary ? evidenceCounts(summary, loaded) : null;
  const capped = summary?.capped === true;
  const total = Math.max(counts?.[view.kind] ?? 0, rows.length);
  const dayCounts = useMemo(() => view.kind === "all" && loadedSummary && !loadedSummary.capped ? new Map(loadedSummary.days.map((day) => [day.date, day.count])) : null, [loadedSummary, view.kind]);

  const dates = useMemo(() => buildDateRange(sheetFrom, filters.to), [sheetFrom, filters.to]);
  const coveragePeople = useMemo(() => directory.map((person) => ({ id: person.id, display_name: person.name })), [directory]);
  const drawer = useMemo(() => buildEvidenceFolders(totals.data?.summary, directory, filters.kind), [totals.data, directory, filters.kind]);

  const patch = (next: Partial<EvidenceFilters>) => {
    if (!scope) { setFilters((now) => ({ ...now, ...next })); return; }
    const { kind, personId, from, to, ...shared } = next;
    const { search: words, ...others } = shared;
    const rest = scope.search === undefined ? shared : others;
    if (scope.search !== undefined && words !== undefined) setScope({ ...scope, search: words });
    if (Object.keys(rest).length) setFilters((now) => ({ ...now, ...rest }));
    if (scope.from === "employees") {
      if (kind || from || to) setFilters((now) => ({ ...now, ...(kind && { kind }), ...(from && { from }), ...(to && { to }) }));
      // Another person is another folder; everyone is the cabinet itself.
      if (personId === "") { setFilters((now) => ({ ...now, personId: "" })); setScope(null); }
      else if (personId) setScope({ ...scope, personId, name: personId === UNATTRIBUTED ? "Not attributed" : directory.find((person) => person.id === personId)?.name ?? "Linked person" });
      return;
    }
    if (kind) setScope({ ...scope, kind });
    // Choosing other dates or people leaves the one cell behind.
    if (personId !== undefined || from || to) { setFilters({ ...view, ...next }); setScope(null); setBrowse("records"); }
  };
  const clear = () => {
    setFilters({ personId: "", source: "", ...defaultEvidenceRange(), search: "", kind: "all", disputed: false });
    setSearch("");
    setRecapStatus("all");
    setScope(null);
  };

  // Where the reader was before a folder, count or recap opened.
  const root = useRef<HTMLDivElement>(null);
  const origin = useKeptRef<{ selector: string; top: number } | null>(slot, "origin", null);
  const [wentBack, setWentBack] = useState(0);
  const enter = (next: Scope, selector: string) => {
    origin.current = { selector, top: pageScroller().scrollTop };
    if (next.search !== undefined) setSearch(next.search);
    setScope(next);
    setSection("records");
  };
  const leave = () => {
    if (!scope) return;
    setSection(scope.from === "employees" ? "records" : scope.from);
    setSearch(filters.search.trim());
    setScope(null);
    setWentBack((now) => now + 1);
  };
  const back = useRef<HTMLButtonElement>(null);
  const scopeKey = scope ? `${scope.from}:${scope.personId}:${scope.date ?? ""}` : "";
  const arriving = useRef(returning);
  useLayoutEffect(() => { const reopened = arriving.current; arriving.current = false; if (!scopeKey || reopened) return; back.current?.focus({ preventScroll: true }); back.current?.scrollIntoView?.({ block: "nearest" }); }, [scopeKey]);
  useLayoutEffect(() => {
    const from = origin.current;
    if (!wentBack || !from) return;
    origin.current = null;
    const opener = root.current?.querySelector<HTMLElement>(from.selector);
    opener?.focus({ preventScroll: true });
    opener?.scrollIntoView?.({ block: "nearest", inline: "center" });
    pageScroller().scrollTop = from.top;
  }, [origin, wentBack]);
  // The chosen record and open groups belong to one set of filters.
  const caseKey = JSON.stringify([recordFilters, scopeKey]);
  const caseMemory = useMemo(() => {
    const last = slot.values.get("case") as { key: string; memory: SectionMemory } | undefined;
    const kept = last?.key === caseKey ? last : { key: caseKey, memory: newSectionMemory() };
    slot.values.set("case", kept);
    return kept.memory;
  }, [caseKey, slot]);
  const go = (next: Section) => { setSection(next); setSearch(filters.search.trim()); setScope(null); };

  const compact = useCompactAdmin();
  const filtered = !!(filters.personId || filters.source || filters.search.trim() || filters.disputed || filters.kind !== "all");
  const range = defaultEvidenceRange();
  const dated = filters.from !== range.from || filters.to !== range.to;
  const recapsFiltered = !!((filters.personId && filters.personId !== UNATTRIBUTED) || filters.search.trim() || recapStatus !== "all");
  const applied = [
    section === "recaps" ? filters.personId && filters.personId !== UNATTRIBUTED : filters.personId,
    section !== "recaps" && filters.source,
    dated,
    section === "recaps" ? recapStatus !== "all" : filters.disputed,
    section === "records" && filters.kind !== "all",
  ].filter(Boolean).length;
  const activityToggle = section === "records" && reading ? (
    <button type="button" className={compact ? "dk-picker cf-activity-toggle" : undefined} aria-expanded={activity} aria-controls="evidence-activity" title={compact ? "Activity" : undefined} onClick={() => setActivity((open) => !open)}>
      <ChartNoAxesColumn size={15} aria-hidden /> {compact ? <span className="sr-only">Activity</span> : "Activity"}
    </button>
  ) : null;
  const kinds = section === "records" ? (
    <EvidenceKinds
      kind={view.kind}
      counts={counts}
      capped={capped}
      disputed={view.disputed}
      onKind={(kind) => patch({ kind })}
      onDisputed={(disputed) => patch({ disputed })}
    >
      {compact ? null : activityToggle}
    </EvidenceKinds>
  ) : null;
  const failed = (query: typeof evidence) => (
    <div className="cf-empty" role="alert">
      <h2>Couldn’t load the evidence</h2>
      <p>{(query.error as Error).message}</p>
      <AdminButton onClick={() => void query.refetch()}>Retry</AdminButton>
    </div>
  );
  const paused = (query: typeof evidence) => query.isPending && query.fetchStatus === "paused" ? <div className="cf-empty" role="status"><h2>You’re offline</h2><p>The record will load when the connection returns.</p></div> : null;
  const stale = (query: typeof evidence) => query.isRefetchError ? <Notice tone="warn" action={<AdminButton onClick={() => void query.refetch()}>Refresh</AdminButton>}>Couldn’t refresh the record. You’re seeing the last one that loaded.</Notice> : null;
  const empty = <EvidenceEmpty
    title={filtered || scope ? "No matching records" : "No evidence in this range"}
    body={filtered || scope ? "Nothing in these dates matches the filters." : "Choose earlier dates, or check that a source is connected."}
    action={filtered || dated ? "Clear filters" : undefined}
    onAction={clear}
  />;
  const scopeFolder: Pick<EvidenceFolder, "personId" | "name" | "count" | "paper"> | null = scope?.from === "employees"
    ? { personId: scope.personId === UNATTRIBUTED ? null : scope.personId, name: scope.name, count: counts ? total : null, paper: scope.personId === UNATTRIBUTED ? -1 : Math.max(0, directory.findIndex((person) => person.id === scope.personId)) % 6 } : null;

  return (
    <div className="dk cf" ref={root}>
      <div className="cf-top">
        <nav className="cf-nav" aria-label="Evidence sections">
          {SECTIONS.map(({ value, label, icon: Icon }) => (
            <button key={value} type="button" aria-current={section === value ? "page" : undefined} onClick={() => go(value)}>
              <Icon size={15} aria-hidden /> {label}
              {value === "connections" && unmapped.waiting ? <span title={`${unmapped.waiting} unmapped accounts`}>{unmapped.waiting}<span className="sr-only"> unmapped accounts</span></span> : null}
            </button>
          ))}
        </nav>
        {section === "records" ? (
          <div className="dk-switch cf-browse" role="group" aria-label="Show records as">
            <button type="button" aria-pressed={browse === "records"} onClick={() => { setBrowse("records"); setScope(null); }}><Rows3 size={14} aria-hidden /> List</button>
            <button type="button" aria-pressed={browse === "employees"} onClick={() => { setBrowse("employees"); setScope(null); }}><FolderOpen size={14} aria-hidden /> By person</button>
          </div>
        ) : null}
      </div>

      {section === "connections" ? <EvidenceConnections people={directory} /> : (
        <EvidenceToolbar
          filters={view}
          people={directory}
          active={dated || (section === "recaps" ? recapsFiltered : filtered)}
          compact={compact}
          applied={applied}
          beside={compact ? activityToggle : null}
          placeholder={section === "recaps" ? "Search recaps" : undefined}
          source={section !== "recaps"}
          unattributed={section !== "recaps"}
          onFilters={patch}
          onClear={clear}
        >
          {section === "recaps" ? <FilterField label="Status"><Picker ariaLabel="Recap status" value={recapStatus} className={recapStatus === "all" ? "is-default" : undefined} options={RECAP_STATUS_OPTIONS} onChange={setRecapStatus} /></FilterField> : null}
          {section === "coverage" ? <button type="button" className="dk-picker cf-disputed" aria-pressed={filters.disputed} onClick={() => patch({ disputed: !filters.disputed })}><Flag size={14} aria-hidden /> Disputed only</button> : null}
          {compact && kinds ? <FilterField label="Kind">{kinds}</FilterField> : null}
        </EvidenceToolbar>
      )}

      {compact ? null : kinds}
      {reading && activity && summary ? <Activity summary={summary} counts={counts} source={view.source} onDay={(date) => patch({ from: date, to: date })} onSource={(source) => patch({ source })} /> : null}

      {scope && reading ? (
        <div className="cf-scope" data-paper={scopeFolder?.paper}>
          <button ref={back} type="button" onClick={leave}><ArrowLeft size={16} aria-hidden /> {scope.from === "employees" ? "All folders" : scope.from === "coverage" ? "Back to Coverage" : "Back to Recaps"}</button>
          <FolderFace folder={{ personId: scope.personId === UNATTRIBUTED ? null : scope.personId, name: scope.name }} />
          <h2>{scope.name}<small>{scope.date ? formatWorkOsFullDate(scope.date) : scope.personId === UNATTRIBUTED ? "Automation, shared accounts and unknown actors" : roles.get(scope.personId) ?? "No role recorded"}</small></h2>
          {counts ? <span>{folderCount({ count: total }, capped)}</span> : null}
        </div>
      ) : null}

      {reading ? (paused(evidence) ?? (evidence.isPending ? <CasefileSkeleton label="Loading evidence" /> : evidence.isLoadingError ? failed(evidence) : <>
        {stale(evidence)}
        <EvidenceCasefile
          key={caseKey}
          memory={caseMemory}
          rows={rows}
          total={total}
          partial={total > rows.length}
          capped={capped}
          dayCounts={dayCounts}
          roles={roles}
          viewerPersonId={viewerPersonId}
          empty={empty}
          note="Observed activity is context, not proof of completed work."
        />
      </>)) : null}

      {folders ? (paused(totals) ?? (totals.isPending || people.isPending ? <div className="cf-cabinet is-loading" role="status" aria-busy="true" aria-label="Loading employee folders">{Array.from({ length: 6 }, (_, index) => <Skeleton key={index} />)}</div> : totals.isLoadingError ? failed(totals) : <>
        {stale(totals)}
        {drawer.length ? <EvidenceCabinet folders={drawer} capped={capped} limit={folderLimit} onMore={() => setFolderLimit((now) => now + FOLDER_PAGE)} onOpen={(folder) => enter({ from: "employees", personId: folder.personId ?? UNATTRIBUTED, name: folder.name }, `[data-folder="${CSS.escape(folder.key)}"]`)} /> : empty}
        {capped ? <p className="cf-partial">Counts stop at 20,000 records. Choose fewer days for exact totals.</p> : null}
      </>)) : null}

      {section === "coverage" ? (paused(totals) ?? (totals.isPending || people.isPending ? <div className="cf-sheet is-loading" role="status" aria-busy="true" aria-label="Loading evidence coverage">{Array.from({ length: 8 }, (_, index) => <Skeleton key={index} />)}</div> : totals.isLoadingError ? failed(totals) : <>
        {stale(totals)}
        {totals.data?.summary?.coverage?.people.length || !filtered ? <EvidenceCoverageView
          summary={totals.data?.summary}
          people={coveragePeople}
          dates={dates}
          today={today}
          limited={limited}
          onShift={(direction) => {
            const span = Math.min(daySpan(filters.from, filters.to), COVERAGE_DAY_LIMIT);
            const to = shiftDay(filters.to, direction * span);
            const end = to > today ? today : to;
            setFilters((now) => ({ ...now, from: shiftDay(end, 1 - span), to: end }));
          }}
          onOpen={(cell) => enter({ from: "coverage", personId: cell.personId ?? UNATTRIBUTED, name: cell.name, date: cell.date }, `[data-cell="${CSS.escape(`${cell.personId ?? UNATTRIBUTED}:${cell.date}`)}"]`)}
        /> : empty}
      </>)) : null}

      {section === "recaps" ? <EvidenceRecaps
        personId={filters.personId === UNATTRIBUTED ? "" : filters.personId}
        from={filters.from}
        to={filters.to}
        search={search}
        status={recapStatus}
        selectedId={recapId}
        memory={slot}
        filtered={recapsFiltered}
        onSelect={setRecapId}
        onClear={() => { if (recapStatus === "awaiting" && !search) setRecapStatus("all"); else clear(); }}
        onOpenRecords={(recap) => { setRecapId(recap.id); enter({ from: "recaps", personId: recap.personId, name: recap.personName ?? "Unmapped person", date: adminRecapDayKey(recap) || today, search: "" }, `[data-key="${CSS.escape(recap.id)}"]`); }}
      /> : null}
    </div>
  );
}

/** The shape of the record: volume by day and where it came from. Closed until
 * asked for, and read from counts the page already has. */
function Activity({ summary, counts, source, onDay, onSource }: { summary: EvidenceSummary; counts: ReturnType<typeof evidenceCounts> | null; source: string; onDay: (date: string) => void; onSource: (source: string) => void }) {
  const days = [...summary.days].sort((left, right) => left.date.localeCompare(right.date)).slice(-COVERAGE_DAY_LIMIT);
  const peak = days.reduce((best, day) => day.count > best.count ? day : best, days[0] ?? { date: "", count: 0 });
  const plus = summary.capped ? "+" : "";
  return (
    <section className="cf-activity" id="evidence-activity" aria-label="Activity">
      <p>{counts?.all.toLocaleString("en-US")}{plus} {counts?.all === 1 ? "record" : "records"}{summary.peopleCount !== undefined ? ` · ${summary.peopleCount} ${summary.peopleCount === 1 ? "person" : "people"}` : ""} · {summary.days.length} active {summary.days.length === 1 ? "day" : "days"}</p>
      <ul className="cf-sources" aria-label="Records by source">
        {summary.sources.map((entry) => <li key={entry.source}><button type="button" aria-pressed={source === entry.source} onClick={() => onSource(source === entry.source ? "" : entry.source)}><i data-source={entry.source} aria-hidden />{evidenceSourceLabel(entry.source)} <span>{entry.count.toLocaleString("en-US")}{plus}</span></button></li>)}
      </ul>
      {days.length ? <>
        <div className="cf-bars" role="group" aria-label="Records by day">
          {days.map((day) => <button key={day.date} type="button" title={`${evidenceShortDate(day.date)} · ${day.count.toLocaleString("en-US")}`} aria-label={`${formatWorkOsFullDate(day.date)}, ${day.count} records`} onClick={() => onDay(day.date)}><i style={{ height: `${Math.max(4, (day.count / Math.max(1, peak.count)) * 100)}%` }} /></button>)}
        </div>
        <p>{evidenceShortDate(days[0]!.date)} – {evidenceShortDate(days[days.length - 1]!.date)} · busiest {evidenceShortDate(peak.date)} with {peak.count.toLocaleString("en-US")}</p>
      </> : null}
    </section>
  );
}
