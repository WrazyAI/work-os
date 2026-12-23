import { useEffect, useRef, useState } from "react";
import { ChevronRight, Search, X } from "lucide-react";
import { attendanceLabel, relativeTime, statusLabel } from "./data";
import { Avatar, Empty, AdminRowsSkeleton } from "./ui";
import { adminPreviewConcerns } from "./adminFixtures";
import type { AdminOverview, PeopleResponse } from "./types";
import { PeopleStudies, initialStudy, StudyPicker } from "./PeopleStudies";
import "./people-preview.css";

type Person = PeopleResponse["people"][number];
type Status = AdminOverview["people"][number];
const states = ["all", "active", "paused", "off_shift", "unknown"] as const;
type Filter = typeof states[number];
const views = ["Today", "Workdays", "Reports", "Activity", "Profile"] as const;
export type RecordView = typeof views[number];

function roleName(person: Person) {
  return person.role_profile?.name ?? (person.role_profile_id ? "Mapped" : "Unmapped");
}

function Directory({ roster, statusById, open, state, retry }: {
  roster?: PeopleResponse; statusById: Map<string, Status>; open: (id: string, pointer: boolean) => void;
  state: string; retry: () => void;
}) {
  const [study, setStudy] = useState(initialStudy);
  const [filter, setFilter] = useState<Filter>("all");
  const [role, setRole] = useState("");
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const needle = query.toLowerCase().trim();
  const people = (roster?.people ?? []).filter(person =>
    (!role || (person.role_profile_id || "unmapped") === role) &&
    [person.display_name, person.email, roleName(person)].some(value => value?.toLowerCase().includes(needle)));
  const matching = (key: Filter) => people.filter(person =>
    key === "all" || (statusById.get(person.id)?.attendance.state ?? "unknown") === key);
  const rows = matching(filter);
  function clear() {
    setQuery("");
    setRole("");
    setFilter("all");
    input.current?.focus();
  }
  if (state === "loading") return <AdminRowsSkeleton label="Loading people" leading />;
  if (state === "error") return <div className="pd-error" role="alert">The directory is unavailable. <button onClick={retry}>Retry</button></div>;

  return <section className={study ? "pd ps" : "pd"} aria-label="Team directory">
    <div className="pd-tools">
      {study && <StudyPicker study={study} select={setStudy} />}
      <label className="pd-search"><Search size={16} aria-hidden />
        <input ref={input} aria-label="Search people" type="search" placeholder="Search name, email or role" value={query} onChange={e => setQuery(e.target.value)} />
      </label>
      <select aria-label="Filter by role profile" value={role} onChange={e => setRole(e.target.value)}>
        <option value="">All roles</option>
        {roster?.roleProfiles.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        <option value="unmapped">Unmapped</option>
      </select>
      {query || role || filter !== "all" ? <button className="pd-clear" onClick={clear}><X size={14}/>Clear filters</button> : null}
      <span role="status">{rows.length} of {roster?.people.length ?? 0} people</span>
    </div>
    <div className="pd-sheet">
      <div className="pd-filters" role="group" aria-label="Filter by attendance">
        {states.map(key => <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
          {key === "all" ? "Everyone" : attendanceLabel(key)} <span>{matching(key).length}</span>
        </button>)}
      </div>
      {rows.length ? study ? <PeopleStudies study={study} rows={rows} statusById={statusById} open={open} roleName={roleName} /> : <>
        <div className="pd-row pd-columns" aria-hidden="true">
          <span>Teammate</span><span>Attendance</span><span>Schedule</span><span>Recaps</span><span>Done</span><span>Evidence</span><span>Last recap</span><span>EOD</span>
        </div>
        <ul className="pd-list">{rows.map(person => {
          const status = statusById.get(person.id);
          const attendance = status?.attendance.state ?? "unknown";
          const shift = status?.schedule;
          const report = status?.eodToday;
          return <li key={person.id}>
            <button className="pd-row" onClick={event => open(person.id, event.detail > 0)}>
              <span className="pd-name"><Avatar name={person.display_name} personId={person.id} size={36} />
                <span><b>{person.display_name}</b><small>{roleName(person)}{person.active === false && " · Inactive"}{person.excluded_from_concerns && " · Concerns excluded"}</small></span>
              </span>
              <span className="pd-attendance" data-state={attendance}>{attendanceLabel(attendance)}{status?.attendance.freshness === "stale" && <small>Stale</small>}</span>
              <span className="pd-shift">{shift ? <>{shift.arrangement === "flexible" ? "Flexible hours" : `${shift.start}–${shift.end}`}<small>{shift.timezone}</small></> : "No schedule"}</span>
              <span className="pd-value">{status?.recapsToday ?? "—"}<small>recaps</small></span>
              <span className="pd-value">{status?.tasksCompletedToday ?? "—"}<small>done</small></span>
              <span className="pd-value">{status?.evidenceToday ?? "—"}<small>evidence</small></span>
              <span className="pd-last"><small>Last recap </small>{status?.lastRecapAt ? relativeTime(status.lastRecapAt) : "—"}</span>
              <span className="pd-report"><small>EOD </small>{report ? report === "pending_review" ? "Pending" : statusLabel(report) : "—"}</span>
              <ChevronRight size={16} aria-hidden />
            </button>
          </li>;
        })}</ul>
      </> : <div className="pd-empty"><Empty title={roster?.people.length ? "No matches" : "No people yet"}
        body={roster?.people.length ? "Try another name or clear the filters." : "People appear here after onboarding or membership mapping."} /></div>}
    </div>
  </section>;
}

function RecordNavigation({ view, select }: { view: RecordView; select: (next: RecordView) => void }) {
  const nav = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const drawer = nav.current?.closest<HTMLElement>(".admin-drawer");
    if (!drawer) return;
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !drawer.contains(document.activeElement)) return;
      const controls = Array.from(drawer.querySelectorAll<HTMLElement>("button:enabled, a[href], input:enabled, select:enabled, [tabindex='0']"))
        .filter(control => control.offsetHeight > 0 && control.tabIndex >= 0);
      const first = controls[0], last = controls.at(-1);
      if (document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    drawer.addEventListener("keydown", trap);
    return () => drawer.removeEventListener("keydown", trap);
  }, []);
  function activate(index: number) {
    select(views[index]);
    nav.current?.querySelectorAll("button")[index].focus();
    nav.current?.closest(".admin-drawer-body")?.scrollTo(0, 0);
  }
  return <div ref={nav} className="pd-nav" role="group" aria-label="Person record">
    {views.map((label, index) => <button key={label} aria-pressed={view === label} onClick={() => activate(index)}
      onKeyDown={e => {
        const target = { ArrowLeft: (index + views.length - 1) % views.length, ArrowRight: (index + 1) % views.length, Home: 0, End: views.length - 1 }[e.key];
        if (target !== undefined) { e.preventDefault(); activate(target); }
      }}>{label}</button>)}
  </div>;
}

export function peoplePreview(state: string, retry: () => void, initial: string | null) {
  return {
    Directory, RecordNavigation, state, retry,
    initial: views.find(view => view.toLowerCase() === initial) ?? "Today",
    concerns: (filters: { status: "pending" | "resolved"; personId?: string; kind?: string; q?: string; from?: string }) => {
      const result = adminPreviewConcerns(state === "empty" || state === "sparse" ? "empty" : "dense", filters.status);
      result.from = filters.from ?? null;
      const needle = filters.q?.trim().toLowerCase();
      result.concerns = result.concerns.filter(row =>
        (!filters.personId || filters.personId === row.personId) &&
        (!filters.kind || filters.kind === row.kind) &&
        (!needle || [row.personName, row.personEmail].some(text => text?.toLowerCase().includes(needle))) &&
        (!filters.from || row.concernDate >= filters.from));
      result.counts.filtered = result.concerns.length;
      return result;
    },
  };
}
export type PeoplePreview = ReturnType<typeof peoplePreview>;
