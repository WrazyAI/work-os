import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Check, LogOut, Plus, Sunrise, Sunset, X } from "lucide-react";
import "./arrival.css";
import { AdvancedConnection, ConnectActions, Problem, SaveNote, SignInSteps, SomethingWrong, Switch, TimezonePicker, invalid, rove, useDeparting, useSize, useStepFocus } from "../../welcome/fields";
import { ARCHETYPES, COLLECTED, DAY_NAMES, FAILURE_COPY, KIND_LABEL, POLICY, SETUP_STEPS, clock, clockText, firstName, hoursText, minutes, shiftLength, type Journey, type SetupStep, type StepId } from "../journey";
import { Otto } from "../../welcome/otto";
import { range } from "../../welcome/art";
import { Boat, Front, Lighthouse, Skyline, Stars, Water } from "./scenery";

/**
 * Arrival. The employee comes in by boat before dawn and the harbour is the
 * form: their name is lettered on the hull, their work is a door on the street,
 * their hours are the path of the sun, the terms are what the lighthouse shows.
 * One continuous place; the camera moves, the screens do not swap.
 */
const PLACE: Record<Exclude<StepId, "myday">, number> = { connect: 0, you: 1, work: 2, week: 2, privacy: 3, ready: 4 };
const LABEL: Record<SetupStep, string> = { you: "You", work: "Work", week: "Week", privacy: "Privacy" };

