import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { isReduced, type Behind } from "../behind";
import { useSize, useStepFocus } from "../fields";
import "./desk.css";
import type { Journey } from "../setup";
import { Otto } from "../otto";
import { oldImage, oldPage } from "../reveal/poster";
import { ClosedFolderPrint, InboxPrint } from "../../admin/DispatchArt";
import type { DecisionKind } from "../../admin/dispatchModel";
import { MOVES, type Move } from "./moves";
import { ARRIVING, BEATS, FLAP, GROWING, LAYING, OPENING, PEEK, PRINT, TURNING, above, arriving, desk, filing, fitted, growing, laying, opening, pageWidth, placed, turning, type Box } from "./score";
import { DESK_PAGES } from "./setup";
import { DeskSheet, Hello, Ready } from "./pages";
import type { DeskSetup } from "./useDeskSetup";

/**
 * The redesign, for someone who opens on Administration. The Overview they know
 * is folded up and filed, one decision comes out of the folder, and the desk it
 * all happened on becomes the card at the top of the new Overview. They go
 * straight there, or see where the old page's parts went first.
 *
 * `setup` is the same desk for someone who is new to Administration: nothing is
 * filed, their first pages lie on it, and its folder fills as they go through.
 *
 * Overview is `behind` it, between two layers: the desk, which the page rises
 * from, and everything that lies on top of it.
 */
type Scene = "arriving" | "setup" | "old" | "choice" | "opening" | "laying" | "moved" | "growing" | "over";
const FLAP_PATH = `polygon(${FLAP.map(([x, y]) => `${(x / PRINT.w) * 100}% ${(y / PRINT.h) * 100}%`).join(",")})`;

