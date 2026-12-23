import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { flushSync } from "react-dom";
import { ArrowUp } from "lucide-react";
import "./assembly2.css";
import { AdvancedConnection, ConnectActions, SignInSteps, useDeparting, useSize, useStepFocus } from "../fields";
import { FAILURE_COPY, firstName, initials, minutes, type Journey, type SetupStep } from "../journey";
import type { MascotMoment, MascotPose } from "../../mascotTypes";
import { Otto } from "../otto";
import { PART_IDS, clamp, hole, plan, type PartId, type Rect } from "./geometry";
import { Drawing, PART_NAME, PartFace, Printed, Rail } from "./parts";
import { Sheet } from "./sheets";
import { Stage, type Nodes } from "./stage";
import { InHand } from "./tools";
import { useSuggestions } from "./useSuggestions";
import { setSound, sound } from "./sound";

/**
 * Assembly 2.0. My Day starts as a drawing. Each answer turns one part of it into
 * the real thing: Otto carries it over on his head and stomps it in, or the
 * person drops it in by hand, and the light over the table warms. At the end the
 * finished board is stood up and becomes the page, with Otto in the corner where
 * he will be from tomorrow.
 */
const isPart = (step: string): step is PartId => PART_IDS.includes(step as PartId);

export default function Assembly2({ j }: { j: Journey }) {
  const [root, { width: w, height: h }] = useSize<HTMLDivElement>();
  useStepFocus(j, root);
  const reduced = document.documentElement.dataset.motion === "reduced";
  const active = isPart(j.step) ? j.step : null, ready = j.step === "ready", { phase } = j.auth;
  const sheet = active === "privacy" ? Math.round(clamp(w * 0.68, 480, 900)) : Math.round(clamp(w * 0.43, 400, 580));
  const onShift = j.scenario.attendance === "active" || j.scenario.attendance === "paused";
  const p = useMemo(() => plan(j.step, w, h, sheet, onShift), [j.step, w, h, sheet, onShift]);
  const { rects } = p;

  const [landed, setLanded] = useState<PartId[]>([]);
  const [near, setNear] = useState<PartId | null>(null);
  const [mood, setMood] = useState<MascotPose | MascotMoment | null>(null);
  const [ending, setEnding] = useState<"" | "lift" | "raise" | "live">("");
  const [over, setOver] = useState(j.step === "myday");
  const [dragging, setDragging] = useState<"" | "part" | "otto" | "tab">("");
  const [hour, setHour] = useState<number | null>(null);
  const [noisy, setNoisy] = useState(false);
  const moodTimer = useRef(0);
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(j); latest.current = j;

  // Otto's place in the corner is empty until he jumps into it.
  const seat = (taken: boolean) => { const art = frame.current?.contentDocument?.querySelector<SVGElement>(".conversation-launcher .chat-mascot-art"); if (taken) art?.style.removeProperty("opacity"); else art?.style.setProperty("opacity", "0.14"); };
  const finish = useRef(() => {});
  const [stage] = useState(() => new Stage({
    land: (id) => setLanded((now) => (now.includes(id) ? now : [...now, id])),
    near: setNear,
    mood: (pose, ms = 700) => { window.clearTimeout(moodTimer.current); setMood(pose); moodTimer.current = window.setTimeout(() => setMood(null), ms); },
    settle: (at) => {
      if (at === "live") setEnding("live");
      if (at === "home") { seat(true); const launcher = frame.current?.contentDocument?.querySelector<HTMLElement>(".conversation-launcher"); launcher?.animate([{ transform: "none" }, { transform: "translateY(7px) scale(1.02, .94)", offset: 0.24 }, { transform: "translateY(-3px) scale(.99, 1.03)", offset: 0.58 }, { transform: "none" }], { duration: 420, easing: "ease-out" }); }
      if (at === "done") finish.current();
    },
  }, reduced));
  stage.reduced = reduced;

  /* Everything the director moves */
  const nodes = useRef<Omit<Partial<Nodes>, "parts" | "shadows"> & { parts: Partial<Record<PartId, HTMLElement>>; shadows: Partial<Record<PartId, HTMLElement>>; strokes: SVGPathElement[] }>({ parts: {}, shadows: {}, strokes: [] });
  const keep = (key: keyof Nodes) => (node: never) => { if (node) (nodes.current as Record<string, unknown>)[key] = node; };
  useLayoutEffect(() => { if (over) return; stage.attach(nodes.current as Nodes); return () => stage.detach(); }, [stage, over]);
  useLayoutEffect(() => { if (!over) stage.cue({ step: j.step, phase, done: j.done, submitting: j.submitting, plan: p }); }, [stage, over, j.step, phase, j.done, j.submitting, p]);

  /* The ending */
  finish.current = () => {
    // The finished page takes over first. Clearing the stage before that would
    // show the drawn board again for one frame.
    flushSync(() => { setEnding(""); setOver(true); if (j.step !== "myday") j.move("myday"); });
    stage.end(); nodes.current.day?.removeAttribute("style"); seat(true);
    frame.current?.focus();
  };
  const isOpen = j.step === "myday";
  useEffect(() => {
    if (!isOpen) { setOver(false); return; }
    if (!ending) { setOver(true); const id = setTimeout(() => frame.current?.focus(), 60); return () => clearTimeout(id); }
  }, [isOpen, ending]);
  const open = () => {
    if (j.entering || ending === "raise" || ending === "live") return;
    j.enter();
    if (reduced) return;
    setEnding("raise");
    const doc = frame.current?.contentDocument;
    const box = (query: string): Rect | null => { const r = doc?.querySelector(query)?.getBoundingClientRect(); return r?.width ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; };
    const band = box(".workday-band"), focus = box(".day-focus-strip"), corner = box(".conversation-launcher"), mark = box(".conversation-launcher .chat-mascot-art"), next = box(".up-next");
    const zones = { you: box(".mast-actions") ?? hole(rects, "you"), work: next ? { ...next, h: next.h + 160 } : hole(rects, "work"), week: band && focus ? { ...band, h: focus.y + focus.h - band.y } : hole(rects, "week"), privacy: corner ?? hole(rects, "privacy") };
    // The board is the page only when both were laid out at this window's size.
    const match = Boolean(band && focus && corner) && rects.width === w && rects.height === h;
    seat(false);
    stage.finale(zones, match, mark ?? { x: w - 58, y: h - 76, w: 42, h: 42 });
  };
  const playing = ending === "raise" || ending === "live";
  useEffect(() => {
    if (!playing) return;
    const skip = (event: Event) => { if (event instanceof KeyboardEvent && (event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.key === "Shift")) return; if ((event.target as Element | null)?.closest?.(".a2-chrome, .dev")) return; event.preventDefault(); finish.current(); };
    const id = setTimeout(() => { window.addEventListener("keydown", skip); window.addEventListener("pointerdown", skip); }, 260);
    return () => { clearTimeout(id); window.removeEventListener("keydown", skip); window.removeEventListener("pointerdown", skip); };
  }, [playing]);

  /* Light: blueprint, then a sunrise that gets one part warmer at a time */
  const shown = landed.filter((id) => ready || isOpen || j.done.includes(id));
  const level = j.step === "connect" ? (phase === "connected" ? 1 : 0) : (ready || isOpen) && shown.length === 4 ? 5 : Math.min(4, 1 + shown.length);
  const [washes, setWashes] = useState([{ level, x: 0, y: 0, id: 0 }]);
  useLayoutEffect(() => { setWashes((now) => (now[now.length - 1]!.level === level ? now : [now[now.length - 1]!, { level, x: stage.origin[0] || w / 2, y: stage.origin[1] || h / 2, id: now[now.length - 1]!.id + 1 }])); }, [level, stage, w, h]);
  const { start, end, arrangement } = j.form, from = minutes(start), to = minutes(end);
  const noon = active === "week" && arrangement === "scheduled" && from !== null && to !== null ? (from + (to > from ? to : to + 1440)) / 120 : [13, 8, 9.5, 11.5, 13, 14][level]!;
  useEffect(() => { stage.daylight(hour ?? noon); }, [stage, hour, noon]);

  const ideas = useSuggestions(j);

  /* Otto notices answers */
  const { name, archetypeId, specialtyIds, days, exclusions, consent } = j.form;
  const nudges = useRef(0);
  useEffect(() => { nudges.current += 1; if (nudges.current > 2) stage.nudge(nudges.current % 2 ? 1 : -1); }, [stage, name, archetypeId, specialtyIds, days, exclusions, consent, arrangement]);
  const held = useRef(archetypeId);
  useEffect(() => { if (held.current !== archetypeId) { held.current = archetypeId; if (archetypeId) stage.catchTool(); } }, [stage, archetypeId]);
  useEffect(() => { if (hour !== null) sound.tick(); }, [hour]);

  const place = useCallback((byHand: boolean) => {
    const id = latest.current.step as PartId;
    stage.pressed = id; stage.dropped = byHand ? id : null;
    if (!latest.current.confirm()) stage.putBack(id, true);
  }, [stage]);

  /* Hands: a part can be picked up from Otto, or from the table */
  const stagePoint = (event: { clientX: number; clientY: number }) => { const box = root.current!.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top] as const; };
  const follow = (event: PointerEvent<HTMLElement>, what: "part" | "otto" | "tab", on: { start: () => boolean; move: (x: number, y: number) => void; end: (moved: boolean, cancelled: boolean) => void }) => {
    if (event.button || j.submitting || playing) return;
    const node = event.currentTarget, first = stagePoint(event); let moved = false;
    node.setPointerCapture(event.pointerId);
    const move = (next: globalThis.PointerEvent) => {
      const [x, y] = stagePoint(next);
      if (!moved && Math.hypot(x - first[0], y - first[1]) > 6) { moved = on.start(); setDragging(moved ? what : ""); }
      if (moved) on.move(x, y);
    };
    const done = (last: globalThis.PointerEvent) => { node.removeEventListener("pointermove", move); node.removeEventListener("pointerup", done); node.removeEventListener("pointercancel", done); setDragging(""); const cancelled = last.type === "pointercancel"; if (!cancelled || moved) on.end(moved, cancelled); };
    node.addEventListener("pointermove", move); node.addEventListener("pointerup", done); node.addEventListener("pointercancel", done);
  };
  const holdPart = (event: PointerEvent<HTMLElement>, id: PartId) => {
    if (!active) return;
    const [x, y] = stagePoint(event);
    follow(event, "part", {
      start: () => { if (latest.current.step !== id) flushSync(() => latest.current.move(id)); return stage.grab(id, x, y); },
      move: (nx, ny) => stage.drag(nx, ny),
      end: (moved, cancelled) => { if (cancelled) return stage.letGo(); if (!moved) { if (latest.current.step !== id) latest.current.move(id); else stage.nudge(1); return; } if (stage.drop() === "fits") place(true); },
    });
  };
  const holdOtto = (event: PointerEvent<HTMLElement>) => {
    if (reduced) return;
    const [x, y] = stagePoint(event);
    follow(event, "otto", { start: () => { stage.pickUp(x, y); return true; }, move: (nx, ny) => stage.carry(nx, ny), end: (moved) => { if (!moved) stage.pickUp(x, y); stage.putDown(moved); } });
  };
  const holdTab = (event: PointerEvent<HTMLElement>) => {
    const y0 = stagePoint(event)[1];
    follow(event, "tab", { start: () => { if (reduced) return false; setEnding("lift"); stage.startLift(); return true; }, move: (_, y) => stage.liftTo((y0 - y) / (h * 0.36)), end: (moved, cancelled) => { if (!moved) return open(); if (stage.endLift(cancelled)) open(); else setEnding(""); } });
  };

  // Nothing about the person is known, or shown, before the workspace answers.
  const kit: Journey = j.step === "connect" ? { ...j, archetype: null, workspace: { ...j.workspace, role: "Your role" }, form: { ...j.form, name: "", archetypeId: "", specialtyIds: [], days: [], start: "", end: "" } } : j;
  const moment = mood === "lift" || mood === "greet" || mood === "farewell" || mood === "recap" ? mood : null;
  const pose: MascotPose = (moment ? null : mood as MascotPose | null) ?? (active === "work" && (ideas.names === "waiting" || ideas.details === "waiting") ? "think" : j.step === "connect" && phase === "failed" ? "recover" : active === "week" && !days.length ? "sleep" : "idle");
  const inHand = j.step === "connect" ? (phase === "connected" ? null : "pencil") : active === "work" && archetypeId ? archetypeId : null;
  const page = active && <Sheet key={active} j={j} ideas={ideas} at={active} place={() => place(false)} noisy={noisy} setNoisy={() => { setSound(!noisy); setNoisy(!noisy); if (!noisy) sound.note(2); }} />;
  const leaving = useDeparting(j.step, page, 460);
  const dayTheme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  const showDay = active === "privacy" || ready || isOpen;

  return <div className="a2" ref={root} data-step={j.step} data-level={level} data-phase={phase} data-narrow={p.narrow || undefined} data-ending={ending || undefined} data-over={over || undefined} data-dragging={dragging || undefined}
    style={{ "--sheet-w": `${sheet}px`, "--mat-w": `${p.mat}px`, "--mat-h": `${p.matH}px` } as CSSProperties}>
    {!over && <>
      <div className="a2-table" aria-hidden="true">{washes.map((wash) => <i key={wash.id} className="a2-wash" data-level={wash.level} style={{ "--x": `${wash.x}px`, "--y": `${wash.y}px` } as CSSProperties} />)}
        <i className="a2-grid" /><div className="a2-light" ref={keep("light")}>{[0, 1, 2, 3, 4, 5].map((pane) => <i key={pane} />)}</div></div>
      <div className="a2-scene" aria-hidden="true" ref={keep("scene")}>
        <div className="a2-board" ref={keep("board")} style={{ width: rects.width, height: rects.height, marginLeft: -rects.width / 2, marginTop: -rects.height / 2 }}>
          <div className="a2-film" data-full={shown.length === 4 || undefined}><Drawing rects={rects} refs={(i, node) => { if (node) nodes.current.strokes[i] = node; }} /></div>
          <div className="a2-paper is-rail" data-on={shown.includes("you") || undefined}><Rail rects={rects} name={j.form.name} lit={shown.includes("work")} /></div>
          {PART_IDS.map((id) => { const s = rects.sheets[id], r = hole(rects, id), on = shown.includes(id), x = on ? s : r;
            return <div key={id} className="a2-paper" data-on={on || undefined} style={{ clipPath: `inset(${x.y}px ${rects.width - x.x - x.w}px ${rects.height - x.y - x.h}px ${x.x}px round ${on ? 2 : 14}px)` }}><Printed id={id} rects={rects} /></div>; })}
          {j.step !== "connect" && PART_IDS.map((id) => { const r = hole(rects, id); return <div key={id} className="a2-hole" data-id={id} data-now={id === active || undefined} data-near={near === id || undefined} data-done={j.done.includes(id) || undefined} style={{ left: r.x, top: r.y, width: r.w, height: r.h }}><span>{PART_NAME[id]}</span></div>; })}
          {PART_IDS.map((id) => { const r = rects.parts[id]; return <div key={id} className="a2-shade" ref={(node) => { if (node) nodes.current.shadows[id] = node; }} style={{ left: r.x, top: r.y, width: r.w, height: r.h }} />; })}
          {PART_IDS.map((id) => { const r = rects.parts[id]; return <div key={id} className="a2-part" ref={(node) => { if (node) nodes.current.parts[id] = node; }} data-part={id} data-now={id === active || undefined} data-seated={(ready || isOpen || (j.done.includes(id) && id !== active)) || undefined} style={{ left: r.x, top: r.y, width: r.w, height: r.h }} onPointerDown={(event) => holdPart(event, id)}><PartFace id={id} j={kit} live={id === active && !j.submitting && !reduced} hours={{ onHour: setHour, onTip: (by) => stage.tip(by) }} /></div>; })}
        </div>
      </div>
      <div className="a2-lamp" aria-hidden="true" ref={keep("lamp")} />
      <div className="a2-tab" aria-hidden="true" ref={keep("tab")} hidden={!ready || playing}><i onPointerDown={holdTab}><ArrowUp size={20} strokeWidth={3} />Lift</i></div>
      <div className="a2-otto-shadow" aria-hidden="true" ref={keep("ottoShadow")} />
    </>}
    <div className="a2-day" ref={keep("day")}>{showDay && <iframe ref={frame} title="My Day, sample workspace" src={`../my-day/?${new URLSearchParams({ "preview-state": onShift ? "active" : "pre-shift", theme: dayTheme, who: initials(j.form.name), name: j.form.name })}`} tabIndex={over ? 0 : -1} aria-hidden={!over} />}</div>
    {!over && <>
      <svg className="a2-ribbon" aria-hidden="true" ref={keep("ribbon")}><path stroke="#ff643a" /><path stroke="#ffc94d" /><path stroke="#344fe4" /></svg>
      <div className="a2-otto" aria-hidden="true" ref={keep("otto")} onPointerDown={holdOtto}><Otto pose={pose} moment={moment} watch={!reduced} /><InHand item={inHand} /></div>
      <div className="a2-bits" aria-hidden="true" ref={keep("bits")} />
      {j.step === "connect" && <Start j={j} />}
      {leaving?.node && <div className="a2-sheet is-leaving" data-part={leaving.step} inert>{leaving.node}</div>}
      {active && <div className="a2-sheet" key={active} data-part={active} data-left={4 - j.done.length}>{page}</div>}
      {ready && <Built j={j} open={open} away={ending !== ""} />}
      {playing && <button type="button" className="a2-skip" autoFocus onClick={() => finish.current()}>Skip</button>}
      {playing && <p className="sr-only" role="status">Opening My Day</p>}
    </>}
  </div>;
}