export default function Arrival({ j }: { j: Journey }) {
  const [root, { width: w, height: h }] = useSize<HTMLDivElement>();
  useStepFocus(j, root);
  // The first frame is placed, not animated from a default size.
  const [settled, setSettled] = useState(false);
  useEffect(() => { const id = setTimeout(() => setSettled(true), 90); return () => clearTimeout(id); }, []);
  const scene = j.step === "myday" ? "ready" : j.step;
  const narrow = w < 760;
  const u = Math.min(h / 1000, w / (narrow ? 560 : 1000));
  const { phase, failure } = j.auth;

  // Where the horizon, the sun and the boat sit in each scene, in stage pixels.
  const tall = { connect: 0.63, you: 0.62, work: h < 780 ? 0.53 : h < 900 ? 0.555 : 0.6, week: h < 900 ? 1.09 : 0.99, privacy: 0.8, ready: 0.6 }[scene];
  const small = { connect: 0.7, you: 214 / h, work: 0.2, week: 1.05, privacy: 0.24, ready: 0.62 }[scene];
  const horizon = Math.round(h * (narrow ? small : tall));
  const arc = { x: w / 2, y: narrow ? 330 : h * 0.515 };
  const sun = {
    connect: { x: w * 0.8, y: horizon + 260 * u, r: 0.86 }, you: narrow ? { x: w * 0.76, y: horizon + 8, r: 0.27 } : { x: w * 0.2, y: horizon + 70 * u, r: 0.82 }, work: narrow ? { x: w * 0.86, y: horizon, r: 0.17 } : { x: w * 0.64, y: horizon + 10 * u, r: 0.74 },
    week: { x: arc.x, y: arc.y, r: 1.12 }, privacy: { x: w * (narrow ? 0.4 : 0.8), y: horizon - 330 * u * (narrow ? 0.4 : 1), r: 0.9 }, ready: { x: w * (narrow ? 0.5 : 0.69), y: horizon - 20 * u, r: narrow ? 1.05 : 1.62 },
  }[scene];
  const boatWidth = narrow ? Math.min(w * (scene === "you" ? 0.47 : 0.6), 300) : Math.min(440 * u, w * 0.4) * (scene === "ready" ? 1.12 : 1);
  const boat = {
    connect: { x: narrow ? w * 0.07 : w * 0.27, y: horizon + (narrow ? 60 : 118) * u }, you: { x: narrow ? w - boatWidth - 14 : w * 0.03, y: horizon + (narrow ? 20 : 150 * u) }, work: { x: -boatWidth - 80, y: horizon + 200 * u }, week: { x: -boatWidth - 80, y: horizon + 200 * u },
    privacy: { x: -boatWidth - 80, y: horizon + 60 * u }, ready: { x: sun.x - boatWidth / 2, y: horizon + (narrow ? 40 : 84) * u },
  }[scene];
  const spacing = w * 1.25;
  const vars = {
    "--u": `${u}px`, "--w": `${w}px`, "--h": `${h}px`, "--horizon": `${horizon}px`, "--cam": `${-PLACE[scene] * spacing}px`, "--far": `${-PLACE[scene] * spacing * 0.28}px`,
    "--sx": `${sun.x}px`, "--sy": `${sun.y}px`, "--sr": sun.r, "--bx": `${boat.x}px`, "--by": `${boat.y}px`, "--bw": `${boatWidth}px`,
  } as CSSProperties;
  const plot = Math.min((w - 40) / 9, 128); // a building may be shorter than its plot, its label may not
  const doorWidth = Math.min((w - 40) / 9, (h * tall - 150) / 3.72, 128);

  const ui = scene === "connect" ? <AtSea j={j} /> : scene === "you" ? <Quay j={j} /> : scene === "work" ? <Street j={j} narrow={narrow} /> : scene === "week" ? <Sky j={j} narrow={narrow} /> : scene === "privacy" ? <Light j={j} /> : <Ashore j={j} />;
  const leaving = useDeparting(scene, ui, 420);
  const pose = scene === "connect" ? (phase === "failed" ? "recover" : phase === "connected" ? "celebrate" : phase === "finishing" ? "think" : "idle") : scene === "ready" ? (j.entering ? "think" : "celebrate") : "idle";

  return <div className="ar" ref={root} data-scene={scene} data-phase={phase} data-failure={failure ?? undefined} data-narrow={narrow || undefined} data-entering={j.entering || undefined} data-settled={settled || undefined} data-open={j.step === "myday" || undefined} style={vars}>
    <div className="ar-world" aria-hidden={scene !== "work" || undefined}>
      <Stars width={Math.max(w, 1100)} height={Math.round(h * 0.6)} />
      <div className="ar-sun" aria-hidden="true">{range(6).map((i) => <i key={i} data-ring={5 - i} />)}</div>
      <div className="ar-track is-far" aria-hidden="true">
        <svg className="ar-beacon" viewBox="0 0 60 150"><path d="M20 150 25 52h10l5 98Z" /><path className="ar-beacon-lamp" d="M24 36h12v14H24Z" /><path d="M21 34q9-18 18 0ZM17 50h26v5H17Z" /></svg>
        <i className="ar-beam" /><i className="ar-beam is-second" />
        <svg className="ar-isle" viewBox="0 0 420 70" preserveAspectRatio="none"><path d="M0 70C60 60 80 20 150 26s60 22 110 12 90 14 160 32Z" /></svg>
        <Skyline className="ar-town" width={Math.round(w * 1.1)} height={Math.round(170 * u)} />
      </div>
      <div className="ar-sea" aria-hidden="true"><Water width={Math.round(w * 1.3)} height={Math.max(200, Math.round(h * 0.42))} /><i className="ar-glint">{range(9).map((i) => <b key={i} />)}</i></div>
      <div className="ar-track is-near">
        <div className="ar-place is-street" style={{ left: spacing * 2, "--door": `${doorWidth}px`, "--plot": `${plot}px` } as CSSProperties}>
          <Skyline className="ar-street-back" width={Math.round(w * 1.2)} height={Math.round(300 * u)} seed={23} />
          <i className="ar-ground" />
          {!narrow && <Doors j={j} active={scene === "work"} />}
          {!narrow && <Otto className="ar-street-otto" watch={scene === "work"} pose="idle" gesture={j.archetype ? "nod" : "still"} key={j.form.archetypeId} style={{ left: `calc(50% + ${((j.archetype ? ARCHETYPES.indexOf(j.archetype) : 9) - 4) * plot + doorWidth * 0.24}px)` }} />}
        </div>
        <div className="ar-place is-light" style={{ left: spacing * 3 }} aria-hidden="true"><i className="ar-lightbeam" /><Lighthouse><Otto className="ar-light-otto" prop="lantern" /></Lighthouse></div>
      </div>
      <Boat name={scene === "connect" && phase !== "connected" ? "" : j.form.name} style={{}}><Otto prop={scene === "ready" ? undefined : "lantern"} gesture={scene === "ready" && !j.entering ? "wave" : "still"} pose={pose} /></Boat>
      <div className="ar-swell" aria-hidden="true"><Water width={Math.round(w * 1.3)} height={90} rows={4} seed={31} /></div>
    </div>
    {scene !== "connect" && <Bar j={j} />}
    {leaving && <div key={leaving.step} className="ar-ui is-leaving" data-ui={leaving.step} aria-hidden="true" inert>{leaving.node}</div>}
    <div key={scene} className="ar-ui" data-ui={scene}>{ui}</div>
  </div>;
}

