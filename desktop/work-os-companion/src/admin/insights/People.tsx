import { ArrowUpRight, Search } from "lucide-react";
import { relativeTime } from "../data";
import { Picker } from "../Picker";
import type { AdminInsights } from "../types";
import { factsFor, percent, trackedLabel, type Member } from "./model";
import { Face } from "./parts";
import type { OpenRecord } from "./Signal";
import type { PeopleSort } from "./view";
import { Button } from "../../ui/Button";
import { formatWorkOsDuration } from "../../dateFormat";

const SORTS: ReadonlyArray<{ value: PeopleSort; label: string }> = [
  { value: "name", label: "Name" },
  { value: "tasks", label: "Most tasks completed" },
  { value: "time", label: "Most session time" },
  { value: "late", label: "Most late tasks" },
  { value: "recent", label: "Latest activity" },
];
const PAGE = 30;

export const sessionText = (minutes: number | undefined) => minutes === undefined ? "Not available" : minutes ? formatWorkOsDuration(minutes) : "No session";
export const lastActivity = (member: Member) => member.row.lastActivityAt ? relativeTime(member.row.lastActivityAt) : "None on record";

export function sortMembers(team: readonly Member[], sort: PeopleSort): Member[] {
  const rank = (member: Member): number => sort === "tasks" ? member.row.outcomesCompleted
    : sort === "late" ? member.row.outcomesLate
      : sort === "time" ? factsFor(member)?.observedMinutes ?? -1
        : sort === "recent" ? Date.parse(member.row.lastActivityAt ?? "") || 0 : 0;
  return [...team].sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name));
}

/** Everyone in scope, for the whole period. */
export function People({ data, team, sort, onSort, query, onQuery, limit, onLimit, openRecord }: {
  data: AdminInsights;
  team: readonly Member[];
  sort: PeopleSort;
  onSort: (sort: PeopleSort) => void;
  query: string;
  onQuery: (query: string) => void;
  /** Rows shown so far. */
  limit: number;
  onLimit: (limit: number) => void;
  openRecord: OpenRecord;
}) {
  const needle = query.trim().toLowerCase();
  const matches = sortMembers(team, sort).filter((member) => !needle || `${member.name} ${member.role}`.toLowerCase().includes(needle));
  return <section className="sg-panel sg-directory" aria-labelledby="sg-people-title">
    <header>
      <h2 id="sg-people-title">People</h2>
      {team.length > 1 ? <div className="sg-find">
        <label className="dk-search"><Search size={16} aria-hidden /><input type="search" aria-label="Find a person" placeholder="Find a person" value={query} onChange={(event) => onQuery(event.target.value)} /></label>
        <Picker value={sort} onChange={onSort} options={SORTS} ariaLabel="Sort people" align="right" className="is-sort" />
      </div> : null}
    </header>
    {matches.length ? <ul>{matches.slice(0, limit).map((member) => {
      const { row } = member;
      const rate = percent(row.plannedCompleted, row.planned);
      const facts: Array<[string, string, string?]> = [
        ["Tasks completed", String(row.outcomesCompleted), row.outcomesLate ? `${row.outcomesLate} late` : undefined],
        ["Plan completed", rate === null ? "No plan" : `${rate}%`, rate === null ? undefined : `${row.plannedCompleted} of ${row.planned}`],
        ["Session time", sessionText(factsFor(member)?.observedMinutes)],
        ["Check-ins", String(row.updates)],
        ["Reports submitted", String(row.eodSubmitted), row.eodRejected ? `${row.eodRejected} returned` : undefined],
      ];
      return <li key={member.id}><button type="button" data-return={`people:${member.id}`} onClick={() => openRecord(member.id, null, `people:${member.id}`)}>
        <Face member={member} size={46} />
        <span className="sg-who"><b>{member.name}</b><small>{member.role}</small></span>
        <span className="sg-facts">{facts.map(([label, value, note]) => <span key={label}><small>{label}</small><b>{value}</b>{note ? <em>{note}</em> : null}</span>)}</span>
        <span className="sg-seen"><small>Last activity</small>{lastActivity(member)}</span>
        <ArrowUpRight size={17} aria-hidden />
      </button></li>;
    })}</ul> : <p className="sg-quiet" role="status">Nobody matches “{query.trim()}”. <Button kind="quiet" onClick={() => onQuery("")}>Show everyone</Button></p>}
    {matches.length > limit ? <Button onClick={() => onLimit(limit + PAGE)}>Showing {limit} of {matches.length}. Show more</Button> : null}
    <p className="sg-foot">Totals cover {data.range === "7d" ? "all seven days" : "every day in the range"}. Session time covers workdays. App and site time is separate: {trackedLabel(data.totals.trackedMinutes, data.totals.evidenceActivity).toLowerCase()} for this group.</p>
  </section>;
}
