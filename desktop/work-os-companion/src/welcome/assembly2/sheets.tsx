import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, LogOut, Minus, Plus, Volume2, VolumeX, X } from "lucide-react";
import { Problem, SaveNote, SomethingWrong, Switch, TimezonePicker, invalid, rove } from "../fields";
import { ARCHETYPES, COLLECTED, DAY_NAMES, KIND_LABEL, SETUP_STEPS, clock, firstName, minutes, type Journey } from "../setup";
import { fitText } from "../art";
import type { PartId } from "./geometry";
import { ToolIcon } from "./tools";
import type { Suggestions } from "./useSuggestions";
import { LIMITS, roleOf } from "../suggestions";

const HEAD: Record<PartId, { title: string; short: string }> = {
  you: { title: "What should we call you?", short: "You" },
  work: { title: "What’s your line of work?", short: "Work" },
  week: { title: "When do you work?", short: "Week" },
  privacy: { title: "The small print, in large print.", short: "Privacy" },
};

/** One page of the instructions. The page is an ordinary form; everything on the
 *  table beside it is another way to do the same thing. */
export function Sheet({ j, ideas, at, place, noisy, setNoisy, leave }: { j: Journey; ideas: Suggestions; at: PartId; place: () => void; noisy?: boolean; /** Only the board makes sounds, and only on it is an answer placed. */ setNoisy?: () => void; /** Someone checking a finished setup can put a part back unchanged. */ leave?: () => void }) {
  const left = SETUP_STEPS.filter((step) => step !== at && !j.done.includes(step)).length;
  const says: Record<PartId, ReactNode> = {
    you: `Everything else came from ${j.workspace.name.length > 28 ? "your workspace" : j.workspace.name}.`,
    work: !leave && j.workspace.suggestedArchetype && j.workspace.suggestedArchetype === j.form.archetypeId ? `Otto guessed this from ${j.workspace.role}. Change it if he’s off.` : "Go with the closest. Your official role doesn’t change.",
    week: "This is a proposal. An administrator reviews it before anything official changes.",
    privacy: leave ? "You agreed to this when you set up. It’s here to read again, and you can change what’s left out." : `Take your time. Setup can’t finish without your agreement, so ask ${firstName(j.workspace.managers[0] ?? "") || "an administrator"} anything first.`,
  };
  const Body = { you: You, work: Work, week: Week, privacy: Privacy }[at];
  return <main className="a2-page" data-part={at}>
    {!leave && <nav aria-label="Parts"><ol>{SETUP_STEPS.map((step) => { const now = step === at, done = j.done.includes(step); return <li key={step}><button type="button" aria-current={now ? "step" : undefined} data-state={now ? "now" : done ? "done" : "next"} disabled={j.submitting} onClick={() => j.move(step)}><i aria-hidden="true" data-part={step}>{done && <Check size={12} strokeWidth={4.5} />}</i>{HEAD[step].short}<span className="sr-only">{done ? ", placed" : now ? ", open" : ", still to place"}</span></button></li>; })}</ol></nav>}
    <form onSubmit={(event) => { event.preventDefault(); place(); }}>
      {/* The answers being sent can’t change underneath the request. */}
      <div className="a2-body" inert={j.submitting}>
        {j.resumed && <p className="a2-resumed" role="status"><b>Welcome back.</b> The parts you placed are still on the board.</p>}
        {j.simulated && <p className="a2-resumed" role="status"><b>Scenario mode.</b> Writes stay on this device.</p>}
        <h1 data-step-heading tabIndex={-1}>{HEAD[at].title}</h1>
        <p className="a2-says">{says[at]}</p>
        <Body j={j} ideas={ideas} agreed={Boolean(leave)} />
        {j.submitError && <p className="f-problem" role="alert">{j.submitError}</p>}
        <div className="a2-row">{!leave && <button type="button" className="b-text a2-out" onClick={() => j.restart()}><LogOut size={14} aria-hidden="true" /> Sign out of {j.workspace.name.length > 24 ? "this workspace" : j.workspace.name}</button>}
          {setNoisy && <button type="button" className="b-text a2-out" aria-pressed={noisy} onClick={setNoisy}>{noisy ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />} Sound effects <span aria-hidden="true">{noisy ? "on" : "off"}</span></button>}</div>
      </div>
      <footer>{leave ? <button type="button" className="b-text" onClick={leave}>Leave it as it was</button> : <SaveNote j={j} />}<button type="submit" className="b-main" disabled={j.submitting || j.save === "conflict"}>{j.submitting && <i className="f-busy" aria-hidden="true" />}{leave ? "Put it back" : j.submitting ? "Saving your setup" : at === "privacy" ? (left ? setNoisy ? "Agree and place" : "Agree and continue" : "Agree and finish") : setNoisy ? left ? "Place it" : "Place it and finish" : left ? "Continue" : "Finish"}</button></footer>
    </form>
  </main>;
}

