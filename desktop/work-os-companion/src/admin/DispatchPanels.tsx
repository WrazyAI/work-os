import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight, ArrowUpRight, ChevronRight, RefreshCw, Search } from "lucide-react";
import { InsightDialog } from "../InsightDialog";
import { formatWorkOsDateTime, formatWorkOsTime } from "../dateFormat";
import { attendanceLabel, relativeTime } from "./data";
import type { DispatchProps } from "./Dispatch";
import { Engraving, PersonPrint } from "./DispatchArt";
import { METRIC_ICON, Pager, sourceName, useNow, type DecisionRecords } from "./dispatchParts";
import {
  METRICS, TEAM_FILTERS, changeLabel, concernKinds, dayClose, duration, eodLabel, inTeamFilter, missingReportPeople, observedByPerson, oneDecimal,
  plural, reportsFrom, scheduleLabel, sourceRows, teamNow, waitingFor, workday,
  type Decision, type MetricKey, type TeamFilter, type Workday, type WorkdayTrends,
} from "./dispatchModel";
import type { AdminOverviewPerson } from "./types";

export type DispatchPanel =
  | { kind: "decision" }
  | { kind: "team"; filter: TeamFilter }
  | { kind: "trend"; metric: MetricKey }
  | { kind: "observed" }
  | { kind: "close" }
  | { kind: "sources" };

interface PanelProps extends DispatchProps {
  panel: DispatchPanel | null;
  onPanel: (panel: DispatchPanel | null) => void;
  decisions: Decision[];
  index: number;
  /** The same sentence the inbox shows for the selected issue. */
  summary: string;
  records: DecisionRecords;
  team: ReturnType<typeof teamNow>;
  trends: WorkdayTrends;
  photoFor: (personId: string) => string | null;
  onStep: (step: 1 | -1) => void;
}

const TITLE: Record<DispatchPanel["kind"], string> = {
  decision: "Decision details",
  team: "Team now",
  trend: "Workday record",
  observed: "Observed time",
  close: "Today’s reports and recaps",
  sources: "Sources and setup",
};

function Facts({ children }: { children: ReactNode }) {
  return <dl className="dp-facts">{children}</dl>;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt>{label}</dt><dd>{children}</dd></div>;
}

function RecordRow({ title, note, onOpen, lead, end }: { title: string; note?: ReactNode; onOpen: () => void; lead?: ReactNode; end?: ReactNode }) {
  return (
    <li>
      <button type="button" className="dp-row" onClick={onOpen}>
        {lead}<span className="dp-row-main">{title}{note ? <small>{note}</small> : null}</span>{end}<ArrowUpRight aria-hidden />
      </button>
    </li>
  );
}

/* Decision details -------------------------------------------------------- */

