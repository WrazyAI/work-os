import "../assembly2/assembly2.css";
import "./desk.css";
import { Check, Plus } from "lucide-react";
import { useId, type FormEvent } from "react";
import { PersonPrint } from "../../admin/DispatchArt";
import { Problem, SaveNote, Switch, invalid } from "../fields";
import { DESK_PAGES, RECORDS, ROLES, isOn, membersOf, teamless, teamsOf, type DeskPage, type Member, type Workspace } from "./setup";
import type { DeskSetup } from "./useDeskSetup";

const NAME: Record<DeskPage, { short: string; title: string; says: (name: string) => string }> = {
  people: { short: "People", title: "Who’s on the team?", says: (name) => `Everyone who can open ${name}, and what they can do in it.` },
  teams: { short: "Teams", title: "Who manages whom?", says: () => "A manager sees their own team’s work. Only an administrator sees someone who has no team." },
  records: { short: "Records", title: "What should be recorded?", says: () => "This is what people’s days are put together from. It applies to everyone, and you can change it whenever you like." },
};
const nameOf = (s: DeskSetup) => (s.workspaceName.length > 28 ? "your workspace" : s.workspaceName);

/** Where it starts: what this is for, and the way past it. */
export function Hello({ s, open, asked }: { s: DeskSetup; open: () => void; asked: boolean }) {
  return <>
    <h1 data-step-heading tabIndex={-1}>This is <em>your desk.</em></h1>
    <p>Overview puts the next decision on it. First, check three things: who’s on the team, who manages whom, and what gets recorded.</p>
    {s.simulated && <p role="status"><b>Scenario mode.</b> Nothing here changes a workspace.</p>}
    <div><button type="button" className="b-main" disabled={asked} onClick={() => s.move("people")}>Get started</button><button type="button" className="b-quiet" disabled={asked} onClick={open}>{asked && <i className="f-busy" aria-hidden="true" />}{asked ? "Opening Overview" : "Go to Overview"}</button></div>
  </>;
}

/** Where it ends: what is still missing, said by the workspace and not by us. */
export function Ready({ s, open, asked }: { s: DeskSetup; open: () => void; asked: boolean }) {
  const { gaps } = s, known = typeof gaps === "object", left = known && gaps.lines.length + gaps.more > 0;
  return <>
    <h1 data-step-heading tabIndex={-1}>Your desk <em>is ready.</em></h1>
    <div className="wd-gaps" role="status">
      {gaps === "checking" ? <p>Checking what’s left.</p> : gaps === "unknown" ? <p>What’s left couldn’t be checked. Overview checks again when it opens.</p>
        : left ? <><p>Still to do, whenever you’re ready:</p><ul>{gaps.lines.map((line) => <li key={line}>{line}</li>)}{gaps.more > 0 && <li>{gaps.lines.length ? `${gaps.more} more` : `${gaps.more} ${gaps.more === 1 ? "thing" : "things"} to set up`}</li>}</ul><p>Overview keeps the full list under Sources and setup.</p></>
        : <p>Nothing is missing. Everyone can sign in, and every check passed.</p>}
    </div>
    <div><button type="button" className="b-main" disabled={asked} onClick={open}>{asked && <i className="f-busy" aria-hidden="true" />}{asked ? "Opening Overview" : "Open Overview"}</button><button type="button" className="b-quiet" disabled={asked} onClick={() => s.move("people")}>Go back over it</button></div>
  </>;
}

