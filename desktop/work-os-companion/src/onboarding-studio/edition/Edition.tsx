import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, LogOut, Plus } from "lucide-react";
import type { ProfileItemKind, WorkProfileItem } from "@wrazy/work-os-shared/onboarding";
import "./edition.css";
import { fitText } from "../art";
import { AdvancedConnection, ConnectActions, Problem, SaveNote, SignInSteps, Slip, SomethingWrong, Switch, TimezonePicker, invalid, useSize, useStepFocus } from "../fields";
import { ARCHETYPES, COLLECTED, DAY_NAMES, FAILURE_COPY, KIND_LABEL, POLICY, SETUP_STEPS, firstName, hoursText, minutes, shiftLength, type Journey, type SetupStep, type StepId } from "../journey";
import { Otto } from "../otto";
import { Cover, standingPoint, type Ink } from "./Cover";

/**
 * First Edition. Work OS has printed a proof of what it already knows, and the
 * employee is the editor: write the name, cross out what is wrong, approve each
 * page. Every page owns one ink. Approving it brings that plate into register.
 */
const INKS: Record<SetupStep, { ink: Ink; label: string }> = {
  you: { ink: "ink", label: "You" },
  work: { ink: "lime", label: "Your work" },
  week: { ink: "orange", label: "Your week" },
  privacy: { ink: "cobalt", label: "What’s recorded" },
};

export default function Edition({ j }: { j: Journey }) {
  const root = useRef<HTMLDivElement>(null);
  useStepFocus(j, root);
  const page = j.step === "myday" ? "ready" : j.step;
  const node = page === "connect" ? <FrontCover j={j} /> : page === "you" ? <You j={j} /> : page === "work" ? <Work j={j} /> : page === "week" ? <Week j={j} /> : page === "privacy" ? <Privacy j={j} /> : <Printed j={j} />;
  const leaf = useLeaf(page, node, j.direction);
  const setup = SETUP_STEPS.includes(page as SetupStep);
  return <div className="ed" ref={root} data-page={page} data-open={j.step === "myday" || undefined}>
    <div className="ed-leaves" data-turn={leaf ? j.direction : undefined}>
      {leaf && <div key={leaf.step} className="ed-leaf is-old" aria-hidden="true" inert>{leaf.node}</div>}
      <div key={page} className={`ed-leaf${leaf ? " is-new" : ""}`}>{node}</div>
    </div>
    {setup && <ControlStrip j={j} />}
  </div>;
}

/** Keeps the page being turned on screen, with its own state, until it lands. */
function useLeaf(step: StepId, node: ReactNode, direction: string) {
  const last = useRef({ step, node });
  const [leaf, setLeaf] = useState<{ step: StepId; node: ReactNode } | null>(null);
  useLayoutEffect(() => {
    if (last.current.step !== step) setLeaf(last.current);
    last.current = { step, node };
  });
  useEffect(() => {
    if (!leaf) return;
    const id = setTimeout(() => setLeaf(null), document.documentElement.dataset.motion === "reduced" ? 0 : 720);
    return () => clearTimeout(id);
  }, [leaf, direction]);
  return leaf && leaf.step !== step ? leaf : null;
}

function FrontCover({ j }: { j: Journey }) {
  const [box, { width, height }] = useSize<HTMLElement>();
  const { phase, failure } = j.auth;
  const waiting = phase === "waiting" || phase === "finishing";
  const stand = standingPoint(width, height);
  const ottoHeight = Math.min(height * 0.3, width * 0.34, 290);
  const copy = phase === "failed" ? FAILURE_COPY[failure!]
    : phase === "connected" ? { title: `There you are${firstName(j.form.name) ? `, ${firstName(j.form.name)}` : ""}.`, body: "This computer is connected. Setting your first page." }
    : waiting ? { title: "Over to your browser.", body: "Sign in there and approve this computer." }
    : j.notice ? { title: "Let’s get you back in.", body: j.notice }
    : { title: "Welcome to Work OS.", body: "Your tasks, your hours and your end-of-day report, in one place. Connect your workspace and we’ll set the rest around you." };
  return <main className="ed-front" ref={box} data-phase={phase}>
    <Cover w={width} h={height} title="Day one" set={phase === "connected" ? ["ink", "lime", "orange", "cobalt"] : []} wide />
    <Otto className="ed-front-otto" pose={phase === "failed" ? "recover" : phase === "connected" ? "celebrate" : phase === "finishing" ? "think" : "idle"} prop={phase === "idle" || phase === "opening" || phase === "waiting" ? "loupe" : undefined}
      style={{ height: ottoHeight, left: stand.x, top: stand.y - ottoHeight * 0.955 }} />
    <section className="ed-front-copy">
      <h1 data-step-heading tabIndex={-1}>{copy.title}</h1>
      <p role={phase === "idle" ? undefined : "status"}>{copy.body}</p>
      {waiting && <SignInSteps j={j} />}
      <ConnectActions j={j} />
      {(phase === "idle" || phase === "failed") && <AdvancedConnection />}
    </section>
  </main>;
}

