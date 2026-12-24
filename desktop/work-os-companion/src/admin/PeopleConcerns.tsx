import type { PeoplePreview } from "./PeoplePreview";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowLeft,
  CalendarClock,
  ChevronDown,
  Clock,
  FileWarning,
  MessageSquareOff,
  RefreshCw,
  Search,
  ShieldAlert,
  UserX,
  X,
} from "lucide-react";
import {
  CONCERN_KINDS,
  CONCERN_LABELS,
  concernResolutionLabel,
  formatConcernDate,
  formatConcernDuration,
  formatConcernTime,
  formatConcernWindow,
  normalizeConcernEvidence,
  type ConcernKind,
  type ConcernStatus,
} from "@wrazy/work-os-shared/admin-concerns";
import { useNotifications } from "../NotificationFlyouts";
import { formatWorkOsDateTime, formatWorkOsFullDate, formatWorkOsTime } from "../dateFormat";
import {
  adminKeys,
  fetchAdminConcerns,
  isoDaysAgo,
  relativeTime,
  resolveAdminConcern,
  todayIso,
} from "./data";
import { AdminCard, AdminControls, AdminControlsGroup, AdminRowsSkeleton, Avatar, Empty, KeyValue, Notice, Segmented, SelectField } from "./ui";
import type { AdminConcernList, AdminConcernRow } from "./types";
import "./concerns.css";

type RangeDays = 30 | 90 | 180;

const RANGE_OPTIONS = [
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "180", label: "Last 180 days" },
];

const KIND_OPTIONS = [
  ...CONCERN_KINDS.map((kind) => ({ value: kind, label: CONCERN_LABELS[kind].label })),
];

const concernIcons = {
  late_clock_in: Clock,
  no_clock_in_2h: CalendarClock,
  no_clock_in: UserX,
  inactivity: Activity,
  no_recap: MessageSquareOff,
  eod_missing: FileWarning,
} satisfies Record<ConcernKind, typeof Clock>;

/** Group the server's newest-first ledger by the employee-local day the concern
 * belongs to. The Evidence page uses the same reading. */
export function groupConcernDays(rows: AdminConcernRow[]): Array<{ date: string; rows: AdminConcernRow[] }> {
  const grouped = new Map<string, AdminConcernRow[]>();
  for (const row of rows) {
    const date = row.concernDate || "unknown";
    const day = grouped.get(date) ?? [];
    day.push(row);
    grouped.set(date, day);
  }
  return [...grouped.entries()]
    .sort((left, right) => right[0].localeCompare(left[0]))
    .map(([date, dayRows]) => ({ date, rows: dayRows }));
}

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

function concernToneClass(row: AdminConcernRow) {
  return row.tone === "alert" ? "is-alert" : "is-watch";
}

/** The employee-local calendar day of an instant. It lets a next-morning EOD
 * concern show its detection date beside a day band named for the missed day. */
function occurredDateInTimezone(value: string, timezone: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")}`;
  } catch {
    return value.slice(0, 10);
  }
}

function EvidenceDetail({ row }: { row: AdminConcernRow }) {
  const evidence = normalizeConcernEvidence(row.evidence);
  const timezone = evidence.schedule?.timezone ?? row.timezone;
  const schedule = formatConcernWindow(evidence.schedule) || "—";
  const clockedIn = formatConcernTime(evidence.session?.clockedInAt, timezone) || "No clock-in";
  const observed = formatConcernTime(evidence.attendance?.observedAt, timezone) || "—";
  const recap = evidence.readyRecaps != null
    ? `${evidence.reviewedRecaps ?? 0} of ${evidence.readyRecaps} reviewed`
    : "—";
  const report = evidence.report
    ? `${formatConcernDate(evidence.report.date ?? row.concernDate)} · ${evidence.report.status ?? "no report"}`
    : "—";
  return (
    <div className="concern-evidence" id={`concern-evidence-${row.id}`}>
      <KeyValue label="Scheduled" value={schedule} />
      <KeyValue label="Clocked in" value={clockedIn} />
      <KeyValue label="Last activity" value={evidence.quietMinutes != null ? `${observed} · ${formatConcernDuration(evidence.quietMinutes)} quiet` : observed} />
      <KeyValue label="Recaps" value={recap} />
      <KeyValue label="EOD" value={report} />
      <KeyValue label="Detected" value={formatWorkOsDateTime(row.detectedAt, row.timezone)} />
      {row.resolutionNote ? <KeyValue label="Resolution note" value={row.resolutionNote} /> : null}
    </div>
  );
}

