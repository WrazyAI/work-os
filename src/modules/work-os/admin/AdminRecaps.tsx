"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  Cable,
  CalendarDays,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GitBranch,
  Link2,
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
  type AdminRecapFilters,
  type AdminRecapRow,
  type AdminRecapStatusFilter,
} from "@wrazy/work-os-shared/admin-recap-ledger";
import { formatWorkOsDate, formatWorkOsDateTime } from "@/modules/work-os/date-format";
import { adminFetch, adminKeys, type ActivityIntervalView } from "./api";
import styles from "./AdminRecaps.module.css";

type RecapRange = "30" | "7" | "today";
type AdminRecapInterval = ActivityIntervalView & { personId: string; personName: string | null };

const STATUS_OPTIONS: Array<{ value: AdminRecapStatusFilter; label: string }> = [
  { value: "all", label: "All statuses" },
  { value: "awaiting", label: "Awaiting review" },
  { value: "confirmed", label: "Confirmed" },
  { value: "amended", label: "Corrected" },
  { value: "auto", label: "Auto-approved" },
];

function dayIsoLocal(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const RECAP_PAGE_SIZE = 200;

function addDaysIso(iso: string, delta: number): string {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

async function fetchRecapIntervals(params: URLSearchParams): Promise<{ intervals: AdminRecapInterval[] }> {
  const intervals: AdminRecapInterval[] = [];
  let offset = 0;
  for (;;) {
    const pageParams = new URLSearchParams(params);
    pageParams.set("limit", String(RECAP_PAGE_SIZE));
    pageParams.set("offset", String(offset));
    const page = await adminFetch<{ intervals: AdminRecapInterval[] }>(`/api/work-os/admin/activity-intervals?${pageParams.toString()}`);
    intervals.push(...page.intervals);
    if (page.intervals.length < RECAP_PAGE_SIZE) return { intervals };
    offset += page.intervals.length;
  }
}

function rangeFrom(today: string, range: RecapRange): string {
  if (range === "today") return today;
  return addDaysIso(today, -(Number(range) - 1));
}

function statusTone(row: AdminRecapRow): string {
  const key = adminRecapStatusKey(row);
  if (key === "awaiting") return styles.toneAwaiting ?? "";
  if (key === "auto") return styles.toneAuto ?? "";
  if (key === "amended") return styles.toneAmended ?? "";
  return styles.toneConfirmed ?? "";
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

function Disclosure({ title, count, defaultOpen = false, children }: {
  title: string;
  count?: number;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details
      className={styles.disclosure}
      open={open}
      onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}
    >
      <summary>
        {title}
        {typeof count === "number" ? <span className={styles.disclosureCount}>{count}</span> : null}
      </summary>
      <div className={styles.disclosureBody}>{children}</div>
    </details>
  );
}

/** The organization's activity-recap ledger with its evidence detail panel.
 * The recap payload is read once for the chosen date range and narrowed on the
 * client; deep-linked recaps outside that range resolve by id. */
export default function AdminRecaps({ initialRecapId = null, onRecapChange }: {
  initialRecapId?: string | null;
  onRecapChange?: (recapId: string | null) => void;
}) {
  const [today] = useState(dayIsoLocal);
  const [range, setRange] = useState<RecapRange>("30");
  const [search, setSearch] = useState("");
  const [personId, setPersonId] = useState("");
  const [status, setStatus] = useState<AdminRecapStatusFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(initialRecapId);
  const [previousRecapProp, setPreviousRecapProp] = useState(initialRecapId);
  const [copied, setCopied] = useState(false);
  if (initialRecapId !== previousRecapProp) {
    setPreviousRecapProp(initialRecapId);
    setSelectedId(initialRecapId ?? null);
    setCopied(false);
  }
  const copyTimer = useRef<number | null>(null);
  const folioRef = useRef<HTMLElement | null>(null);

  const from = rangeFrom(today, range);
  const people = useQuery<{ people: Array<{ id: string; display_name: string }> }>({
    queryKey: adminKeys.people(),
    queryFn: () => adminFetch("/api/work-os/people"),
    staleTime: 60_000,
  });
  const intervals = useQuery<{ intervals: AdminRecapInterval[] }>({
    queryKey: adminKeys.intervals(from, today, personId, status === "awaiting" ? "inferred" : ""),
    queryFn: () => {
      const params = new URLSearchParams({ from, to: today });
      if (personId) params.set("personId", personId);
      if (status === "awaiting") params.set("review_status", "inferred");
      return fetchRecapIntervals(params);
    },
    staleTime: 30_000,
  });

  const loaded = useMemo(
    () => (intervals.data?.intervals ?? []).filter((row) => row.generationStatus === "ready"),
    [intervals.data],
  );
  const needsRecap = Boolean(selectedId && !loaded.some((row) => row.id === selectedId));
  const selectedLookup = useQuery<{ intervals: AdminRecapInterval[] }>({
    queryKey: ["work-os", "admin", "recap", selectedId],
    queryFn: () => adminFetch<{ intervals: AdminRecapInterval[] }>(
      `/api/work-os/admin/activity-intervals?intervalId=${encodeURIComponent(selectedId ?? "")}&limit=1`,
    ),
    enabled: needsRecap && !intervals.isPending,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (folioRef.current) folioRef.current.scrollTop = 0;
  }, [selectedId]);

  useEffect(() => () => {
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
  }, []);

  const allRows = useMemo(() => {
    const map = new Map<string, AdminRecapInterval>();
    for (const row of loaded) map.set(row.id, row);
    for (const row of selectedLookup.data?.intervals ?? []) {
      if (!map.has(row.id)) map.set(row.id, row);
    }
    return sortAdminRecaps([...map.values()]);
  }, [loaded, selectedLookup.data]);

  const filters: AdminRecapFilters = { search, personId, status };
  const visible = useMemo(
    () => allRows.filter((row) => row.generationStatus === "ready" && adminRecapMatches(row, filters)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- primitive filter values keep the memo stable
    [allRows, search, personId, status],
  );
  const readyAll = useMemo(() => allRows.filter((row) => row.generationStatus === "ready"), [allRows]);
  const awaitingCount = useMemo(
    () => (status === "awaiting" ? visible.length : readyAll.filter((row) => adminRecapStatusKey(row) === "awaiting").length),
    [readyAll, status, visible.length],
  );
  const groups = useMemo(() => groupAdminRecaps(visible), [visible]);
  const selected = useMemo(() => allRows.find((row) => row.id === selectedId) ?? null, [allRows, selectedId]);
  const selectedLoading = Boolean(selectedId && !selected && (intervals.isPending || selectedLookup.isPending));

  const navigationRows = useMemo(() => {
    const matchIndex = visible.findIndex((row) => row.id === selectedId);
    return matchIndex >= 0 ? visible : readyAll;
  }, [readyAll, selectedId, visible]);
  const navigationIndex = navigationRows.findIndex((row) => row.id === selectedId);

  const chooseRecap = useCallback((id: string | null) => {
    setSelectedId(id);
    setCopied(false);
    onRecapChange?.(id);
  }, [onRecapChange]);

  const closeRecap = useCallback(() => {
    const previousId = selectedId;
    chooseRecap(null);
    if (previousId) {
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLElement>(`[data-recap-row="${CSS.escape(previousId)}"]`)?.focus();
      });
    }
  }, [chooseRecap, selectedId]);

  const stepRecap = (direction: -1 | 1) => {
    if (navigationRows.length < 2 || navigationIndex < 0) return;
    const next = navigationRows[(navigationIndex + direction + navigationRows.length) % navigationRows.length];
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
  }, [closeRecap, selectedId]);

  const updateFilters = (patch: Partial<{ search: string; personId: string; status: AdminRecapStatusFilter; range: RecapRange }>) => {
    const next = { search, personId, status, range, ...patch };
    if ("search" in patch) setSearch(patch.search ?? "");
    if ("personId" in patch) setPersonId(patch.personId ?? "");
    if ("status" in patch) setStatus(patch.status ?? "all");
    if ("range" in patch) setRange(patch.range ?? "30");
    if (selectedId) {
      const current = readyAll.find((row) => row.id === selectedId);
      const selectedDay = current ? (current.localDate ?? current.windowStart.slice(0, 10)) : null;
      const nextFrom = rangeFrom(today, next.range);
      const inRange = !selectedDay || (selectedDay >= nextFrom && selectedDay <= today);
      if (current && (!adminRecapMatches(current, next) || !inRange)) {
        setSelectedId(null);
        onRecapChange?.(null);
      }
    }
  };

  const clearFilters = () => {
    updateFilters({ search: "", personId: "", status: "all" });
    setRange("30");
  };

  const filtersActive = Boolean(search.trim() || personId || status !== "all" || range !== "30");
  const refreshing = intervals.isFetching || selectedLookup.isFetching;
  const countText = intervals.isPending
    ? ""
    : `${visible.length} ${visible.length === 1 ? "recap" : "recaps"}${status === "all" && awaitingCount > 0 ? ` · ${awaitingCount} awaiting review` : ""}`;

  const copyLink = async () => {
    if (!selected) return;
    const url = `${window.location.origin}/work-os/admin/tasks?view=recaps&recap=${encodeURIComponent(selected.id)}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      /* Clipboard access may be denied; the URL still carries the recap. */
    }
    setCopied(true);
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), 2000);
  };

  const personOptions = (people.data?.people ?? []).slice().sort((left, right) => left.display_name.localeCompare(right.display_name));

  return (
    <div className={styles.root}>
      <div className={styles.toolbar} role="search" aria-label="Filter recaps">
        <label className={styles.searchField}>
          <Search size={14} aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(event) => updateFilters({ search: event.target.value })}
            placeholder="Search recaps"
            aria-label="Search recaps"
            autoComplete="off"
          />
        </label>
        <select
          className={styles.select}
          value={personId}
          onChange={(event) => updateFilters({ personId: event.target.value })}
          aria-label="Filter recaps by person"
          data-active={personId ? "true" : undefined}
        >
          <option value="">All people</option>
          {personOptions.map((person) => <option key={person.id} value={person.id}>{person.display_name}</option>)}
        </select>
        <select
          className={styles.select}
          value={status}
          onChange={(event) => updateFilters({ status: event.target.value as AdminRecapStatusFilter })}
          aria-label="Filter recaps by status"
          data-active={status !== "all" ? "true" : undefined}
        >
          {STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <select
          className={styles.select}
          value={range}
          onChange={(event) => updateFilters({ range: event.target.value as RecapRange })}
          aria-label="Recap date range"
          data-active={range !== "30" ? "true" : undefined}
        >
          <option value="30">Last 30 days</option>
          <option value="7">Last 7 days</option>
          <option value="today">Today</option>
        </select>
        {filtersActive ? <button type="button" className={styles.clearButton} onClick={clearFilters}>Clear</button> : null}
        <span style={{ flex: "1 1 12px" }} />
        <span className={styles.count} role="status">{countText}</span>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Refresh recaps"
          title="Refresh recaps"
          disabled={refreshing}
          onClick={() => {
            void intervals.refetch();
            if (selectedId && needsRecap) void selectedLookup.refetch();
          }}
        >
          <RefreshCw size={15} className={intervals.isFetching ? styles.spinner : undefined} aria-hidden />
        </button>
      </div>

      <div className={styles.split}>
        <div className={styles.ledgerScroll}>
          {intervals.isError ? (
            <p className={styles.notice} role="alert">{(intervals.error as Error).message}</p>
          ) : intervals.isPending ? (
            <div className={styles.ledgerPanel} aria-busy="true">
              <div className={styles.skeletonList}>
                {Array.from({ length: 6 }).map((_, index) => <div key={index} className={styles.skeleton} />)}
              </div>
            </div>
          ) : !visible.length ? (
            <div className={styles.empty}>
              <span className={styles.emptyIcon}><Activity size={15} aria-hidden /></span>
              <h3>{filtersActive ? "No recaps match these filters" : "No recaps in this range"}</h3>
              <p>{filtersActive ? "Try another person, status, or date range." : "Activity recaps appear here after a work interval is summarized."}</p>
              {filtersActive ? <button type="button" className={styles.clearButton} onClick={clearFilters}>Clear filters</button> : null}
            </div>
          ) : (
            <div className={styles.ledgerPanel}>
              {groups.map((group) => (
                <section key={group.date || "unknown"}>
                  <h3 className={styles.dayHeader}>
                    <span>{adminRecapDayLabel(group.date, today)}</span>
                    <span className={styles.dayCount}>{group.items.length} {group.items.length === 1 ? "recap" : "recaps"}</span>
                  </h3>
                  <ul className={styles.list}>
                    {group.items.map((recap) => (
                      <li key={recap.id} className={styles.listItem}>
                        <button
                          type="button"
                          className={styles.row}
                          aria-current={selectedId === recap.id ? "true" : undefined}
                          data-recap-row={recap.id}
                          aria-label={`Open recap for ${recap.personName ?? "Unmapped person"}: ${recap.headline ?? recap.label}`}
                          onClick={() => chooseRecap(recap.id)}
                        >
                          <span className={styles.rowTime}>{recap.label}</span>
                          <span className={styles.rowMain}>
                            <span className={styles.rowTopline}>
                              <span className={styles.person}>{recap.personName ?? "Unmapped person"}</span>
                              <span className={`${styles.statusPill} ${statusTone(recap)}`}>{adminRecapStatusLabel(recap)}</span>
                            </span>
                            <span className={styles.headline}>{recap.headline ?? "No headline recorded"}</span>
                            {recap.detail ? <span className={styles.rowDetail}>{recap.detail}</span> : null}
                            <RecapEvidenceLine recap={recap} />
                          </span>
                          <ChevronRight size={16} className={styles.rowChevron} aria-hidden />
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
          <button type="button" className={styles.folioScrim} aria-label="Close recap details" onClick={closeRecap} />
        ) : null}
        {selectedId ? (
          <aside
            ref={folioRef}
            className={styles.folio}
            aria-label={selected ? `Recap for ${selected.personName ?? "Unmapped person"}` : "Recap"}
            data-recap-id={selectedId}
            tabIndex={-1}
          >
            {selected ? (
              <RecapDetail
                recap={selected}
                today={today}
                copied={copied}
                onCopy={() => void copyLink()}
                onClose={closeRecap}
                onPrev={() => stepRecap(-1)}
                onNext={() => stepRecap(1)}
                canStep={navigationRows.length > 1 && navigationIndex >= 0}
              />
            ) : selectedLoading ? (
              <div className={styles.folioLoading} aria-busy="true">
                <div className={styles.skeleton} />
                <div className={styles.skeleton} />
                <div className={styles.skeleton} />
              </div>
            ) : (
              <div className={styles.folioLoading}>
                <p className={styles.emptyNote}>This recap is not available in this workspace.</p>
                <button type="button" className={styles.linkButton} onClick={closeRecap}><X size={13} aria-hidden /> Close</button>
              </div>
            )}
          </aside>
        ) : (
          <aside className={styles.folioEmpty} aria-label="Recap details">
            <h2>Select a recap</h2>
            <p>Choose a recap from the ledger to see its evidence.</p>
          </aside>
        )}
      </div>
    </div>
  );
}

function RecapEvidenceLine({ recap }: { recap: AdminRecapRow }) {
  const counts = adminRecapEvidenceCounts(recap);
  if (!counts.total) return null;
  return (
    <span className={styles.evidenceLine}>
      {counts.screenshots ? <span className={styles.evidencePair}><Camera size={12} aria-hidden /> {counts.screenshots}<span className="sr-only"> {counts.screenshots === 1 ? "screenshot" : "screenshots"}</span></span> : null}
      {counts.github ? <span className={styles.evidencePair}><GitBranch size={12} aria-hidden /> {counts.github}<span className="sr-only"> {counts.github === 1 ? "GitHub event" : "GitHub events"}</span></span> : null}
      {counts.ghl ? <span className={styles.evidencePair}><Cable size={12} aria-hidden /> {counts.ghl}<span className="sr-only"> {counts.ghl === 1 ? "GoHighLevel action" : "GoHighLevel actions"}</span></span> : null}
    </span>
  );
}

function RecapDetail({ recap, today, copied, onCopy, onClose, onPrev, onNext, canStep }: {
  recap: AdminRecapRow;
  today: string;
  copied: boolean;
  onCopy: () => void;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  canStep: boolean;
}) {
  const person = recap.personName ?? "Unmapped person";
  const frames = recap.evidence ?? [];
  const recorded = recap.recordedActivity ?? [];
  const github = recorded.filter((entry) => entry.source !== "ghl");
  const ghl = recorded.filter((entry) => entry.source === "ghl");
  const coverage = adminRecapCoverageLabel(recap.coverage);
  const activities = recap.activities ?? [];
  const workflow = recap.workflow ?? [];
  const uncertainties = recap.uncertainties ?? [];
  const notReady = recap.generationStatus && recap.generationStatus !== "ready";
  const provenanceRows: Array<[string, string]> = [];
  if (recap.reviewedAt) provenanceRows.push(["Reviewed", formatWorkOsDateTime(recap.reviewedAt, recap.timezone ?? undefined)]);
  if (recap.generatedAt) provenanceRows.push(["Generated", formatWorkOsDateTime(recap.generatedAt, recap.timezone ?? undefined)]);
  if (coverage) provenanceRows.push(["Coverage", coverage]);
  if (recap.reviewSource === "payroll_auto" && recap.payrollDate) provenanceRows.push(["Payroll approval", formatWorkOsDate(recap.payrollDate)]);
  if (recap.evidenceExpired) provenanceRows.push(["Retention", "Screenshots expired after 30 days; the recap text is kept."]);

  return (
    <>
      <header className={styles.folioHead}>
        <div className={styles.folioNav}>
          <button type="button" className={styles.iconButton} aria-label="Previous recap" title="Previous recap" disabled={!canStep} onClick={onPrev}><ChevronLeft size={15} aria-hidden /></button>
          <button type="button" className={styles.iconButton} aria-label="Next recap" title="Next recap" disabled={!canStep} onClick={onNext}><ChevronRight size={15} aria-hidden /></button>
        </div>
        <button type="button" className={styles.iconButton} aria-label="Close recap details" title="Close recap details" onClick={onClose}><X size={15} aria-hidden /></button>
      </header>
      <div className={styles.folioBody}>
        <div className={styles.folioPersonRow}>
          <span className={styles.person} style={{ fontSize: 12.5, color: "var(--text-primary)" }}>{person}</span>
          <span className={`${styles.statusPill} ${statusTone(recap)}`}>{adminRecapStatusLabel(recap)}</span>
        </div>
        <p className={styles.windowLine}>
          <CalendarDays size={13} aria-hidden />
          <span>{adminRecapDayLabel(recap.localDate ?? recap.windowStart.slice(0, 10), today)} · {recap.label}</span>
        </p>
        {notReady ? (
          <p className={styles.notice} style={{ marginTop: 12 }}>
            {recap.failureReason || (recap.generationStatus === "preparing" ? "This recap is still being prepared." : "This recap is not ready yet.")}
          </p>
        ) : (
          <>
            <h2 className={styles.folioHeadline}>{recap.headline ?? "No headline recorded"}</h2>
            {recap.detail ? <p className={styles.folioDetail}>{recap.detail}</p> : null}
            {activities.length ? (
              <ul className={styles.activities} aria-label="Observed activity">
                {activities.map((activity, index) => (
                  <li key={`${index}-${activity.slice(0, 24)}`}><span className={styles.activityDot} aria-hidden /><span>{activity}</span></li>
                ))}
              </ul>
            ) : null}
            {workflow.length > 1 ? (
              <p className={styles.metaLine}><strong>Flow</strong> · {workflow.join(" → ")}</p>
            ) : null}
            {recap.employeeFeedback ? (
              <div className={styles.correction}>
                <strong>Employee correction</strong>
                <p>{recap.employeeFeedback}</p>
              </div>
            ) : null}
            {uncertainties.length ? (
              <ul className={styles.gaps} aria-label="Gaps noted in this recap">
                <span className={styles.gapsLabel}>Gaps noted</span>
                {uncertainties.map((note) => <li key={note}>· {note}</li>)}
              </ul>
            ) : null}
            <div className={styles.folioActions}>
              <button type="button" className={styles.linkButton} onClick={onCopy}>
                {copied ? <Check size={13} aria-hidden /> : <Link2 size={13} aria-hidden />}
                {copied ? "Copied" : "Copy link"}
              </button>
            </div>
            {frames.length ? (
              <Disclosure title="Screenshots" count={frames.length} defaultOpen>
                <ul className={styles.frameList}>
                  {frames.map((frame, index) => {
                    const expired = frame.retained === false;
                    const time = formatFrameTime(frame.capturedAt, recap.timezone);
                    const summary = frame.frameSummary ?? frame.summary ?? null;
                    return (
                      <li key={`${frame.summaryId ?? frame.id ?? index}-${frame.capturedAt}`} className={styles.frameItem}>
                        <span className={styles.frameTime}>{time}</span>
                        <span className={styles.frameCopy}>
                          <span className={styles.frameMeta}>
                            {frame.visibleApp ? <span className={styles.frameApp}>{frame.visibleApp}</span> : null}
                            {frame.usedInModel === false ? <span className={styles.frameWarning}>Not used in recap</span> : null}
                            {expired ? <span className={styles.frameWarning}>Image expired</span> : null}
                          </span>
                          <span className={styles.frameSummary}>{summary || "Frame retained without a text summary."}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {coverage ? <p className={styles.sectionNote}>{coverage}</p> : null}
              </Disclosure>
            ) : null}
            {github.length ? (
              <Disclosure title="GitHub" count={github.length} defaultOpen>
                <RecordedActivityList entries={github} />
              </Disclosure>
            ) : null}
            {ghl.length ? (
              <Disclosure title="GoHighLevel" count={ghl.length}>
                <RecordedActivityList entries={ghl} />
              </Disclosure>
            ) : null}
            {provenanceRows.length ? (
              <Disclosure title="Provenance">
                <dl className={styles.provenanceGrid}>
                  {provenanceRows.map(([label, value]) => (
                    <div key={label} style={{ display: "contents" }}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <p className={styles.provenanceNote}>Observed activity is context, not task completion or attendance.</p>
              </Disclosure>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}

function RecordedActivityList({ entries }: { entries: NonNullable<AdminRecapRow["recordedActivity"]> }) {
  return (
    <ul className={styles.providerList}>
      {entries.map((entry, index) => {
        const href = safeHttpUrl(entry.url);
        return (
          <li key={`${entry.eventId ?? index}-${entry.description}`} className={styles.providerItem}>
            <span className={styles.providerCopy}>
              <span className={styles.relationTag} data-performed={entry.relation === "performed" ? "true" : undefined}>
                {entry.relation === "performed" ? "Performed" : "Triggered by their work"}
              </span>
              <span className={styles.providerTitle}>{entry.description}</span>
            </span>
            {href ? (
              <a className={styles.providerOpen} href={href} target="_blank" rel="noreferrer">
                Open <ExternalLink size={11} aria-hidden />
              </a>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