/** The printer's color bar at the foot of a proof doubles as progress. */
function ControlStrip({ j }: { j: Journey }) {
  const at = SETUP_STEPS.indexOf(j.step as SetupStep);
  const last = j.step === "privacy";
  return <footer className="ed-strip">
    <nav aria-label="Setup pages"><ol>{SETUP_STEPS.map((step, index) => {
      const done = j.done.includes(step), now = index === at;
      return <li key={step}><button type="button" disabled={!done && !now} aria-current={now ? "step" : undefined} onClick={() => j.move(step)} data-ink={INKS[step].ink} data-state={now ? "now" : done ? "done" : "next"}>
        <i aria-hidden="true">{done && !now && <Check size={16} strokeWidth={3} />}</i><span>{INKS[step].label}</span><span className="sr-only">{done ? ", approved" : now ? ", this page" : ", not reached yet"}</span></button></li>;
    })}</ol></nav>
    <SaveNote j={j} />
    <div className="ed-strip-actions">
      {at > 0 && <button type="button" className="b-quiet" disabled={j.submitting} onClick={j.back}>Back</button>}
      <button type="button" className="b-main" disabled={j.submitting || j.save === "conflict"} onClick={() => j.confirm()}>{j.submitting && <i className="f-busy" aria-hidden="true" />}{j.submitting ? "Saving your setup" : last ? "Agree and finish" : "Looks right"}</button>
    </div>
  </footer>;
}

function Page({ j, children, note, className = "", pose }: { j: Journey; children: ReactNode; note: ReactNode; className?: string; pose?: "loupe" }) {
  return <main className={`ed-page ${className}`}>
    <header className="ed-head"><b>Work OS</b><span>{j.workspace.name}</span><button type="button" className="b-text" onClick={() => j.restart()}><LogOut size={14} aria-hidden="true" /> Sign out</button></header>
    <form className="ed-body" onSubmit={(event) => { event.preventDefault(); j.confirm(); }}>
      {j.resumed && <p className="ed-resumed" role="status"><b>Welcome back.</b> Your earlier pages are saved. This is where you stopped.</p>}
      {children}<button type="submit" hidden />
    </form>
    <aside className="ed-margin"><p>{note}</p><Otto prop={pose} pose="idle" /></aside>
  </main>;
}

function You({ j }: { j: Journey }) {
  const [box, { width }] = useSize<HTMLDivElement>();
  const [editing, setEditing] = useState(false);
  const { form, workspace } = j;
  const size = fitText(form.name || "Your name", width - 14, 148, 20, 780, -0.058);
  const pending = "Not set yet";
  return <Page j={j} pose="loupe" note={<>Your workspace sent me these. Your name is the only one that’s yours to change.</>}>
    <h1 className="ed-lead" data-step-heading tabIndex={-1}>First, who is this edition for?</h1>
    <div className="ed-name" ref={box} data-editing={editing || undefined} style={{ "--size": `${size}px` } as CSSProperties}>
      <label htmlFor="ed-name">The name you like to be called</label>
      <div><span aria-hidden="true" className="ed-ghost is-orange">{form.name}</span><span aria-hidden="true" className="ed-ghost is-cobalt">{form.name}</span>
        <input id="ed-name" data-field="name" autoComplete="off" spellCheck={false} maxLength={80} value={form.name} placeholder="Your name" {...invalid(j, "name")} onFocus={() => setEditing(true)} onBlur={() => setEditing(false)} onChange={(event) => j.patch({ name: event.target.value })} /></div>
      <Problem j={j} field="name" />
    </div>
    <section className="ed-imprint" aria-labelledby="ed-imprint">
      <h2 id="ed-imprint">Set by {workspace.name}</h2>
      <dl>
        <div><dt>Work email</dt><dd>{form.email}</dd></div>
        <div><dt>Official role</dt><dd data-empty={!workspace.role || undefined}>{workspace.role ?? pending}</dd></div>
        <div><dt>{workspace.teams.length > 1 ? "Teams" : "Team"}</dt><dd data-empty={!workspace.teams.length || undefined}>{workspace.teams.join(", ") || pending}</dd></div>
        <div><dt>{workspace.managers.length > 1 ? "Managers" : "Manager"}</dt><dd data-empty={!workspace.managers.length || undefined}>{workspace.managers.join(", ") || pending}</dd></div>
        <div><dt>Worktivity</dt><dd data-empty={!workspace.worktivity || undefined}>{workspace.worktivity ? "Connected" : "Not connected to you yet"}</dd></div>
      </dl>
      {(!workspace.role || !workspace.teams.length || !workspace.managers.length || !workspace.worktivity) && <p className="ed-aside">You can finish without these. An administrator adds them.</p>}
      <SomethingWrong j={j} />
    </section>
  </Page>;
}

