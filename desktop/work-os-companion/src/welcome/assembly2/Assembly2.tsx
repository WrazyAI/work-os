import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ArrowUp } from "lucide-react";
import { isReduced, type Behind } from "../behind";
import { AdvancedConnection, ConnectActions, SignInSteps, useDeparting, useSize, useStepFocus } from "../fields";
import "./assembly2.css";
import { FAILURE_COPY, firstName, minutes, type Journey, type SetupStep } from "../setup";
import type { MascotMoment, MascotPose } from "../../mascotTypes";
import { Otto } from "../otto";
import { PART_IDS, clamp, hole, mediumText, plan, type PartId, type Rect } from "./geometry";
import { Drawing, PART_NAME, PartFace, Printed, Rail } from "./parts";
import { Sheet } from "./sheets";
import { Stage, type Nodes } from "./stage";
import { InHand } from "./tools";
import { useSuggestions } from "./useSuggestions";
import { setSound, sound } from "./sound";
import { Poster, oldPage } from "../reveal/poster";
import { Choice, LANDS, Poster as PosterSheet, Review, type Goal } from "../reveal/screens";

/**
 * Assembly 2.0. My Day starts as a drawing. Each answer turns one part of it into
 * the real thing: Otto carries it over on his head and stomps it in, or the
 * person drops it in by hand, and the light over the table warms. At the end the
 * finished board is stood up and becomes the page, with Otto in the corner where
 * he will be from tomorrow.
 *
 * `returning` is the same table for someone who already set up: the page they
 * know hangs in front of it, and their answers build the board by themselves.
 */
/** Where the launcher's face is, as the box of a head without a hat, which is
 *  how the last jump is measured. His winter hat makes the drawing taller. */
function markAt(behind: Behind): Rect | null {
  const art = behind.find<SVGSVGElement>(".conversation-launcher .chat-mascot-art"), box = art && behind.box(art), view = art?.viewBox?.baseVal;
  if (!box || !view?.width) return box;
  const unit = Math.min(box.w / view.width, box.h / view.height), w = 162 * unit, h = 118 * unit;
  return { x: box.x + (box.w - w) / 2, y: box.y + box.h / 2 + (60 - view.y - view.height / 2) * unit - h / 2, w, h };
}
const isPart = (step: string): step is PartId => PART_IDS.includes(step as PartId);

