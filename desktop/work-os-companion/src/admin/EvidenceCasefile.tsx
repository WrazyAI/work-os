import { memo, useCallback, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, ExternalLink, Flag, Phone, PhoneIncoming } from "lucide-react";
import { formatWorkOsFullDate } from "../dateFormat";
import { Skeleton } from "../LoadingUi";
import EvidenceDetailDrawer from "./EvidenceDetailDrawer";
import { EvidencePrint } from "./EvidenceArt";
import { EvidenceGlyph, EvidenceWho, FrameNote, useQueueSelection } from "./EvidenceParts";
import { AdminButton } from "./ui";
import {
  evidenceAttribution,
  evidenceCorrection,
  evidenceDate,
  evidenceLink,
  evidenceOccurrence,
  evidencePerson,
  evidenceShortDate,
  evidenceSourceLabel,
  evidenceStatusMix,
  evidenceSubtitle,
  evidenceTime,
  UNTITLED,
  groupEvidenceDays,
  groupEvidenceEntries,
  type EvidenceEntry,
} from "./evidenceModel";
import { useKept, useSection, type SectionMemory } from "./sectionMemory";
import type { EvidenceRow } from "./types";

const PAGE = 80;
/** Below this width the queue is the page and a record opens over it. */
export const EVIDENCE_NARROW = "(max-width: 820px)";
const isNarrow = () => typeof window !== "undefined" && window.matchMedia?.(EVIDENCE_NARROW).matches === true;

type Entry = { key: string; date: string; first: boolean; entry: EvidenceEntry };

const rowKey = (id: string) => `row:${id}`;
const groupKey = (key: string) => `group:${key}`;