function ConcernRow({
  readOnly,
  hideAction = false,
  row,
  expanded,
  resolving,
  leaving,
  disabled,
  onToggle,
  onResolve,
  onOpenPerson,
}: {
  readOnly: boolean;
  hideAction?: boolean;
  row: AdminConcernRow;
  expanded: boolean;
  resolving: boolean;
  leaving: boolean;
  disabled: boolean;
  onToggle: (id: string) => void;
  onResolve: (row: AdminConcernRow) => void;
  onOpenPerson: (personId: string) => void;
}) {
  const Icon = concernIcons[row.kind] ?? FileWarning;
  const occurred = formatWorkOsTime(row.occurredAt, row.timezone);
  const occurredDay = occurredDateInTimezone(row.occurredAt, row.timezone);
  const showDetectionDate = Boolean(occurredDay && occurredDay !== row.concernDate);
  return (
    <div
      className={`concern-row${expanded ? " is-open" : ""}${row.status === "resolved" ? " is-resolved" : ""}${leaving ? " is-leaving" : ""}`}
      data-concern-id={row.id}
    >
      <time className="concern-time" dateTime={row.occurredAt || undefined}>
        {occurred || "—"}
        {showDetectionDate ? <small>{formatConcernDate(occurredDay)}</small> : null}
      </time>
      <span className={`concern-kind-tile ${concernToneClass(row)}`} aria-hidden><Icon size={14} /></span>
      <div className="concern-main">
        <span className="concern-title">{row.label || row.kindLabel}</span>
        <span className="concern-detail">{row.detail}</span>
        <span className="concern-meta">
          <span className={`concern-kind-label ${concernToneClass(row)}`}>{row.kindLabel}</span>
          {row.conditionClearedAt ? <span className="concern-cleared">Condition cleared</span> : null}
        </span>
      </div>
      <button
        type="button"
        className="concern-person"
        onClick={() => onOpenPerson(row.personId)}
        aria-label={`Open ${row.personName}'s record`}
      >
        <Avatar name={row.personName} personId={row.personId} size={26} />
        <span><b>{row.personName}</b><small>{row.personEmail ?? "Teammate"}</small></span>
      </button>
      {(!hideAction || row.status === "resolved") && <div className="concern-action">
        {row.status === "pending" ? (
          <button
            type="button"
            className="concern-resolve"
            disabled={disabled || resolving}
            title={readOnly ? "Resolving concerns is disabled in this preview" : undefined}
            onClick={() => onResolve(row)}
            aria-label={`Resolve ${row.personName}: ${row.label}`}
          >
            <span className="concern-resolve-track" aria-hidden><span /></span>
            <span>{resolving ? "Resolving…" : "Resolve"}</span>
          </button>
        ) : (
          <span className="concern-resolution">
            <b>{concernResolutionLabel(row.resolution, row.resolvedByName)}</b>
            {row.resolvedAt ? <small>{relativeTime(row.resolvedAt)}</small> : null}
          </span>
        )}
      </div>}
      <button
        type="button"
        className="concern-disclosure"
        aria-expanded={expanded}
        aria-controls={expanded ? `concern-evidence-${row.id}` : undefined}
        aria-label={`${expanded ? "Hide" : "Show"} evidence for ${row.personName}`}
        onClick={() => onToggle(row.id)}
      >
        {readOnly && <span>{expanded ? "Hide" : "Evidence"}</span>}
        <ChevronDown size={14} aria-hidden />
      </button>
      {expanded ? <EvidenceDetail row={row} /> : null}
    </div>
  );
}

/** The administration concern ledger. Pending is the actionable queue;
 * Resolved is the decision history. Both read the same day-banded record. */
