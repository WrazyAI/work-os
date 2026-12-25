import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { AdminRowsSkeleton, Notice } from "../ui";
import type { AdminInsights } from "../types";
import { factsFor, formatMetric, fullDay, periodLabel, type Member } from "./model";
import { Engraved } from "./Signal";
import { SOURCES, clock, ownerTarget, useSourceRecords, type OpenSection, type SourceKind, type SourceScope } from "./records";

const PAGE = 15;

/** What Insights counted for these days, to set beside the records listed. */
function counted(data: AdminInsights, member: Member, { kind, from, to }: SourceScope): string | null {
  const whole = from === data.from && to === data.through;
  const days = (member.days ?? []).filter((day) => day.date >= from && day.date <= to).map((day) => day.date);
  const facts = factsFor(member, days);
  const pick = (all: number, some: number | undefined) => whole ? String(all) : some === undefined ? null : String(some);
  if (kind === "tasks") return pick(member.row.outcomesCompleted, facts?.outcomesCompleted);
  if (kind === "checkins") return pick(member.row.updates, facts?.updates);
  if (kind === "reports") return pick(member.row.eodSubmitted, facts?.eodSubmitted);
  if (kind === "evidence") return pick(member.row.evidenceActivity + member.row.evidenceOutput, facts ? facts.evidenceActivity + facts.evidenceOutput : undefined);
  if (kind === "time") return facts ? formatMetric("time", facts.observedMinutes) : null;
  return whole ? formatMetric("time", member.row.trackedMinutes) : null;
}

const NOTES: Record<SourceKind, string> = {
  tasks: "Each completion in these dates, by the day it was finished.",
  time: "Session time runs from clock-in to clock-out, without pauses, on workdays. Weekend sessions are in People. Clock times are kept here for the last two weeks.",
  checkins: "Written check-ins, by the day they were sent. On an overnight shift, Insights counts one sent after midnight on the day the shift began. One sent without any text is counted in Insights and not listed.",
  reports: "Reports submitted are those awaiting review or approved. Returned reports are listed and not counted as submitted.",
  evidence: "Every evidence entry dated in this period.",
  apps: "App and site time is separate from session time and doesn’t show whether work was finished.",
};
const EMPTY: Record<SourceKind, string> = {
  tasks: "No completed tasks in these dates.",
  time: "No sessions in these dates.",
  checkins: "No written check-ins in these dates.",
  reports: "No reports submitted in these dates.",
  evidence: "No evidence in these dates.",
  apps: "No app or site time in these dates.",
};

/** The records behind a figure, for one person and the exact dates it covers. */
export function Sources({ data, member, scope, onScope, onBack, onSettled, onOpenSection }: {
  data: AdminInsights;
  member: Member;
  scope: SourceScope;
  onScope: (scope: SourceScope) => void;
  onBack: () => void;
  /** The rows asked for are on screen, or are known not to be coming. */
  onSettled: () => void;
  onOpenSection: OpenSection;
}) {
  const title = useRef<HTMLHeadingElement | null>(null);
  const back = useRef(onBack);
  back.current = onBack;
  useLayoutEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector('[aria-modal="true"], .dk-pop')) return;
      event.preventDefault();
      back.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const source = SOURCES.find((entry) => entry.kind === scope.kind)!;
  const owner = ownerTarget(scope);
  const number = counted(data, member, scope);
  return <div className="sg-sources">
    <button type="button" className="sg-back" onClick={onBack}><ArrowLeft size={16} aria-hidden />Back to Insights</button>
    <header>
      <Engraved member={member} />
      <div><h2 ref={title} tabIndex={-1}>{member.name}</h2><p>{periodLabel(scope.from, scope.to)}</p></div>
      <button type="button" className="sg-cta" data-return="source:owner" onClick={() => onOpenSection(owner.section, owner.focus)}>Open in {source.owner} <ArrowUpRight size={16} aria-hidden /></button>
    </header>
    <div className="sg-tabs" role="group" aria-label="Record type">
      {SOURCES.map(({ kind, label }) => <button key={kind} type="button" aria-pressed={kind === scope.kind} onClick={() => onScope({ ...scope, kind, row: 0 })}>{label}</button>)}
    </div>
    <section className="sg-panel" aria-labelledby="sg-source-title">
      <h2 id="sg-source-title">{source.label}{number === null ? null : <small>{number} in Insights</small>}</h2>
      <p className="sg-quiet">{NOTES[scope.kind]}</p>
      <Rows key={`${scope.kind}:${scope.from}:${scope.to}`} scope={scope} member={member} onRow={(row) => onScope({ ...scope, row })} onSettled={onSettled} owner={<button type="button" className="sg-link" onClick={() => onOpenSection(owner.section, owner.focus)}>Open {source.owner}</button>} onOpenSection={onOpenSection} />
    </section>
  </div>;
}