function Start({ j }: { j: Journey }) {
  const { phase, failure } = j.auth, waiting = phase === "waiting" || phase === "finishing", who = firstName(j.form.name);
  const copy = phase === "failed" ? FAILURE_COPY[failure!]
    : phase === "connected" ? { title: `All here${who ? `, ${who}` : ""}.`, body: "This computer is connected. Your parts are on the table." }
    : waiting ? { title: "Fetching your parts.", body: "Sign in and approve this computer in your browser." }
    : j.notice ? { title: "Came loose.", body: j.notice }
    : { title: "", body: "Your workday is still a drawing. Connect your workspace, and Otto will help you build it in four parts. Most of them arrive filled in." };
  return <main className="a2-start">
    <h1 data-step-heading tabIndex={-1} key={copy.title}>{copy.title || <>Some <em>assembly</em> required.</>}</h1>
    <p role={phase === "idle" ? undefined : "status"}>{copy.body}</p>
    {waiting && <SignInSteps j={j} />}
    <ConnectActions j={j} />
    {(phase === "idle" || phase === "failed") && <AdvancedConnection />}
  </main>;
}

function Built({ j, open, away }: { j: Journey; open: () => void; away: boolean }) {
  return <main className="a2-built" inert={away} data-away={away || undefined}>
    <h1 data-step-heading tabIndex={-1}>That’s your day, built.</h1>
    <div role="status"><b>{j.attendance.title}</b><p>{j.attendance.body}</p></div>
    <button type="button" className="b-main" disabled={j.entering} onClick={open}>{j.entering && <i className="f-busy" aria-hidden="true" />}{j.entering ? "Opening your workspace" : "Open My Day"}</button>
  </main>;
}
export type { SetupStep };