function Work({ j }: { j: Journey }) {
  const { form, archetype, workspace } = j;
  const guessed = workspace.suggestedArchetype && workspace.suggestedArchetype === form.archetypeId;
  const picked = archetype?.specialties.filter((entry) => form.specialtyIds.includes(entry.id)) ?? [];
  const choices = <Slip label={archetype ? `Kind of work: ${archetype.name}. Change` : "Choose your kind of work"} wide trigger={archetype?.id === "custom" ? "something else" : archetype?.name ?? "choose the closest"} className={archetype ? "" : "is-blank"} data-field="archetype" {...invalid(j, "archetype")}>
    {(close) => <div className="ed-choices" role="radiogroup" aria-label="Kind of work" onKeyDown={rove}>{ARCHETYPES.map((entry, index) => <button key={entry.id} type="button" role="radio" aria-checked={entry.id === form.archetypeId} tabIndex={entry.id === form.archetypeId || (!archetype && index === 0) ? 0 : -1} onClick={() => { j.chooseArchetype(entry.id); close(); }}><b>{entry.name}</b><small>{entry.description}</small></button>)}</div>}
  </Slip>;
  return <Page j={j} note={guessed ? <>I guessed from your role. Pick another if I’m off. Your official role stays {workspace.role}.</> : <>Whichever is closest. It shapes how I word things. Your official role doesn’t change.</>}>
    <h1 className="ed-lead" data-step-heading tabIndex={-1}>Then, your line of work.</h1>
    <div className="ed-sentence" data-long={(archetype?.name.length ?? 0) + picked.reduce((sum, entry) => sum + entry.name.length, 0) > 38 || undefined}>
      I work in {choices}
      {archetype?.id === "custom" ? <>: <input className="ed-inline" data-field="customRole" aria-label="Describe your work" placeholder="describe it here" size={Math.max(14, form.customRole.length)} value={form.customRole} {...invalid(j, "customRole")} onChange={(event) => j.patch({ customRole: event.target.value })} /></> : archetype ? <>, mostly <Slip label={picked.length ? `Specialties: ${picked.map((entry) => entry.name).join(", ")}. Change` : "Choose your specialties"} trigger={picked.length ? join(picked.map((entry) => entry.name)) : "choose at least one"} className={picked.length ? "" : "is-blank"} data-field="specialty" {...invalid(j, "specialty")}>
        {(close) => <div className="ed-specialties"><div role="group" aria-label="Specialties">{archetype.specialties.map((entry) => { const on = form.specialtyIds.includes(entry.id); return <button key={entry.id} type="button" aria-pressed={on} onClick={() => j.toggle("specialtyIds", entry.id)}>{on ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}{entry.name}</button>; })}</div><button type="button" className="b-main" onClick={close}>Done</button></div>}
      </Slip></> : null}.
    </div>
    <Problem j={j} field="archetype" /><Problem j={j} field="specialty" /><Problem j={j} field="customRole" />
    {!archetype && <div className="ed-catalog" role="radiogroup" aria-label="Kind of work" onKeyDown={rove}>{ARCHETYPES.map((entry, index) => <button key={entry.id} type="button" role="radio" aria-checked={false} tabIndex={index ? -1 : 0} onClick={() => j.chooseArchetype(entry.id)}><b>{entry.name}</b><small>{entry.description}</small></button>)}</div>}
    {archetype && <section className="ed-proof" aria-labelledby="ed-proof">
      <h2 id="ed-proof">Otto listens for these in your updates. Cross out what isn’t yours.</h2>
      <Problem j={j} field="items" />
      <div data-field="items" tabIndex={-1}>{(["responsibility", "deliverable", "evidence"] as const).map((kind) => <ProofColumn key={kind} j={j} kind={kind} />)}</div>
      <p className="ed-aside">Optional. None of this becomes a task.</p>
    </section>}
  </Page>;
}

