/**
 * Paper Trail onboarding studies. Development only: opened from
 * onboarding-studio/<concept>/, never an input of the production build.
 */
import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Check, ChevronDown, Minus, SlidersHorizontal, Square, X } from "lucide-react";
import "../welcome/base.css";
import "./studio.css";
import { PERSONAS, initials, useJourney, type AuthFailure, type Form, type Journey, type PersonaId, type Scenario, type StepId } from "./journey";
import Edition from "./edition/Edition";
import Arrival from "./arrival/Arrival";
import Assembly from "./assembly/Assembly";
import { AdminReveal, Assembly2, Reveal } from "./scenes";
import TitleBar from "./TitleBar";

const CONCEPTS = {
  edition: { title: "First Edition", path: "first-edition", Component: Edition },
  arrival: { title: "Arrival", path: "arrival", Component: Arrival },
  assembly: { title: "Assembly", path: "assembly", Component: Assembly },
  assembly2: { title: "Assembly 2.0", path: "assembly-2", Component: Assembly2 },
  reveal: { title: "Redesign reveal", path: "reveal", Component: Reveal },
  desk: { title: "Admin reveal", path: "reveal-admin", Component: AdminReveal },
} as const;
type ConceptId = keyof typeof CONCEPTS;
const concept = (document.body.dataset.concept as ConceptId) in CONCEPTS ? (document.body.dataset.concept as ConceptId) : "edition";
/** These draw the app's title bar and end inside My Day themselves. */
const table = concept === "assembly2" || concept === "reveal" || concept === "desk";
/** The welcomes for people whose setup is finished. The page the app opens on picks one. */
const welcome = concept === "reveal" || concept === "desk";
const params = new URLSearchParams(location.search);
const root = document.documentElement;
root.classList.add("wl");
root.dataset.motion = params.get("motion") === "reduced" || matchMedia("(prefers-reduced-motion: reduce)").matches ? "reduced" : "full";
root.style.setProperty("--text-scale", params.get("text") === "medium" ? "1.15" : "1");

/** Rewrites one query value and reloads, so every state has a shareable URL. */
function visit(changes: Record<string, string | null>, path?: string) {
  const next = new URLSearchParams(location.search);
  for (const [key, value] of Object.entries(changes)) { if (value === null) next.delete(key); else next.set(key, value); }
  location.href = `${path ? `../${path}/` : location.pathname}${next.size ? `?${next}` : ""}`;
}

/** Appearance changes in place, so the answers on screen survive it. */
function dress(key: "theme" | "motion" | "text", value: string | null) {
  if (key === "theme") root.dataset.theme = value ?? "light";
  if (key === "motion") root.dataset.motion = value ?? "full";
  if (key === "text") root.style.setProperty("--text-scale", value === "medium" ? "1.15" : "1");
  const next = new URLSearchParams(location.search);
  if (value === null) next.delete(key); else next.set(key, value);
  history.replaceState(null, "", `${location.pathname}${next.size ? `?${next}` : ""}`);
}
const CLEARED: Partial<Record<StepId, Partial<Form>>> = {
  you: { name: "" },
  work: { archetypeId: "", customRole: "", specialtyIds: [], offered: [], offeredFor: "", draftedFor: "", items: [], removed: [] },
  week: { days: [], start: "", end: "", timezone: "" },
  privacy: { exclusions: "", consent: false },
};

/** Stand-in for the employee's browser. It sits outside the design on purpose
 *  and mirrors what app.wrazyhq.com shows during device approval. */
function SimulatedBrowser({ j }: { j: Journey }) {
  const [open, setOpen] = useState(true);
  const phase = j.auth.phase;
  useEffect(() => { if (phase === "waiting") setOpen(true); }, [phase]);
  useEffect(() => {
    const reopen = () => setOpen(true);
    window.addEventListener("studio:reopen-browser", reopen);
    return () => window.removeEventListener("studio:reopen-browser", reopen);
  }, []);
  if (params.get("browser") === "off" || !open || (phase !== "waiting" && phase !== "finishing")) return null;
  const approved = phase === "finishing";
  return <aside className="sim" aria-label="Simulated browser, part of the prototype">
    <header><i /><i /><i /><span>app.wrazyhq.com</span><button type="button" aria-label="Close browser tab" onClick={() => setOpen(false)}><X size={14} /></button></header>
    <div>
      <small>Simulated browser</small>
      <h2>{approved ? "Device authorized" : "Authorize this device"}</h2>
      <p>{approved ? "Returning to Work OS on this computer." : <>Signed in as {j.form.email}. Work OS Companion can read and update your workday in <b>{j.workspace.name}</b>.</>}</p>
      {approved ? <span className="sim-ok"><Check size={14} strokeWidth={3} /> Approved for this PC</span> : <button type="button" className="sim-go" onClick={j.approve}>Authorize device</button>}
    </div>
  </aside>;
}

