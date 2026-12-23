import { useState } from "react";
import { Search } from "lucide-react";
import { PersonPrint } from "./DispatchArt";
import { taskAssigneeIds } from "./adminTaskModel";
import type { AdminTaskRow } from "./data";
import { CheckField } from "./ui";

export interface RosterPerson { id: string; name: string; active: boolean }

export interface TaskRoster {
  people: RosterPerson[];
  /** People who may take new work. */
  assignable: RosterPerson[];
  byId: ReadonlyMap<string, RosterPerson>;
  /** Why someone is missing from the assignable list, when anyone is. */
  note: string | null;
}

/** Assignment options exclude deactivated people. The full roster still
 * resolves the name of an inactive person a task already names. */
export function taskRoster(rows: ReadonlyArray<Record<string, unknown>>): TaskRoster {
  const reportsActive = rows.some((person) => typeof person.active === "boolean");
  const people = rows.map((person) => ({
    id: String(person.id ?? ""),
    name: String(person.display_name ?? person.email ?? "Unnamed"),
    active: person.active !== false,
  }));
  return {
    people,
    assignable: people.filter((person) => person.active),
    byId: new Map(people.map((person) => [person.id, person])),
    note: !rows.length ? null : !reportsActive
      ? "This roster does not report active status; every person is listed."
      : people.some((person) => !person.active) ? "Deactivated people are not available for new assignments." : null,
  };
}

/** The people a task names, in its own order. A name the roster cannot resolve
 * falls back to the one embedded in the record. */
export function taskPeople(task: AdminTaskRow, roster: TaskRoster): Array<{ id: string; name: string }> {
  const embedded = Array.isArray(task.assignees) ? task.assignees : [];
  const ids = taskAssigneeIds(task);
  if (!ids.length) return embedded.map((person) => ({ id: String(person.personId ?? ""), name: String(person.displayName) }));
  return ids.map((id, index) => ({
    id,
    name: roster.byId.get(id)?.name
      ?? String(embedded.find((person) => String(person.personId ?? "") === id)?.displayName ?? (embedded.length === ids.length ? embedded[index]?.displayName : null) ?? "Organization member"),
  }));
}

const MAX_FACES = 3;

export function People({ people }: { people: ReadonlyArray<{ id: string; name: string }> }) {
  if (!people.length) return <span className="dk-people is-empty"><i aria-hidden="true" />Unassigned</span>;
  const names = people.map((person) => person.name).join(", ");
  return (
    <span className="dk-people" title={people.length > 1 ? names : undefined}>
      <span className="dk-faces" aria-hidden="true">
        {people.slice(0, MAX_FACES).map((person, index) => <PersonPrint key={person.id || index} personId={person.id} name={person.name} />)}
      </span>
      {people.length > 2
        ? <span>{people[0]!.name} <small>+{people.length - 1}<span className="sr-only"> more: {names}</span></small></span>
        : <span>{names}</span>}
    </span>
  );
}

/** Searchable checklist for a task's full assignee set. Someone who can no
 * longer take work stays listed until they are removed, because a save must
 * never drop or keep them silently. */
export function AssigneeChecklist({ roster, ids, disabled, onToggle }: {
  roster: TaskRoster;
  ids: readonly string[];
  disabled: boolean;
  onToggle: (personId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const available = new Set(roster.assignable.map((person) => person.id));
  const unavailable = ids.filter((id) => !available.has(id));
  const needle = query.trim().toLowerCase();
  const shown = needle ? roster.assignable.filter((person) => person.name.toLowerCase().includes(needle)) : roster.assignable;
  return <>
    {roster.assignable.length > 6 ? (
      <label className="dk-field-search">
        <Search size={15} aria-hidden />
        <input type="search" value={query} placeholder="Find a person" aria-label="Find a person" onChange={(event) => setQuery(event.target.value)} />
      </label>
    ) : null}
    <div className="admin-check-list" role="group" aria-label="Assignees">
      {unavailable.map((id) => (
        <CheckField key={id} label={`${roster.byId.get(id)?.name ?? "Unavailable assignee"} (unavailable)`} checked disabled={disabled} onChange={() => onToggle(id)} />
      ))}
      {shown.map((person) => (
        <CheckField key={person.id} label={person.name} checked={ids.includes(person.id)} disabled={disabled} onChange={() => onToggle(person.id)} />
      ))}
      {shown.length ? null : <p className="admin-quiet">{roster.assignable.length ? `No one matches “${query.trim()}”.` : "No organization members are available to assign."}</p>}
    </div>
    {unavailable.length ? <p className="admin-quiet">Remove unavailable assignees before saving changes.</p> : null}
    {roster.note ? <p className="admin-quiet">{roster.note}</p> : null}
  </>;
}
