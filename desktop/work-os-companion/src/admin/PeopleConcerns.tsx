import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Activity, ArrowLeft, ArrowUpRight, CalendarClock, Check, ChevronLeft, ChevronRight, Clock, FileWarning, MessageSquareOff, RefreshCw, Search, UserX, X } from "lucide-react";
import {
  CONCERN_KINDS,
  CONCERN_LABELS,
  concernResolutionLabel,
  formatConcernDate,
  formatConcernTime,
  formatConcernWindow,
  normalizeConcernEvidence,
  type ConcernKind,
  type ConcernStatus,
} from "@wrazy/work-os-shared/admin-concerns";
import { useNotifications } from "../NotificationFlyouts";
import { formatWorkOsDateTime, formatWorkOsFullDate, formatWorkOsTime } from "../dateFormat";
import { ADMIN_STALE_MS, adminKeys, fetchAdminConcerns, fetchPeople, isoDaysAgo, relativeTime, resolveAdminConcern, todayIso } from "./data";
import { Face, PAPERS, Paper, PeopleIndexSkeleton, Rings, rovingTarget } from "./PeopleIndex";
import { Picker } from "./Picker";
import { AdminButton, Empty, Notice } from "./ui";
import { revealRow, useKept, useSection, type SectionMemory } from "./sectionMemory";
import type { AdminConcernList, AdminConcernRow, AdminConcernSummary } from "./types";
import "./docket.css";
import "./people.css";
import "./concerns.css";

const RANGES = ["30", "90", "180"] as const;
type Range = typeof RANGES[number];

const KIND_ICONS = {
  late_clock_in: Clock,
  no_clock_in_2h: CalendarClock,
  no_clock_in: UserX,
  inactivity: Activity,
  no_recap: MessageSquareOff,
  eod_missing: FileWarning,
} satisfies Record<ConcernKind, typeof Clock>;

const MINUTE = 60_000;
const LONGEST_SHIFT = 36 * 60 * MINUTE;

/** Group the server's newest-first record by the employee-local day each
 * concern belongs to. */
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

type Span = { from: number; to: number };
export interface ConcernShift extends Span {
  scheduled: Span | null;
  worked: Span | null;
  gap: Span & { label: string };
}

/** The shift behind a time concern, from recorded instants only. A concern
 * about a report or a recap has no missing stretch, so it draws nothing. */
export function concernShift(row: Pick<AdminConcernRow, "kind" | "evidence">): ConcernShift | null {
  const evidence = normalizeConcernEvidence(row.evidence);
  const at = (value: string | null | undefined) => value ? Date.parse(value) : null;
  const span = (from: number | null, to: number | null): Span | null => from !== null && to !== null && to > from ? { from, to } : null;
  const starts = at(evidence.schedule?.startsAt);
  const scheduled = span(starts, at(evidence.schedule?.endsAt));
  const clockedIn = at(evidence.session?.clockedInAt);
  let missing: Span | null = null;
  let workedUntil = at(evidence.session?.clockedOutAt);
  if (row.kind === "inactivity") {
    const quietFrom = at(evidence.attendance?.observedAt);
    missing = span(quietFrom, quietFrom !== null && evidence.quietMinutes != null ? quietFrom + evidence.quietMinutes * MINUTE : null);
    // Nothing is recorded about the time after the gap, so nothing is drawn.
    workedUntil = quietFrom;
  } else if (row.kind === "no_clock_in") missing = scheduled;
  else if (row.kind === "late_clock_in" || row.kind === "no_clock_in_2h") {
    missing = span(starts, clockedIn ?? (starts !== null && evidence.lateMinutes != null ? starts + evidence.lateMinutes * MINUTE : null));
  }
  if (!missing) return null;
  const worked = span(clockedIn, workedUntil);
  const spans = [scheduled, worked, missing].filter((entry): entry is Span => entry !== null);
  const from = Math.min(...spans.map((entry) => entry.from));
  const to = Math.max(...spans.map((entry) => entry.to));
  if (to - from > LONGEST_SHIFT) return null;
  return { from, to, scheduled, worked, gap: { ...missing, label: row.kind === "inactivity" ? "No activity" : clockedIn !== null ? "Late" : "No clock-in" } };
}

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/** The time a concern was raised. A next-morning EOD concern also names its
 * day, because it sits under the workday it is about. */
