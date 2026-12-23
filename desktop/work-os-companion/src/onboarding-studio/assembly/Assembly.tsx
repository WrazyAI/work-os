import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, LogOut, Minus, Plus, X } from "lucide-react";
import "./assembly.css";
import { AdvancedConnection, ConnectActions, Problem, SaveNote, SignInSteps, SomethingWrong, Switch, TimezonePicker, invalid, rove, useSize, useStepFocus } from "../../welcome/fields";
import { ARCHETYPES, COLLECTED, DAY_NAMES, FAILURE_COPY, KIND_LABEL, POLICY, SETUP_STEPS, clock, firstName, minutes, type Journey } from "../journey";
import { Otto } from "../../welcome/otto";
import { PART_IDS, YOU_DOCK, layout, project, unproject, type PartId, type View } from "./geometry";
import { PartFace, Printed } from "./parts";

/**
 * Assembly. My Day arrives as a kit on a cutting mat. Every answer finishes a
 * real piece of it, in any order, and placing the last one opens the page that
 * was just built. The board is the preview, the progress and the navigation.
 */
const PART: Record<PartId, { name: string; title: string; short: string }> = {
  you: { name: "Name tag", title: "Your name tag", short: "You" },
  work: { name: "First ticket", title: "Your line of work", short: "Work" },
  week: { name: "Shift panel", title: "Your week", short: "Week" },
  privacy: { name: "Recap card", title: "What gets recorded", short: "Privacy" },
};