function You({ j, agreed }: { j: Journey; agreed: boolean }) {
  const { form, workspace } = j;
  const input = useRef<HTMLInputElement>(null);
  const [room, setRoom] = useState(330);
  useEffect(() => { const node = input.current; if (!node) return; const watch = new ResizeObserver(() => setRoom(node.clientWidth - 4)); watch.observe(node); return () => watch.disconnect(); }, []);
  const row = (label: string, value: string | null, empty = "Not set yet") => <div><dt>{label}</dt><dd data-empty={!value || undefined}>{value || empty}</dd></div>;
  const gaps = !workspace.role || !workspace.teams.length || !workspace.managers.length || !workspace.worktivity;
  return <>
    <label className="a2-name"><b>Name</b><input ref={input} data-field="name" autoComplete="off" spellCheck={false} maxLength={80} placeholder="Your name" value={form.name} {...invalid(j, "name")} style={{ fontSize: fitText(form.name || "Your name", room, 46, 16, 720, -0.055) }} onChange={(event) => j.patch({ name: event.target.value })} /></label>
    <Problem j={j} field="name" />
    {j.askEmail && <><label className="a2-field"><b>Work email</b><input data-field="email" type="email" autoComplete="off" spellCheck={false} maxLength={320} value={form.email} {...invalid(j, "email")} onChange={(event) => j.patch({ email: event.target.value })} /></label><Problem j={j} field="email" /></>}
    <section className="a2-given"><h2 className="sr-only">From your workspace</h2><dl>{!j.askEmail && row("Work email", form.email)}{row("Official role", workspace.role)}{row(workspace.teams.length > 1 ? "Teams" : "Team", workspace.teams.join(", "))}{row(workspace.managers.length > 1 ? "Managers" : "Manager", workspace.managers.join(", "))}{row("Worktivity", workspace.worktivity ? "Connected" : "", "Not connected to you yet")}</dl>
      {gaps && <p className="a2-fine">{agreed ? "An administrator adds what’s missing." : "You can finish without these. An administrator adds them."}</p>}<SomethingWrong j={j} settled={agreed} /></section>
  </>;
}

function Work({ j, ideas }: { j: Journey; ideas: Suggestions }) {
  const { form, archetype } = j;
  const [draft, setDraft] = useState("");
  const [kind, setKind] = useState<"responsibility" | "deliverable" | "evidence">("responsibility");
  const items = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (j.problem?.field === "items" && items.current) items.current.open = true; }, [j.problem]);
  const add = () => { j.addItem(kind, draft); setDraft(""); };
  return <>
    <div className="a2-kinds" role="radiogroup" aria-label="Kind of work" data-field="archetype" onKeyDown={rove}>{ARCHETYPES.map((entry, index) => { const on = entry.id === form.archetypeId; return <button key={entry.id} type="button" role="radio" aria-checked={on} title={entry.description} tabIndex={on || (!archetype && !index) ? 0 : -1} onClick={() => j.chooseArchetype(entry.id)}><ToolIcon id={entry.id} />{entry.name}</button>; })}</div>
    <Problem j={j} field="archetype" />
    {archetype && (archetype.id === "custom" ? <><label className="a2-field"><b>Describe it in a few words</b><input data-field="customRole" value={form.customRole} maxLength={LIMITS.role} placeholder="Event production, translation" {...invalid(j, "customRole")} onChange={(event) => j.patch({ customRole: event.target.value })} onKeyDown={(event) => { if (event.key === "Enter" && ideas.ask()) event.preventDefault(); }} /></label>
      {j.suggest && <Mostly j={j} ideas={ideas} />}</>
      : <section key={archetype.id}><h2 id="a2-spec">Mostly</h2><div className="a2-chips" role="group" aria-labelledby="a2-spec" data-field="specialty">{archetype.specialties.map((entry) => { const on = form.specialtyIds.includes(entry.id); return <button key={entry.id} type="button" aria-pressed={on} onClick={() => j.toggle("specialtyIds", entry.id)}>{on ? <Check size={14} strokeWidth={3.5} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}{entry.name}</button>; })}</div></section>)}
    <Problem j={j} field="customRole" /><Problem j={j} field="specialty" />
    {archetype && <details className="a2-listens" ref={items}><summary><span><b>{ideas.details === "waiting" ? form.items.length ? "Otto is updating what he listens for" : "Otto is working out what to listen for" : <>Otto listens for {form.items.length} {form.items.length === 1 ? "thing" : "things"}</>}</b><small>{ideas.details === "waiting" ? "Carry on. He’ll finish without you." : "In your updates. None of it becomes a task."}</small></span><Plus size={18} aria-hidden="true" /></summary>
      <div data-field="items"><Problem j={j} field="items" />
        {ideas.details === "failed" && <p className="a2-fine">Suggestions didn’t arrive, so this starts from your own words. Add to it below. <button type="button" className="b-text" onClick={ideas.retry}>Try again</button></p>}
        {(["responsibility", "deliverable", "evidence"] as const).map((each) => <section key={each}><h3>{KIND_LABEL[each]}</h3><ul>{form.items.filter((item) => item.kind === each).map((item) => <li key={item.id}>{item.label}<button type="button" aria-label={`Remove ${item.label}`} onClick={() => j.dropItem(item)}><X size={14} aria-hidden="true" /></button></li>)}{form.removed.filter((item) => item.kind === each).map((item) => <li key={item.id} data-off><span>{item.label}</span><button type="button" aria-label={`Put back ${item.label}`} onClick={() => j.keepItem(item)}>Put back</button></li>)}</ul></section>)}
        <div className="a2-add"><select aria-label="Add to" value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>{(["responsibility", "deliverable", "evidence"] as const).map((each) => <option key={each} value={each}>{KIND_LABEL[each]}</option>)}</select><input aria-label="Add your own" placeholder="Add your own" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} /><button type="button" disabled={!draft.trim()} onClick={add}>Add</button></div></div></details>}
  </>;
}