type Steps = { step: string; problem: Journey["problem"]; move: (to: "ready" | "myday") => void };
export default function Desk({ j: welcome, setup, behind, onDrawn, onSeen, onArrived, onEnd }: { /** The redesign's own two steps. */ j?: Steps; setup?: DeskSetup; behind: Behind; /** The old page is up, or won't be. */ onDrawn?: () => void; onSeen?: () => void; /** The desk covers whatever was there. */ onArrived?: () => void; onEnd?: () => void }) {
  const j: Steps = welcome ?? { step: setup!.step, problem: setup!.problem, move: (to) => setup!.move(to === "myday" ? "myday" : "done") };
  const sheet = setup ? DESK_PAGES.find((each) => each === setup.step) : undefined, ending = setup?.step === "done";
  const [top, { width: w, height: h }] = useSize<HTMLDivElement>();
  const root = useRef<HTMLDivElement>(null);
  useStepFocus(j, root);
  const dark = document.documentElement.dataset.theme === "dark", reduced = isReduced();
  const [scene, setScene] = useState<Scene>(setup ? reduced ? "setup" : "arriving" : j.step === "myday" ? "over" : j.step === "ready" ? "moved" : "old");
  const [fading, setFading] = useState(false);
  /** The new Overview is there to be shown, or has taken so long that the show starts without it. */
  const [ready, setReady] = useState(false), [late, setLate] = useState(false), loaded = ready || late;
  const [wanted, setWanted] = useState<"" | "open" | "moved">("");
  const [art, setArt] = useState<HTMLImageElement | null>(null);
  const [kind, setKind] = useState<DecisionKind | "clear">("evidence");
  const [shut, setShut] = useState(false);
  const [move, setMove] = useState<Move>(MOVES[0]!);
  const lying = Boolean(sheet), d = useMemo(() => desk(w, h, lying), [w, h, lying]);
  // The motion runs outside React. If it stops, whatever holds this carries on without it.
  const [broken, setBroken] = useState<{ error: unknown } | null>(null);
  if (broken) throw broken.error;

  const node = useRef<Record<string, HTMLElement | null>>({});
  const keep = (key: string) => (made: HTMLElement | null) => { node.current[key] = made; };
  const size = useRef(d); size.current = d;
  const at = useRef(scene); at.current = scene;
  /** How full the folder is, and where it was when that last changed. */
  const full = setup ? ending ? 1 : setup.done.length / DESK_PAGES.length * 0.98 : 1;
  const turn = useRef({ from: d.folder, was: full, now: full }), drawn = useRef<Box>(d.folder);

  /* The page behind it all */
  const boxes = () => {
    const card = behind.box(".dp-lead"), print = behind.box(".dp-print"), team = behind.box(".dp-team");
    return card && print && team ? { card, print: fitted(print), team } : null;
  };
  /** The real card waits out of sight until the blue one has slid over it. */
  const team = useCallback((seen: boolean) => { const card = behind.find(".dp-team"); if (card) card.style.visibility = seen ? "" : "hidden"; }, [behind]);
  const show = useCallback((query: string | null, calm = false) => {
    behind.all("[data-shown]").forEach((part) => { delete part.dataset.shown; for (const each of ["outline", "outline-offset", "border-radius"]) part.style.removeProperty(each); });
    const part = behind.find(query ?? ".dp-lead"), r = part && behind.box(part); if (!part || !r) return;
    const pane = behind.pane(part), k = placed(size.current).k;
    if (pane) { const high = Math.min(pane.height, size.current.h); pane.node.scrollTo({ top: query ? pane.node.scrollTop + r.y - pane.top - Math.max(30, (high - r.h) / 2) : 0, behavior: calm || reduced ? "instant" : "smooth" }); }
    if (query) { part.dataset.shown = ""; part.style.outline = `${(4 / k).toFixed(1)}px solid #ff643a`; part.style.outlineOffset = `${(6 / k).toFixed(1)}px`; if (!parseFloat(getComputedStyle(part).borderTopLeftRadius)) part.style.borderRadius = "4px"; }
  }, [behind, reduced]);
  /** Hands the page back exactly as it was. */
  const release = useCallback(() => { cancelAnimationFrame(clock.current.frame); clock.current.frame = 0; show(null, true); team(true); behind.node()?.removeAttribute("style"); behind.raise(""); }, [behind, show, team]);

  /* Time. Each scene is drawn from the clock and the window's size alone. */
  const draw = useCallback((what: Scene, t: number) => {
    const n = node.current, d = size.current, set = (key: string, style: Partial<CSSStyleDeclaration>) => { const it = n[key]; if (it) Object.assign(it.style, style); };
    const app = (style: Partial<CSSStyleDeclaration>) => { const it = behind.node(); if (it) Object.assign(it.style, style); };
    behind.raise(what === "laying" || what === "moved" || what === "growing" ? "card" : "");
    const folder = (box: Box, squash = 1, veil = 1) => { drawn.current = box; for (const key of ["back", "front"]) set(key, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px`, transform: `scale(${2 - squash}, ${squash})`, opacity: String(veil) }); };
    const otto = (x: number, feet: number, behind: boolean, shown: boolean) => set("otto", { left: `${x - d.otto / 2}px`, top: `${feet - (d.otto * 173) / 160}px`, zIndex: behind ? "1" : "3", visibility: shown ? "visible" : "hidden",
      // Behind the folder he is only ever seen over its edge, never beside or under it.
      clipPath: behind ? `inset(-20% -20% ${Math.max(0, feet - d.folder.y - PEEK.y * d.unit)}px)` : "none" });
    const sheet = (y: number, ink: number, big: number) => { const it = n.back?.querySelector<SVGElement>(".dp-print-sheet"), seal = n.back?.querySelector<SVGElement>(".dp-print-seal"); if (it) { it.style.transform = `translateY(${y}px)`; it.style.clipPath = y > 0 ? `inset(-20px -20px ${y}px)` : ""; } if (seal) { seal.style.transform = `scale(${big})`; seal.style.opacity = String(ink); } };
    const table = (box: Box | null, round = 0, warm = 0, veil = 1) => { set("floor", { clipPath: box ? `inset(${box.y}px ${d.w - box.x - box.w}px ${d.h - box.y - box.h}px ${box.x}px round ${round}px)` : "none", opacity: String(veil) }); set("warm", { opacity: String(warm) }); };
    const seen = boxes();
    if (what === "arriving" || what === "setup") {
      const s = what === "arriving" ? { ...arriving(t, d), sheet: 150, seal: 0 } : { floor: null, under: 0, ...turning(t, d, turn.current.from, turn.current.was, turn.current.now) };
      set("page", { visibility: "hidden" }); set("team", { visibility: "hidden" }); app({ transform: "" });
      table(s.floor); folder(s.folder, s.squash); sheet(s.sheet, s.seal, 1);
      // He stands behind the folder wherever it is being moved to.
      const unit = s.folder.w / PRINT.w; otto(s.folder.x + PEEK.x * unit, s.folder.y + PEEK.y * unit + s.under * d.otto * 1.1, true, s.under < 1);
      return;
    }
    if (what === "old" || what === "choice") {
      const s = filing(t, d), { page } = s;
      set("page", { visibility: page.gone ? "hidden" : "visible", transform: `translate(${page.x - d.w / 2}px, ${page.y - d.h / 2}px) rotate(${page.turn}deg) scale(${page.scale})` });
      set("grey", { filter: page.grey ? `grayscale(${page.grey * 0.75}) contrast(${1 - page.grey * 0.06})` : "" });
      n.page?.style.setProperty("--side", String(page.side)); n.page?.style.setProperty("--foot", String(page.foot)); n.page?.style.setProperty("--up", String(page.lifted));
      table(null); folder({ ...d.folder, y: d.folder.y + s.folder.y }, s.folder.squash); sheet(s.sheet, s.seal.ink, s.seal.size); otto(s.otto.x, s.otto.feet, s.otto.behind, s.otto.shown);
      set("team", { visibility: "hidden" }); app({ transform: "", visibility: t > 700 ? "hidden" : "" });
      return;
    }
    set("page", { visibility: "hidden" }); app({ visibility: "" });
    if (what === "opening" && seen) {
      const s = opening(t, d, seen.card, seen.print, seen.team); team(t >= OPENING.set);
      sheet(0, 1, 1); table(s.floor, s.round, s.warm, s.veil); folder(s.folder, 1, s.veil); otto(s.folder.x + (PEEK.x / PRINT.w) * s.folder.w, d.folder.y + d.unit * PEEK.y + s.under * d.otto * 1.1, true, s.under < 1);
      set("team", { visibility: "visible", left: `${s.team.x}px`, top: `${s.team.y}px`, width: `${s.team.w}px`, height: `${s.team.h}px`, opacity: String(s.veil) }); app({ transform: "" });
      return;
    }
    set("team", { visibility: "hidden" }); table(null);
    const lay = (x: number, y: number, k: number) => app({ transform: `translate(${x}px, ${y}px) scale(${k})` });
    if (what === "laying" && seen) {
      const s = laying(t, d, seen.print); sheet(0, 1, 1); folder(s.folder, 1, s.veil); lay(s.page.x, s.page.y, s.page.k);
      otto(d.folder.x + PEEK.x * d.unit, d.folder.y + d.unit * PEEK.y + s.under * d.otto * 1.1, true, s.under < 1);
      return;
    }
    folder(d.folder, 1, 0); otto(0, 0, true, false);
    const s = what === "growing" ? growing(t, d) : placed(d); lay(s.x, s.y, s.k);
  }, [behind, lying, team]);

  const clock = useRef({ frame: 0, t: 0, end: 0, rate: 1, done: () => {} });
  const play = useCallback((what: Scene, end: number, done: () => void, beat?: (t: number) => void) => {
    const c = clock.current; cancelAnimationFrame(c.frame);
    Object.assign(c, { t: 0, end, rate: 1, done });
    let last = performance.now();
    const step = (now: number) => {
      c.t = Math.min(end, c.t + Math.min(60, now - last) * c.rate); last = now;
      draw(what, c.t); beat?.(c.t);
      if (c.t < end) c.frame = requestAnimationFrame(tick); else { c.frame = 0; done(); }
    };
    const tick = (now: number) => { try { step(now); } catch (error) { c.frame = 0; setBroken({ error }); } };
    draw(what, 0); c.frame = requestAnimationFrame(tick);
  }, [draw]);
  useEffect(() => release, [release]);
  // At rest there is no clock, so a new size is drawn from where the scene stopped.
  useLayoutEffect(() => { if (scene !== "over" && !clock.current.frame) draw(scene, scene === "choice" ? BEATS.end : scene === "setup" ? TURNING.end : 0); }, [d, scene, draw, shut, kind, art]);

  /* Setting it up */
  const landed = useRef(onArrived); landed.current = onArrived;
  const settled = useCallback(() => { landed.current?.(); setScene((now) => (now === "arriving" ? "setup" : now)); }, []);
  useEffect(() => { if (at.current === "arriving") play("arriving", ARRIVING.end, settled, (t) => { if (t >= ARRIVING.choose) settled(); }); else if (setup) settled(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const place = setup?.step;
  const stood = useRef(place);
  useLayoutEffect(() => {
    if (stood.current === place) return;
    stood.current = place; if (place === "myday" || (at.current !== "setup" && at.current !== "arriving")) return;
    // Where they had got to can arrive with the desk. The page takes over from there.
    settled();
    turn.current = { from: drawn.current, was: turn.current.now, now: full };
    if (reduced) draw("setup", TURNING.end); else play("setup", TURNING.end, () => {});
  }, [place, full, reduced, draw, play, settled]);

  /* The old page */
  useEffect(() => { if (scene !== "old") return; let gone = false; const image = oldPage(size.current.w, dark, "overview"); void image.decode().then(() => { if (!gone) setArt(image); }, () => { if (!gone) setScene("choice"); }); return () => { gone = true; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const uncovered = art !== null || scene !== "old";
  useEffect(() => { if (uncovered) onDrawn?.(); }, [uncovered, onDrawn]);
  // The new Overview loads behind it. The show waits for that, but not for long.
  useEffect(() => {
    if (ready || scene === "over") return;
    const slow = setTimeout(() => setLate(true), 5000), id = setInterval(() => {
      const print = behind.shown() && behind.find<SVGElement>(".dp-issue .dp-print[data-kind]");
      if (print) { setKind(print.dataset.kind as DecisionKind); setReady(true); }
    }, 60);
    return () => { clearTimeout(slow); clearInterval(id); };
  }, [behind, ready, scene]);
  const arrive = useCallback(() => setScene((now) => (now === "old" ? "choice" : now)), []);
  useEffect(() => {
    if (!art || !loaded || at.current !== "old") return;
    if (reduced) { const id = setTimeout(() => setFading(true), 900); return () => clearTimeout(id); }
    const id = setTimeout(() => play("old", BEATS.end, arrive, (t) => { if (t >= BEATS.choose) arrive(); if (t >= BEATS.sheet - 200) setShut(true); }), 420);
    return () => clearTimeout(id);
  }, [art, loaded, reduced, play, arrive]);
  useEffect(() => { if (!fading) return; const id = setTimeout(() => { setShut(true); setFading(false); arrive(); }, 340); return () => clearTimeout(id); }, [fading, arrive]);
  const greeted = useRef(!setup && scene !== "old");
  useEffect(() => { if ((scene === "choice" || scene === "setup") && !greeted.current) { greeted.current = true; root.current?.querySelector<HTMLElement>("[data-step-heading]")?.focus({ preventScroll: true }); } }, [scene, root]);

  /* Leaving the desk */
  const finish = useCallback(() => {
    release(); setScene("over"); if (j.step !== "myday") j.move("myday");
    setTimeout(() => behind.focus(), 60);
  }, [behind, j, release]);
  // From the choice on they have been told, whatever they do next.
  const told = useRef({ onSeen, onEnd }); told.current = { onSeen, onEnd };
  useEffect(() => { if (scene !== "old") told.current.onSeen?.(); if (scene === "over") told.current.onEnd?.(); }, [scene]);
  const done = useRef(finish); done.current = finish;
  const open = () => {
    if (!ready && (scene === "choice" || scene === "setup" || scene === "arriving")) return setWanted("open");
    setShut(true); show(null, scene !== "moved");
    if (reduced || !boxes()) return finish();
    if (scene === "moved") { setScene("growing"); return play("growing", GROWING.end, () => done.current()); }
    setScene("opening"); play("opening", OPENING.end, () => done.current());
    // The lines of the page print in as the desk clears them.
    behind.all(".dp-row").forEach((row, i) => row.animate([{ transform: "translateY(12px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 320, delay: 260 + (i % 6) * 45, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }));
  };
  const settle = useRef(() => {}); settle.current = () => { cancelAnimationFrame(clock.current.frame); clock.current.frame = 0; setScene("moved"); if (j.step !== "ready") j.move("ready"); };
  const compare = () => { if (!ready) return setWanted("moved"); setShut(true); if (reduced || !boxes()) return settle.current(); setScene("laying"); play("laying", LAYING.end, () => settle.current()); };
  // A choice made before Overview arrived is carried out when it does. If it never does, its own page says why.
  const act = useRef({ open, compare, finish }); act.current = { open, compare, finish };
  useEffect(() => {
    if (!wanted) return;
    if (ready) { const go = wanted === "open" ? act.current.open : act.current.compare; setWanted(""); return go(); }
    const id = setTimeout(() => act.current.finish(), 8000); return () => clearTimeout(id);
  }, [wanted, ready]);
  useEffect(() => { if (scene === "moved" && ready) show(move.to); }, [scene, ready, move, show, w, h]);
  // The prototype's own controls can put us anywhere.
  useEffect(() => { if (setup) return; if (j.step === "ready" && at.current !== "moved") settle.current(); if (j.step === "myday" && at.current !== "over") done.current(); }, [j.step]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Anything that plays by itself gives way to a key or a click. */
  const playing = (scene === "old" && !setup) || scene === "opening" || scene === "laying" || scene === "growing";
  const skip = useRef(() => {});
  skip.current = () => {
    if (scene !== "old") return clock.current.done();
    if (reduced || !clock.current.frame) { if (reduced) return setFading(true); setShut(true); draw("choice", BEATS.end); return arrive(); }
    clock.current.rate = 4;
  };
  useEffect(() => {
    if (!playing) return;
    const go = (event: Event) => { if (event instanceof KeyboardEvent && (event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.key === "Shift" || event.key === "Tab")) return; if ((event.target as Element | null)?.closest?.(".a2-chrome, .dev")) return; event.preventDefault(); skip.current(); };
    const id = setTimeout(() => { window.addEventListener("keydown", go); window.addEventListener("pointerdown", go); }, 260);
    return () => { clearTimeout(id); window.removeEventListener("keydown", go); window.removeEventListener("pointerdown", go); };
  }, [playing]);

  const wide = art ? Number(art.dataset.width) : 1, tall = art ? (art.naturalHeight / art.naturalWidth) * wide : 1, k = Math.max(w / wide, h / tall);
  const face = (x: number, y: number): CSSProperties => ({ backgroundImage: art ? `url("${art.src}")` : undefined, backgroundSize: `${wide * k}px ${tall * k}px`, backgroundPosition: `${-x * w / 2}px ${-y * h / 2}px` });
  const quarter = (x: number, y: number) => <div className="wd-quarter" data-x={x}><i className="wd-face" style={face(x, y)} />{(x === 1 || y === 1) && <i className="wd-face is-back">{x === 0 && "Old Overview"}</i>}</div>;
  // Until it is done nothing has been decided, so the folder holds a plain page.
  const inside = setup && !ending && !shut ? "other" : kind, clear = inside === "clear" && shut, spot = placed(d);
  const print = (which: string) => <div className={`wd-folder is-${which}`} ref={keep(which)} style={which === "front" ? { clipPath: FLAP_PATH } : undefined}>{clear ? which === "back" && <ClosedFolderPrint /> : <InboxPrint kind={inside === "clear" ? "other" : inside} position={1} />}</div>;

  const layer = { "data-scene": scene, "data-narrow": d.narrow || undefined, "data-clear": inside === "clear" || undefined, style: setup ? { "--sheet-w": `${pageWidth(w)}px`, "--mat-h": `${above(h)}px` } as CSSProperties : undefined };
  const pose = scene === "old" || (ending && scene === "setup") ? "celebrate" : "idle", hello = scene === "choice" || (scene === "setup" && setup?.step === "hello");

  return <div className="wl" ref={root}>
    <div className="wd wl-base" {...layer}>{scene !== "over" && <>
      <div className="wd-floor" ref={keep("floor")} aria-hidden="true"><i ref={keep("warm")} /></div>
      <div className="wd-team" ref={keep("team")} aria-hidden="true" />
      {(scene === "moved" || scene === "growing") && <main className="wd-moved" inert={scene !== "moved"} style={d.narrow ? { top: spot.y + h * spot.k + 24 } : { width: spot.x - 44 }}>
        <h1 data-step-heading tabIndex={-1}>What went where</h1>
        <ul>{MOVES.map((entry) => <li key={entry.id}><button type="button" aria-pressed={entry === move} onClick={() => setMove(entry)}><span>{entry.was}</span><b>{entry.now}</b></button>{entry === move && <p>{entry.how}</p>}</li>)}</ul>
        <button type="button" className="b-main" onClick={open}>Open Overview</button>
      </main>}
    </>}</div>
    <div className="wd wl-top" ref={top} {...layer}>{scene !== "over" && <>
      <div className="wd-scene" aria-hidden="true">
        {print("back")}
        <div className="wd-page" ref={keep("page")} data-fading={fading || undefined}><div className="wd-grey" ref={keep("grey")}><div className="wd-half">{quarter(0, 0)}{quarter(1, 0)}</div><div className="wd-half is-foot">{quarter(0, 1)}{quarter(1, 1)}</div></div></div>
        <div className="wd-otto" ref={keep("otto")} style={{ width: d.otto }}><Otto pose={pose} moment={hello ? "greet" : null} watch={!reduced} /></div>
        {print("front")}
      </div>
      {(scene === "choice" || (scene === "old" && reduced)) && <main className="wd-choice" inert={scene !== "choice"}>
        <h1 data-step-heading tabIndex={-1}>Same team. <em>Clearer desk.</em></h1>
        <p>Administration has been redesigned. Overview now opens on the next decision, with who’s on shift beside it.</p>
        <div><button type="button" className="b-main" disabled={wanted !== ""} onClick={open}>{wanted && <i className="f-busy" aria-hidden="true" />}{wanted ? "Opening Overview" : "Open Overview"}</button><button type="button" className="b-quiet" disabled={wanted !== ""} onClick={compare}>See what moved</button></div>
      </main>}
      {setup && scene === "setup" && (sheet ? <div className="a2-sheet" key={sheet} data-part={sheet}><DeskSheet s={setup} at={sheet} /></div>
        : <main className="wd-choice" key={setup.step}>{ending ? <Ready s={setup} open={open} asked={wanted !== ""} /> : <Hello s={setup} open={open} asked={wanted !== ""} />}</main>)}
      {scene === "moved" && <Clipping key={move.id} move={move} dark={dark} k={spot.k} style={d.narrow ? { right: 14, top: spot.y + h * spot.k - move.from.h * spot.k + 6 } : { left: spot.x - 14, top: Math.min(h - 30 - move.from.h * spot.k, spot.y + h * spot.k - move.from.h * spot.k * 0.4) }} />}
      {playing && <button type="button" className="wd-skip" autoFocus onClick={() => skip.current()}>Skip</button>}
      {playing && <p className="sr-only" role="status">{scene === "old" ? "Administration has been redesigned" : scene === "laying" ? "Showing what moved" : "Opening Overview"}</p>}
    </>}</div>
  </div>;
}

/** The piece cut out of the old page, at the scale of the new one beside it. */
function Clipping({ move, dark, k, style }: { move: Move; dark: boolean; k: number; style: CSSProperties }) {
  const { from } = move;
  return <figure className="wd-clipping" style={style}><i role="img" aria-label={`${move.was} on the old Overview`} style={{ width: from.w * k, height: from.h * k, backgroundImage: `url("${oldImage("overview", dark ? "dark" : "light", 1280)}")`, backgroundSize: `${1280 * k}px auto`, backgroundPosition: `${-from.x * k}px ${-from.y * k}px` }} /><figcaption>Before</figcaption></figure>;
}
