import { useLayoutEffect, useMemo, useRef, type KeyboardEvent, type ReactNode } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { PORTRAIT_PALETTES } from "@wrazy/work-os-shared/portrait";
import { personInitials, PortraitArt, usePicture } from "@wrazy/work-os-shared/ui/Portrait";
import { attendanceLabel, relativeTime, statusLabel } from "./data";
import { Picker } from "./Picker";
import { Empty } from "./ui";
import { revealRow, useKept, useSection, type SectionMemory } from "./sectionMemory";
import type { AdminOverviewPerson, PeopleResponse } from "./types";

type Person = PeopleResponse["people"][number];
type Status = AdminOverviewPerson;

/** Paper for someone without a portrait. It follows the directory's order and
 * says nothing about the person. */
export const PAPERS = Object.values(PORTRAIT_PALETTES.paper);
const ATTENDANCE = ["all", "active", "paused", "off_shift", "unknown"] as const;
type AttendanceFilter = typeof ATTENDANCE[number];

/** The picture that person chose: portrait, photo, or initials. Nobody gets a
 * drawn face that was not saved for them. */
export function Face({ personId, name }: { personId: string; name: string }) {
  const picture = usePicture({ personId });
  if (picture?.portrait) return <span className="pi-face" aria-hidden="true"><PortraitArt value={picture.portrait} /></span>;
  return (
    <span className="pi-face is-round" aria-hidden="true">
      {picture ? <img src={picture.photo} alt="" /> : <span>{personInitials(name)}</span>}
    </span>
  );
}

export function Paper({ personId, paper, as: Tag, className, children }: { personId: string; paper: string; as: "span" | "div"; className: string; children: ReactNode }) {
  const portrait = usePicture({ personId })?.portrait;
  return <Tag className={className} style={{ background: portrait ? PORTRAIT_PALETTES.paper[portrait.paper] : paper }}>{children}</Tag>;
}

/** Up/Down, Left/Right, Home and End in a list that is one tab stop. */
export function rovingTarget(key: string, index: number, last: number): number | undefined {
  const next = index === last ? 0 : index + 1;
  const previous = index === 0 ? last : index - 1;
  return { ArrowDown: next, ArrowRight: next, ArrowUp: previous, ArrowLeft: previous, Home: 0, End: last }[key];
}

export function Rings({ turn }: { turn: number }) {
  return (
    <svg className="pi-rings" aria-hidden="true" focusable="false" viewBox="0 0 280 160" preserveAspectRatio="xMidYMid slice">
      {Array.from({ length: 22 }, (_, ring) => (
        <ellipse key={ring} cx="140" cy="125" rx="177" ry="61" transform={`rotate(${(turn % 2 ? -1 : 1) * (ring * 2.5 - 40 + turn * 3)} 140 125)`} />
      ))}
    </svg>
  );
}

function Presence({ status }: { status?: Status }) {
  const state = status?.attendance.state ?? "unknown";
  return <span className="pi-presence" data-state={state}>{attendanceLabel(state)}{status?.attendance.freshness === "stale" ? " · Last known" : ""}</span>;
}

/** The card title steps down for a long name and for a long single word, so a
 * surname keeps to one line instead of breaking in the middle. */
export function nameLength(name: string): "medium" | "long" | undefined {
  const word = Math.max(0, ...name.trim().split(/[\s-]+/).map((part) => part.length));
  if (name.length > 22 || word > 14) return "long";
  return name.length > 18 || word > 9 ? "medium" : undefined;
}

function scheduleText(status?: Status) {
  const shift = status?.schedule;
  if (!shift) return "No schedule";
  return `${shift.arrangement === "flexible" ? "Flexible hours" : `${shift.start}–${shift.end}`} ${shift.timezone}`;
}

/** The team as an index: everyone on the left, the chosen teammate's day on
 * the right. Choosing someone reads what is already loaded; only Open record
 * asks for more. */