/** The route in: four stops on a chart, and the boat between them. */
function Bar({ j }: { j: Journey }) {
  const at = SETUP_STEPS.indexOf(j.step as SetupStep);
  return <header className="ar-bar"><b>Work OS</b>
    {at >= 0 && <nav aria-label="Setup stops"><ol style={{ "--at": at } as CSSProperties}>{SETUP_STEPS.map((step, index) => { const done = j.done.includes(step), now = index === at; return <li key={step}><button type="button" disabled={!done && !now} data-state={now ? "now" : done ? "done" : "next"} aria-current={now ? "step" : undefined} onClick={() => j.move(step)}><i aria-hidden="true">{done && !now && <Check size={11} strokeWidth={4} />}</i>{LABEL[step]}<span className="sr-only">{done ? ", done" : now ? ", current stop" : ", not reached yet"}</span></button></li>; })}</ol></nav>}
    <button type="button" className="b-text" onClick={() => j.restart()}><LogOut size={14} aria-hidden="true" /> Sign out</button></header>;
}

/** The tear-off end of every slip carries the way forward. */
function Stub({ j, label = "Continue" }: { j: Journey; label?: string }) {
  return <footer className="ar-stub"><SaveNote j={j} />{j.step !== "you" && <button type="button" className="b-quiet" disabled={j.submitting} onClick={j.back}>Back</button>}
    <button type="submit" className="b-main" disabled={j.submitting || j.save === "conflict"}>{j.submitting && <i className="f-busy" aria-hidden="true" />}{j.submitting ? "Saving your setup" : label}</button></footer>;
}
const submitting = (j: Journey) => (event: { preventDefault: () => void }) => { event.preventDefault(); j.confirm(); };
const Says = ({ children }: { children: ReactNode }) => <p className="ar-says">{children}</p>;
const Resumed = ({ j }: { j: Journey }) => (j.resumed ? <p className="ar-resumed" role="status"><b>Welcome back.</b> The earlier stops are saved. You left off here.</p> : null);

function AtSea({ j }: { j: Journey }) {
  const { phase, failure } = j.auth;
  const waiting = phase === "waiting" || phase === "finishing";
  const copy = phase === "failed" ? FAILURE_COPY[failure!]
    : phase === "connected" ? { title: `Land ahead${firstName(j.form.name) ? `, ${firstName(j.form.name)}` : ""}.`, body: "This computer is connected. Bringing you in." }
    : waiting ? { title: "Signalling for you.", body: "Sign in and approve this computer in your browser." }
    : j.notice ? { title: "Back out to sea.", body: j.notice }
    : { title: "Land on your feet.", body: "Your tasks, your hours and your end-of-day report, ready when you step ashore. Connect your workspace and Otto will bring you in." };
  return <main className="ar-sea-copy">
    <h1 data-step-heading tabIndex={-1}>{copy.title}</h1>
    <p role={phase === "idle" ? undefined : "status"}>{copy.body}</p>
    {waiting && <SignInSteps j={j} />}
    <ConnectActions j={j} />
    {(phase === "idle" || phase === "failed") && <AdvancedConnection j={j} />}
  </main>;
}