/** Specialties for a role with none of its own: suggested from the description,
 *  drawn as empty outlines until they arrive, and open to the person's own. */
function Mostly({ j, ideas }: { j: Journey; ideas: Suggestions }) {
  const { form } = j;
  const [draft, setDraft] = useState("");
  const add = () => { ideas.add(draft); setDraft(""); };
  if (roleOf(form).length < LIMITS.least) return null;
  const waiting = ideas.names === "waiting", suggested = form.offered.filter((entry) => entry.source === "suggested").length;
  return <section><h2 id="a2-spec">Mostly</h2>
    {form.offered.length > 0 && <div className="a2-chips" role="group" aria-labelledby="a2-spec" data-field="specialty" data-stale={waiting || undefined}>{form.offered.map((entry, index) => { const on = form.specialtyIds.includes(entry.id); return <button key={entry.id} type="button" aria-pressed={on} style={{ "--i": index } as CSSProperties} onClick={() => j.toggle("specialtyIds", entry.id)}>{on ? <Check size={14} strokeWidth={3.5} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}{entry.name}</button>; })}</div>}
    {waiting && !form.offered.length && <div className="a2-chips" aria-hidden="true">{[132, 104, 158, 118, 142, 96].map((width, index) => <i key={width} style={{ width, "--i": index } as CSSProperties} />)}</div>}
    <p className="a2-fine" role="status">{waiting ? "Otto is thinking about what that involves." : ideas.names === "failed" ? "Suggestions aren’t available right now. Add your own, or carry on without." : ideas.names === "none" ? "Otto couldn’t place that one. Add your own, or describe it another way." : suggested ? "AI suggestions from your description. Pick any that fit." : ""}{ideas.names === "failed" && <> <button type="button" className="b-text" onClick={ideas.retry}>Try again</button></>}</p>
    <div className="a2-add" data-one><input aria-label="Add your own specialty" placeholder="Add your own" maxLength={LIMITS.specialty} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} /><button type="button" disabled={!draft.trim()} onClick={add}>Add</button></div>
  </section>;
}

function Dial({ j, name, label }: { j: Journey; name: "start" | "end"; label: string }) {
  const nudge = (by: number) => j.patch({ [name]: clock((minutes(j.form[name]) ?? (name === "start" ? 540 : 1020)) + by) });
  return <div className="a2-dial"><label htmlFor={`a2-${name}`}>{label}</label><div><button type="button" aria-label={`${label} 30 minutes earlier`} onClick={() => nudge(-30)}><Minus size={17} /></button><input id={`a2-${name}`} type="time" value={j.form[name]} {...invalid(j, "hours")} onChange={(event) => j.patch({ [name]: event.target.value })} /><button type="button" aria-label={`${label} 30 minutes later`} onClick={() => nudge(30)}><Plus size={17} /></button></div></div>;
}