function ProofColumn({ j, kind }: { j: Journey; kind: ProfileItemKind }) {
  const [text, setText] = useState("");
  const order = j.archetype?.items.map((item) => item.id) ?? [];
  const place = (item: WorkProfileItem) => (order.includes(item.id) ? order.indexOf(item.id) : 99);
  const all = [...j.form.items, ...j.form.removed].filter((item) => item.kind === kind).sort((a, b) => place(a) - place(b));
  const add = () => { j.addItem(kind, text); setText(""); };
  return <div className="ed-column">
    <h3>{KIND_LABEL[kind]}</h3>
    <ul>{all.map((item) => { const cut = j.form.removed.some((entry) => entry.id === item.id); return <li key={item.id}><button type="button" data-cut={cut || undefined} aria-label={`${cut ? "Keep" : "Cross out"} ${item.label}`} onClick={() => (cut ? j.keepItem(item) : j.dropItem(item))}>
      <span>{item.label}</span><em aria-hidden="true">{cut ? "Keep" : "Cross out"}</em></button></li>; })}</ul>
    <div className="ed-insert"><input aria-label={`Add to ${KIND_LABEL[kind]}`} placeholder="Add your own" value={text} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} />{text.trim() && <button type="button" onClick={add}>Add</button>}</div>
  </div>;
}

function Week({ j }: { j: Journey }) {
  const { form } = j;
  const flexible = form.arrangement === "flexible";
  const length = shiftLength(form), start = minutes(form.start), end = minutes(form.end);
  const spans = start === null || end === null ? [] : end > start ? [[start, end]] : [[start, 1440], [0, end]];
  return <Page j={j} note={flexible ? <>No start, end or target. On those days, you decide when.</> : <>This is a proposal. An administrator reviews it, and any official schedule stays until they approve a change.</>}>
    <h1 className="ed-lead" data-step-heading tabIndex={-1}>When does your week run?</h1>
    <div className="ed-days" role="group" aria-label="Working days" data-field="days">{[1, 2, 3, 4, 5, 6, 0].map((day) => { const on = form.days.includes(day); return <button key={day} type="button" aria-pressed={on} aria-label={DAY_NAMES[day]} onClick={() => j.toggle("days", day)}><b aria-hidden="true">{DAY_NAMES[day]![0]}</b><small aria-hidden="true">{on ? DAY_NAMES[day]!.slice(0, 3) : "Off"}</small></button>; })}</div>
    <Problem j={j} field="days" />
    <div className="ed-hours">
      <fieldset className="ed-kind"><legend className="sr-only">Work arrangement</legend>{(["scheduled", "flexible"] as const).map((kind) => <label key={kind}><input type="radio" name="ed-kind" checked={form.arrangement === kind} onChange={() => j.patch(kind === "flexible" ? { arrangement: kind } : { arrangement: kind, start: form.start || "09:00", end: form.end || "17:00" })} /><span>{kind === "scheduled" ? "Set hours" : "Flexible hours"}</span></label>)}</fieldset>
      {!flexible && <><div className="ed-times" data-field="hours"><label><span>Start</span><input type="time" value={form.start} {...invalid(j, "hours")} onChange={(event) => j.patch({ start: event.target.value })} /></label><i aria-hidden="true">to</i><label><span>Finish</span><input type="time" value={form.end} onChange={(event) => j.patch({ end: event.target.value })} /></label></div>
        <Problem j={j} field="hours" />
        <div className="ed-ruler" role="img" aria-label={length ? `${hoursText(length)} in a day` : "No hours set"}>{spans.map(([from, to]) => <i key={from} style={{ left: `${from! / 14.4}%`, width: `${(to! - from!) / 14.4}%` }} />)}{length ? <b style={{ left: `${(spans[0]![0]! + spans[0]![1]!) / 28.8}%` }}>{hoursText(length)}</b> : null}<div aria-hidden="true">{["00", "06", "12", "18", "24"].map((hour) => <span key={hour}>{hour}</span>)}</div></div>
        <p className="ed-aside">Breaks come from Worktivity, so there’s nothing to enter.</p></>}
    </div>
    <div className="ed-rest"><TimezonePicker j={j} value={form.timezone} onChange={(timezone) => j.patch({ timezone })} />
      <div><Switch checked={form.notifications} onChange={(notifications) => j.patch({ notifications })} detail="Work prompts, check-ins and end-of-day review">Desktop notifications</Switch><Switch checked={form.voice} onChange={(voice) => j.patch({ voice })} detail="Talk to Otto instead of typing">Voice updates</Switch></div></div>
  </Page>;
}