function raisedAt(row: AdminConcernRow): string {
  const time = formatWorkOsTime(row.occurredAt, row.timezone);
  if (!time) return "—";
  let day = row.occurredAt.slice(0, 10);
  try {
    day = new Intl.DateTimeFormat("en-CA", { timeZone: row.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(row.occurredAt));
  } catch { /* An unknown timezone keeps the recorded day. */ }
  return day === row.concernDate ? time : `${time}, ${formatConcernDate(day)}`;
}

/** Amber is open, red is the serious stage, hollow is settled. The words carry
 * the same meaning. */
function Standing({ row }: { row: AdminConcernRow }) {
  const settled = row.status === "resolved" || !!row.conditionClearedAt;
  return (
    <span className="pc-standing" data-tone={settled ? "settled" : row.tone === "alert" ? "alert" : "watch"}>
      {row.status === "pending" && row.conditionClearedAt ? "Cleared" : CONCERN_LABELS[row.kind]?.short ?? row.kindLabel}
    </span>
  );
}

function ShiftStrip({ row, shift }: { row: AdminConcernRow; shift: ConcernShift }) {
  const time = (value: number) => formatConcernTime(new Date(value).toISOString(), normalizeConcernEvidence(row.evidence).schedule?.timezone ?? row.timezone);
  const place = ({ from, to }: Span): CSSProperties => ({
    left: `${(from - shift.from) / (shift.to - shift.from) * 100}%`,
    width: `${(to - from) / (shift.to - shift.from) * 100}%`,
  });
  const range = ({ from, to }: Span) => `${time(from)}–${time(to)}`;
  return (
    <div className="pc-shift">
      <div className="pc-track" aria-hidden="true">
        {shift.scheduled ? <span className="is-scheduled" style={place(shift.scheduled)} /> : null}
        {shift.worked ? <span className="is-worked" style={place(shift.worked)} /> : null}
        <span className="is-gap" style={place(shift.gap)} />
      </div>
      <ul>
        {shift.scheduled ? <li data-mark="scheduled">Scheduled <b>{range(shift.scheduled)}</b></li> : null}
        {shift.worked ? <li data-mark="worked">Clocked in <b>{time(shift.worked.from)}</b></li> : null}
        <li data-mark="gap">{shift.gap.label} <b>{range(shift.gap)}</b></li>
      </ul>
    </div>
  );
}

/** Everything recorded that the shift strip does not already show. */
function concernFacts(row: AdminConcernRow, shift: ConcernShift | null): Array<[string, string]> {
  const evidence = normalizeConcernEvidence(row.evidence);
  const timezone = evidence.schedule?.timezone ?? row.timezone;
  const facts: Array<[string, string | null]> = [
    ["Scheduled", shift?.scheduled ? null : formatConcernWindow(evidence.schedule)],
    ["Clocked in", shift?.worked ? null : formatConcernTime(evidence.session?.clockedInAt, timezone)],
    ["Last activity", shift && row.kind === "inactivity" ? null : formatConcernTime(evidence.attendance?.observedAt, timezone)],
    ["Recaps", evidence.readyRecaps != null ? `${evidence.reviewedRecaps ?? 0} of ${evidence.readyRecaps} reviewed` : null],
    ["EOD report", evidence.report ? `${formatConcernDate(evidence.report.date ?? row.concernDate)} · ${evidence.report.status?.replaceAll("_", " ") ?? "no report"}` : null],
    ["Detected", formatWorkOsDateTime(row.detectedAt, row.timezone)],
    ["Condition cleared", row.conditionClearedAt ? formatWorkOsDateTime(row.conditionClearedAt, row.timezone) : null],
    ["Email", row.personEmail],
  ];
  return facts.filter((fact): fact is [string, string] => !!fact[1]);
}

/** Record a confirmed resolution in every cached pending read, so it cannot
 * come back as pending if the reads that follow fail. */
function recordResolved(queryClient: QueryClient, target: AdminConcernRow) {
  const less = (count: number) => Math.max(0, count - 1);
  queryClient.setQueriesData<AdminConcernList>({ queryKey: ["work-os", "admin", "concerns", "list"] }, (list) => {
    if (list?.status !== "pending") return list;
    const concerns = list.concerns.filter((row) => row.id !== target.id);
    const counts = { ...list.counts, pending: less(list.counts.pending) };
    if (concerns.length !== list.concerns.length) counts.filtered = less(counts.filtered);
    // Only a read holding every pending concern can say who has none left.
    if (concerns.length === counts.pending) counts.pendingPeople = new Set(concerns.map((row) => row.personId)).size;
    return { ...list, concerns, counts, pendingByKind: { ...list.pendingByKind, [target.kind]: less(list.pendingByKind[target.kind]) } };
  });
  queryClient.setQueryData<AdminConcernSummary>(adminKeys.concernSummary(), (summary) => summary && {
    ...summary,
    counts: { ...summary.counts, pending: less(summary.counts.pending) },
    pendingByKind: { ...summary.pendingByKind, [target.kind]: less(summary.pendingByKind[target.kind]) },
  });
}

/** Employee concerns, in the People index's shape: the queue by day on the
 * left, the open concern on the right. Pending is the work to do; Resolved is
 * the decision history. */
export default function PeopleConcerns({
  initialStatus = "pending",
  initialConcernId,
  initialPersonId,
  initialPersonName,
  onBack,
  onOpenPerson,
  writesDisabled = false,
  memory,
}: {
  initialStatus?: ConcernStatus;
  initialConcernId?: string;
  /** A record header's concern flag opens the queue filtered to that person. */
  initialPersonId?: string;
  initialPersonName?: string;
  onBack: () => void;
  onOpenPerson: (personId: string) => void;
  /** Preview seam: concerns can be read, but never resolved. */
  writesDisabled?: boolean;
  memory?: SectionMemory;
}) {
  const queryClient = useQueryClient();
  const notifications = useNotifications();
  const rootRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const focusNext = useRef(false);
  const linkShown = useRef(false);
  const { slot } = useSection(memory);
  const [status, setStatus] = useKept<ConcernStatus>(slot, "status", initialStatus);
  const [personId, setPersonId] = useKept(slot, "personId", initialPersonId ?? "");
  const [linkedName] = useKept(slot, "personName", initialPersonName?.trim() ?? "");
  const [kind, setKind] = useKept(slot, "kind", "");
  const [query, setQuery] = useKept(slot, "query", "");
  const [needle, setNeedle] = useState(query.trim());
  const [range, setRange] = useKept<Range>(slot, "range", "30");
  const [selection, setSelection] = useKept(slot, "selection", initialConcernId ?? "");

  useEffect(() => {
    const timer = window.setTimeout(() => setNeedle(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const filters = useMemo(() => ({
    status,
    ...(personId ? { personId } : {}),
    ...(kind ? { kind } : {}),
    ...(needle ? { q: needle } : {}),
    ...(status === "resolved" ? { from: isoDaysAgo(Number(range) - 1), to: todayIso() } : {}),
    limit: "500",
  }), [status, personId, kind, needle, range]);

  // The administration cache contract keeps Overview as the one deliberate
  // poll. This view revalidates on focus, filter changes, and confirmed writes.
  const list = useQuery<AdminConcernList>({
    queryKey: adminKeys.concerns(filters),
    queryFn: () => fetchAdminConcerns(filters),
    staleTime: 30_000,
    // Typing keeps the queue on screen, but never shows one status as the other.
    placeholderData: (previous) => previous?.status === status ? previous : undefined,
  });
  // Only for the paper each person has in the team index.
  const roster = useQuery({ queryKey: adminKeys.people(), queryFn: fetchPeople, staleTime: ADMIN_STALE_MS });
  const papers = useMemo(() => new Map((roster.data?.people ?? []).map((person, index) => [person.id, PAPERS[index % PAPERS.length]!])), [roster.data]);
  const paperOf = (id: string) => papers.get(id) ?? PAPERS[0]!;

  const data = list.data;
  const rows = useMemo(() => groupConcernDays(data?.concerns ?? []).flatMap((day) => day.rows), [data]);
  const days = groupConcernDays(rows);
  // A filter that hides the open concern shows the first match, and brings the
  // choice back when it is cleared.
  const current = Math.max(0, rows.findIndex((row) => row.id === selection));
  const row = rows[current];

  const resolve = useMutation({
    mutationFn: (target: AdminConcernRow) => resolveAdminConcern(target.id),
    onSuccess: (_result, target) => {
      notifications.success(`${target.personName}'s concern is resolved.`, "Concern resolved");
      const at = rows.findIndex((entry) => entry.id === target.id);
      const next = rows[at + 1] ?? rows[at - 1];
      // Someone who moved on while this was saving keeps their place.
      setSelection((chosen) => row?.id === target.id ? next?.id ?? "" : chosen);
      focusNext.current = true;
      recordResolved(queryClient, target);
      void queryClient.invalidateQueries({ queryKey: ["work-os", "admin", "concerns"] });
    },
    onError: () => notifications.error("That concern could not be resolved. Try again.", "Concern not resolved"),
  });

  useEffect(() => {
    if (!focusNext.current || resolve.isPending) return;
    focusNext.current = false;
    // Leave focus alone if the administrator has already moved it elsewhere.
    const active = document.activeElement;
    if (active && active !== document.body && !active.classList.contains("pc-resolve")) return;
    (rootRef.current?.querySelector<HTMLElement>(".pc-resolve:not(:disabled)") ?? rootRef.current?.querySelector<HTMLElement>('.dk-views [aria-pressed="true"]'))?.focus();
  }, [data, resolve.isPending]);

  const queueShown = useRef(false);
  useLayoutEffect(() => {
    if (queueShown.current || !data) return;
    queueShown.current = true;
    revealRow(listRef.current);
  }, [data]);

  useEffect(() => {
    if (!initialConcernId || linkShown.current || !data) return;
    linkShown.current = true;
    listRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [initialConcernId, data]);

  const choose = (index: number, focus: boolean) => {
    const next = rows[index];
    if (!next) return;
    setSelection(next.id);
    const button = listRef.current?.querySelectorAll<HTMLButtonElement>("button")[index];
    if (focus) button?.focus({ preventScroll: true });
    button?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  };
  const onRowKey = (event: KeyboardEvent, index: number) => {
    const target = rovingTarget(event.key, index, rows.length - 1);
    if (target === undefined) return;
    event.preventDefault();
    choose(target, true);
  };
  const clear = () => {
    setPersonId("");
    setKind("");
    setQuery("");
    setNeedle("");
    rootRef.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
  };

  const pending = data?.counts.pending ?? 0;
  const matching = data?.counts.filtered ?? 0;
  const personName = personId ? data?.concerns.find((entry) => entry.personId === personId)?.personName ?? (linkedName || "This teammate") : null;
  const filtered = !!(personId || kind || needle);
  const summary = !data ? ""
    : personName ? `${plural(matching, status === "pending" ? "unresolved concern" : "resolved concern")} for ${personName}`
    : filtered ? plural(matching, "match", "matches")
    : status === "resolved" ? `${data.counts.resolved} resolved in the last ${range} days`
    : pending ? `${pending} unresolved · ${plural(data.counts.pendingPeople, "teammate")}` : "";
  const retry = <AdminButton variant="ghost" icon={RefreshCw} disabled={list.isFetching} onClick={() => void list.refetch()}>Retry</AdminButton>;

  const shift = row ? concernShift(row) : null;
  const facts = row ? concernFacts(row, shift) : [];
  const Icon = row ? KIND_ICONS[row.kind] ?? FileWarning : FileWarning;
  const saving = resolve.isPending;

  return (
    <div className="dk pi pc">
      <section ref={rootRef} aria-labelledby="pc-title">
        <header className="pc-head">
          <button type="button" className="pc-back" aria-label="Back to People" title="Back to People" onClick={onBack}><ArrowLeft size={18} aria-hidden /></button>
          <h2 id="pc-title">Concerns</h2>
          <span role="status">{summary}</span>
          <div className="dk-views" role="group" aria-label="Concern status">
            {(["pending", "resolved"] as const).map((value) => (
              <button key={value} type="button" aria-pressed={status === value} onClick={() => setStatus(value)}>
                {value === "pending" ? "Pending" : "Resolved"} {data ? <span>{value === "pending" ? pending : data.counts.resolved}</span> : null}
              </button>
            ))}
          </div>
        </header>
        <div className="pi-tools">
          <label className="dk-search">
            <Search size={16} aria-hidden />
            <input type="search" value={query} placeholder="Search person" aria-label="Search concerns by person" onChange={(event) => setQuery(event.target.value)} />
          </label>
          {status === "resolved" ? (
            <Picker ariaLabel="Resolved concern range" value={range} onChange={setRange} align="right" options={RANGES.map((value) => ({ value, label: `Last ${value} days` }))} />
          ) : null}
          <Picker ariaLabel="Filter concerns by type" value={kind} onChange={setKind} align="right" options={[{ value: "", label: "All types" }, ...CONCERN_KINDS.map((value) => ({ value, label: CONCERN_LABELS[value].label }))]} />
        </div>
        {filtered ? (
          <div className="pc-filters">
            {personName ? <span>Showing concerns for <b>{personName}</b></span> : null}
            {personName ? <button type="button" className="pi-clear" aria-label={`Clear the ${personName} concern filter`} onClick={() => setPersonId("")}><X size={15} aria-hidden /> Show everyone</button> : null}
            {kind || needle ? <button type="button" className="pi-clear" onClick={clear}><X size={15} aria-hidden /> Clear filters</button> : null}
          </div>
        ) : null}

        {writesDisabled ? <Notice tone="info">Preview only: resolving concerns is disabled.</Notice> : null}
        {list.error && data ? <Notice tone="warn" action={retry}>Showing the last concern record. The latest refresh failed.</Notice> : null}
        {!data ? (list.error ? <Notice tone="err" action={retry}>The concern record could not be loaded.</Notice> : <PeopleIndexSkeleton label="Loading employee concerns" />) : row ? (
          <div className="pi-index">
            <div ref={listRef} className="pi-roster pc-queue" role="group" aria-label="Choose a concern">
              {days.map((day) => (
                <section key={day.date} aria-label={`${formatWorkOsFullDate(day.date)}, ${plural(day.rows.length, "concern")}`}>
                  <h3>{formatWorkOsFullDate(day.date)}{day.rows.length > 1 ? <span>{day.rows.length}</span> : null}</h3>
                  {day.rows.map((entry) => {
                    const index = rows.indexOf(entry);
                    return (
                      <button key={entry.id} type="button" data-concern-id={entry.id} aria-pressed={index === current} tabIndex={index === current ? 0 : -1} onClick={() => setSelection(entry.id)} onKeyDown={(event) => onRowKey(event, index)}>
                        <Paper personId={entry.personId} paper={paperOf(entry.personId)} as="span" className="pi-badge"><Face personId={entry.personId} name={entry.personName} /></Paper>
                        <span className="pi-name"><b>{entry.label || entry.kindLabel}</b><small>{entry.personName} · <span className="pc-day">{formatConcernDate(entry.concernDate)}, </span>{raisedAt(entry)}</small></span>
                        <Standing row={entry} />
                      </button>
                    );
                  })}
                </section>
              ))}
              {data.truncated ? <p>Showing the most recent {rows.length} of {matching} matching concerns.</p> : null}
            </div>

            <article className="pi-file" aria-label={`${row.personName}: ${row.label || row.kindLabel}`}>
              <header>
                <b>{formatWorkOsFullDate(row.concernDate)}</b>
                <button type="button" disabled={rows.length === 1} aria-label="Previous concern" onClick={() => choose((current + rows.length - 1) % rows.length, false)}><ChevronLeft size={17} aria-hidden /></button>
                <span role="status"><span className="sr-only">{row.personName}, {row.label || row.kindLabel}, </span>{current + 1} / {rows.length}</span>
                <button type="button" disabled={rows.length === 1} aria-label="Next concern" onClick={() => choose((current + 1) % rows.length, false)}><ChevronRight size={17} aria-hidden /></button>
              </header>
              <Paper key={row.id} personId={row.personId} paper={paperOf(row.personId)} as="div" className="pi-cover">
                <Rings turn={PAPERS.indexOf(paperOf(row.personId))} />
                <div className="pi-title">
                  <span className="pc-kind"><Icon size={16} aria-hidden /> <span>{row.kindLabel === row.label ? CONCERN_LABELS[row.kind].short : row.kindLabel} · {raisedAt(row)}</span></span>
                  <h2>{row.label || row.kindLabel}</h2>
                  <small>{row.personName}</small>
                </div>
                <Face personId={row.personId} name={row.personName} />
              </Paper>
              {shift ? <ShiftStrip row={row} shift={shift} /> : <p className="pc-detail">{row.detail}</p>}
              <dl className="pi-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
              {row.status === "pending" ? (
                <div className="pc-actions">
                  <button type="button" className="pi-open pc-resolve" disabled={writesDisabled || saving} title={writesDisabled ? "Resolving concerns is disabled in this preview" : undefined} aria-label={`Resolve ${row.personName}: ${row.label || row.kindLabel}`} onKeyDown={(event) => { if (event.repeat) event.preventDefault(); }} onClick={(event) => {
                    // The next concern opens under this same button, so a
                    // double-click or a held key must settle only one.
                    if (!writesDisabled && !saving && event.detail < 2) resolve.mutate(row);
                  }}>
                    <Check size={18} aria-hidden /> {saving ? "Resolving…" : "Resolve"}
                  </button>
                  <button type="button" className="pc-person" aria-label={`Open ${row.personName}'s record`} onClick={() => onOpenPerson(row.personId)}>Open record <ArrowUpRight size={18} aria-hidden /></button>
                </div>
              ) : (
                <div className="pc-actions">
                  <p className="pc-receipt"><Check size={18} aria-hidden /><span><b>{concernResolutionLabel(row.resolution, row.resolvedByName)}</b>{row.resolvedAt ? ` ${relativeTime(row.resolvedAt)}` : ""}{row.resolutionNote ? <small>{row.resolutionNote}</small> : null}</span></p>
                  <button type="button" className="pc-person" aria-label={`Open ${row.personName}'s record`} onClick={() => onOpenPerson(row.personId)}>Open record <ArrowUpRight size={18} aria-hidden /></button>
                </div>
              )}
            </article>
          </div>
        ) : (
          <div className="pi-empty">
            <Empty
              title={filtered ? "No concerns match these filters" : status === "pending" ? "No unresolved concerns" : "Nothing resolved in this range"}
              body={filtered ? "Clear the filters to see every concern."
                : status === "pending" ? "Nothing needs a decision. Past concerns are under Resolved."
                : "Concerns resolved in this range appear here, with who resolved them and when."}
            />
            {filtered
              ? <button type="button" className="admin-button" onClick={clear}>Clear filters</button>
              : <button type="button" className="admin-button" onClick={onBack}>Back to People</button>}
          </div>
        )}
      </section>
    </div>
  );
}