export default function Assembly({ j }: { j: Journey }) {
  const [root, { width: w, height: h }] = useSize<HTMLDivElement>();
  useStepFocus(j, root);
  const narrow = w < 760;
  const active = PART_IDS.includes(j.step as PartId) ? (j.step as PartId) : null;
  const open = j.step === "myday", ready = j.step === "ready";
  const { phase } = j.auth;
  const trayWidth = narrow ? w : Math.round(Math.min(500, Math.max(400, w * 0.42)));
  const matWidth = active && !narrow ? w - trayWidth : w;
  const matHeight = active && narrow ? Math.round(Math.min(310, h * 0.38)) : h;

  // The board is drawn at the page's real size and seen from above until the end.
  const boardWidth = open ? Math.max(w, 900) : 1000;
  const boardHeight = open ? h : 900;
  const rects = layout(boardWidth, boardHeight);
  const fit = (width: number) => width / ((boardWidth + boardHeight) * Math.SQRT1_2);
  const flat = (k: number, cx: number, cy: number): View => ({ cx, cy, k, tilt: 54, spin: 45 });
  const view: View = open ? { cx: w / 2, cy: h / 2, k: w / boardWidth, tilt: 0, spin: 0 }
    : active ? (narrow ? flat(fit(w * 0.98), w / 2, matHeight * 0.66) : flat(Math.min(fit(matWidth * 1.02), h / 1250), matWidth / 2, h * 0.67))
    : ready ? flat(narrow ? fit(w * 1.3) : Math.min(fit(w * 0.9), h / 1010), narrow ? w / 2 : w * 0.58, h * (narrow ? 0.72 : 0.62))
    : flat(narrow ? fit(w * 1.5) : Math.min(fit(w * 1.02), h / 860), narrow ? w * 0.56 : w * 0.66, h * (narrow ? 0.84 : 0.7));

  // The part being worked on turns to face the reader above its own cut-out.
  const face = (id: PartId) => {
    const r = rects.parts[id];
    const wantW = narrow ? { you: 250, work: 330, week: 150, privacy: 320 }[id] : { you: 380, work: Math.min(matWidth - 56, 560), week: 270, privacy: Math.min(matWidth - 56, 540) }[id];
    const wantH = narrow ? matHeight - 70 : h * 0.36;
    const scale = Math.min(Math.min(wantW, matWidth - 32) / r.w, wantH / r.h);
    return { scale, sx: matWidth / 2, sy: narrow ? 40 + (r.h * scale) / 2 : Math.max(76 + (r.h * scale) / 2, h * 0.27) };
  };
  const place = (id: PartId): string => {
    const r = rects.parts[id], px = r.x + r.w / 2 - boardWidth / 2, py = r.y + r.h / 2 - boardHeight / 2;
    const dock = id === "you" ? YOU_DOCK.scale : 1, dockX = id === "you" ? (r.w * (1 - YOU_DOCK.scale)) / 2 : 0;
    if (id === active) {
      const f = face(id), at = unproject(view, f.sx, f.sy, 420);
      return `translate3d(${at[0] - px}px, ${at[1] - py}px, ${at[2]}px) rotateZ(${view.spin}deg) rotateX(${-view.tilt}deg) scale(${f.scale / view.k})`;
    }
    const seated = open || ready || j.done.includes(id);
    const lift = seated ? 1 : j.step === "connect" ? { you: 150, work: 120, week: 96, privacy: 84 }[id] * (phase === "finishing" ? 0.7 : phase === "connected" ? 0.45 : 1) : 74;
    return `translate3d(${dockX}px, 0px, ${lift}px) rotateZ(0deg) rotateX(0deg) scale(${dock})`;
  };
  const holeCorners = (id: PartId) => {
    const r = rects.parts[id], s = id === "you" ? YOU_DOCK.scale : 1;
    const right = r.x + r.w, cy = r.y + r.h / 2, x0 = right - r.w * s, y0 = cy - (r.h * s) / 2, y1 = cy + (r.h * s) / 2;
    return ([[x0, y0], [right, y0], [right, y1], [x0, y1]] as const).map(([x, y]) => project(view, [x - boardWidth / 2, y - boardHeight / 2, 0]));
  };
  const leaders = active ? (() => {
    const r = rects.parts[active], f = face(active), hw = (r.w * f.scale) / 2, hh = (r.h * f.scale) / 2, c = holeCorners(active);
    const left = c.reduce((a, b) => (b[0] < a[0] ? b : a)), right = c.reduce((a, b) => (b[0] > a[0] ? b : a));
    // Only where there is daylight between the part and its cut-out.
    const line = (x: number, to: [number, number]) => (narrow || to[1] < f.sy + hh + 24 ? "" : `M${x} ${f.sy + hh + 8}L${to[0]} ${to[1]}`);
    return line(f.sx - hw + 10, left) + line(f.sx + hw - 10, right);
  })() : "";

  // Nothing about the person is known, or shown, before the workspace answers.
  const kit: Journey = j.step === "connect" && phase !== "connected" ? { ...j, archetype: null, workspace: { ...j.workspace, role: "Your role" }, form: { ...j.form, name: "", archetypeId: "", specialtyIds: [], days: [], start: "", end: "" } } : j;
  const ottoPose = j.step === "connect" ? (phase === "failed" ? "recover" : phase === "connected" ? "celebrate" : phase === "finishing" ? "think" : "idle") : ready ? (j.entering ? "think" : "celebrate") : "idle";
  return <div className="as" ref={root} data-step={j.step} data-phase={phase} data-narrow={narrow || undefined} data-open={open || undefined} data-entering={j.entering || undefined} style={{ "--tray": `${trayWidth}px`, "--mat-w": `${matWidth}px`, "--mat-h": `${matHeight}px` } as CSSProperties}>
    <div className="as-mat" aria-hidden="true"><i className="as-rule is-x" /><i className="as-rule is-y" /></div>
    <div className="as-scene" aria-hidden="true">
      <div className="as-board" style={{ width: boardWidth, height: boardHeight, marginLeft: -boardWidth / 2, marginTop: -boardHeight / 2, transform: `translate3d(${view.cx}px, ${view.cy}px, 0px) scale(${view.k}) rotateX(${view.tilt}deg) rotateZ(${-view.spin}deg)` }}>
        <div className="as-base"><Printed rects={rects} />
          {PART_IDS.map((id) => { const r = rects.parts[id], s = id === "you" ? YOU_DOCK.scale : 1; return <button key={id} type="button" tabIndex={-1} className="as-hole" data-done={j.done.includes(id) || undefined} data-now={id === active || undefined} disabled={!active || j.submitting} onClick={() => j.move(id)} style={{ left: r.x + r.w * (1 - s), top: r.y + (r.h * (1 - s)) / 2, width: r.w * s, height: r.h * s }}><span>{PART[id].name}</span></button>; })}</div>
        {PART_IDS.map((id, index) => { const r = rects.parts[id]; return <div key={id} className="as-part" data-part={id} data-now={id === active || undefined} data-seated={open || ready || (j.done.includes(id) && id !== active) || undefined} onClick={() => active && !j.submitting && j.move(id)} style={{ left: r.x, top: r.y, width: r.w, height: r.h, transform: place(id), "--i": index } as CSSProperties}><div className="as-float"><PartFace id={id} j={kit} /></div></div>; })}
      </div>
      {active && <svg key={active} className="as-leaders"><path d={leaders} /></svg>}
    </div>
    <Otto className="as-otto" pose={ottoPose} prop={active ? "knife" : undefined} gesture={j.step === "connect" && phase !== "connected" ? "apart" : ready && !j.entering ? "wave" : "still"} />
    {j.step === "connect" && <Kit j={j} />}
    {active && <Tray j={j} at={active} narrow={narrow} />}
    {(ready || open) && <Built j={j} />}
  </div>;
}