function Quay({ j }: { j: Journey }) {
  const { form, workspace } = j;
  const row = (label: string, value: string | null, empty = "Not set yet") => <div><dt>{label}</dt><dd data-empty={!value || undefined}>{value || empty}</dd></div>;
  const gaps = !workspace.role || !workspace.teams.length || !workspace.managers.length || !workspace.worktivity;
  return <main className="ar-quay">
    <section className="ar-head"><Resumed j={j} /><h1 data-step-heading tabIndex={-1}>What name goes on the boat?</h1><Says>Your workspace radioed the rest ahead. Only the name is yours to change.</Says></section>
    <form className="ar-slip" onSubmit={submitting(j)}>
      <div className="ar-slip-body">
        <label className="ar-field" htmlFor="ar-name">What people call you</label>
        <input id="ar-name" className="ar-name" data-field="name" autoComplete="off" spellCheck={false} maxLength={80} placeholder="Your name" value={form.name} {...invalid(j, "name")} onChange={(event) => j.patch({ name: event.target.value })} />
        <Problem j={j} field="name" />
        <h2>From {workspace.name}</h2>
        <dl>{row("Work email", form.email)}{row("Official role", workspace.role)}{row(workspace.teams.length > 1 ? "Teams" : "Team", workspace.teams.join(", "))}{row(workspace.managers.length > 1 ? "Managers" : "Manager", workspace.managers.join(", "))}{row("Worktivity", workspace.worktivity ? "Connected" : "", "Not connected to you yet")}</dl>
        {gaps && <p className="ar-fine">You can finish without these. An administrator adds them.</p>}
        <SomethingWrong j={j} />
      </div>
      <Stub j={j} />
    </form>
  </main>;
}

/** The street is the choice: nine buildings, one radio group. */
function Doors({ j, active }: { j: Journey; active: boolean }) {
  return <div className="ar-doors" role="radiogroup" aria-label="Kind of work" data-field="archetype" inert={!active} onKeyDown={rove}>
    {ARCHETYPES.map((entry, index) => { const on = entry.id === j.form.archetypeId; return <button key={entry.id} type="button" role="radio" aria-checked={on} tabIndex={on || (!j.archetype && index === 0) ? 0 : -1} onClick={() => j.chooseArchetype(entry.id)} aria-label={`${entry.name}. ${entry.description}`}><Front id={entry.id} /><span>{entry.name}</span></button>; })}
  </div>;
}

function Street({ j, narrow }: { j: Journey; narrow: boolean }) {
  const { form, archetype, workspace } = j;
  const [listening, setListening] = useState(false);
  const guessed = workspace.suggestedArchetype && workspace.suggestedArchetype === form.archetypeId;
  const itemsOpen = listening || j.problem?.field === "items";
  return <main className="ar-street">
    <section className="ar-head"><Resumed j={j} /><h1 data-step-heading tabIndex={-1}>Which door is yours?</h1><Says>{guessed ? `I lit the one that fits ${workspace.role}. Pick another if I’m off.` : archetype ? "Good door. Your official role doesn’t change." : "Go with the closest. It shapes how I word things."}</Says></section>
    {narrow && <Doors j={j} active />}
    <form className="ar-slip" onSubmit={submitting(j)} data-listening={itemsOpen || undefined}>
      <div className="ar-slip-body">
        <Problem j={j} field="archetype" />
        {!archetype ? <p className="ar-prompt">Choose a building to see what’s inside.</p> : itemsOpen ? <Signals j={j} close={() => setListening(false)} /> : <>
          <div className="ar-inside"><h2>{archetype.name}</h2><p>{archetype.description}</p></div>
          <div className="ar-pick">
            {archetype.id === "custom" ? <label className="ar-own"><b>Your work, in a few words</b><input data-field="customRole" value={form.customRole} placeholder="Event production, translation" {...invalid(j, "customRole")} onChange={(event) => j.patch({ customRole: event.target.value })} /></label>
              : <><b id="ar-spec">Mostly</b><div className="ar-chips" role="group" aria-labelledby="ar-spec" data-field="specialty">{archetype.specialties.map((entry) => { const on = form.specialtyIds.includes(entry.id); return <button key={entry.id} type="button" aria-pressed={on} onClick={() => j.toggle("specialtyIds", entry.id)}>{on ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}{entry.name}</button>; })}</div></>}
            <Problem j={j} field="customRole" /><Problem j={j} field="specialty" />
            <p className="ar-listen">{form.items.length ? `Otto listens for ${form.items.length} ${form.items.length === 1 ? "thing" : "things"} in your updates.` : "Otto has nothing to listen for yet."} <button type="button" className="b-text" onClick={() => setListening(true)}>{form.items.length ? "Check the list" : "Add something"}</button></p>
          </div></>}
      </div>
      <Stub j={j} />
    </form>
  </main>;
}