function Week({ j }: { j: Journey }) {
  const { form } = j;
  return <>
    <section><h2 id="a2-days">Working days</h2><div className="a2-days" role="group" aria-labelledby="a2-days" data-field="days">{[1, 2, 3, 4, 5, 6, 0].map((day) => <button key={day} type="button" aria-pressed={form.days.includes(day)} aria-label={DAY_NAMES[day]} onClick={() => j.toggle("days", day)}>{DAY_NAMES[day]!.slice(0, 2)}</button>)}</div><Problem j={j} field="days" /></section>
    <fieldset className="a2-arrange"><legend>Hours</legend><div>{(["scheduled", "flexible"] as const).map((kind) => <label key={kind}><input type="radio" name="a2-kind" checked={form.arrangement === kind} onChange={() => j.patch(kind === "flexible" ? { arrangement: kind } : { arrangement: kind, start: form.start || "09:00", end: form.end || "17:00" })} /><span>{kind === "scheduled" ? "Set hours" : "Flexible"}</span></label>)}</div>
      {form.arrangement === "scheduled" ? <div className="a2-dials" data-field="hours"><Dial j={j} name="start" label="Start" /><Dial j={j} name="end" label="Finish" /></div> : <p className="a2-fine">No start, end or target. On those days, you decide when.</p>}<Problem j={j} field="hours" />
      <p className="a2-fine">{form.arrangement === "scheduled" && "Or drag the orange hours on the card. "}{!j.workspace.breaks && "Breaks come from Worktivity, so there’s nothing to enter."}</p></fieldset>
    {j.workspace.breaks && form.arrangement === "scheduled" && <Breaks j={j} />}
    <TimezonePicker j={j} value={form.timezone} onChange={(timezone) => j.patch({ timezone })} />
    <div className="a2-switches"><Switch checked={form.notifications} onChange={(notifications) => j.patch({ notifications })} detail="Work prompts, check-ins and end-of-day review">Desktop notifications</Switch><Switch checked={form.voice} onChange={(voice) => j.patch({ voice })} detail="Talk to Otto instead of typing">Voice updates</Switch></div>
  </>;
}

/** For a workspace where Worktivity isn't the record of breaks. */
function Breaks({ j }: { j: Journey }) {
  const { breaks } = j.form, change = (index: number, next: Partial<(typeof breaks)[number]>) => j.patch({ breaks: breaks.map((each, i) => (i === index ? { ...each, ...next } : each)) });
  return <fieldset className="a2-breaks" data-field="breaks"><legend>Breaks</legend>
    {breaks.map((each, index) => <div key={index}><input type="time" aria-label={`Break ${index + 1} starts`} value={each.start} {...invalid(j, "breaks")} onChange={(event) => change(index, { start: event.target.value })} /><span aria-hidden="true">to</span><input type="time" aria-label={`Break ${index + 1} ends`} value={each.end} {...invalid(j, "breaks")} onChange={(event) => change(index, { end: event.target.value })} /><button type="button" aria-label={`Remove break ${index + 1}`} onClick={() => j.patch({ breaks: breaks.filter((_, i) => i !== index) })}><X size={15} aria-hidden="true" /></button></div>)}
    <Problem j={j} field="breaks" />
    {breaks.length < 8 && <button type="button" className="b-text" onClick={() => j.patch({ breaks: [...breaks, { start: "12:00", end: "12:30" }] })}><Plus size={15} aria-hidden="true" /> Add a break</button>}
  </fieldset>;
}

function Privacy({ j, agreed }: { j: Journey; agreed: boolean }) {
  const { form } = j;
  return <div className="a2-terms">
    <section><h2>What Work OS keeps</h2><ul>{COLLECTED.map((entry) => <li key={entry}>{entry}</li>)}</ul></section>
    <section><h2>What it’s for</h2><div><p>{j.policy.purpose}</p><p>{j.policy.assurance}</p></div></section>
    <section><h2>Screenshots</h2><div><p>Sampled Worktivity screenshots are analysed as neutral activity context.</p><p>{j.policy.payroll}</p><p>{j.policy.retention}</p><p>{j.policy.sensitive}</p><p>{j.policy.limitation}</p></div></section>
    <section><h2><label htmlFor="a2-out">Leave out <small>Optional</small></label></h2><div className="a2-field"><input id="a2-out" value={form.exclusions} placeholder="Banking, personal email, health portals" onChange={(event) => j.patch({ exclusions: event.target.value })} /><small className="a2-fine">Apps or sites, separated by commas.</small></div></section>
    <section><h2>Your agreement</h2>{agreed ? <div><p className="rv-agreed">Agreed when you set up.</p><small>Policy {j.policy.version}</small></div> : <div className="a2-consent" data-field="consent"><label><input type="checkbox" checked={form.consent} {...invalid(j, "consent")} onChange={(event) => j.patch({ consent: event.target.checked })} /><i aria-hidden="true"><Check size={22} strokeWidth={4} /></i><span>{j.policy.consent}</span></label><small>Policy {j.policy.version}</small><Problem j={j} field="consent" /></div>}</section>
  </div>;
}