function DecisionPanel(props: PanelProps) {
  const { decisions, index, data, records, readiness, concerns, onOpenPerson, onOpenSection } = props;
  const decision = decisions[index];
  if (!decision) return <p className="dp-none">Nothing is waiting in this snapshot.</p>;
  const { target } = decision;
  let list: ReactNode = null;

  if (decision.kind === "missing") {
    const people = missingReportPeople(data);
    list = people.length ? <ul className="dp-rows">{people.map((person) => (
      <RecordRow key={person.personId} title={person.name} lead={<PersonPrint personId={person.personId} name={person.name} photo={props.photoFor(person.personId)} />}
        note={`${plural(person.days, "workday")} missing${person.latest ? `, latest ${workday(person.latest, "weekday")}` : ""}`} onOpen={() => onOpenPerson(person.personId)} />
    ))}</ul> : <p className="dp-none">The snapshot has the count, but not the names. Open People to find them.</p>;
  } else if (decision.kind === "evidence" || decision.kind === "reports") {
    const query = decision.kind === "evidence" ? records.evidence : records.reports;
    const rows = decision.kind === "evidence"
      ? (records.evidence.data?.evidence ?? []).map((row) => ({
        id: row.id, title: row.title, person: row.person?.display_name ?? "No person linked",
        note: `${sourceName(row.source)}, ${formatWorkOsDateTime(row.recorded_at ?? row.created_at)}`,
        open: () => target && onOpenSection(target.section, target.focus),
      }))
      : (records.reports.data?.reports ?? []).map((row) => ({
        id: row.id, title: `${workday(row.report_date, "weekday")} report`, person: row.person?.display_name ?? "No person linked",
        note: row.submitted_at ? `Submitted ${formatWorkOsDateTime(row.submitted_at)}` : "Submission time not recorded",
        open: () => onOpenSection("review", { reportId: row.id, ...(row.person_id ? { personId: row.person_id } : {}) }),
      }));
    list = query.isPending ? <p className="dp-none" role="status">Loading the records…</p>
      : query.isError ? <p className="dp-none" role="status">These records didn’t load. <button type="button" className="dp-link" onClick={() => void query.refetch()}>Try again</button></p>
        : rows.length ? <>
          <ul className="dp-rows">{rows.slice(0, 8).map((row) => <RecordRow key={row.id} title={row.person} note={<>{row.title}<br />{row.note}</>} onOpen={row.open} />)}</ul>
          {rows.length > 8 ? <p className="dp-foot dp-quiet">Showing 8 of {rows.length}. Open the page for the rest.</p> : null}
        </> : <p className="dp-none">No matching records were found. They may have been handled since this snapshot.</p>;
  } else if (decision.kind === "concerns") {
    const eod = concerns?.pendingByKind.eod_missing ?? 0;
    list = <>
      <ul className="dp-rows">{concernKinds(concerns ?? null).map((entry) => (
        <li key={entry.kind} className="dp-row"><span className="dp-row-main">{entry.label}</span><b>{entry.count}</b></li>
      ))}</ul>
      {eod > 0 && decisions.some((item) => item.kind === "missing") ? <p className="dp-foot dp-quiet">Missing EODs can also appear under Missing reports. The two counts overlap.</p> : null}
    </>;
  } else if (decision.kind === "setup" || decision.kind === "connection") {
    list = <ul className="dp-rows">{(readiness.report?.issues ?? []).filter((issue) => issue.severity === "blocked").map((issue) => (
      <li key={issue.code} className="dp-row"><span className="dp-row-main">{issue.message}</span></li>
    ))}</ul>;
  }

  return <>
    <div className="dp-panel-lead">
      <Pager index={index} total={decisions.length} onStep={props.onStep} />
      <h3>{decision.title}</h3>
      <p>{props.summary}</p>
    </div>
    <Facts>
      <Fact label="Waiting">{decision.countLabel}</Fact>
      <Fact label="Covers">{decision.scope}</Fact>
      {decision.kind === "reports" && data.counts.pendingReviewOldestAt ? <Fact label="Oldest">Submitted {formatWorkOsDateTime(data.counts.pendingReviewOldestAt)}</Fact> : null}
      <Fact label="Why act">{decision.reason}</Fact>
    </Facts>
    {list}
    {target ? <button type="button" className="dp-action" onClick={() => onOpenSection(target.section, target.focus)}>{decision.action}<ArrowRight aria-hidden /></button> : null}
  </>;
}

/* Team -------------------------------------------------------------------- */

const PAGE = 24;

function personToday(person: AdminOverviewPerson) {
  return [
    plural(person.tasksCompletedToday, "task"),
    plural(person.updatesToday, "check-in"),
    plural(person.recapsToday, "recap"),
    plural(person.evidenceToday, "evidence record"),
  ].join(" · ");
}

function observation(person: AdminOverviewPerson, now: number) {
  const { observedAt, freshness } = person.attendance;
  if (!observedAt) return "No attendance received today";
  return `${freshness === "fresh" ? "Seen" : "Last known"} ${relativeTime(observedAt, now)}`;
}