function Kit({ j }: { j: Journey }) {
  const { phase, failure } = j.auth;
  const waiting = phase === "waiting" || phase === "finishing";
  const copy = phase === "failed" ? FAILURE_COPY[failure!]
    : phase === "connected" ? { title: `All here${firstName(j.form.name) ? `, ${firstName(j.form.name)}` : ""}.`, body: "This computer is connected. Laying out your parts." }
    : waiting ? { title: "Fetching your parts.", body: "Sign in and approve this computer in your browser." }
    : j.notice ? { title: "Came loose.", body: j.notice }
    : { title: "Some assembly required.", body: "Four small parts make your workday: tasks, hours and an end-of-day report. Connect your workspace, and most of them arrive filled in." };
  return <main className="as-kit">
    <h1 data-step-heading tabIndex={-1}>{copy.title}</h1>
    <p role={phase === "idle" ? undefined : "status"}>{copy.body}</p>
    {waiting && <SignInSteps j={j} />}
    <ConnectActions j={j} />
    {(phase === "idle" || phase === "failed") && <AdvancedConnection j={j} />}
  </main>;
}

function Tray({ j, at, narrow }: { j: Journey; at: PartId; narrow: boolean }) {
  const left = SETUP_STEPS.filter((step) => step !== at && !j.done.includes(step));
  const says: Record<PartId, ReactNode> = {
    you: "Your workspace filled in the rest. Only the name is yours to change.",
    work: j.workspace.suggestedArchetype && j.workspace.suggestedArchetype === j.form.archetypeId ? `I guessed this from ${j.workspace.role}. Swap it if I’m off.` : "Go with the closest. Your official role doesn’t change.",
    week: "This is a proposal. An administrator reviews it before anything official changes.",
    privacy: `Read this one slowly. Setup needs your agreement, so ask ${firstName(j.workspace.managers[0] ?? "") || "an administrator"} anything first.`,
  };
  const body = at === "you" ? <You j={j} /> : at === "work" ? <Work j={j} /> : at === "week" ? <Week j={j} /> : <Privacy j={j} />;
  return <main className="as-tray">
    <header className="as-tray-top"><nav aria-label="Parts"><ol>{SETUP_STEPS.map((step) => { const now = step === at, done = j.done.includes(step); return <li key={step}><button type="button" aria-current={now ? "step" : undefined} data-state={now ? "now" : done ? "done" : "next"} disabled={j.submitting} onClick={() => j.move(step)}><i aria-hidden="true" data-part={step}>{done && <Check size={13} strokeWidth={4} />}</i>{PART[step].short}<span className="sr-only">{done ? ", placed" : now ? ", open" : ", still to place"}</span></button></li>; })}</ol></nav></header>
    <form onSubmit={(event) => { event.preventDefault(); j.confirm(); }}>
      <div className="as-tray-body" key={at}>
        {j.resumed && <p className="as-resumed" role="status"><b>Welcome back.</b> The parts you placed are still on the board.</p>}
        <h1 data-step-heading tabIndex={-1}>{PART[at].title}</h1>
        <p className="as-says">{narrow && <Otto />}<span>{says[at]}</span></p>
        {body}
        {j.submitError && <p className="f-problem" role="alert">{j.submitError}</p>}
        <button type="button" className="b-text as-out" onClick={() => j.restart()}><LogOut size={14} aria-hidden="true" /> Sign out of {j.workspace.name.length > 24 ? "this workspace" : j.workspace.name}</button>
      </div>
      <footer><SaveNote j={j} /><button type="submit" className="b-main" disabled={j.submitting || j.save === "conflict"}>{j.submitting && <i className="f-busy" aria-hidden="true" />}{j.submitting ? "Saving your setup" : at === "privacy" ? (left.length ? "Agree and place" : "Agree and finish") : left.length ? "Place it" : "Place it and finish"}</button></footer>
    </form>
  </main>;
}