export default function PeopleIndex({ roster, statusById, initialPersonId, memory, onOpen }: {
  roster: PeopleResponse;
  statusById: ReadonlyMap<string, Status>;
  initialPersonId?: string;
  memory?: SectionMemory;
  onOpen: (personId: string) => void;
}) {
  const { slot } = useSection(memory);
  const [search, setSearch] = useKept(slot, "search", "");
  const [role, setRole] = useKept(slot, "role", "");
  const [attendance, setAttendance] = useKept<AttendanceFilter>(slot, "attendance", "all");
  const [selection, setSelection] = useKept(slot, "selection", initialPersonId ?? "");
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => revealRow(listRef.current), []);

  const paperIndex = useMemo(() => new Map(roster.people.map((person, index) => [String(person.id), index % PAPERS.length])), [roster.people]);
  // The mapping on the person is the record. The overview can lag a change
  // made in the drawer, so it never overrules an unmapped person.
  const roleName = (person: Person): string => person.role_profile_id
    ? roster.roleProfiles.find((profile) => profile.id === String(person.role_profile_id))?.name ?? person.role_profile?.name ?? statusById.get(person.id)?.roleProfile ?? "Mapped"
    : "Unmapped";
  const roleLine = (person: Person) => [
    roleName(person),
    person.active === false ? "Inactive" : null,
    person.excluded_from_concerns === true ? "Concerns excluded" : null,
  ].filter(Boolean).join(" · ");

  const needle = search.trim().toLowerCase();
  const matches = roster.people.filter((person) => {
    if (role === "unmapped" ? !!person.role_profile_id : role && String(person.role_profile_id ?? "") !== role) return false;
    return !needle || [person.display_name, person.email ?? "", roleName(person)].some((value) => String(value).toLowerCase().includes(needle));
  });
  const inState = (filter: AttendanceFilter) => filter === "all" ? matches
    : matches.filter((person) => (statusById.get(person.id)?.attendance.state ?? "unknown") === filter);
  const rows = inState(attendance);
  const filtered = !!needle || !!role || attendance !== "all";
  // A filter that hides the chosen teammate shows the first match, and brings
  // the choice back when it is cleared.
  const current = Math.max(0, rows.findIndex((person) => person.id === selection));

  const clear = () => {
    setSearch("");
    setRole("");
    setAttendance("all");
    searchRef.current?.focus();
  };
  const choose = (index: number, focus: boolean) => {
    const person = rows[index];
    if (!person) return;
    setSelection(person.id);
    const row = listRef.current?.querySelectorAll<HTMLButtonElement>("button")[index];
    if (focus) row?.focus({ preventScroll: true });
    row?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  };
  const onRowKey = (event: KeyboardEvent, index: number) => {
    const target = rovingTarget(event.key, index, rows.length - 1);
    if (target === undefined) return;
    event.preventDefault();
    choose(target, true);
  };

  const person = rows[current];
  const status = person ? statusById.get(person.id) : undefined;
  const paper = person ? paperIndex.get(person.id) ?? 0 : 0;

  return (
    <section aria-label="Team directory">
      <div className="pi-tools">
        <label className="dk-search">
          <Search size={16} aria-hidden />
          <input ref={searchRef} type="search" value={search} placeholder="Search name, email or role" aria-label="Search people" onChange={(event) => setSearch(event.target.value)} />
        </label>
        <Picker ariaLabel="Filter by role profile" value={role} onChange={setRole} align="right" options={[
          { value: "", label: "All roles" },
          ...roster.roleProfiles.map((profile) => ({ value: profile.id, label: profile.name })),
          { value: "unmapped", label: "Unmapped" },
        ]} />
      </div>
      <div className="pi-filters">
        <div className="dk-views" role="group" aria-label="Filter by attendance">
          {ATTENDANCE.map((filter) => (
            <button key={filter} type="button" aria-pressed={attendance === filter} onClick={() => setAttendance(filter)}>
              {filter === "all" ? "Everyone" : attendanceLabel(filter)} <span>{inState(filter).length}</span>
            </button>
          ))}
        </div>
        {filtered ? <button type="button" className="pi-clear" onClick={clear}><X size={15} aria-hidden /> Clear filters</button> : null}
        <span className={filtered ? "pi-shown" : "sr-only"} role="status">{rows.length} of {roster.people.length} people</span>
      </div>

      {person ? (
        <div className="pi-index">
          <div ref={listRef} className="pi-roster" role="group" aria-label="Choose a teammate">
            {rows.map((entry, index) => (
              <button key={entry.id} type="button" aria-pressed={index === current} tabIndex={index === current ? 0 : -1} onClick={() => setSelection(entry.id)} onKeyDown={(event) => onRowKey(event, index)}>
                <Paper personId={entry.id} paper={PAPERS[paperIndex.get(entry.id) ?? 0]!} as="span" className="pi-badge"><Face personId={entry.id} name={entry.display_name} /></Paper>
                <span className="pi-name"><b>{entry.display_name}</b><small>{roleLine(entry)}</small></span>
                <Presence status={statusById.get(entry.id)} />
              </button>
            ))}
          </div>

          <article className="pi-file" aria-label={`${person.display_name}, today`}>
            <header>
              <b>Today</b>
              <button type="button" disabled={rows.length === 1} aria-label="Previous teammate" onClick={() => choose((current + rows.length - 1) % rows.length, false)}><ChevronLeft size={17} aria-hidden /></button>
              <span role="status"><span className="sr-only">{person.display_name}, </span>{current + 1} / {rows.length}</span>
              <button type="button" disabled={rows.length === 1} aria-label="Next teammate" onClick={() => choose((current + 1) % rows.length, false)}><ChevronRight size={17} aria-hidden /></button>
            </header>
            <Paper key={person.id} personId={person.id} paper={PAPERS[paper]!} as="div" className="pi-cover">
              <Rings turn={paper} />
              <div className="pi-title">
                <Presence status={status} />
                <h2 data-length={nameLength(person.display_name)}>{person.display_name}</h2>
                <small>{roleLine(person)}</small>
              </div>
              <Face personId={person.id} name={person.display_name} />
            </Paper>
            <dl className="pi-numbers">
              <div><dt>Recaps</dt><dd>{status?.recapsToday ?? "—"}</dd></div>
              <div><dt>Tasks completed</dt><dd>{status?.tasksCompletedToday ?? "—"}</dd></div>
              <div><dt>Evidence</dt><dd>{status?.evidenceToday ?? "—"}</dd></div>
            </dl>
            <dl className="pi-facts">
              <div><dt>Schedule</dt><dd>{scheduleText(status)}</dd></div>
              <div><dt>Last recap</dt><dd>{status?.lastRecapAt ? relativeTime(status.lastRecapAt) : "—"}</dd></div>
              <div><dt>EOD report</dt><dd>{status?.eodToday ? statusLabel(status.eodToday) : "—"}</dd></div>
              <div><dt>Email</dt><dd>{person.email || "No email"}</dd></div>
            </dl>
            <button type="button" className="pi-open" aria-label={`Open ${person.display_name} record`} onClick={() => onOpen(person.id)}>Open record <ArrowUpRight size={18} aria-hidden /></button>
          </article>
        </div>
      ) : (
        <div className="pi-empty">
          <Empty
            title={roster.people.length ? "No people match these filters" : "No people yet"}
            body={roster.people.length ? "Clear the search or filters to see everyone." : "People are created through onboarding or membership mapping in Settings."}
          />
          {filtered ? <button type="button" className="admin-button" onClick={clear}>Clear filters</button> : null}
        </div>
      )}
    </section>
  );
}

/** The index's own shape while the first read is on its way. */
export function PeopleIndexSkeleton({ label = "Loading people" }: { label?: string }) {
  return (
    <div className="pi-index is-loading" role="status" aria-busy="true">
      <span className="sr-only">{label}…</span>
      <div className="pi-roster" aria-hidden="true">{Array.from({ length: 6 }, (_, row) => <span key={row} className="skeleton" />)}</div>
      <div className="pi-file" aria-hidden="true"><span className="skeleton" /><span className="skeleton is-cover" /><span className="skeleton" /><span className="skeleton" /></div>
    </div>
  );
}