function Signals({ j, close }: { j: Journey; close: () => void }) {
  const [draft, setDraft] = useState({ responsibility: "", deliverable: "", evidence: "" });
  return <div className="ar-signals" data-field="items">
    <header><div><h2>What Otto listens for</h2><p>None of this becomes a task. Drop anything that isn’t yours.</p></div><button type="button" className="b-quiet" onClick={close}>Done</button></header>
    <Problem j={j} field="items" />
    <div>{(["responsibility", "deliverable", "evidence"] as const).map((kind) => { const add = () => { j.addItem(kind, draft[kind]); setDraft({ ...draft, [kind]: "" }); }; return <section key={kind}><h3>{KIND_LABEL[kind]}</h3>
      <ul>{j.form.items.filter((item) => item.kind === kind).map((item) => <li key={item.id}>{item.label}<button type="button" aria-label={`Drop ${item.label}`} onClick={() => j.dropItem(item)}><X size={14} aria-hidden="true" /></button></li>)}
        {j.form.removed.filter((item) => item.kind === kind).map((item) => <li key={item.id} data-off><span>{item.label}</span><button type="button" onClick={() => j.keepItem(item)} aria-label={`Put back ${item.label}`}>Put back</button></li>)}</ul>
      <div className="ar-add"><input aria-label={`Add to ${KIND_LABEL[kind]}`} placeholder="Add your own" value={draft[kind]} onChange={(event) => setDraft({ ...draft, [kind]: event.target.value })} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} />{draft[kind].trim() && <button type="button" onClick={add}>Add</button>}</div></section>; })}</div>
  </div>;
}