function You({ j }: { j: Journey }) {
  const { form, workspace } = j;
  const row = (label: string, value: string | null, empty = "Not set yet") => <div><dt>{label}</dt><dd data-empty={!value || undefined}>{value || empty}</dd></div>;
  const gaps = !workspace.role || !workspace.teams.length || !workspace.managers.length || !workspace.worktivity;
  return <>
    <label className="as-field"><b>Name</b><input data-field="name" autoComplete="off" spellCheck={false} maxLength={80} placeholder="What people call you" value={form.name} {...invalid(j, "name")} onChange={(event) => j.patch({ name: event.target.value })} /></label>
    <Problem j={j} field="name" />
    <section className="as-given"><h2>Came with the kit from {workspace.name}</h2><dl>{row("Work email", form.email)}{row("Official role", workspace.role)}{row(workspace.teams.length > 1 ? "Teams" : "Team", workspace.teams.join(", "))}{row(workspace.managers.length > 1 ? "Managers" : "Manager", workspace.managers.join(", "))}{row("Worktivity", workspace.worktivity ? "Connected" : "", "Not connected to you yet")}</dl>
      {gaps && <p className="as-fine">You can finish without these. An administrator adds them.</p>}<SomethingWrong j={j} /></section>
  </>;
}

function Work({ j }: { j: Journey }) {
  const { form, archetype } = j;
  const [draft, setDraft] = useState("");
  const [kind, setKind] = useState<"responsibility" | "deliverable" | "evidence">("responsibility");
  const items = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (j.problem?.field === "items" && items.current) items.current.open = true; }, [j.problem]);
  const add = () => { j.addItem(kind, draft); setDraft(""); };
  return <>
    <div className="as-kinds" role="radiogroup" aria-label="Kind of work" data-field="archetype" onKeyDown={rove}>{ARCHETYPES.map((entry, index) => { const on = entry.id === form.archetypeId; return <button key={entry.id} type="button" role="radio" aria-checked={on} title={entry.description} tabIndex={on || (!archetype && !index) ? 0 : -1} onClick={() => j.chooseArchetype(entry.id)}>{entry.name}</button>; })}</div>
    <Problem j={j} field="archetype" />
    {archetype && (archetype.id === "custom" ? <label className="as-field"><b>Describe it in a few words</b><input data-field="customRole" value={form.customRole} placeholder="Event production, translation" {...invalid(j, "customRole")} onChange={(event) => j.patch({ customRole: event.target.value })} /></label>
      : <section><h2 id="as-spec">Mostly</h2><div className="as-chips" role="group" aria-labelledby="as-spec" data-field="specialty">{archetype.specialties.map((entry) => { const on = form.specialtyIds.includes(entry.id); return <button key={entry.id} type="button" aria-pressed={on} onClick={() => j.toggle("specialtyIds", entry.id)}>{on ? <Check size={14} strokeWidth={3.5} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}{entry.name}</button>; })}</div></section>)}
    <Problem j={j} field="customRole" /><Problem j={j} field="specialty" />
    {archetype && <details className="as-listens" ref={items}><summary><span><b>Otto listens for {form.items.length} {form.items.length === 1 ? "thing" : "things"}</b><small>In your updates. None of it becomes a task.</small></span><Plus size={18} aria-hidden="true" /></summary>
      <div data-field="items"><Problem j={j} field="items" />
        {(["responsibility", "deliverable", "evidence"] as const).map((each) => <section key={each}><h3>{KIND_LABEL[each]}</h3><ul>{form.items.filter((item) => item.kind === each).map((item) => <li key={item.id}>{item.label}<button type="button" aria-label={`Remove ${item.label}`} onClick={() => j.dropItem(item)}><X size={14} aria-hidden="true" /></button></li>)}{form.removed.filter((item) => item.kind === each).map((item) => <li key={item.id} data-off><span>{item.label}</span><button type="button" aria-label={`Put back ${item.label}`} onClick={() => j.keepItem(item)}>Put back</button></li>)}</ul></section>)}
        <div className="as-add"><select aria-label="Add to" value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>{(["responsibility", "deliverable", "evidence"] as const).map((each) => <option key={each} value={each}>{KIND_LABEL[each]}</option>)}</select><input aria-label="Add your own" placeholder="Add your own" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} /><button type="button" disabled={!draft.trim()} onClick={add}>Add</button></div></div></details>}
  </>;
}