/** My Day is `behind` it, between two layers: the table, and Otto with what he throws. */
export default function Assembly2({ j, behind, page: myDay, returning = false, leaving: going = false, onSeen, onEnd }: { j: Journey; behind: Behind; page?: (seen: boolean) => ReactNode; returning?: boolean; /** Someone who needed only to sign in: their page is ready, so this goes. */ leaving?: boolean; onSeen?: () => void; onEnd?: () => void }) {
  const [root, { width: w, height: h }] = useSize<HTMLDivElement>();
  useStepFocus(j, root);
  const reduced = isReduced();
  const active = isPart(j.step) ? j.step : null, ready = j.step === "ready", { phase } = j.auth;
  const sheet = active === "privacy" ? Math.round(clamp(w * 0.68, 480, 900)) : Math.round(clamp(w * 0.43, 400, 580));
  const { onShift } = j;
  // Leaving for My Day keeps the camera of the screen it was left from.
  const sceneRef = useRef<string>("connect"); if (j.step !== "myday") sceneRef.current = returning && ready ? "review" : j.step;
  const scene = returning ? sceneRef.current : j.step;
  const medium = mediumText();
  const p = useMemo(() => plan(scene, w, h, sheet, onShift, medium), [scene, w, h, sheet, onShift, medium]);
  const { rects } = p;

  const [landed, setLanded] = useState<PartId[]>([]);
  const [near, setNear] = useState<PartId | null>(null);
  const [mood, setMood] = useState<MascotPose | MascotMoment | null>(null);
  const [ending, setEnding] = useState<"" | "lift" | "raise" | "live">("");
  const [over, setOver] = useState(j.step === "myday");
  const [dragging, setDragging] = useState<"" | "part" | "otto" | "tab" | "page">("");
  const [hour, setHour] = useState<number | null>(null);
  const [noisy, setNoisy] = useState(false);
  // The reveal: the old page is up, then they choose, then the board builds itself.
  const [up, setUp] = useState<"" | "on" | "fading">(returning && j.step === "connect" ? "on" : "");
  const [goal, setGoal] = useState<Goal>("");
  const [said, setSaid] = useState<PartId | null>(null);
  const sheetRef = useRef<HTMLCanvasElement>(null);
  const [loaded, setLoaded] = useState(false);
  const before = useRef(j.form), kept = useRef(j.form); if (ready) kept.current = j.form;
  const moodTimer = useRef(0);
  const latest = useRef(j); latest.current = j;

  // Otto's place in the corner is empty until he jumps into it.
  const seat = (taken: boolean) => { const art = behind.find<SVGElement>(".conversation-launcher .chat-mascot-art"); if (taken) art?.style.removeProperty("opacity"); else art?.style.setProperty("opacity", "0.14"); };
  const finish = useRef(() => {}), built = useRef(() => {});
  const [stage] = useState(() => new Stage({
    land: (id) => setLanded((now) => (now.includes(id) ? now : [...now, id])),
    near: setNear,
    mood: (pose, ms = 700) => { window.clearTimeout(moodTimer.current); setMood(pose); moodTimer.current = window.setTimeout(() => setMood(null), ms); },
    settle: (at) => {
      if (at === "live") setEnding("live");
      if (at === "home") { seat(true); behind.find(".conversation-launcher")?.animate([{ transform: "none" }, { transform: "translateY(7px) scale(1.02, .94)", offset: 0.24 }, { transform: "translateY(-3px) scale(.99, 1.03)", offset: 0.58 }, { transform: "none" }], { duration: 420, easing: "ease-out" }); }
      if (at === "done") finish.current();
      if (at === "unveiled") setUp("");
      if (at === "built") built.current();
    },
    say: setSaid,
  }, reduced, returning));
  stage.reduced = reduced;

  /* Everything the director moves */
  const nodes = useRef<Omit<Partial<Nodes>, "parts" | "shadows"> & { parts: Partial<Record<PartId, HTMLElement>>; shadows: Partial<Record<PartId, HTMLElement>>; strokes: SVGPathElement[] }>({ parts: {}, shadows: {}, strokes: [] });
  const keep = (key: keyof Nodes) => (node: never) => { if (node) (nodes.current as Record<string, unknown>)[key] = node; };
  useLayoutEffect(() => { if (over) return; nodes.current.day = behind.node()!; stage.attach(nodes.current as Nodes); return () => stage.detach(); }, [behind, stage, over]);
  useLayoutEffect(() => { if (!over) stage.cue({ step: j.step, phase, done: j.done, submitting: j.submitting, plan: p }); }, [stage, over, j.step, phase, j.done, j.submitting, p]);

  const playing = ending === "raise" || ending === "live";

  /* The old page comes down */
  useEffect(() => {
    if (up !== "on") return;
    let gone = false, timer = 0;
    const art = oldPage(root.current?.clientWidth ?? w, document.documentElement.dataset.theme === "dark", onShift ? "day-on" : "day-off");
    void art.decode().then(() => {
      const node = sheetRef.current; if (gone || !node) return;
      const poster = new Poster(node, art, document.documentElement.dataset.theme === "dark");
      poster.size(node.clientWidth, node.clientHeight);
      if (reduced) { timer = window.setTimeout(() => setUp("fading"), 1100); return; }
      if (loaded) timer = window.setTimeout(() => stage.unveil(poster), 350);
    }, () => { if (!gone) setUp(""); });
    return () => { gone = true; clearTimeout(timer); };
    // Sizes are followed by the director once the page is moving.
  }, [up, loaded, reduced, stage]); // eslint-disable-line react-hooks/exhaustive-deps
  // My Day loads behind it. The show waits for that, so it plays smoothly, but not for long.
  useEffect(() => {
    if (up !== "on" || loaded) return;
    const slow = setTimeout(() => setLoaded(true), 4000), id = setInterval(() => { if (behind.shown() && behind.find(".workday-band")) setLoaded(true); }, 60);
    return () => { clearTimeout(slow); clearInterval(id); };
  }, [behind, loaded, up]);
  useEffect(() => { if (up !== "fading") return; const id = setTimeout(() => setUp(""), 340); return () => clearTimeout(id); }, [up]);
  const wasUp = useRef(up);
  useEffect(() => { if (wasUp.current && !up) root.current?.querySelector<HTMLElement>("[data-step-heading]")?.focus({ preventScroll: true }); wasUp.current = up; }, [up, root]);
  const hurry = () => { if (up !== "on") return; if (reduced || !stage.hurry()) setUp("fading"); };
  const choose = (next: Goal) => {
    if (goal || j.entering) return;
    if (reduced) { if (next === "day") j.enter(); else j.move("ready"); return; }
    setGoal(next); stage.build();
  };
  built.current = () => { if (goal === "check") { setGoal(""); setSaid(null); j.move("ready"); } else open(); };

  /* The ending */
  finish.current = () => {
    if (goal === "check") return built.current();
    // The finished page takes over first. Clearing the stage before that would
    // show the drawn board again for one frame.
    flushSync(() => { setEnding(""); setOver(true); if (j.step !== "myday") j.move("myday"); });
    stage.end(); release.current(); behind.focus();
  };
  /** Hands the page back exactly as it was. */
  const release = useRef(() => {}); release.current = () => { behind.node()?.removeAttribute("style"); behind.raise(""); seat(true); };
  useEffect(() => () => release.current(), []);
  // Once the old page is down they have been told, whatever they do next.
  const told = useRef({ onSeen, onEnd }); told.current = { onSeen, onEnd };
  useEffect(() => { if (!up) told.current.onSeen?.(); }, [up]);
  useEffect(() => { if (over) told.current.onEnd?.(); }, [over]);
  const isOpen = j.step === "myday";
  useEffect(() => {
    if (!isOpen) { setOver(false); return; }
    if (!ending) { setOver(true); const id = setTimeout(() => behind.focus(), 60); return () => clearTimeout(id); }
  }, [behind, isOpen, ending]);
  // The page it ends on may still be loading. Pressed early, it goes when that is there.
  const [asked, setAsked] = useState(false), waits = j.dayReady === false;
  const open = () => {
    if (j.entering || playing) return;
    if (waits) { j.enter(); setAsked(true); return; }
    setAsked(false); j.enter();
    if (reduced) return;
    setEnding("raise");
    const box = (query: string): Rect | null => behind.box(query);
    const band = box(".workday-band"), focus = box(".day-focus-strip"), corner = box(".conversation-launcher"), head = markAt(behind), next = box(".up-next");
    const zones = { you: box(".mast-actions") ?? hole(rects, "you"), work: next ? { ...next, h: next.h + 160 } : hole(rects, "work"), week: band && focus ? { ...band, h: focus.y + focus.h - band.y } : hole(rects, "week"), privacy: hole(rects, "privacy") };
    // Otto's corner keeps the size of the card it replaces: in a small window the
    // launcher under it is only a 48px button, and the card must not show around it.
    // The board is the page only when both were laid out at this window's size.
    const match = Boolean(band && focus && corner) && rects.width === w && rects.height === h;
    seat(false);
    // It is printed a card at a time, so nothing of it shows before the first.
    const day = behind.node(); if (day) day.style.clipPath = "inset(50%)"; behind.raise("page");
    stage.finale(zones, match, head ?? { x: w - 58, y: h - 76, w: 42, h: 42 });
  };
  const go = useRef(open); go.current = open;
  useEffect(() => { if (asked && !waits) go.current(); }, [asked, waits]);
  useEffect(() => { if (j.submitError) setAsked(false); }, [j.submitError]);
  // Anything that plays by itself stops at a key or a click.
  const showing = playing || goal !== "", skipTo = useRef(finish.current); skipTo.current = up ? hurry : finish.current;
  useEffect(() => {
    if (!showing && up !== "on") return;
    const skip = (event: Event) => { if (event instanceof KeyboardEvent && (event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.key === "Shift" || event.key === "Tab")) return; if ((event.target as Element | null)?.closest?.(".a2-chrome, .dev, .rv-poster")) return; if (up && event.type === "pointerdown") return; event.preventDefault(); skipTo.current(); };
    const id = setTimeout(() => { window.addEventListener("keydown", skip); window.addEventListener("pointerdown", skip); }, 260);
    return () => { clearTimeout(id); window.removeEventListener("keydown", skip); window.removeEventListener("pointerdown", skip); };
  }, [showing, up]);

  /* Light: blueprint, then a sunrise that gets one part warmer at a time */
  const shown = landed.filter((id) => ready || isOpen || j.done.includes(id));
  const level = returning ? (shown.length ? 1 + shown.length : 0) : j.step === "connect" ? (phase === "connected" ? 1 : 0) : (ready || isOpen) && shown.length === 4 ? 5 : Math.min(4, 1 + shown.length);
  const [washes, setWashes] = useState([{ level, x: 0, y: 0, id: 0 }]);
  useLayoutEffect(() => { setWashes((now) => (now[now.length - 1]!.level === level ? now : [...now.slice(returning ? -3 : -1), { level, x: stage.origin[0] || w / 2, y: stage.origin[1] || h / 2, id: now[now.length - 1]!.id + 1 }])); }, [level, stage, w, h]);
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
  const follow = (event: PointerEvent<HTMLElement>, what: "part" | "otto" | "tab" | "page", on: { start: () => boolean; move: (x: number, y: number) => void; end: (moved: boolean, cancelled: boolean) => void }) => {
    if (event.button || j.submitting || showing) return;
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
    // Someone checking their setup has one part out at a time.
    if (returning ? !ready && active !== id : !active) return;
    const [x, y] = stagePoint(event);
    follow(event, "part", {
      start: () => { if (latest.current.step !== id) flushSync(() => latest.current.move(id)); return stage.grab(id, x, y); },
      move: (nx, ny) => stage.drag(nx, ny),
      end: (moved, cancelled) => { if (cancelled) return stage.letGo(); if (!moved) { if (latest.current.step !== id) latest.current.move(id); else stage.nudge(1); return; } if (stage.drop() === "fits") place(true); },
    });
  };
  const holdPage = (event: PointerEvent<HTMLElement>) => follow(event, "page", { start: () => stage.pull(...stagePoint(event)), move: (x, y) => { stage.pull(x, y); }, end: (moved) => { if (moved) stage.letCorner(); else hurry(); } });
  const holdOtto = (event: PointerEvent<HTMLElement>) => {
    if (up) return holdPage(event);
    if (reduced) return;
    const [x, y] = stagePoint(event);
    follow(event, "otto", { start: () => { stage.pickUp(x, y); return true; }, move: (nx, ny) => stage.carry(nx, ny), end: (moved) => { if (!moved) stage.pickUp(x, y); stage.putDown(moved); } });
  };
  const holdTab = (event: PointerEvent<HTMLElement>) => {
    const y0 = stagePoint(event)[1];
    follow(event, "tab", { start: () => { if (reduced) return false; setEnding("lift"); stage.startLift(); return true; }, move: (_, y) => stage.liftTo((y0 - y) / (h * 0.36)), end: (moved, cancelled) => { if (!moved) return open(); if (stage.endLift(cancelled)) open(); else setEnding(""); } });
  };

  // Nothing about the person is known, or shown, before the workspace answers.
  const kit: Journey = j.step === "connect" && !returning ? { ...j, archetype: null, workspace: { ...j.workspace, role: "Your role" }, form: { ...j.form, name: "", archetypeId: "", specialtyIds: [], days: [], start: "", end: "" } } : j;
  const moment = mood === "lift" || mood === "greet" || mood === "farewell" || mood === "recap" ? mood : null;
  const pose: MascotPose = (moment ? null : mood as MascotPose | null) ?? (active === "work" && (ideas.names === "waiting" || ideas.details === "waiting") ? "think" : j.step === "connect" && phase === "failed" ? "recover" : active === "week" && !days.length ? "sleep" : "idle");
  const inHand = j.step === "connect" ? (phase === "connected" || returning ? null : "pencil") : active === "work" && archetypeId ? archetypeId : null;
  const page = returning && ready ? <Review j={j} before={j.original ?? before.current} open={open} /> : active && <Sheet key={active} j={j} leave={returning ? () => { j.patch(kept.current); j.move("ready"); } : undefined} ideas={ideas} at={active} place={() => place(false)} noisy={noisy} setNoisy={() => { setSound(!noisy); setNoisy(!noisy); if (!noisy) sound.note(2); }} />;
  const leaving = useDeparting(j.step, page, 460);
  const layer = { "data-step": j.step, "data-level": level, "data-phase": phase, "data-narrow": p.narrow || undefined, "data-ending": ending || undefined, "data-over": over || undefined, "data-returning": returning || undefined, "data-dragging": dragging || undefined,
    style: { "--sheet-w": `${sheet}px`, "--mat-w": `${p.mat}px`, "--mat-h": `${p.matH}px` } as CSSProperties };
  // He leaves the table for the last scene, which is played over the real page.
  const actor = <div className="a2-otto" aria-hidden="true" ref={keep("otto")} onPointerDown={holdOtto}><Otto pose={pose} moment={moment} watch={!reduced} /><InHand item={inHand} /></div>;

  return <div className="wl" data-leaving={going || undefined}>
    <div className="a2 wl-base" ref={root} {...layer}>{!over && <>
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
      <div className="a2-tab" aria-hidden="true" ref={keep("tab")} hidden={!ready || playing || returning || waits}><i onPointerDown={holdTab}><ArrowUp size={20} strokeWidth={3} />Lift</i></div>
      <div className="a2-otto-shadow" aria-hidden="true" ref={keep("ottoShadow")} />
      {!playing && actor}
      {up && <PosterSheet canvas={sheetRef} fading={up === "fading"} onPointerDown={holdPage} />}
      {returning && j.step === "connect" && !goal && !playing && <Choice j={j} up={up !== ""} go={choose} />}
      {goal && said && !playing && <p className="rv-say" key={said} aria-hidden="true">{LANDS[said]}</p>}
      {j.step === "connect" && !returning && <Start j={j} />}
      {leaving?.node && <div className="a2-sheet is-leaving" data-part={leaving.step} inert>{leaving.node}</div>}
      {(active || (returning && ready && !playing)) && <div className="a2-sheet" key={active ?? "review"} data-part={active ?? "review"} data-left={returning ? 0 : 4 - j.done.length}>{page}</div>}
      {ready && !returning && <Built j={j} open={open} asked={asked} away={ending !== ""} />}
    </>}</div>
    {myDay?.(over)}
    <div className="a2 wl-top" {...layer}>{!over && <>
      <svg className="a2-ribbon" aria-hidden="true" ref={keep("ribbon")}><path stroke="#ff643a" /><path stroke="#ffc94d" /><path stroke="#344fe4" /></svg>
      {playing && actor}
      <div className="a2-bits" aria-hidden="true" ref={keep("bits")} />
      {(showing || up === "on") && <button type="button" className="a2-skip" autoFocus onClick={() => skipTo.current()}>Skip</button>}
      {(showing || up === "on") && <p className="sr-only" role="status">{up ? "Work OS has been redesigned" : goal === "check" ? "Laying out your setup" : "Opening My Day"}</p>}
    </>}</div>
  </div>;
}