/** Midnight to midnight, left to right. Either end of the day can be dragged. */
function SunPath({ j }: { j: Journey }) {
  const { form } = j;
  const [box, { width: w, height: h }] = useSize<HTMLDivElement>();
  const flexible = form.arrangement === "flexible";
  const start = minutes(form.start), end = minutes(form.end), length = shiftLength(form);
  const cx = w / 2, cy = h - 6, rx = Math.max(80, w / 2 - 62), ry = Math.max(80, h - 66);
  const at = (minute: number, out = 0) => { const a = Math.PI * (1 - minute / 1440); return { x: cx + Math.cos(a) * (rx + out), y: cy - Math.sin(a) * (ry + out) }; };
  const line = (from: number, to: number) => range(49).map((i) => { const p = at(from + ((to - from) * i) / 48); return `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`; }).join("");
  const spans = flexible || start === null || end === null ? [] : end > start ? [[start, end]] : [[start, 1440], [0, end]];
  const drag = (key: "start" | "end") => ({
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => { event.currentTarget.setPointerCapture(event.pointerId); event.currentTarget.dataset.held = ""; },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
      const rect = box.current!.getBoundingClientRect();
      const a = Math.atan2((cy - (event.clientY - rect.top)) / ry, (event.clientX - rect.left - cx) / rx);
      const bounded = a < -Math.PI / 2 ? Math.PI : Math.max(0, a);
      const next = clock(Math.min(1425, Math.round(((1 - bounded / Math.PI) * 1440) / 15) * 15));
      if (next !== form[key]) j.patch({ [key]: next });
    },
    onPointerUp: (event: PointerEvent<HTMLDivElement>) => { delete event.currentTarget.dataset.held; },
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      const by = { ArrowRight: 15, ArrowUp: 15, ArrowLeft: -15, ArrowDown: -15, PageUp: 60, PageDown: -60 }[event.key];
      if (!by) return;
      event.preventDefault();
      j.patch({ [key]: clock((minutes(form[key]) ?? 540) + by) });
    },
  });
  const handle = (key: "start" | "end", minute: number | null) => { if (minute === null || flexible) return null; const p = at(minute), t = at(minute, 44); return <><b className="ar-hour" aria-hidden="true" style={{ transform: `translate(${t.x}px, ${t.y}px) translate(-50%, -50%)` }}>{clockText(minute)}</b>
    <div className="ar-handle" data-end={key} role="slider" tabIndex={0} aria-label={key === "start" ? "Start of your day" : "End of your day"} aria-valuemin={0} aria-valuemax={1439} aria-valuenow={minute} aria-valuetext={clockText(minute)} style={{ transform: `translate(${p.x}px, ${p.y}px)` }} {...drag(key)}><i>{key === "start" ? <Sunrise size={22} aria-hidden="true" /> : <Sunset size={22} aria-hidden="true" />}</i></div></>; };
  return <div className="ar-path" ref={box} data-flexible={flexible || undefined}>
    <svg width={w} height={h} aria-hidden="true"><path className="ar-path-line" d={line(0, 1440)} /><path className="ar-path-ticks" d={range(25).map((i) => { const a = at(i * 60, -10), b = at(i * 60, i % 6 ? -16 : -24); return `M${a.x} ${a.y}L${b.x} ${b.y}`; }).join("")} />{spans.map(([from, to]) => <path key={from} className="ar-path-day" d={line(from!, to!)} />)}</svg>
    {handle("start", start)}{handle("end", end)}
    <div className="ar-path-core">
      <fieldset className="ar-kind"><legend className="sr-only">Work arrangement</legend>{(["scheduled", "flexible"] as const).map((kind) => <label key={kind}><input type="radio" name="ar-kind" checked={form.arrangement === kind} onChange={() => j.patch(kind === "flexible" ? { arrangement: kind } : { arrangement: kind, start: form.start || "09:00", end: form.end || "17:00" })} /><span>{kind === "scheduled" ? "Set hours" : "Flexible"}</span></label>)}</fieldset>
      {flexible ? <><strong>Your call</strong><p>No start, end or target. You decide on the day.</p></> : <><strong>{length ? hoursText(length) : "Set your hours"}</strong>
        <div className="ar-times" data-field="hours"><input type="time" aria-label="Start time" value={form.start} {...invalid(j, "hours")} onChange={(event) => j.patch({ start: event.target.value })} /><span>to</span><input type="time" aria-label="End time" value={form.end} onChange={(event) => j.patch({ end: event.target.value })} /></div><Problem j={j} field="hours" /></>}
    </div>
  </div>;
}

