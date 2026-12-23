import { useState, type ReactNode } from "react";
import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { todayIso } from "../data";
import { formatDay } from "../docketDates";
import type { AdminInsights } from "../types";
import { Drawer } from "../ui";
import { PersonApps } from "./Apps";
import { factsFor, hours, matrixBuckets, percent, periodLabel, plural, trackedLabel, type Member } from "./model";
import { Meter, SourceLink } from "./parts";
import { lastActivity, sessionText } from "./People";
import { isPastDue, useOverdueTasks, type OpenSection, type SourceKind } from "./records";
import { Engraved, type OpenSource } from "./Signal";
import type { RecordScope } from "./view";

const DAYS = 10;

function Fact({ label, children, note }: { label: string; children: ReactNode; note?: ReactNode }) {
  return <div><dt>{label}</dt><dd><b>{children}</b>{note ? <small>{note}</small> : null}</dd></div>;
}

/** One employee, on one day or week or across the range. Facts the server
 * only totals for the whole range are not shown against a shorter one. */
export function RecordPanel({ data, member, scope, onScope, onClose, openSource, onOpenSection }: {
  data: AdminInsights;
  member: Member;
  scope: RecordScope;
  onScope: (scope: RecordScope) => void;
  onClose: () => void;
  openSource: OpenSource;
  onOpenSection: OpenSection;
}) {
  const [allDays, setAllDays] = useState(scope.days.length > 0);
  const today = todayIso();
  const buckets = matrixBuckets(data.series, data.range);
  const index = buckets.findIndex((bucket) => bucket.key === scope.interval);
  const bucket = scope.whole || index < 0 ? null : buckets[index]!;
  const kind = data.range === "7d" ? "day" : "week";
  const days = { from: bucket?.start ?? data.from, to: bucket?.end ?? data.through };
  const dates = periodLabel(days.from, days.to);
  const facts = factsFor(member, bucket?.days);
  const { row } = member;
  const overdue = useOverdueTasks(member.id, today, true);
  const late = overdue.data?.tasks.filter((task) => isPastDue(task, today)).length;
  const lateCount = overdue.data?.summary?.overdueRecorded ?? late;
  const plan = percent(row.plannedCompleted, row.planned);
  const daily = [...member.days ?? []].filter((day) => day.date >= days.from && day.date <= days.to).reverse();
  const shown = allDays ? daily : daily.slice(0, DAYS);

  const link = (source: SourceKind, text: string, count: number, words: string, range = days, key = `record:${source}`) =>
    <SourceLink returnKey={key} label={`${words}, ${member.name}, ${periodLabel(range.from, range.to)}: ${text}. Open records`}
      onOpen={count > 0 ? () => openSource(source, member.id, range, key) : undefined}>{text}</SourceLink>;
  // The period totals include weekends; a day or week adds its own workdays.
  const tasks = bucket ? facts?.outcomesCompleted ?? null : row.outcomesCompleted;
  const checkIns = bucket ? facts?.updates ?? null : row.updates;
  const reports = bucket ? facts?.eodSubmitted ?? null : row.eodSubmitted;
  const evidence = bucket ? facts ? facts.evidenceActivity + facts.evidenceOutput : null : row.evidenceActivity + row.evidenceOutput;
  const count = (value: number | null, source: SourceKind, words: string) => value === null ? "Not available" : link(source, String(value), value, words);

  return <Drawer open onClose={onClose} title={member.name} subtitle={member.role} width={640} backdropClassName="dk-panel sg-panel-drawer" lead={<Engraved member={member} />}>
    <div className="sg-record">
      <div className="sg-scope">
        <div className="dk-switch" role="group" aria-label="Dates shown">
          <button type="button" aria-pressed={!!bucket} onClick={() => onScope({ ...scope, whole: false, interval: index < 0 ? buckets.at(-1)?.key ?? null : scope.interval })} disabled={!buckets.length}>One {kind}</button>
          <button type="button" aria-pressed={!bucket} onClick={() => onScope({ ...scope, whole: true })}>Full range</button>
        </div>
        <span aria-live="polite">{dates}</span>
        {bucket ? <span className="sg-steps">
          <button type="button" aria-label={`Previous ${kind}`} disabled={index === 0} onClick={() => onScope({ ...scope, interval: buckets[index - 1]!.key })}><ChevronLeft size={16} aria-hidden /></button>
          <button type="button" aria-label={`Next ${kind}`} disabled={index === buckets.length - 1} onClick={() => onScope({ ...scope, interval: buckets[index + 1]!.key })}><ChevronRight size={16} aria-hidden /></button>
        </span> : null}
      </div>

      <dl className="sg-ledger">
        <Fact label="Tasks completed" note={bucket ? undefined : `${row.outcomesLate} late`}>{count(tasks, "tasks", "Tasks completed")}</Fact>
        <Fact label="Session time" note={!bucket && row.sessionsNeedingCorrection ? `${plural(row.sessionsNeedingCorrection, "session")} to correct` : undefined}>{facts ? link("time", sessionText(facts.observedMinutes), facts.observedMinutes, "Session time") : "Not available"}</Fact>
        <Fact label="Check-ins">{count(checkIns, "checkins", "Check-ins")}</Fact>
        <Fact label="Reports submitted" note={bucket ? undefined : `${row.eodApproved} approved · ${row.eodRejected} returned`}>{count(reports, "reports", "Reports submitted")}</Fact>
        <Fact label="Evidence">{count(evidence, "evidence", "Evidence")}</Fact>
        <Fact label="Overdue now">{overdue.isPending ? "Checking…" : lateCount === undefined ? <button type="button" className="sg-link" onClick={() => void overdue.refetch()}>Try again</button>
          : <SourceLink returnKey="record:overdue" label={`${plural(lateCount, "overdue task")}, ${member.name}. Open Tasks & Recaps`} onOpen={lateCount ? () => onOpenSection("tasks", { personId: member.id, taskSort: "overdue" }) : undefined}>{lateCount}</SourceLink>}</Fact>
      </dl>

      {bucket ? <p className="sg-quiet">Late tasks, plans, approvals and app totals are kept for the full range. <button type="button" className="sg-link" onClick={() => onScope({ ...scope, whole: true })}>Show the full range</button></p>
        : <section className="sg-plan is-small"><h3>Planned items completed</h3><strong>{plan === null ? "No plan" : `${plan}%`}</strong><p>{row.planned ? `${row.plannedCompleted} of ${row.planned} planned` : "Nothing was planned in this period"}</p><Meter value={plan} label="Planned items completed" /></section>}

      <details className="sg-item" open={!!scope.apps} onToggle={(event) => { if (event.currentTarget.open !== !!scope.apps) onScope({ ...scope, apps: event.currentTarget.open }); }}>
        <summary>Apps & sites<b>{bucket ? "" : trackedLabel(row.trackedMinutes, row.evidenceActivity)}</b><ChevronDown size={16} aria-hidden /></summary>
        <div><PersonApps member={member} from={days.from} to={days.to} open={!!scope.apps} openSource={openSource} returnKey="record:apps" /></div>
      </details>

      <section className="sg-daily" aria-labelledby="sg-daily-title">
        <h3 id="sg-daily-title">Daily record</h3>
        {member.days === null ? <p className="sg-quiet">The daily record isn’t available for this person.</p> : null}
        {shown.map((day) => {
          const at = { from: day.date, to: day.date };
          const proof = day.evidenceActivity + day.evidenceOutput;
          return <details className="sg-item" key={day.date} open={scope.days.includes(day.date)} onToggle={(event) => {
            const open = event.currentTarget.open;
            if (open !== scope.days.includes(day.date)) onScope({ ...scope, days: open ? [...scope.days, day.date] : scope.days.filter((date) => date !== day.date) });
          }}>
            <summary><span>{formatDay(day.date, { weekday: "short", month: "short", day: "numeric" })}</span><small>{[
              day.observedMinutes ? hours(day.observedMinutes) : "No session", plural(day.outcomesCompleted, "task"),
            ].join(" · ")}</small><ChevronDown size={16} aria-hidden /></summary>
            <dl className="sg-ledger">
              <Fact label="Tasks completed">{link("tasks", String(day.outcomesCompleted), day.outcomesCompleted, "Tasks completed", at, `day:${day.date}:tasks`)}</Fact>
              <Fact label="Session time">{link("time", sessionText(day.observedMinutes), day.observedMinutes, "Session time", at, `day:${day.date}:time`)}</Fact>
              <Fact label="Check-ins" note={day.updates ? `${day.substantiveUpdates} confirmed a plan or changed a task` : undefined}>{link("checkins", String(day.updates), day.updates, "Check-ins", at, `day:${day.date}:checkins`)}</Fact>
              <Fact label="Reports submitted">{link("reports", String(day.eodSubmitted), day.eodSubmitted, "Reports submitted", at, `day:${day.date}:reports`)}</Fact>
              <Fact label="Evidence">{link("evidence", String(proof), proof, "Evidence", at, `day:${day.date}:evidence`)}</Fact>
            </dl>
          </details>;
        })}
        {shown.length < daily.length ? <button type="button" className="sg-more" onClick={() => setAllDays(true)}>Show {daily.length - shown.length} earlier days</button> : null}
      </section>
      <p className="sg-foot">Last activity {lastActivity(member).toLowerCase()}. <button type="button" className="sg-link" data-return="record:person" onClick={() => onOpenSection("people", { personId: member.id })}>Open in People <ArrowUpRight size={14} aria-hidden /></button></p>
    </div>
  </Drawer>;
}