export default function EvidenceCasefile({ rows, total, partial, capped, dayCounts, roles, viewerPersonId, empty, note, memory }: {
  rows: EvidenceRow[];
  /** Everything the filters match, which can be more than the loaded rows. */
  total: number;
  partial: boolean;
  capped: boolean;
  /** Exact totals per day when the server has them for this view. */
  dayCounts: Map<string, number> | null;
  roles: Map<string, string | null>;
  viewerPersonId: string;
  empty: ReactNode;
  note: string;
  memory?: SectionMemory;
}) {
  const { slot, returning } = useSection(memory);
  const [picked, setPicked] = useKept<string | null>(slot, "picked", null);
  const [opened, setOpened] = useKept<ReadonlySet<string>>(slot, "opened", new Set());
  const [limit, setLimit] = useKept(slot, "limit", PAGE);
  const [detail, setDetail] = useKept<EvidenceRow | null>(slot, "detail", null);
  const [left] = useState(returning ? detail : null);
  const queue = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);

  const entries = useMemo<Entry[]>(() => groupEvidenceDays(rows).flatMap((day) => groupEvidenceEntries(day.date, day.rows).map((entry, index) => ({
    key: entry.type === "group" && entry.rows.length > 1 ? groupKey(entry.key) : rowKey(entry.type === "group" ? entry.rows[0]!.id : entry.row.id),
    date: day.date,
    first: index === 0,
    entry,
  }))), [rows]);
  // Reading order: exactly what the queue shows with every call group open.
  const order = useMemo(() => entries.flatMap(({ entry }) => entry.type === "group" ? entry.rows : [entry.row]), [entries]);
  const home = useMemo(() => {
    const map = new Map<string, { index: number; group: string | null }>();
    entries.forEach(({ key, entry }, index) => {
      for (const row of entry.type === "group" ? entry.rows : [entry.row]) map.set(row.id, { index, group: key.startsWith("group:") ? key : null });
    });
    return map;
  }, [entries]);
  const current = order.find((row) => row.id === picked) ?? order[0] ?? null;
  const index = current ? order.indexOf(current) : -1;
  const currentGroup = current ? home.get(current.id)?.group ?? null : null;
  const shown = entries.slice(0, limit);
  const lastDate = entries.length ? entries[entries.length - 1]!.date : "";

  const select = useCallback((row: EvidenceRow, reveal = true) => {
    const place = home.get(row.id);
    setPicked(row.id);
    if (!place) return;
    if (reveal && place.group) setOpened((now) => now.has(place.group!) ? now : new Set(now).add(place.group!));
    setLimit((now) => place.index < now ? now : Math.ceil((place.index + 1) / PAGE) * PAGE);
  }, [home, setLimit, setOpened, setPicked]);
  const open = useCallback((row: EvidenceRow) => {
    select(row);
    if (isNarrow()) setDetail(row);
  }, [select, setDetail]);
  const toggle = useCallback((key: string, group: EvidenceRow[]) => {
    setOpened((now) => {
      const next = new Set(now);
      if (!next.delete(key)) next.add(key);
      return next;
    });
    setPicked((now) => group.some((row) => row.id === now) ? now : group[0]!.id);
  }, [setOpened, setPicked]);
  const step = (direction: -1 | 1) => {
    const next = order[index + direction];
    return next ? () => { select(next); setDetail((now) => now ? next : now); } : undefined;
  };

  const selectedKey = currentGroup && !opened.has(currentGroup) ? currentGroup : current ? rowKey(current.id) : null;
  useQueueSelection(queue, selectedKey, moveFocus);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const key = (event.target as HTMLElement).dataset?.key;
    if (!key || event.altKey || event.ctrlKey || event.metaKey) return;
    const group = entries.find((entry) => entry.key === key)?.entry;
    if (group?.type === "group" && key.startsWith("group:") && (event.key === "ArrowRight" || event.key === "ArrowLeft")) {
      event.preventDefault();
      if (opened.has(key) !== (event.key === "ArrowRight")) toggle(key, group.rows);
      return;
    }
    // Left from a call inside an open group closes it and lands on its heading.
    const parent = event.key === "ArrowLeft" ? entries.find((entry) => opened.has(entry.key) && entry.entry.type === "group" && entry.entry.rows.some((row) => rowKey(row.id) === key)) : undefined;
    if (parent?.entry.type === "group") {
      event.preventDefault();
      moveFocus.current = true;
      toggle(parent.key, parent.entry.rows);
      return;
    }
    const stops = entries.flatMap((entry) => entry.key.startsWith("group:") && opened.has(entry.key) && entry.entry.type === "group"
      ? [{ key: entry.key, row: null }, ...entry.entry.rows.map((row) => ({ key: rowKey(row.id), row }))]
      : [{ key: entry.key, row: entry.entry.type === "group" ? entry.entry.rows[0]! : entry.entry.row }]);
    // An open group's heading is not a stop: its first call is.
    const reachable = stops.filter((stop) => stop.row);
    const at = Math.max(0, key.startsWith("group:") && opened.has(key)
      ? reachable.findIndex((stop) => stop.key === stops[stops.findIndex((entry) => entry.key === key) + 1]?.key)
      : reachable.findIndex((stop) => stop.key === key));
    const next = event.key === "ArrowDown" ? (key.startsWith("group:") && opened.has(key) ? at : at + 1)
      : event.key === "ArrowUp" ? at - 1
        : event.key === "Home" ? 0
          : event.key === "End" ? reachable.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    const stop = reachable[next];
    if (!stop?.row) return;
    if (stop.key === selectedKey) { queue.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(stop.key)}"]`)?.focus({ preventScroll: true }); return; }
    moveFocus.current = true;
    select(stop.row, false);
  };

  if (!current) return <>{empty}</>;
  const shownDetail = detail ? order.find((row) => row.id === detail.id) ?? (detail === left ? null : detail) : null;
  return (
    <>
      <div className="cf-case">
        <div className="cf-queue" ref={queue} onKeyDown={onKeyDown} role="region" aria-label="Records">
          {shown.map(({ key, date, first, entry }) => {
            const list = entry.type === "group" ? entry.rows : [entry.row];
            const group = key.startsWith("group:");
            const isOpen = group && opened.has(key);
            const count = dayCounts?.get(date) ?? (partial && date === lastDate ? null : rowsOn(entries, date));
            return (
              <div key={key}>
                {first ? <h3><span>{formatWorkOsFullDate(date)}</span>{count ? <span>{count.toLocaleString("en-US")}</span> : null}</h3> : null}
                {group && entry.type === "group" ? <>
                  <CallGroup groupKey={key} direction={entry.direction} rows={entry.rows} open={isOpen} current={key === selectedKey} onToggle={toggle} />
                  {isOpen ? <div className="cf-calls">{list.map((row) => <QueueRow key={row.id} row={row} current={row === current} nested onOpen={open} />)}</div> : null}
                </> : <QueueRow row={list[0]!} current={list[0] === current} onOpen={open} />}
              </div>
            );
          })}
          {entries.length > limit ? <button type="button" className="cf-more" onClick={() => setLimit((now) => now + PAGE)}>Show more</button> : null}
          {partial ? <p className="cf-partial">Showing the most recent {rows.length.toLocaleString("en-US")} records. Narrow the dates or pick a kind to see the rest.</p> : null}
        </div>
        <section className="cf-file" aria-label="Selected record">
          <header>
            <b>Record</b>
            <span role="status">{(index + 1).toLocaleString("en-US")} / {total.toLocaleString("en-US")}{capped ? "+" : ""}</span>
            <button type="button" aria-label="Previous record" disabled={!step(-1)} onClick={step(-1)}><ChevronLeft size={17} aria-hidden /></button>
            <button type="button" aria-label="Next record" disabled={!step(1)} onClick={step(1)}><ChevronRight size={17} aria-hidden /></button>
          </header>
          <Reading row={current} role={current.person?.id ? roles.get(current.person.id) : null} viewerPersonId={viewerPersonId} />
          <button type="button" className="cf-inspect" onClick={() => { setPicked(current.id); setDetail(current); }}>Inspect record <ArrowUpRight size={16} aria-hidden /></button>
        </section>
      </div>
      <p className="cf-foot"><span>{partial ? "Partial view · " : ""}{rows.length.toLocaleString("en-US")} of {total.toLocaleString("en-US")}{capped ? "+" : ""} records loaded</span><span>{note}</span></p>
      <EvidenceDetailDrawer row={shownDetail} role={shownDetail?.person?.id ? roles.get(shownDetail.person.id) : null} viewerPersonId={viewerPersonId} onClose={() => setDetail(null)} onPrev={step(-1)} onNext={step(1)} />
    </>
  );
}

