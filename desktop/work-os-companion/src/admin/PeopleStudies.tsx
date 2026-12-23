import { useState, useRef, type ReactNode } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Moon, Sun } from "lucide-react";
import { PORTRAIT_PALETTES } from "@wrazy/work-os-shared/portrait";
import { personInitials, PortraitArt, usePicture } from "@wrazy/work-os-shared/ui/Portrait";
import { attendanceLabel, relativeTime, statusLabel } from "./data";
import type { AdminOverview, PeopleResponse } from "./types";
import "./people-studies.css";

/** Paper for someone without a portrait. It says nothing about the person. */
const papers = Object.values(PORTRAIT_PALETTES.paper);
const studies = ["Passes", "Index", "Roundtable"] as const;
type Study = typeof studies[number];
type Person = PeopleResponse["people"][number];
type Status = AdminOverview["people"][number];

export function initialStudy() {
  if (typeof window === "undefined") return;
  const style = new URLSearchParams(window.location.search).get("style");
  return studies.find(name => name.toLowerCase() === style);
}

export function StudyPicker({study, select}: {study: Study; select: (s: Study) => void}) {
  const [dark, setDark] = useState(() => new URLSearchParams(location.search).get("theme") === "dark");
  function change(name: Study, night: boolean) {
    const url = new URL(location.href);
    url.searchParams.set("style", name.toLowerCase());
    url.searchParams.set("theme", night ? "dark" : "light");
    history.replaceState(history.state, "", url);
    document.documentElement.dataset.theme = night ? "dark" : "light";
    setDark(night);
    select(name);
  }
  return <div className="ps-picker">
    <div role="group" aria-label="People prototypes">{studies.map(name =>
      <button key={name} aria-pressed={name === study} onClick={() => change(name, dark)}>{name}</button>)}</div>
    <button aria-label="Dark theme" aria-pressed={dark} onClick={() => change(study, !dark)}>
      {dark ? <Sun size={18}/> : <Moon size={18}/>}
    </button>
  </div>;
}

/** The saved portrait, or the photo they picked, or initials. Nobody gets a
 * drawn face an administrator did not make. */
function Face({person, index}: {person: Person; index: number}) {
  const picture = usePicture({personId: person.id});
  if (picture?.portrait) return <span className="ps-face" style={{background: PORTRAIT_PALETTES.paper[picture.portrait.paper]}}><PortraitArt value={picture.portrait}/></span>;
  return <span className="ps-face is-round" style={{background: papers[index]}} aria-hidden="true">
    {picture ? <img src={picture.photo} alt=""/> : <svg viewBox="0 0 60 60" focusable="false">
      <text x="30" y="37" textAnchor="middle" fontSize="20" fontWeight="720" letterSpacing="-1" fill="#191b15">{personInitials(person.display_name)}</text>
    </svg>}
  </span>;
}

/** The printed cover behind a large face, on that portrait's own paper. */
function Cover({person, index, as: Tag, className, children}: {
  person: Person; index: number; as: "span" | "div"; className: string; children: ReactNode;
}) {
  const portrait = usePicture({personId: person.id})?.portrait;
  return <Tag className={className} style={{background: portrait ? PORTRAIT_PALETTES.paper[portrait.paper] : papers[index]}}>
    <Rings index={index}/><Face person={person} index={index}/>
    {children}
  </Tag>;
}

function Presence({status}: {status?: Status}) {
  const state = status?.attendance.state ?? "unknown";
  return <span className="ps-presence" data-state={state}>{attendanceLabel(state)}{status?.attendance.freshness === "stale" && " · Stale"}</span>;
}

function Numbers({status}: {status?: Status}) {
  return <span className="ps-numbers">
    <span><b>{status?.recapsToday ?? "—"}</b> Recaps</span>
    <span><b>{status?.tasksCompletedToday ?? "—"}</b> Done</span>
    <span><b>{status?.evidenceToday ?? "—"}</b> Evidence</span>
  </span>;
}

function Rings({index}: {index: number}) {
  return <svg className="ps-rings" aria-hidden="true" viewBox="0 0 280 160" preserveAspectRatio="xMidYMid slice">
    {Array.from({length:22}, (_,i) => <ellipse key={i} cx="140" cy="125" rx="177" ry="61"
      transform={`rotate(${(index % 2 ? -1 : 1)*(i*2.5-40+index*3)} 140 125)`}/>)}
  </svg>;
}

function Table() {
  return <svg className="ps-table" viewBox="0 0 600 360" aria-hidden="true">
    <g stroke="#161913" strokeWidth="3" strokeLinejoin="round" fill="#fffdf3">
      <rect x="10" y="22" width="580" height="332" rx="166" fill="#191b15"/>
      <rect x="10" y="10" width="580" height="332" rx="166" fill="#d4fc69"/>
      <rect x="23" y="23" width="554" height="306" rx="153" fill="none" strokeDasharray="4 6" strokeWidth="1.3"/>
      <g transform="translate(143 111) rotate(-14)">
        <rect width="110" height="117" rx="4" fill="#191b15"/>
        <rect x="-4" y="-5" width="110" height="117" rx="4"/>
        <path d="M14 -5v117M30 16h57M30 28h39M30 54h53M30 66h45M30 78h53"/>
        <path d="M-10 12H3M-10 37H3M-10 62H3M-10 87H3" strokeWidth="6"/>
        <path d="M119 25h10v78l-5 11-5-11Z" fill="#ff6943"/>
      </g>
      <g transform="translate(397 201) rotate(12)">
        <rect x="-66" y="-61" width="132" height="82" rx="6" fill="#3b51f6"/>
        <path d="M-55 -51H55V9H-55Z" fill="#191b15"/>
        <path d="M-66 21H66L81 80H-81Z"/>
        <path d="M-54 36H54M-56 46H56M-58 56H58" strokeWidth="6" strokeDasharray="8 3"/>
        <path d="M-18 65H18V74H-18Z"/>
        <path d="M-16 -33l9 23 7-16 7 16 9-23" stroke="#fffdf3" fill="none" strokeWidth="7"/>
      </g>
      <path d="M329 84q31 4 9 21h-15" fill="none" strokeWidth="7"/>
      <circle cx="304" cy="92" r="30"/><circle cx="304" cy="92" r="21" fill="#723724"/>
      <path d="M284 270l14-42 45 16-15 41Z" fill="#ff7143"/><path d="M299 245l25 9m-28 0 16 6"/>
      <path d="M431 89v42m-21-21h42m-36-15 30 30m0-30-30 30M110 181v42m-21-21h42m-36-15 30 30m0-30-30 30" strokeWidth="4"/>
    </g>
  </svg>;
}