function Privacy({ j }: { j: Journey }) {
  const { form } = j;
  return <Page j={j} className="is-privacy" note={<>Take your time here. Setup can’t finish without your agreement, so ask {firstName(j.workspace.managers[0] ?? "") || "an administrator"} anything first.</>}>
    <h1 className="ed-lead ed-loud" data-step-heading tabIndex={-1}>The small print, in large print.</h1>
    <div className="ed-print">
      <section><h2>What Work OS keeps</h2><ul className="ed-kept">{COLLECTED.map((entry) => <li key={entry}>{entry}</li>)}</ul></section>
      <section><h2>What it’s for</h2><p>{POLICY.purpose}</p><p>{POLICY.assurance}</p></section>
      <section><h2>Screenshots</h2><p>Sampled Worktivity screenshots are analysed as neutral activity context.</p><p>{POLICY.payroll}</p><p>{POLICY.retention}</p><p>{POLICY.sensitive}</p><p>{POLICY.limitation}</p></section>
    </div>
    <label className="ed-exclude"><span>Apps or sites to leave out <small>Optional</small></span><input value={form.exclusions} placeholder="Banking, personal email, health portals" onChange={(event) => j.patch({ exclusions: event.target.value })} /></label>
    <div className="ed-consent" data-field="consent"><label><input type="checkbox" checked={form.consent} {...invalid(j, "consent")} onChange={(event) => j.patch({ consent: event.target.checked })} /><i aria-hidden="true"><Check size={24} strokeWidth={3.5} /></i><span>{POLICY.consent}</span></label><small>Policy {POLICY.version}</small><Problem j={j} field="consent" /></div>
    {j.submitError && <p className="f-problem" role="alert">{j.submitError}</p>}
  </Page>;
}

function Printed({ j }: { j: Journey }) {
  const { form } = j;
  const flexible = form.arrangement === "flexible";
  return <main className="ed-printed" data-entering={j.entering || undefined}>
    <div className="ed-sheet"><Cover w={600} h={780} title={form.name || "You"} form={form} set={["ink", "lime", "orange", "cobalt"]} footer={`Day one at ${j.workspace.name.length > 28 ? "Work OS" : j.workspace.name}`} /></div>
    <section>
      <h1 data-step-heading tabIndex={-1}>One copy, and it’s yours.</h1>
      <p className="ed-key">We drew it from your answers. {form.days.length} filled {form.days.length === 1 ? "ray" : "rays"} for your working days, {flexible ? "a full sun for hours you set yourself" : `a sun sized to ${hoursText(shiftLength(form) ?? 480)} a day`}, and a pattern for {j.archetype?.id === "custom" ? "work of your own kind" : j.archetype?.name}.</p>
      <div className="ed-status" role="status"><b>{j.attendance.title}</b><span>{j.attendance.body}</span></div>
      <button type="button" className="b-main" disabled={j.entering} onClick={j.enter}>{j.entering && <i className="f-busy" aria-hidden="true" />}{j.entering ? "Opening your workspace" : "Open My Day"}</button>
    </section>
    <Otto className="ed-printed-otto" pose={j.entering ? "think" : "celebrate"} />
  </main>;
}

const join = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** Arrow keys move and focus inside a radio group of buttons. */
export function rove(event: React.KeyboardEvent<HTMLElement>) {
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
  if (!step) return;
  const options = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
  const next = options[(options.indexOf(document.activeElement as HTMLElement) + step + options.length) % options.length];
  if (next) { event.preventDefault(); next.focus(); }
}