function rowsOn(entries: Entry[], date: string) {
  let count = 0;
  for (const { date: day, entry } of entries) if (day === date) count += entry.type === "group" ? entry.rows.length : 1;
  return count;
}

/** An assignee is never written as though they did it. */
const creditLabel = (person: ReturnType<typeof evidencePerson>) => person.tone === "context" ? `Assigned to ${person.name}` : person.name;

const QueueRow = memo(function QueueRow({ row, current, nested = false, onOpen }: { row: EvidenceRow; current: boolean; nested?: boolean; onOpen: (row: EvidenceRow) => void }) {
  const person = evidencePerson(row);
  const disputed = row.event?.correction_status === "disputed";
  return (
    <button type="button" className="cf-row" data-key={rowKey(row.id)} aria-current={current || undefined} tabIndex={current ? 0 : -1} onClick={() => onOpen(row)}>
      <EvidenceGlyph row={row} />
      <span>
        <b>{row.title || UNTITLED}</b>
        <small>{nested ? evidenceSubtitle(row) : `${creditLabel(person)} · ${evidenceSourceLabel(row.source)}`}</small>
      </span>
      <span className="cf-when">
        <time dateTime={evidenceOccurrence(row) || undefined}>{evidenceTime(row)}</time>
        {disputed ? <span className="cf-flag"><Flag size={12} aria-hidden /> Disputed</span> : null}
      </span>
    </button>
  );
});