function TeamPanel({ data, team, panel, onPanel, onOpenPerson, photoFor }: PanelProps) {
  const filter = panel?.kind === "team" ? panel.filter : "all";
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const now = useNow();
  useEffect(() => setLimit(PAGE), [filter, query]);
  const needle = query.trim().toLocaleLowerCase();
  const matches = team.people.filter((person) => inTeamFilter(person.attendance.state, filter)
    && (!needle || `${person.displayName} ${person.roleProfile ?? ""}`.toLocaleLowerCase().includes(needle)));
  const paused = matches.filter((person) => person.attendance.state === "paused").length;
  return <>
    <div className="dp-filters" role="group" aria-label="Attendance">
      {TEAM_FILTERS.map((item) => (
        <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => onPanel({ kind: "team", filter: item.id })}>{item.label} <b>{team.counts[item.id]}</b></button>
      ))}
    </div>
    {team.total > 12 || query ? <label className="dp-search"><Search aria-hidden /><input type="search" value={query} placeholder="Find by name or role" aria-label="Find a teammate" onChange={(event) => setQuery(event.target.value)} /></label> : null}
    <p className="dp-quiet dp-note" role="status">{plural(matches.length, "person", "people")}{filter === "on_shift" && paused ? `, including ${paused} paused` : ""}. Attendance comes from Worktivity{data.freshness.worktivityObservedAt ? `, last heard ${relativeTime(data.freshness.worktivityObservedAt, now)}` : ", which hasn’t reported yet"}.</p>
    {matches.length ? <ul className="dp-passes">
      {matches.slice(0, limit).map((person) => (
        <li key={person.personId}>
          <button type="button" className="dp-pass" onClick={() => onOpenPerson(person.personId)}>
            <PersonPrint personId={person.personId} name={person.displayName} photo={photoFor(person.personId)} />
            <span className="dp-pass-main"><b>{person.displayName}</b><small>{person.roleProfile ?? "No role set"}</small></span>
            <span className="dp-state" data-state={person.attendance.state}>{attendanceLabel(person.attendance.state)}</span>
            <span className="dp-pass-context">
              <small>{observation(person, now)}{person.attendance.clockedInAt && person.attendance.state !== "off_shift" ? `, clocked in ${formatWorkOsTime(person.attendance.clockedInAt)}` : ""}</small>
              <small>{scheduleLabel(person)}</small>
              <small>{personToday(person)} today</small>
            </span>
            <ArrowUpRight aria-hidden />
          </button>
        </li>
      ))}
    </ul> : <p className="dp-none">{needle ? "No one matches that search." : "No one is in this group right now."}</p>}
    {matches.length > limit ? <button type="button" className="dp-link dp-more-rows" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, matches.length - limit)} more</button> : null}
  </>;
}

/* Workday record ---------------------------------------------------------- */

const KEYS: Record<string, (index: number, last: number) => number> = {
  ArrowLeft: (index) => Math.max(0, index - 1),
  ArrowRight: (index, last) => Math.min(last, index + 1),
  Home: () => 0,
  End: (_, last) => last,
};

export function WorkdayChart({ trends, metric }: { trends: WorkdayTrends; metric: MetricKey }) {
  const info = METRICS.find((item) => item.id === metric)!;
  const trend = trends.metrics[metric];
  const days = trends.days.slice(-(trends.prior.length + trends.recent.length));
  const [selected, select] = useState<string | null>(null);
  if (!days.length) return <p className="dp-none">No workdays are recorded yet.</p>;
  const found = days.findIndex((day) => day.date === selected);
  const current = found >= 0 ? found : days.length - 1;
  const day = days[current]!;
  const high = Math.max(1, ...days.map((item) => item[metric]));
  const level = (value: number) => `${value / high * 100}%`;
  const recentStart = trends.prior.length;
  return <>
    <section className="dp-chart" aria-label={`${info.label} by workday`}>
      <div className="dp-chart-head">
        <strong>{trend.total.toLocaleString("en-US")}</strong>
        <span>{trend.total === 1 ? info.one : info.many}<small>in the last {plural(trends.recent.length, "workday")}</small></span>
        <Engraving />
      </div>
      <p className="dp-chart-change">{changeLabel(trend, trends.prior.length)}</p>
      <div
        className="dp-plot"
        role="group"
        aria-label="Choose a workday. Use the arrow keys, Home and End."
        style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
        onKeyDown={(event) => {
          // Move from the focused bar: the pointer may be resting on another.
          const bars = [...event.currentTarget.querySelectorAll("button")];
          const next = KEYS[event.key]?.(bars.indexOf(event.target as HTMLButtonElement), days.length - 1);
          if (next === undefined) return;
          event.preventDefault();
          select(days[next]!.date);
          bars[next]?.focus();
        }}
      >
        <span className="dp-scale" aria-hidden><i>{high.toLocaleString("en-US")}</i><i>0</i></span>
        {trend.priorAverage !== null ? <span className="dp-mean is-prior" aria-hidden style={{ bottom: `calc(var(--dp-axis) + (100% - var(--dp-axis)) * ${trend.priorAverage / high})`, width: `${recentStart / days.length * 100}%` }} /> : null}
        <span className="dp-mean" aria-hidden style={{ bottom: `calc(var(--dp-axis) + (100% - var(--dp-axis)) * ${trend.average / high})`, left: `${recentStart / days.length * 100}%` }} />
        {days.map((item, index) => (
          <button
            key={item.date}
            type="button"
            data-prior={index < recentStart || undefined}
            tabIndex={index === current ? 0 : -1}
            aria-pressed={index === current}
            aria-label={`${workday(item.date, "long")}, ${item[metric].toLocaleString("en-US")} ${item[metric] === 1 ? info.one : info.many}${item.today ? ", still in progress" : ""}`}
            onClick={() => select(item.date)}
            onPointerEnter={(event) => { if (event.pointerType === "mouse") select(item.date); }}
          >
            <i data-zero={item[metric] === 0 || undefined} style={{ height: level(item[metric]) }} />
            <span aria-hidden>{workday(item.date).replace(/^\D+/, "")}</span>
          </button>
        ))}
      </div>
      <p className="dp-legend"><span><i />Last {trends.recent.length}</span>{trends.prior.length ? <span><i data-prior />{trends.prior.length} before</span> : null}<span><i data-line />Daily average</span></p>
    </section>
    <DayReceipt day={day} metric={metric} />
    <Facts>
      <Fact label="Daily average">{oneDecimal(trend.average)} a day{trend.priorAverage !== null ? `, against ${oneDecimal(trend.priorAverage)} in the ${plural(trends.prior.length, "workday")} before` : ""}</Fact>
      <Fact label="Best day">{trend.best ? `${workday(trend.best.date, "weekday")}, ${trend.best[metric].toLocaleString("en-US")}` : "None recorded"}</Fact>
      <Fact label="Above average">{trend.above} of {plural(trends.recent.length, "workday")}</Fact>
      <Fact label="What counts">{info.definition}</Fact>
    </Facts>
  </>;
}