function Rows({ scope, member, owner, onRow, onSettled, onOpenSection }: { scope: SourceScope; member: Member; owner: ReactNode; onRow: (row: number) => void; onSettled: () => void; onOpenSection: OpenSection }) {
  const result = useSourceRecords(scope, member);
  const { rows, status, more, loadingMore } = result;
  // Pages start at the first row not yet seen: the server's batches do not
  // line up with a page. While more rows load, the last page stays up.
  const asked = scope.row ?? 0;
  const start = asked < rows.length ? asked : Math.max(0, Math.floor((rows.length - 1) / PAGE) * PAGE);
  const end = Math.min(start + PAGE, rows.length);
  const last = end === rows.length;
  // Coming back to a later page after the list was let go: read on to it.
  const short = status === "ready" && asked > 0 && asked >= rows.length && more && !result.refreshFailed;
  const { loadMore } = result;
  const read = useRef(loadMore);
  read.current = loadMore;
  useEffect(() => { if (short && !loadingMore) read.current(); }, [short, loadingMore, rows.length]);
  const settled = status !== "loading" && !short;
  const settle = useRef(onSettled);
  settle.current = onSettled;
  useEffect(() => { if (settled) settle.current(); }, [settled]);
  if (status === "loading") return <AdminRowsSkeleton label="Loading records" rows={5} />;
  if (status === "denied") return <p className="sg-quiet" role="status">Your role can’t list these records here. {owner}</p>;
  if (status === "error") return <Notice tone="err" action={<button type="button" className="sg-link" onClick={result.retry}>Try again</button>}>These records couldn’t load.</Notice>;
  const next = () => {
    if (last && more) result.loadMore();
    onRow(end);
  };
  return <>
    {result.refreshFailed ? <Notice tone="warn" action={<button type="button" className="sg-link" onClick={result.retry}>Try again</button>}>{scope.kind === "time" ? "Clock times couldn’t load. Daily totals are shown." : "These records couldn’t refresh and may be out of date."}</Notice> : null}
    {result.capped ? <Notice tone="warn">There are more records on one day than can be listed here.</Notice> : null}
    {rows.length ? <ul className="sg-rows">{rows.slice(start, end).map((row) => <li key={row.id}>
      <time dateTime={row.day}>{fullDay(row.day)}{row.at ? <small>{clock(row.at)}</small> : null}</time>
      <span><b>{row.title}</b>{row.detail ? <small>{row.detail}</small> : null}</span>
      {row.value ? <strong>{row.value}</strong> : null}
      {row.target ? <button type="button" data-return={`source:${row.id}`} aria-label={`Open ${row.title}`} onClick={() => onOpenSection(row.target!.section, row.target!.focus)}><ArrowUpRight size={17} aria-hidden /></button> : null}
    </li>)}</ul> : more ? <p className="sg-quiet">Nothing in the latest dates. <button type="button" className="sg-link" disabled={loadingMore} onClick={result.loadMore}>{loadingMore ? "Loading…" : "Look further back"}</button></p>
      : <p className="sg-quiet" role="status">{EMPTY[scope.kind]}</p>}
    {rows.length > PAGE || (more && rows.length > 0) ? <div className="sg-paging">
      <button type="button" aria-label="Newer records" disabled={start === 0} onClick={() => onRow(Math.max(0, start - PAGE))}><ChevronLeft size={16} aria-hidden /></button>
      <span aria-live="polite">{loadingMore ? "Loading…" : `${start + 1}–${end} of ${rows.length}${more ? "+" : ""}`}</span>
      <button type="button" aria-label="Older records" disabled={loadingMore || (last && !more)} onClick={next}><ChevronRight size={16} aria-hidden /></button>
    </div> : null}
  </>;
}