const CallGroup = memo(function CallGroup({ groupKey: key, direction, rows, open, current, onToggle }: { groupKey: string; direction: string | null; rows: EvidenceRow[]; open: boolean; current: boolean; onToggle: (key: string, rows: EvidenceRow[]) => void }) {
  const Icon = direction === "inbound" ? PhoneIncoming : Phone;
  const who = rows.map(evidencePerson);
  const names = [...new Set(who.map(creditLabel))];
  // Automation, shared accounts and assignees are not people who made a call.
  const noun = who.every((person) => person.tone === "actor") ? "people" : "accounts";
  return (
    <button type="button" className="cf-row is-group" data-key={key} aria-expanded={open} aria-current={current || undefined} tabIndex={current ? 0 : -1} onClick={() => onToggle(key, rows)}>
      <span className="cf-glyph" data-source={rows[0]!.source}><Icon size={18} aria-hidden /></span>
      <span>
        <b>{rows.length} {direction ? `${direction} ` : ""}calls</b>
        <small>{names.length > 1 ? `${names.length} ${noun}` : names[0]} · {evidenceStatusMix(rows)}</small>
      </span>
      <span className="cf-when"><time dateTime={evidenceOccurrence(rows[0]!) || undefined}>{evidenceTime(rows[0]!)}</time><ChevronDown size={15} aria-hidden /></span>
    </button>
  );
});

function Reading({ row, role, viewerPersonId }: { row: EvidenceRow; role?: string | null; viewerPersonId: string }) {
  const correction = evidenceCorrection(row);
  const link = evidenceLink(row.url);
  const length = row.title.length;
  const facts: Array<[string, ReactNode]> = [
    ["Recorded", `${evidenceShortDate(evidenceDate(row))} · ${evidenceTime(row)}`],
    ["Outcome", evidenceSubtitle(row)],
    ["How we know", evidenceAttribution(row)],
  ];
  if (correction) facts.push(["Correction", <span className="cf-flag" key="c"><Flag size={12} aria-hidden /> {correction}</span>]);
  if (row.task) facts.push(["Task", row.task.title]);
  if (link) facts.push(["Source link", <a key="l" href={link} target="_blank" rel="noreferrer">Open in {evidenceSourceLabel(row.source)} <ExternalLink size={13} aria-hidden /></a>]);
  return (
    <div className="cf-reading" key={row.id}>
      <div className="cf-cover">
        <div>
          <span>{evidenceSourceLabel(row.source)}</span>
          <h2 data-length={length > 90 ? "long" : length > 38 ? "medium" : undefined}>{row.title || UNTITLED}</h2>
        </div>
        <EvidencePrint />
      </div>
      <p className="cf-summary">{row.summary || "No summary was recorded for this item."}</p>
      <EvidenceWho row={row} role={role} />
      <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <FrameNote row={row} viewerPersonId={viewerPersonId} />
    </div>
  );
}

/** What stands in for the queue and the open record while they load. */
export function CasefileSkeleton({ label }: { label: string }) {
  return (
    <div className="cf-case is-loading" role="status" aria-busy="true" aria-label={label}>
      <div className="cf-queue">{Array.from({ length: 7 }, (_, index) => <Skeleton key={index} />)}</div>
      <div className="cf-file"><Skeleton className="is-cover" /><Skeleton /><Skeleton /><Skeleton /></div>
    </div>
  );
}

export function EvidenceEmpty({ title, body, action, onAction }: { title: string; body: string; action?: string; onAction?: () => void }) {
  return (
    <div className="cf-empty">
      <EvidencePrint />
      <h2>{title}</h2>
      <p>{body}</p>
      {action && onAction ? <AdminButton onClick={onAction}>{action}</AdminButton> : null}
    </div>
  );
}