/** One page. Each change is sent as it is made, so moving on never waits for one. */
export function DeskSheet({ s, at }: { s: DeskSetup; at: DeskPage }) {
  const Body = { people: People, teams: Teams, records: Records }[at], page = NAME[at], last = at === DESK_PAGES[DESK_PAGES.length - 1];
  return <main className="a2-page wd-sheet" data-part={at}>
    <nav aria-label="Pages"><ol>{DESK_PAGES.map((each) => { const now = each === at, done = s.done.includes(each); return <li key={each}><button type="button" aria-current={now ? "step" : undefined} data-state={now ? "now" : done ? "done" : "next"} onClick={() => s.move(each)}><i aria-hidden="true" data-part="week">{done && <Check size={12} strokeWidth={4.5} />}</i>{NAME[each].short}<span className="sr-only">{done ? ", looked at" : now ? ", open" : ""}</span></button></li>; })}</ol></nav>
    <div className="wd-form">
      <div className="a2-body">
        {s.simulated && <p className="a2-resumed" role="status"><b>Scenario mode.</b> Nothing here changes a workspace.</p>}
        <h1 data-step-heading tabIndex={-1}>{page.title}</h1>
        <p className="a2-says">{page.says(nameOf(s))}</p>
        {s.workspace && s.failed && !s.problem && <div className="wd-note" role="alert"><span>This page couldn’t be refreshed, so it may not show your last change.</span><button type="button" className="b-text" onClick={s.reload}>Refresh</button></div>}
        {s.workspace ? <Body s={s} workspace={s.workspace} />
          : s.failed ? <div className="wd-none" role="alert"><p>Your workspace didn’t load. You can try again, or go on and do this later in Settings.</p><button type="button" className="b-quiet" onClick={s.reload}>Try again</button></div>
          : <div className="wd-wait" role="status"><span className="sr-only">Loading your workspace</span>{[0, 1, 2, 3].map((row) => <i key={row} aria-hidden="true" />)}</div>}
      </div>
      <p className="sr-only" role="status">{s.said}</p>
      <footer><SaveNote j={{ save: s.save }} /><button type="button" className="b-main" disabled={s.busy !== null} onClick={s.next}>{last ? "Finish" : "Next"}</button></footer>
    </div>
  </main>;
}

const roleName = (role: string) => ROLES.find((each) => each.value === role)?.label ?? "Employee";
const submit = (go: () => void) => (event: FormEvent) => { event.preventDefault(); go(); };

function People({ s, workspace }: { s: DeskSetup; workspace: Workspace }) {
  const members = membersOf(workspace), waiting = members.filter((member) => member.waiting), id = useId();
  return <>
    <form className="wd-add" onSubmit={submit(s.addMember)} noValidate>
      <label htmlFor={`${id}-email`}>Add someone</label>
      <div><input id={`${id}-email`} data-field="email" type="email" autoComplete="off" spellCheck={false} maxLength={320} placeholder="name@company.com" value={s.draft.email} {...invalid(s, "email")} onChange={(event) => s.write({ email: event.target.value })} />
        <select aria-label="What they can do" value={s.draft.role} onChange={(event) => s.write({ role: event.target.value as DeskSetup["draft"]["role"] })}>{ROLES.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}</select>
        <button type="submit" disabled={s.busy !== null}>{s.busy === "member" ? <i className="f-busy" aria-hidden="true" /> : <Plus size={16} strokeWidth={2.6} aria-hidden="true" />}Add</button></div>
      <Problem j={s} field="email" />
      {s.problem?.field !== "email" && <p className="a2-fine">They need a Wrazy HQ account with this email first.</p>}
    </form>
    <section><h2>{members.length === 1 ? "Just you so far" : `${members.length} people`}</h2>
      <ul className="wd-people">{members.map((member) => <li key={member.key} data-waiting={member.waiting || undefined}>
        <Face member={member} /><span><b>{member.name}</b><small>{member.email ?? "No email"}</small></span>
        {member.waiting ? member.email ? <button type="button" className="b-text" disabled={s.busy !== null} onClick={() => s.write({ email: member.email!, role: "employee" })}>Can’t sign in yet<span className="sr-only">. Put {member.name}’s email above</span></button> : <em>Can’t sign in yet</em> : <em>{roleName(member.role)}</em>}
      </li>)}</ul>
      {waiting.length > 0 && <p className="a2-fine">{waiting.length === 1 ? `${waiting[0]!.name} is` : `${waiting.length} people are`} on the list but {waiting.length === 1 ? "isn’t a member" : "aren’t members"} yet. Add them by email once they have an account.</p>}
    </section>
  </>;
}