function Sky({ j, narrow }: { j: Journey; narrow: boolean }) {
  const { form } = j;
  return <main className="ar-skyward"><form onSubmit={submitting(j)}>
    <section className="ar-head"><Resumed j={j} /><h1 data-step-heading tabIndex={-1}>{form.arrangement === "flexible" ? "When does your sun come up?" : "Drag the sun to your hours."}</h1></section>
    <SunPath j={j} />
    <div className="ar-flags" role="group" aria-label="Working days" data-field="days">
      <svg viewBox="0 0 700 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 4Q350 44 700 4" /></svg>
      {[1, 2, 3, 4, 5, 6, 0].map((day, index) => { const on = form.days.includes(day); return <button key={day} type="button" aria-pressed={on} aria-label={DAY_NAMES[day]} onClick={() => j.toggle("days", day)} style={{ "--drop": `${(1 - ((index - 3) / 3.5) ** 2) * 19}px`, "--i": index } as CSSProperties}><svg viewBox="0 0 80 84" aria-hidden="true"><path d="M3 3H77L40 81Z" /></svg><span aria-hidden="true">{DAY_NAMES[day]!.slice(0, narrow ? 1 : 3)}</span></button>; })}
    </div>
    <Problem j={j} field="days" />
    <div className="ar-slip"><div className="ar-slip-body ar-kit">
      <TimezonePicker j={j} value={form.timezone} onChange={(timezone) => j.patch({ timezone })} />
      <Switch checked={form.notifications} onChange={(notifications) => j.patch({ notifications })} detail="Prompts, check-ins and end-of-day review">Desktop notifications</Switch>
      <Switch checked={form.voice} onChange={(voice) => j.patch({ voice })} detail="Talk to Otto instead of typing">Voice updates</Switch>
      <p className="ar-fine">{form.arrangement === "flexible" ? "An administrator reviews this. " : "This is a proposal. An administrator reviews it, and any official schedule stays until they approve a change. "}Breaks come from Worktivity.</p>
    </div><Stub j={j} /></div>
  </form></main>;
}

function Light({ j }: { j: Journey }) {
  const { form } = j;
  const root = useRef<HTMLFormElement>(null);
  return <main className="ar-lit"><form className="ar-slip" ref={root} onSubmit={submitting(j)}>
    <div className="ar-slip-body" tabIndex={-1} onScroll={(event) => { const el = event.currentTarget; el.closest<HTMLElement>(".ar")!.style.setProperty("--read", String(el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight))); }}>
      <h1 data-step-heading tabIndex={-1}>Here’s what the light can see.</h1>
      <h2>Work OS keeps</h2>
      <ul className="ar-kept">{COLLECTED.map((entry) => <li key={entry}>{entry}</li>)}</ul>
      <h2>What it’s for</h2><p>{POLICY.purpose}</p><p>{POLICY.assurance}</p>
      <h2>Screenshots</h2><p>Sampled Worktivity screenshots are analysed as neutral activity context.</p><p>{POLICY.payroll}</p><p>{POLICY.retention}</p><p>{POLICY.sensitive}</p><p>{POLICY.limitation}</p>
      <label className="ar-own"><b>Apps or sites to leave out <small>Optional</small></b><input value={form.exclusions} placeholder="Banking, personal email, health portals" onChange={(event) => j.patch({ exclusions: event.target.value })} /></label>
      <div className="ar-consent" data-field="consent"><label><input type="checkbox" checked={form.consent} {...invalid(j, "consent")} onChange={(event) => j.patch({ consent: event.target.checked })} /><i aria-hidden="true"><Check size={20} strokeWidth={3.5} /></i><span>{POLICY.consent}</span></label><small>Policy {POLICY.version}</small><Problem j={j} field="consent" /></div>
      {j.submitError && <p className="f-problem" role="alert">{j.submitError}</p>}
    </div>
    <Stub j={j} label="Agree and finish" />
  </form><Says>Take your time. Setup needs your agreement, so ask {firstName(j.workspace.managers[0] ?? "") || "an administrator"} anything first.</Says></main>;
}

function Ashore({ j }: { j: Journey }) {
  return <main className="ar-ashore">
    <h1 data-step-heading tabIndex={-1}>You’ve landed{firstName(j.form.name) ? <>, <span>{firstName(j.form.name)}.</span></> : "."}</h1>
    <div role="status"><b>{j.attendance.title}</b><p>{j.attendance.body}</p></div>
    <button type="button" className="b-main" disabled={j.entering} onClick={j.enter}>{j.entering && <i className="f-busy" aria-hidden="true" />}{j.entering ? "Opening your workspace" : "Open My Day"}</button>
  </main>;
}