const STEPS: [StepId, string][] = [["connect", "Connect"], ["you", "You"], ["work", "Work"], ["week", "Week"], ["privacy", "Privacy"], ["ready", "Ready"], ["myday", "My Day"]];
const REVEAL_STEPS: typeof STEPS = [["connect", "Old page"], ["ready", "Check setup"], ["you", "You"], ["work", "Work"], ["week", "Week"], ["privacy", "Privacy"], ["myday", "My Day"]];
const DESK_STEPS: typeof STEPS = [["connect", "Old page"], ["ready", "What moved"], ["myday", "Overview"]];
/** Only people whose setup is finished see the reveal. */
const SET_UP: PersonaId[] = ["new", "long", "flexible"];
const AUTH_STATES: [string, () => Parameters<Journey["stageAuth"]>][] = [
  ["Opening", () => ["opening"]], ["Waiting", () => ["waiting"]], ["Waiting too long", () => ["waiting", null, true]], ["Connected", () => ["connected"]],
  ...(["browser", "expired", "mismatch", "server", "offline", "cancelled"] as AuthFailure[]).map((failure): [string, () => Parameters<Journey["stageAuth"]>] => [{ browser: "Browser blocked", expired: "Expired", mismatch: "Old request", server: "Didn’t finish", offline: "Offline", cancelled: "Stopped" }[failure], () => ["failed", failure]]),
];

function Controls({ j, close, redraw }: { j: Journey; close: () => void; redraw: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { panel.current?.focus(); }, []);
  const pick = <K extends keyof Scenario>(key: K, label: string, options: [Scenario[K], string][], restart = false) => <label>{label}
    <select value={j.scenario[key]} onChange={(event) => { const value = event.target.value as Scenario[K]; if (restart) j.restart({ [key]: value } as Partial<Scenario>); else j.setScenario({ [key]: value } as Partial<Scenario>); }}>
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select></label>;
  const dark = root.dataset.theme === "dark", reduced = root.dataset.motion === "reduced", larger = root.style.getPropertyValue("--text-scale") === "1.15";
  return <div className="dev" ref={panel} tabIndex={-1} role="dialog" aria-label="Prototype controls" onKeyDown={(event) => { if (event.key === "Escape") close(); }}>
    <header><b>Prototype controls</b><button type="button" aria-label="Close prototype controls" onClick={close}><X size={16} /></button></header>
    <p>{table && concept !== "desk" ? "Everything here is simulated except suggestions for a role you describe yourself. Those send your description and the specialties you pick to the AI service." : "Everything here is simulated. Nothing is sent or saved outside this tab."}</p>
    <section><h3>Direction</h3><div className="dev-row">{(Object.keys(CONCEPTS) as ConceptId[]).map((id) => <button key={id} type="button" aria-pressed={id === concept} onClick={() => visit({ step: null, at: null }, CONCEPTS[id].path)}>{CONCEPTS[id].title}</button>)}</div></section>
    <section><h3>Screen</h3><div className="dev-row">{(concept === "desk" ? DESK_STEPS : concept === "reveal" ? REVEAL_STEPS : STEPS).map(([id, label]) => <button key={id} type="button" aria-pressed={j.step === id} onClick={() => j.jump(id)}>{label}</button>)}</div></section>
    {!welcome && <section><h3>Connection</h3><div className="dev-row">{AUTH_STATES.map(([label, args]) => <button key={label} type="button" onClick={() => j.stageAuth(...args())}>{label}</button>)}<button type="button" onClick={() => visit({ notice: "expired", step: "connect", at: null })}>Session expired</button></div>
      {pick("auth", "When you connect", [["approve", "Works"], ["slow", "Takes too long"], ["browser", "Browser doesn’t open"], ["expired", "Approval expires"], ["mismatch", "Old request"], ["offline", "Offline"]])}</section>}
    {welcome && <section><h3>Work OS opens on</h3><div className="dev-row"><button type="button" aria-pressed={concept === "reveal"} onClick={() => visit({ step: null, queue: null }, "reveal")}>My Day</button><button type="button" aria-pressed={concept === "desk"} onClick={() => visit({ step: null }, "reveal-admin")}>Administration</button></div></section>}
    {concept === "desk" ? <section><h3>Data</h3><div className="dev-row"><button type="button" aria-pressed={!params.get("queue")} onClick={() => visit({ queue: null, step: null })}>Decisions waiting</button><button type="button" aria-pressed={params.get("queue") === "clear"} onClick={() => visit({ queue: "clear", step: null })}>Nothing waiting</button></div></section> : <section><h3>Data</h3>
      {pick("persona", "Employee", (concept === "reveal" ? SET_UP : (Object.keys(PERSONAS) as PersonaId[])).map((id) => [id, concept === "reveal" && id === "new" ? "Employee" : PERSONAS[id].label]), true)}
      {pick("save", "Saving", [["ok", "Works"], ["offline", "Offline"], ["conflict", "Changed elsewhere"]])}
      {concept !== "reveal" && pick("submit", "Finishing setup", [["ok", "Works"], ["fail", "Fails once"]])}
      {table && pick("suggest", "Role suggestions", [["live", "Live"], ["slow", "Slow"], ["fail", "Unavailable"]])}
      {pick("attendance", "Attendance", [["off_shift", "Not clocked in"], ["active", "Online"], ["paused", "On a break"], ["unknown", "Unavailable"]])}
      <div className="dev-row"><button type="button" disabled={!CLEARED[j.step]} onClick={() => j.patch(CLEARED[j.step] ?? {})}>Clear this step’s answers</button></div></section>}
    <section><h3>Appearance</h3><div className="dev-row">
      <button type="button" aria-pressed={dark} onClick={() => { dress("theme", dark ? "light" : "dark"); redraw(); }}>Dark</button>
      <button type="button" aria-pressed={reduced} onClick={() => { dress("motion", reduced ? null : "reduced"); redraw(); }}>Reduced motion</button>
      <button type="button" aria-pressed={larger} onClick={() => { dress("text", larger ? null : "medium"); redraw(); }}>Larger text</button></div></section>
    <footer><button type="button" onClick={() => { j.restart(); close(); }}>{welcome ? "Play it again" : "Restart onboarding"}</button><a href="../">Gallery</a></footer>
  </div>;
}