function Teams({ s, workspace }: { s: DeskSetup; workspace: Workspace }) {
  const teams = teamsOf(workspace), loose = teamless(workspace), everyone = workspace.people.people, id = useId();
  return <>
    {teams.length > 0 && <section><h2 className="sr-only">Teams</h2><ul className="wd-teams">{teams.map((team) => { const key = `lead:${team.id}`, lead = team.leads[0]; return <li key={team.id}>
      <div><h3>{team.name}</h3><p>{[...team.leads.slice(1).map((each) => each.name), ...team.members].join(", ") || "Nobody else is in it yet"}</p></div>
      <label data-field={key}><span>Manager</span><select value={lead?.id ?? ""} disabled={s.busy !== null || !everyone.length} {...invalid(s, key)} onChange={(event) => { const { value } = event.target; if (value) s.lead(team.id, value, String(everyone.find((each) => String(each.id) === value)?.display_name ?? "They")); }}>{!lead && <option value="">Nobody yet</option>}{everyone.map((person) => <option key={String(person.id)} value={String(person.id)}>{String(person.display_name)}</option>)}</select></label>
      <Problem j={s} field={key} />
      {team.blind.map((one) => <p className="wd-note" key={one.name}><span>{one.membership ? `${one.name}’s role is Employee, so they can’t see this team yet.` : `${one.name} can’t sign in yet.`}</span>{one.membership && <button type="button" className="b-text" disabled={s.busy !== null} onClick={() => s.promote(one.membership!, team.id, one.name)}>Make them a Manager</button>}</p>)}
    </li>; })}</ul></section>}
    <form className="wd-add" onSubmit={submit(s.addTeam)} noValidate>
      <label htmlFor={`${id}-team`}>{teams.length ? "New team" : "Name your first team"}</label>
      <div><input id={`${id}-team`} data-field="team" autoComplete="off" maxLength={80} placeholder="Support" value={s.draft.team} {...invalid(s, "team")} onChange={(event) => s.write({ team: event.target.value })} />
        <button type="submit" disabled={s.busy !== null}>{s.busy === "team" ? <i className="f-busy" aria-hidden="true" /> : <Plus size={16} strokeWidth={2.6} aria-hidden="true" />}Create</button></div>
      <Problem j={s} field="team" />
    </form>
    <section><h2>Not in a team</h2>
      {!loose.length ? <p className="a2-fine">{everyone.length > 1 ? "Everyone who needs a team has one." : "People show up here once you’ve added them."}</p>
        : <ul className="wd-people">{loose.map((member) => { const key = `join:${member.personId}`; return <li key={member.key}>
          <Face member={member} /><span><b>{member.name}</b><small>{member.email ?? "No email"}</small></span>
          <select data-field={key} aria-label={`Team for ${member.name}`} value="" disabled={s.busy !== null || !teams.length} {...invalid(s, key)} onChange={(event) => { if (event.target.value) s.join(member.personId!, event.target.value, member.name); }}><option value="">{teams.length ? "Choose a team" : "Create a team first"}</option>{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select>
          <Problem j={s} field={key} />
        </li>; })}</ul>}
    </section>
  </>;
}

function Records({ s, workspace }: { s: DeskSetup; workspace: Workspace }) {
  return <section className="wd-records">{RECORDS.map((record) => { const key = `turn:${record.key}`; return <div key={record.key} data-field={key} inert={s.busy !== null}>
    <Switch checked={isOn(workspace, record.key)} onChange={(on) => s.turn(record.key, on, record.label)} detail={record.detail}>{record.label}</Switch>
    <Problem j={s} field={key} />
  </div>; })}
    <p className="a2-fine">Everyone reads what’s collected and agrees to it in their own setup. GitHub, GoHighLevel and Worktivity also have to be connected; that’s in Settings.</p>
  </section>;
}

const Face = ({ member }: { member: Member }) => <i className="wd-face-of" aria-hidden="true"><PersonPrint personId={member.personId ?? member.key} name={member.name} photo={null} /></i>;
