import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { AdminInsights } from "../types";
import { hours, periodLabel, plural, trackedLabel, type Member } from "./model";
import { Face, ShareList, SourceLink, StaleNote } from "./parts";
import { appUse, useAppUse } from "./records";
import type { OpenSource } from "./Signal";

const PAGE = 30;
const worktivity = (member: Member) => member.row.evidenceActivity;

/** Named apps, with the time no app was named for kept as its own line. */
export function appItems(apps: ReadonlyArray<{ name: string; minutes: number }>, total: number, shown = 8) {
  const named = apps.slice(0, shown);
  const rest = total - named.reduce((sum, app) => sum + app.minutes, 0);
  return [...named.map((app) => ({ label: app.name, value: app.minutes })), ...(rest > 0 ? [{ label: "Other apps and sites", value: rest }] : [])];
}

export function PersonApps({ member, from, to, open, openSource, returnKey }: { member: Member; from: string; to: string; open: boolean; openSource: OpenSource; returnKey: string }) {
  const query = useAppUse(member.id, from, to, open);
  if (query.isPending) return <p className="sg-quiet" role="status">Loading apps and sites…</p>;
  if (!query.data) return <p className="sg-quiet" role="alert">Apps and sites couldn’t load. <button type="button" className="sg-link" onClick={() => void query.refetch()}>Try again</button></p>;
  const use = appUse(query.data.rows);
  if (!use.total) return <><StaleNote query={query} /><p className="sg-quiet">No app or site time was recorded {from === to ? `on ${periodLabel(from, to)}` : `for ${periodLabel(from, to)}`}.</p></>;
  return <>
    <StaleNote query={query} />
    <ShareList items={appItems(use.apps, use.total)} total={use.total} format={hours} />
    <SourceLink returnKey={returnKey} label={`App and site records, ${member.name}, ${periodLabel(from, to)}`} onOpen={() => openSource("apps", member.id, { from, to }, returnKey)}>Open app and site records</SourceLink>
    {query.data.capped ? <p className="sg-quiet">There are more records than could be loaded, so these times may be low.</p> : null}
  </>;
}

function PersonUse({ member, data, open, onOpen, openSource }: { member: Member; data: AdminInsights; open: boolean; onOpen: (open: boolean) => void; openSource: OpenSource }) {
  const minutes = member.row.trackedMinutes;
  const entries = worktivity(member);
  const label = trackedLabel(minutes, entries);
  if (!minutes && !entries) return <li className="sg-use"><Face member={member} size={38} /><span><b>{member.name}</b><small>No app or site tracking recorded</small></span><strong data-quiet>{label}</strong></li>;
  return <li><details open={open} onToggle={(event) => { if (event.currentTarget.open !== open) onOpen(event.currentTarget.open); }}>
    <summary className="sg-use"><Face member={member} size={38} /><span><b>{member.name}</b><small>{plural(entries, "activity record")}</small></span><strong>{label}</strong><ChevronDown size={17} aria-hidden /></summary>
    <div><PersonApps member={member} from={data.from} to={data.through} open={open} openSource={openSource} returnKey={`apps:${member.id}`} /></div>
  </details></li>;
}

export function Apps({ data, team, by, onBy, unfolded, onUnfold, limit, onLimit, openSource }: {
  data: AdminInsights;
  team: readonly Member[];
  by: "people" | "team";
  onBy: (by: "people" | "team") => void;
  /** People whose apps are showing. */
  unfolded: readonly string[];
  onUnfold: (ids: string[]) => void;
  /** Rows shown so far. */
  limit: number;
  onLimit: (limit: number) => void;
  openSource: OpenSource;
}) {
  const solo = team.length === 1;
  const rows = [...team].sort((a, b) => b.row.trackedMinutes - a.row.trackedMinutes || worktivity(b) - worktivity(a) || a.name.localeCompare(b.name));
  const untracked = team.filter((member) => !member.row.trackedMinutes && !worktivity(member)).length;
  const evidence = [
    { label: "Worktivity", value: data.totals.evidenceActivity },
    { label: "Other sources", value: data.totals.evidenceOutput },
  ].filter((entry) => entry.value > 0);
  const summary = solo || by === "team";
  return <div className="sg-pair is-wide">
    <section className="sg-panel sg-apps" aria-labelledby="sg-apps-title">
      <header>
        <div>
          <h2 id="sg-apps-title">Apps & sites</h2>
          <p>{data.totals.trackedMinutes ? `${hours(data.totals.trackedMinutes)} recorded` : "No app or site time recorded"}{untracked && !solo ? ` · ${untracked} not tracked` : ""}</p>
        </div>
        {solo ? null : <div className="dk-switch" role="group" aria-label="Show apps and sites by">
          <button type="button" aria-pressed={by === "people"} onClick={() => onBy("people")}>Employees</button>
          <button type="button" aria-pressed={by === "team"} onClick={() => onBy("team")}>Team summary</button>
        </div>}
      </header>
      {solo ? <PersonApps member={team[0]!} from={data.from} to={data.through} open openSource={openSource} returnKey={`apps:${team[0]!.id}`} />
        : summary ? data.topApps.length || data.totals.trackedMinutes
          ? <ShareList items={appItems(data.topApps, data.totals.trackedMinutes)} total={data.totals.trackedMinutes} format={hours} />
          : <p className="sg-quiet">No app or site time was recorded in this period.</p>
          : <>
            <ul>{rows.slice(0, limit).map((member) => <PersonUse key={member.id} member={member} data={data} open={unfolded.includes(member.id)}
              onOpen={(open) => onUnfold(open ? [...unfolded, member.id] : unfolded.filter((id) => id !== member.id))} openSource={openSource} />)}</ul>
            {rows.length > limit ? <button type="button" className="sg-more" onClick={() => onLimit(limit + PAGE)}>Showing {limit} of {rows.length}. Show more</button> : null}
          </>}
      <p className="sg-foot">Time in apps and sites is recorded separately from session time. It doesn’t show whether a task was finished.</p>
    </section>
    <section className="sg-panel" aria-labelledby="sg-sources-title">
      <h2 id="sg-sources-title">Evidence</h2>
      {evidence.length ? <ShareList items={evidence} total={evidence.reduce((sum, entry) => sum + entry.value, 0)} format={(value) => value.toLocaleString("en-US")} /> : <p className="sg-quiet">No evidence was recorded in this period.</p>}
      {solo && evidence.length ? <SourceLink returnKey="apps:evidence" label={`Evidence records, ${team[0]!.name}, ${periodLabel(data.from, data.through)}`} onOpen={() => openSource("evidence", team[0]!.id, { from: data.from, to: data.through }, "apps:evidence")}>Open evidence records</SourceLink> : null}
      <p className="sg-foot">Worktivity entries describe app and site activity. Other sources include calls, messages and code.</p>
    </section>
  </div>;
}