/** The real My Day preview with its own sample data, kept in a frame so its
 *  global styles and the studies never touch. Loaded ahead of the handoff. */
function MyDay({ j }: { j: Journey }) {
  const shown = j.step === "myday";
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => { if (shown) { const id = setTimeout(() => frame.current?.focus(), 900); return () => clearTimeout(id); } }, [shown]);
  if (j.step !== "ready" && !shown) return null;
  const src = `../my-day/?${new URLSearchParams({ "preview-state": j.scenario.attendance === "active" ? "active" : "pre-shift", theme: root.dataset.theme === "dark" ? "dark" : "light", who: initials(j.form.name), name: j.form.name })}`;
  return <iframe ref={frame} className="studio-day" title="My Day, sample workspace" src={src} tabIndex={shown ? 0 : -1} aria-hidden={!shown} />;
}

function Studio() {
  const j = useJourney(concept);
  const [controls, setControls] = useState(false);
  const [, setDressed] = useState(0);
  const opener = useRef<HTMLButtonElement>(null);
  const { Component } = CONCEPTS[concept];
  const closeControls = () => { setControls(false); opener.current?.focus(); };
  // The study stays mounted through its own exit, then leaves My Day alone.
  const [gone, setGone] = useState(j.step === "myday");
  useEffect(() => {
    if (j.step !== "myday") { setGone(false); return; }
    const id = setTimeout(() => setGone(true), root.dataset.motion === "reduced" ? 160 : 1500);
    return () => clearTimeout(id);
  }, [j.step]);
  const prototype = <button type="button" ref={opener} className="cap-dev" aria-label="Prototype" aria-expanded={controls} onClick={() => setControls(!controls)}><SlidersHorizontal size={13} aria-hidden="true" /><span>Prototype</span></button>;
  return <div className="studio" data-concept={concept} data-step={j.step}>
    {table ? <TitleBar j={j}>{prototype}</TitleBar> : <div className="cap"><span>Work OS <ChevronDown size={13} aria-hidden="true" /></span><b>{j.step === "connect" ? "Connect" : j.step === "myday" ? "My Day" : "Set up Work OS"}</b>
      {prototype}
      <span className="cap-win" aria-hidden="true"><Minus size={14} /><Square size={11} /><X size={15} /></span></div>}
    <div className="studio-stage">
      {/* Assembly 2.0 and the reveals build their ending out of My Day, so they keep the page themselves. */}
      {!table && <MyDay j={j} />}
      {(!gone || table) && <Component key={j.run} j={j} />}
      <SimulatedBrowser j={j} />
    </div>
    {controls && <Controls j={j} close={closeControls} redraw={() => setDressed((count) => count + 1)} />}
  </div>;
}

createRoot(document.getElementById("root")!).render(<StrictMode><Studio /></StrictMode>);