function Start({ j }: { j: Journey }) {
  const { phase, failure } = j.auth, waiting = phase === "waiting" || phase === "finishing", who = firstName(j.form.name);
  const copy = phase === "failed" ? FAILURE_COPY[failure!]
    : phase === "connected" ? { title: `All here${who ? `, ${who}` : ""}.`, body: "This computer is connected. Your parts are on the table." }
    : waiting ? { title: "Fetching your parts.", body: "Sign in and approve this computer in your browser." }
    : j.notice ? { title: "Came loose.", body: j.notice }
    : j.known ? { title: "Welcome back.", body: "Connect this computer to your workspace to pick up where you left off." }
    : { title: "", body: "Your workday is still a drawing. Connect your workspace, and Otto will help you build it in four parts. Most of them arrive filled in." };
  return <main className="a2-start">
    <h1 data-step-heading tabIndex={-1} key={copy.title}>{copy.title || <>Some <em>assembly</em> required.</>}</h1>
    <p role={phase === "idle" ? undefined : "status"}>{copy.body}</p>
    {waiting && <SignInSteps j={j} />}
    <ConnectActions j={j} />
    {(phase === "idle" || phase === "failed") && <AdvancedConnection j={j} />}
  </main>;
}

function Built({ j, open, asked, away }: { j: Journey; open: () => void; asked: boolean; away: boolean }) {
  return <main className="a2-built" inert={away} data-away={away || undefined}>
    <h1 data-step-heading tabIndex={-1}>That’s your day, built.</h1>
    <div role="status"><b>{j.attendance.title}</b><p>{j.attendance.body}</p></div>
    {j.submitError && <p role="alert">{j.submitError}</p>}
    <button type="button" className="b-main" disabled={j.entering || asked} onClick={open}>{(j.entering || asked) && <i className="f-busy" aria-hidden="true" />}{j.entering || asked ? "Opening your workspace" : "Open My Day"}</button>
  </main>;
}
export type { SetupStep };
