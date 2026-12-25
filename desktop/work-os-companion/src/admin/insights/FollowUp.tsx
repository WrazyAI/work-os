import { useState, type ReactNode } from "react";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { todayIso } from "../data";
import { formatDay } from "../docketDates";
import type { AdminInsights } from "../types";
import { kindLabel, otherAttention, plural, type Member } from "./model";
import { Face, ShareList, StaleNote } from "./parts";
import { isPastDue, useOverdueTasks, type OpenSection } from "./records";
import type { OpenSource } from "./Signal";

/** One thing to follow up. It unfolds into the people or tasks behind it. */
function Item({ id, label, count, children }: { id: string; label: string; count: number | null; children: (open: boolean) => ReactNode }) {
  const [open, setOpen] = useState(false);
  if (!count) return <p className="sg-item">{label}<span>{count === null ? "Not available for this view" : "None"}</span></p>;
  return <details className="sg-item" data-return={`follow:${id}`} onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>{label}<b>{count}</b><ChevronDown size={16} aria-hidden /></summary>
    <div>{children(open)}</div>
  </details>;
}

function PersonLine({ member, note, onOpen }: { member: Member; note: string; onOpen: () => void }) {
  return <button type="button" className="sg-line" onClick={onOpen}><Face member={member} size={28} /><span>{member.name}</span><small>{note}</small><ArrowUpRight size={15} aria-hidden /></button>;
}

function Overdue({ personId, names, open, onOpenSection }: { personId: string; names: Map<string, string>; open: boolean; onOpenSection: OpenSection }) {
  const today = todayIso();
  const tasks = useOverdueTasks(personId, today, open);
  const rows = (tasks.data?.tasks ?? []).filter((task) => isPastDue(task, today));
  const undated = Math.max(0, (tasks.data?.summary?.overdue ?? 0) - (tasks.data?.summary?.overdueRecorded ?? tasks.data?.summary?.overdue ?? 0));
  if (tasks.isPending) return <p className="sg-quiet" role="status">Loading tasks…</p>;
  if (tasks.isError && !tasks.data) return <p className="sg-quiet" role="alert">The tasks couldn’t load. <button type="button" className="sg-link" onClick={() => void tasks.refetch()}>Try again</button></p>;
  return <>
    <StaleNote query={tasks} />
    {rows.slice(0, 8).map((task) => {
      const people = (task.assignee_person_ids ?? []).map((id: string) => names.get(id)).filter(Boolean).join(", ");
      return <button key={task.id} type="button" className="sg-line" onClick={() => onOpenSection("tasks", { taskId: String(task.id) })}>
        <span>{task.title}{people ? <em>{people}</em> : null}</span><small>Due {formatDay(String(task.due_date).slice(0, 10))}</small><ArrowUpRight size={15} aria-hidden />
      </button>;
    })}
    <button type="button" className="sg-link" onClick={() => onOpenSection("tasks", { taskSort: "overdue", ...(personId ? { personId } : {}) })}>Open overdue tasks</button>
    {undated ? <p className="sg-quiet">Tasks also lists {plural(undated, "task")} with no due date set, counted from the day after it was created.</p> : null}
  </>;
}

export function FollowUp({ data, team, personId, openSource, onOpenSection }: {
  data: AdminInsights;
  team: readonly Member[];
  personId: string;
  openSource: OpenSource;
  onOpenSection: OpenSection;
}) {
  const names = new Map(data.people.map((row) => [row.personId, row.displayName]));
  const corrections = team.filter((member) => member.row.sessionsNeedingCorrection > 0);
  const returned = team.filter((member) => member.row.eodRejected > 0);
  const whole = { from: data.from, to: data.through };
  const other = otherAttention(data.notes.attention);
  const checkIns = data.updateKinds.reduce((sum, kind) => sum + kind.count, 0);
  return <div className="sg-pair">
    <section className="sg-panel" aria-labelledby="sg-follow-title">
      <h2 id="sg-follow-title">Follow-up</h2>
      <Item id="corrections" label="Sessions to correct" count={data.totals.sessionsNeedingCorrection}>{() => <>
        {corrections.map((member) => <PersonLine key={member.id} member={member} note={plural(member.row.sessionsNeedingCorrection, "session")} onOpen={() => onOpenSection("people", { personId: member.id })} />)}
        <p className="sg-quiet">Session time can change once these are corrected.</p>
      </>}</Item>
      <Item id="overdue" label="Overdue tasks" count={data.overdueOpen}>{(open) => <Overdue personId={personId} names={names} open={open} onOpenSection={onOpenSection} />}</Item>
      <Item id="returned" label="Returned reports" count={data.totals.eodRejected}>{() => returned.map((member) => <PersonLine key={member.id} member={member} note={plural(member.row.eodRejected, "report")}
        onOpen={() => openSource("reports", member.id, whole, "follow:returned")} />)}</Item>
      {other.map((line) => <p className="sg-item is-line" key={line}><span>{line}{/EOD report/.test(line) ? <> <button type="button" className="sg-link" data-return="follow:eod" onClick={() => onOpenSection("review", personId ? { personId } : { fresh: true })}>Open EOD Review</button></> : null}</span></p>)}
      {data.notes.nextFocus.length ? <div className="sg-next"><h3>Next</h3><ul>{data.notes.nextFocus.map((line) => <li key={line}>{line}</li>)}</ul></div> : null}
    </section>
    <section className="sg-panel" aria-labelledby="sg-kinds-title">
      <h2 id="sg-kinds-title">Check-in types <small>{plural(checkIns, "check-in")}</small></h2>
      {data.updateKinds.length
        ? <ShareList items={data.updateKinds.map(({ kind, count }) => ({ label: kindLabel(kind), value: count }))} total={checkIns} format={String} />
        : <p className="sg-quiet">No check-ins in this period.</p>}
    </section>
  </div>;
}