export function PeopleStudies({study, rows, statusById, roleName, open}: {
  study: Study; rows: Person[]; statusById: Map<string, Status>; roleName: (person: Person) => string;
  open: (id: string, pointer: boolean) => void;
}) {
  const rosterRef = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState("");
  const current = Math.max(0, rows.findIndex(p => p.id === selection));
  const people = rows.map((person, i) => ({
    person, status: statusById.get(person.id),
    index: Math.abs(Number(person.id.match(/\d+$/)?.[0] ?? i+1)-1) % papers.length,
    role: roleName(person) + (person.active === false ? " · Inactive" : "") + (person.excluded_from_concerns ? " · Concerns excluded" : "")
  }));
  const {person, status, index, role} = people[current];
  const shift = status?.schedule;
  const report = status?.eodToday;
  const round = study === "Roundtable" && people.length <= 8;
  function step(delta: number) {
    const next = (current + rows.length + delta) % rows.length;
    setSelection(rows[next].id);
    const roster = rosterRef.current;
    if (roster && (roster.scrollWidth > roster.clientWidth || roster.scrollHeight > roster.clientHeight)) {
      roster.querySelectorAll("button")[next]?.scrollIntoView({block:"nearest", inline:"nearest"});
    }
  }
  if (study === "Passes") return <div className="ps-passes">
    {people.map(({person, status, index, role}) =>
      <button key={person.id} className="ps-pass" onClick={e => open(person.id, e.detail > 0)}>
        <Cover as="span" className="ps-art" person={person} index={index}>
          <span className="ps-id">Nº 0{index+1}</span><ArrowUpRight size={20}/>
        </Cover>
        <span className="ps-info">
          <b>{person.display_name}</b><small>{role}</small>
          <Presence status={status}/><Numbers status={status}/>
        </span>
      </button>)}
  </div>;

  return <>
    {study === "Roundtable" && !round && <p role="status">Showing the list. Filter to eight people or fewer to see the table.</p>}
    <div className={round ? "ps-round" : "ps-index"}>
    <div ref={rosterRef} className="ps-roster" role="group" aria-label="Select a teammate">
      {round && <Table/>}
      {people.map(({person, index, role, status}, i) => {
        const angle = (i / people.length) * Math.PI * 2;
        return <button key={person.id} aria-pressed={i === current}
          style={round ? {left: (50 + 39*Math.sin(angle))+"%", top: (50 - 37*Math.cos(angle))+"%"} : undefined}
          onClick={() => setSelection(person.id)}
          onKeyDown={e => {
            const d = ["ArrowDown","ArrowRight"].includes(e.key) ? 1 : ["ArrowUp","ArrowLeft"].includes(e.key) ? -1 : 0;
            if (!d) return;
            e.preventDefault();
            const next = (i+people.length+d)%people.length;
            setSelection(rows[next].id);
            e.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
          }}>
          <Face person={person} index={index}/><span><b>{person.display_name}</b><small>{role}</small></span>
          <Presence status={status}/>
        </button>;
      })}
    </div>
    <article className="ps-file" aria-label="Selected teammate">
      <div className="ps-counter">
        <span>Today</span>
        <button disabled={rows.length === 1} aria-label="Previous teammate" onClick={() => step(-1)}><ChevronLeft size={17}/></button>
        {current+1} / {rows.length}
        <button disabled={rows.length === 1} aria-label="Next teammate" onClick={() => step(1)}><ChevronRight size={17}/></button>
      </div>
      <div aria-live="polite" aria-atomic="true">
        <Cover as="div" className="ps-cover" key={person.id} person={person} index={index}>
          <div><Presence status={status}/><h2>{person.display_name}</h2><small>{role}</small></div>
        </Cover>
        <Numbers status={status}/>
        <dl>
          <div><dt>Schedule</dt><dd>{shift ? shift.arrangement === "flexible" ? "Flexible hours" : shift.start+"–"+shift.end : "No schedule"} {shift?.timezone}</dd></div>
          <div><dt>Last recap</dt><dd>{status?.lastRecapAt ? relativeTime(status.lastRecapAt) : "—"}</dd></div>
          <div><dt>EOD report</dt><dd>{report === "pending_review" ? "Pending review" : report ? statusLabel(report) : "—"}</dd></div>
        </dl>
      </div>
      <button className="ps-open" onClick={e => open(person.id, e.detail > 0)}>Open record <ArrowUpRight size={18}/></button>
    </article>
    </div>
  </>;
}