export default function PeopleConcerns({
  preview,
  initialStatus = "pending",
  initialConcernId,
  initialPersonId,
  initialPersonName,
  onBack,
  onOpenPerson,
  writesDisabled = false,
}: {
  preview?: PeoplePreview;
  initialStatus?: ConcernStatus;
  initialConcernId?: string;
  /** A record header's concern flag opens the ledger filtered to that person. */
  initialPersonId?: string;
  initialPersonName?: string;
  onBack: () => void;
  onOpenPerson: (personId: string) => void;
  /** Preview seam: the ledger reads and expands, but never resolves. */
  writesDisabled?: boolean;
}) {
  const queryClient = useQueryClient();
  const notifications = useNotifications();
  const ledgerRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const pendingFocus = useRef(false);
  const initialFocusDone = useRef(false);
  const leaveTimer = useRef<number | null>(null);
  const resolvingRef = useRef(false);
  const [status, setStatus] = useState<ConcernStatus>(initialStatus);
  const [personId, setPersonId] = useState(initialPersonId ?? "");
  const [personNameHint] = useState(initialPersonName?.trim() ?? "");
  const [kind, setKind] = useState("");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [rangeDays, setRangeDays] = useState<RangeDays>(30);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [leavingId, setLeavingId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const filters = useMemo(() => ({
    status,
    ...(personId ? { personId } : {}),
    ...(kind ? { kind } : {}),
    ...(debouncedQuery ? { q: debouncedQuery } : {}),
    ...(status === "resolved" ? { from: isoDaysAgo(rangeDays - 1), to: todayIso() } : {}),
    limit: "500",
  }), [status, personId, kind, debouncedQuery, rangeDays]);

  // The administration cache contract keeps Overview as the one deliberate
  // poll. The ledger revalidates on focus, tab changes, and confirmed writes.
  const list = useQuery<AdminConcernList>({
    queryKey: preview ? ["directory-preview", filters, preview.state] : adminKeys.concerns(filters),
    queryFn: () => preview ? preview.concerns(filters) : fetchAdminConcerns(filters),
    staleTime: 30_000,
  });

  const resolve = useMutation({
    mutationFn: (row: AdminConcernRow) => resolveAdminConcern(row.id),
    onMutate: (row) => {
      resolvingRef.current = true;
      setResolvingId(row.id);
    },
    onSuccess: (_result, row) => {
      notifications.success(`${row.personName}'s concern is resolved.`, "Concern resolved");
      setLeavingId(row.id);
      leaveTimer.current = window.setTimeout(() => {
        leaveTimer.current = null;
        setLeavingId(null);
        pendingFocus.current = true;
        void queryClient.invalidateQueries({ queryKey: ["work-os", "admin", "concerns"] });
      }, 160);
    },
    onError: () => notifications.error("That concern could not be resolved. Try again.", "Concern not resolved"),
    onSettled: () => {
      resolvingRef.current = false;
      setResolvingId(null);
    },
  });

  // Resolutions are serialized: the next row cannot overwrite the active
  // row's busy state or its exit timer while the first decision is landing.
  const requestResolve = (row: AdminConcernRow) => {
    if (writesDisabled || resolvingRef.current || resolvingId || leavingId) return;
    resolve.mutate(row);
  };

  useEffect(() => () => {
    if (leaveTimer.current !== null) {
      window.clearTimeout(leaveTimer.current);
      leaveTimer.current = null;
      // A resolve that landed while the view closed still has to refresh the
      // shared summary and People indicator.
      void queryClient.invalidateQueries({ queryKey: ["work-os", "admin", "concerns"] });
    }
  }, [queryClient]);

  useEffect(() => {
    if (!pendingFocus.current || resolvingId) return;
    pendingFocus.current = false;
    const frame = window.requestAnimationFrame(() => {
      const next = ledgerRef.current?.querySelector<HTMLButtonElement>(".concern-resolve:not(:disabled)");
      if (next) next.focus();
      // The status control lives in the card controls, outside the ledger.
      else rootRef.current?.querySelector<HTMLButtonElement>('.admin-seg button[aria-pressed="true"]')?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [list.data, resolvingId]);

  useEffect(() => {
    if (!initialConcernId || initialFocusDone.current || !list.data) return;
    const row = ledgerRef.current?.querySelector<HTMLElement>(`[data-concern-id="${initialConcernId}"]`);
    if (!row) return;
    initialFocusDone.current = true;
    row.classList.add("is-focus");
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    row.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
    const timer = window.setTimeout(() => row.classList.remove("is-focus"), 1_800);
    return () => window.clearTimeout(timer);
  }, [initialConcernId, list.data]);

  const toggleExpanded = (id: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const data = list.data;
  const days = data ? groupConcernDays(data.concerns) : [];
  const pending = data?.counts.pending ?? 0;
  const pendingPeople = data?.counts.pendingPeople ?? 0;
  const resolved = data?.counts.resolved ?? 0;
  const personName = personId
    ? data?.concerns.find((row) => row.personId === personId)?.personName ?? (personNameHint || "This teammate")
    : null;
  const hasFilters = Boolean(personId || kind || debouncedQuery);
  const detail = personId
    ? status === "pending"
      ? `${plural(data?.counts.filtered ?? 0, "unresolved concern")} for ${personName}`
      : `${plural(data?.counts.filtered ?? 0, "resolved concern")} for ${personName} in this range`
    : status === "pending"
      ? pending === 0
        ? "No unresolved concerns"
        : `${pending} unresolved · ${plural(pendingPeople, "teammate")}`
      : `${resolved} resolved in this range · ${plural(data?.counts.filtered ?? 0, "record")}`;
  const clearFilters = () => {
    setPersonId("");
    setKind("");
    setQuery("");
    setDebouncedQuery("");
  };

  return (
    <div className={preview ? "dk admin-grid concerns-view pd-concerns" : "dk admin-grid concerns-view"} ref={rootRef}>
      <AdminCard
        icon={ShieldAlert}
        title="Concerns"
        detail={preview ? detail + " · Read-only preview" : detail}
        padded={false}
        controls={
          <AdminControls>
            <AdminControlsGroup>
              <button type="button" className="admin-button ghost concern-back" onClick={onBack}>
                <ArrowLeft size={14} aria-hidden /> People
              </button>
            </AdminControlsGroup>
            <AdminControlsGroup>
              <Segmented<ConcernStatus>
                value={status}
                onChange={setStatus}
                ariaLabel="Concern status"
                options={[
                  { value: "pending", label: "Pending", count: pending },
                  { value: "resolved", label: "Resolved", count: resolved },
                ]}
              />
            </AdminControlsGroup>
            <AdminControlsGroup>
              <label className="admin-search">
                <Search size={14} aria-hidden />
                <input
                  type="search"
                  value={query}
                  placeholder="Search person"
                  aria-label="Search concerns by person"
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
            </AdminControlsGroup>
            <AdminControlsGroup end>
              <SelectField
                ariaLabel="Filter concerns by type"
                value={kind}
                onChange={setKind}
                placeholder="All types"
                options={KIND_OPTIONS}
              />
              {status === "resolved" ? (
                <SelectField
                  ariaLabel="Resolved concern range"
                  value={String(rangeDays)}
                  onChange={(value) => setRangeDays(Number(value) as RangeDays)}
                  options={RANGE_OPTIONS}
                />
              ) : null}
            </AdminControlsGroup>
          </AdminControls>
        }
      >
        <div className="concern-ledger" ref={ledgerRef} aria-busy={list.isLoading || undefined}>
          {writesDisabled ? (
            <div className="concern-filter-bar" role="note">
              <span>Preview only: resolving concerns is disabled.</span>
            </div>
          ) : null}
          {personId ? (
            <div className="concern-filter-bar">
              <span>Showing concerns for <b>{personName}</b></span>
              <button
                type="button"
                className="concern-filter-clear"
                aria-label={`Clear the ${personName} concern filter`}
                onClick={() => setPersonId("")}
              >
                <X size={12} aria-hidden /> Show everyone
              </button>
            </div>
          ) : null}
          {list.isLoading ? <AdminRowsSkeleton label="Loading employee concerns" rows={5} leading /> : null}
          {!list.isLoading && list.error && !data ? (
            <div className="concern-loading">
              <Notice tone="err" action={<button type="button" className="admin-button ghost" onClick={() => void list.refetch()}><RefreshCw size={13} aria-hidden /> Retry</button>}>
                The concern ledger could not be loaded.
              </Notice>
            </div>
          ) : null}
          {!list.isLoading && list.error && data ? (
            <div className="concern-loading">
              <Notice tone="warn" action={<button type="button" className="admin-button ghost" onClick={() => void list.refetch()}><RefreshCw size={13} aria-hidden /> Retry</button>}>
                Showing the last concern record. The latest refresh failed.
              </Notice>
            </div>
          ) : null}
          {data && !days.length ? (
            <div className="concern-empty">
              <Empty
                title={hasFilters ? "No concerns match these filters" : status === "pending" ? "No unresolved concerns" : "Nothing resolved in this range"}
                body={hasFilters
                  ? "Clear the search or type filter to read the full record."
                  : status === "pending"
                    ? "Everyone with a scheduled shift is accounted for. Resolved concerns stay in the Resolved tab."
                    : "Concerns you resolve in this range will appear here with who resolved them and when."}
              />
              {hasFilters ? (
                <button type="button" className="admin-button ghost" onClick={clearFilters}>Clear filters</button>
              ) : (
                <button type="button" className="admin-button ghost" onClick={onBack}>Back to People</button>
              )}
            </div>
          ) : null}
          {days.map((day) => (
            <section key={day.date} className="concern-day" aria-label={formatWorkOsFullDate(day.date)}>
              <header className="concern-day-head">
                <h3>{formatWorkOsFullDate(day.date)}</h3>
                <span>{plural(day.rows.length, "concern")}</span>
              </header>
              {day.rows.map((row) => (
                <ConcernRow
                  readOnly={!!preview || writesDisabled}
                  hideAction={!!preview}
                  key={row.id}
                  row={row}
                  expanded={expanded.has(row.id)}
                  resolving={resolvingId === row.id || leavingId === row.id}
                  leaving={leavingId === row.id}
                  disabled={!!preview || writesDisabled || resolve.isPending || resolvingId !== null || leavingId !== null}
                  onToggle={toggleExpanded}
                  onResolve={requestResolve}
                  onOpenPerson={onOpenPerson}
                />
              ))}
            </section>
          ))}
          {data?.truncated ? (
            <div className="concern-truncated">
              Showing the most recent {data.concerns.length} of {data.counts.filtered} matching concerns.
            </div>
          ) : null}
        </div>
      </AdminCard>
    </div>
  );
}