function DayReceipt({ day, metric }: { day: Workday; metric: MetricKey }) {
  return (
    <section className="dp-receipt" aria-live="polite" aria-atomic="true">
      <h3>{workday(day.date, "long")}{day.today ? <small>Still in progress</small> : null}</h3>
      <dl>
        {METRICS.map((item) => <div key={item.id} data-active={item.id === metric || undefined}><dt>{item.label}</dt><dd>{day[item.id].toLocaleString("en-US")}</dd></div>)}
        <div><dt>Observed time</dt><dd>{day.minutes === null ? "No record" : duration(day.minutes)}</dd></div>
      </dl>
    </section>
  );
}

function TrendPanel({ panel, onPanel, trends, onOpenSection, onOpenRecaps }: PanelProps) {
  const metric = panel?.kind === "trend" ? panel.metric : "completed";
  const info = METRICS.find((item) => item.id === metric)!;
  const go = () => {
    if (metric === "recaps") return onOpenRecaps();
    if (metric === "completed") return onOpenSection("tasks", { taskView: "completed" });
    return onOpenSection(metric === "evidence" ? "evidence" : "people", { fresh: true });
  };
  return <>
    <div className="dp-filters" role="group" aria-label="Measure">
      {METRICS.map((item) => {
        const Icon = METRIC_ICON[item.id];
        return <button key={item.id} type="button" aria-pressed={metric === item.id} onClick={() => onPanel({ kind: "trend", metric: item.id })}><Icon aria-hidden />{item.label}</button>;
      })}
    </div>
    <WorkdayChart trends={trends} metric={metric} />
    <button type="button" className="dp-action" onClick={go}>{info.action}<ArrowRight aria-hidden /></button>
    <details className="dp-exact">
      <summary>Every workday in numbers<ChevronRight aria-hidden /></summary>
      <div className="dp-table">
        <table>
          <thead><tr><th scope="col">Workday</th>{METRICS.map((item) => <th key={item.id} scope="col">{item.label}</th>)}<th scope="col">Observed time</th></tr></thead>
          <tbody>{[...trends.days].reverse().map((day) => (
            <tr key={day.date}><th scope="row">{workday(day.date, "weekday")}</th>{METRICS.map((item) => <td key={item.id}>{day[item.id].toLocaleString("en-US")}</td>)}<td>{day.minutes === null ? "No record" : duration(day.minutes)}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </details>
  </>;
}

/* Observed time ----------------------------------------------------------- */

function ObservedPanel({ data, trends, onOpenPerson }: PanelProps) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const recent = [...trends.recent].reverse();
  const people = observedByPerson(data, trends.recent.map((day) => day.date));
  const active = new Set(data.people.map((person) => person.personId));
  const corrections = data.people.filter((person) => person.session?.correctionStatus === "needs_correction");
  const points = new Map(data.timeSeries.map((point) => [point.date, point]));
  const high = Math.max(1, ...recent.map((day) => day.minutes ?? 0));
  const longest = Math.max(1, ...people.map((person) => person.minutes));
  return <>
    <div className="dp-panel-lead">
      <h3>{duration(trends.minutes.total)}</h3>
      <p>Session time across the team in the last {plural(trends.recent.length, "workday")}.{trends.minutes.priorDays ? ` The ${plural(trends.minutes.priorDays, "workday")} before had ${duration(trends.minutes.prior)}.` : ""}</p>
    </div>
    {corrections.length ? <>
      <h3 className="dp-sub">Needs a time correction</h3>
      <ul className="dp-rows">{corrections.map((person) => <RecordRow key={person.personId} title={person.displayName} note="Today’s session" onOpen={() => onOpenPerson(person.personId)} />)}</ul>
    </> : null}
    <h3 className="dp-sub">By workday</h3>
    <ul className="dp-rows">{recent.map((day) => {
      const rows = points.get(day.date)?.people ?? [];
      const expanded = open.has(day.date);
      return (
        <li key={day.date}>
          <button type="button" className="dp-row dp-time" disabled={!rows.length} aria-expanded={rows.length ? expanded : undefined} onClick={() => setOpen((current) => {
            const next = new Set(current);
            if (!next.delete(day.date)) next.add(day.date);
            return next;
          })}>
            <span className="dp-row-main">{workday(day.date, "weekday")}{day.today ? <small>So far</small> : null}</span>
            <i aria-hidden><em style={{ width: `${(day.minutes ?? 0) / high * 100}%` }} /></i>
            <b>{day.minutes === null ? "No record" : duration(day.minutes)}</b>
            {rows.length ? <ChevronRight aria-hidden data-open={expanded} /> : <span className="dp-gap" />}
          </button>
          {expanded ? <dl className="dp-split">{rows.map((person) => <div key={person.personId}><dt>{person.name}</dt><dd>{duration(person.minutes)}</dd></div>)}</dl> : null}
        </li>
      );
    })}</ul>
    {people.length ? <>
      <h3 className="dp-sub">By person</h3>
      <ul className="dp-rows">{people.map((person) => (
        <li key={person.personId}>
          <button type="button" className="dp-row dp-time" disabled={!active.has(person.personId)} onClick={() => onOpenPerson(person.personId)}>
            <span className="dp-row-main">{person.name}</span>
            <i aria-hidden><em style={{ width: `${person.minutes / longest * 100}%` }} /></i>
            <b>{duration(person.minutes)}</b>
            {active.has(person.personId) ? <ArrowUpRight aria-hidden /> : <span className="dp-gap" />}
          </button>
        </li>
      ))}</ul>
    </> : null}
    <p className="dp-note dp-quiet">Clock-in to clock-out, minus recorded pauses. An open session counts up to this snapshot. This isn’t app usage and it doesn’t measure performance. Records change when a session is corrected.</p>
  </>;
}

/* Reports and recaps ------------------------------------------------------ */

function ClosePanel({ data, onOpenPerson, onOpenSection, onOpenRecaps, photoFor }: PanelProps) {
  const close = dayClose(data);
  const { counts } = data;
  const waiting = waitingFor(counts.pendingReviewOldestAt, data.generatedAt);
  const from = reportsFrom(data);
  const [limit, setLimit] = useState(PAGE);
  return <>
    <div className="dp-panel-lead">
      <h3>{close.submitted} of {close.total} submitted</h3>
      <p>EOD reports for {workday(data.date, "long")}.</p>
    </div>
    <Facts>
      <Fact label="Drafts today">{counts.reportsDraftedToday}</Fact>
      <Fact label="Waiting for review"><button type="button" className="dp-value" onClick={() => onOpenSection("review", { reportsFrom: from })}>{plural(counts.reportsPendingReview, "report")}</button>{waiting ? `, oldest ${waiting}` : ""}</Fact>
      <Fact label="Earlier days missing">{counts.eodOutstandingDays ? `${plural(counts.eodOutstandingDays, "workday")} from ${plural(counts.eodOutstandingPeople, "person", "people")}` : "None in the last seven days"}</Fact>
      <Fact label="Recaps reviewed"><button type="button" className="dp-value" onClick={onOpenRecaps}>{counts.recapsReviewedToday} of {counts.recapsToday}</button>, by the employees they belong to</Fact>
      <Fact label="Disputed evidence"><button type="button" className="dp-value" onClick={() => onOpenSection("evidence", { evidenceCorrection: "disputed", evidenceDate: data.date })}>{plural(counts.disputedEvidence, "record")}</button> today</Fact>
    </Facts>
    <h3 className="dp-sub">By person</h3>
    <ul className="dp-rows">{close.rows.slice(0, limit).map((person) => (
      <RecordRow key={person.personId} title={person.displayName} lead={<PersonPrint personId={person.personId} name={person.displayName} photo={photoFor(person.personId)} />}
        note={`${person.recapsReviewedToday} of ${plural(person.recapsToday, "recap")} reviewed`} end={<small>{eodLabel(person.eodToday)}</small>} onOpen={() => onOpenPerson(person.personId)} />
    ))}</ul>
    {close.rows.length > limit ? <button type="button" className="dp-link dp-more-rows" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, close.rows.length - limit)} more</button> : null}
  </>;
}