function Dial({ j, name, label }: { j: Journey; name: "start" | "end"; label: string }) {
  const nudge = (by: number) => j.patch({ [name]: clock((minutes(j.form[name]) ?? (name === "start" ? 540 : 1020)) + by) });
  return <div className="as-dial"><label htmlFor={`as-${name}`}>{label}</label><div><button type="button" aria-label={`${label} 30 minutes earlier`} onClick={() => nudge(-30)}><Minus size={17} /></button><input id={`as-${name}`} type="time" value={j.form[name]} {...invalid(j, "hours")} onChange={(event) => j.patch({ [name]: event.target.value })} /><button type="button" aria-label={`${label} 30 minutes later`} onClick={() => nudge(30)}><Plus size={17} /></button></div></div>;
}

function Week({ j }: { j: Journey }) {
  const { form } = j;
  return <>
    <section><h2 id="as-days">Working days</h2><div className="as-days" role="group" aria-labelledby="as-days" data-field="days">{[1, 2, 3, 4, 5, 6, 0].map((day) => <button key={day} type="button" aria-pressed={form.days.includes(day)} aria-label={DAY_NAMES[day]} onClick={() => j.toggle("days", day)}>{DAY_NAMES[day]!.slice(0, 2)}</button>)}</div><Problem j={j} field="days" /></section>
    <fieldset className="as-arrange"><legend>Hours</legend><div>{(["scheduled", "flexible"] as const).map((kind) => <label key={kind}><input type="radio" name="as-kind" checked={form.arrangement === kind} onChange={() => j.patch(kind === "flexible" ? { arrangement: kind } : { arrangement: kind, start: form.start || "09:00", end: form.end || "17:00" })} /><span>{kind === "scheduled" ? "Set hours" : "Flexible"}</span></label>)}</div>
      {form.arrangement === "scheduled" ? <div className="as-dials" data-field="hours"><Dial j={j} name="start" label="Start" /><Dial j={j} name="end" label="Finish" /></div> : <p className="as-fine">No start, end or target. On those days, you decide when.</p>}<Problem j={j} field="hours" />
      <p className="as-fine">Breaks come from Worktivity, so there’s nothing to enter.</p></fieldset>
    <TimezonePicker j={j} value={form.timezone} onChange={(timezone) => j.patch({ timezone })} />
    <div className="as-switches"><Switch checked={form.notifications} onChange={(notifications) => j.patch({ notifications })} detail="Work prompts, check-ins and end-of-day review">Desktop notifications</Switch><Switch checked={form.voice} onChange={(voice) => j.patch({ voice })} detail="Talk to Otto instead of typing">Voice updates</Switch></div>
  </>;
}

function Privacy({ j }: { j: Journey }) {
  const { form } = j;
  return <div className="as-terms">
    <h2>Work OS keeps</h2><ul>{COLLECTED.map((entry) => <li key={entry}>{entry}</li>)}</ul>
    <h2>What it’s for</h2><p>{POLICY.purpose}</p><p>{POLICY.assurance}</p>
    <h2>Screenshots</h2><p>Sampled Worktivity screenshots are analysed as neutral activity context.</p><p>{POLICY.payroll}</p><p>{POLICY.retention}</p><p>{POLICY.sensitive}</p><p>{POLICY.limitation}</p>
    <label className="as-field"><b>Apps or sites to leave out <small>Optional</small></b><input value={form.exclusions} placeholder="Banking, personal email, health portals" onChange={(event) => j.patch({ exclusions: event.target.value })} /></label>
    <div className="as-consent" data-field="consent"><label><input type="checkbox" checked={form.consent} {...invalid(j, "consent")} onChange={(event) => j.patch({ consent: event.target.checked })} /><i aria-hidden="true"><Check size={20} strokeWidth={4} /></i><span>{POLICY.consent}</span></label><small>Policy {POLICY.version}</small><Problem j={j} field="consent" /></div>
  </div>;
}

function Built({ j }: { j: Journey }) {
  return <main className="as-built">
    <h1 data-step-heading tabIndex={-1}>That’s your day, built.</h1>
    <div role="status"><b>{j.attendance.title}</b><p>{j.attendance.body}</p></div>
    <button type="button" className="b-main" disabled={j.entering} onClick={j.enter}>{j.entering && <i className="f-busy" aria-hidden="true" />}{j.entering ? "Opening your workspace" : "Open My Day"}</button>
  </main>;
}