/* Sources ----------------------------------------------------------------- */

function SourcesPanel({ data, readiness, failed, refreshing, onRefresh, onOpenSection }: PanelProps) {
  const now = useNow();
  const issues = readiness.report?.issues ?? [];
  return <>
    <div className="dp-panel-lead">
      <h3>Snapshot from {formatWorkOsTime(data.generatedAt)}</h3>
      <p>{failed ? "The latest refresh failed, so this is the last snapshot that loaded." : `Updated ${relativeTime(data.generatedAt, now)}. It refreshes every minute while this window is in front.`}</p>
      <button type="button" className="dp-link" disabled={refreshing} onClick={onRefresh}><RefreshCw aria-hidden />{refreshing ? "Refreshing" : "Refresh now"}</button>
    </div>
    <h3 className="dp-sub">Last record received</h3>
    <ul className="dp-rows">{sourceRows(data).map((row) => (
      <li key={row.id} className="dp-row"><span className="dp-row-main">{row.label}<small>{row.detail}</small></span>
        <span className="dp-when">{row.at ? <time dateTime={row.at}>{relativeTime(row.at, now)}<small>{formatWorkOsDateTime(row.at)}</small></time> : "Nothing received"}</span></li>
    ))}</ul>
    <p className="dp-note dp-quiet">A quiet source isn’t always a broken one: GitHub only reports when something happens. Connection health is in Settings.</p>
    <h3 className="dp-sub">Workspace setup</h3>
    {readiness.pending ? <p className="dp-none" role="status">Checking setup…</p>
      : readiness.error ? <p className="dp-none" role="status">The setup check didn’t load. <button type="button" className="dp-link" onClick={readiness.onRetry}>Try again</button></p>
        : issues.length ? <ul className="dp-rows">{issues.map((issue) => (
          <li key={issue.code} className="dp-row"><span className="dp-row-main">{issue.message}</span><small>{issue.severity === "blocked" ? "Blocks work" : "To finish"}</small></li>
        ))}</ul> : <p className="dp-none">Every setup check passed.</p>}
    <div className="dp-actions">
      <button type="button" className="dp-action" onClick={() => onOpenSection("settings", { settingsPage: "connections" })}>Open connections<ArrowRight aria-hidden /></button>
      <button type="button" className="dp-link" onClick={() => onOpenSection("settings", { settingsPage: "workspace-status" })}>Workspace status</button>
    </div>
    <p className="dp-note dp-quiet">“Today” is the workspace day, {workday(data.date, "long")}, which turns over at midnight UTC. Times are shown in your time zone.</p>
  </>;
}

/** Every Dispatch detail shares one dialog, so there is a single layer to
 * close and focus always returns to the control that opened it. */
export default function DispatchPanels(props: PanelProps) {
  const { panel, onPanel } = props;
  const resetKey = panel?.kind === "decision" ? `decision:${props.decisions[props.index]?.code}` : panel?.kind;
  return (
    <InsightDialog
      open={!!panel}
      onClose={() => onPanel(null)}
      title={panel ? TITLE[panel.kind] : ""}
      size={panel?.kind === "team" || panel?.kind === "trend" ? "wide" : "medium"}
      resetKey={resetKey}
      layerClass="dispatch dispatch-layer"
    >
      {panel?.kind === "decision" ? <DecisionPanel {...props} />
        : panel?.kind === "team" ? <TeamPanel {...props} />
          : panel?.kind === "trend" ? <TrendPanel {...props} />
            : panel?.kind === "observed" ? <ObservedPanel {...props} />
              : panel?.kind === "close" ? <ClosePanel {...props} />
                : panel?.kind === "sources" ? <SourcesPanel {...props} /> : null}
    </InsightDialog>
  );
}
