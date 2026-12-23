import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import "./desk.css";
import { useSize, useStepFocus } from "../fields";
import type { Journey } from "../journey";
import { Otto } from "../otto";
import { oldPage } from "../reveal/poster";
import { ClosedFolderPrint, InboxPrint } from "../../admin/DispatchArt";
import type { DecisionKind } from "../../admin/dispatchModel";
import { MOVES, type Move } from "./moves";
import { BEATS, FLAP, GROWING, LAYING, OPENING, PRINT, desk, filing, fitted, growing, laying, opening, placed, type Box } from "./score";

/**
 * The redesign, for someone who opens on Administration. The Overview they know
 * is folded up and filed, one decision comes out of the folder, and the desk it
 * all happened on becomes the card at the top of the new Overview. They go
 * straight there, or see where the old page's parts went first.
 */
type Scene = "old" | "choice" | "opening" | "laying" | "moved" | "growing" | "over";
const FLAP_PATH = `polygon(${FLAP.map(([x, y]) => `${(x / PRINT.w) * 100}% ${(y / PRINT.h) * 100}%`).join(",")})`;

export default function Desk({ j }: { j: Journey }) {
  const [root, { width: w, height: h }] = useSize<HTMLDivElement>();
  useStepFocus(j, root);
  const dark = document.documentElement.dataset.theme === "dark", reduced = document.documentElement.dataset.motion === "reduced";
  const [scene, setScene] = useState<Scene>(j.step === "myday" ? "over" : j.step === "ready" ? "moved" : "old");
  const [fading, setFading] = useState(false);
  /** The new Overview is there to be shown, or has taken so long that the show starts without it. */
  const [ready, setReady] = useState(false), [late, setLate] = useState(false), loaded = ready || late;
  const [wanted, setWanted] = useState<"" | "open" | "moved">("");
  const [art, setArt] = useState<HTMLImageElement | null>(null);
  const [kind, setKind] = useState<DecisionKind | "clear">("evidence");
  const [shut, setShut] = useState(false);
  const [move, setMove] = useState<Move>(MOVES[0]!);
  const d = useMemo(() => desk(w, h), [w, h]);

  const frame = useRef<HTMLIFrameElement>(null);
  const node = useRef<Record<string, HTMLElement | null>>({});
  const keep = (key: string) => (made: HTMLElement | null) => { node.current[key] = made; };
  const size = useRef(d); size.current = d;
  const at = useRef(scene); at.current = scene;

  /* The page behind it all */
  const inside = () => frame.current?.contentDocument ?? null;
  const boxes = () => {
    const doc = inside(), box = (query: string): Box | null => { const r = doc?.querySelector(query)?.getBoundingClientRect(); return r?.width ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; };
    const card = box(".dp-lead"), print = box(".dp-print"), team = box(".dp-team");
    return card && print && team ? { card, print: fitted(print), team } : null;
  };
  const scroller = (part: Element) => { let up = part.parentElement; while (up && !(up.scrollHeight > up.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(up).overflowY))) up = up.parentElement; return up ?? part.ownerDocument.scrollingElement; };
  /** The real card waits out of sight until the blue one has slid over it. */
  const team = (seen: boolean) => { const card = inside()?.querySelector<HTMLElement>(".dp-team"); if (card) card.style.visibility = seen ? "" : "hidden"; };
  const show = useCallback((query: string | null, calm = false) => {
    const doc = inside(); if (!doc) return;
    doc.querySelectorAll<HTMLElement>("[data-shown]").forEach((part) => { delete part.dataset.shown; part.style.removeProperty("outline"); part.style.removeProperty("outline-offset"); part.style.removeProperty("border-radius"); });
    const part = doc.querySelector<HTMLElement>(query ?? ".dp-lead"); if (!part) return;
    const pane = scroller(part), k = placed(size.current).k;
    if (pane) { const r = part.getBoundingClientRect(), box = pane.getBoundingClientRect(), high = Math.min(pane.clientHeight, size.current.h), top = pane === doc.scrollingElement ? 0 : box.top; pane.scrollTo({ top: query ? pane.scrollTop + r.top - top - Math.max(30, (high - r.height) / 2) : 0, behavior: calm || reduced ? "instant" : "smooth" }); }
    if (query) { part.dataset.shown = ""; part.style.outline = `${(4 / k).toFixed(1)}px solid #ff643a`; part.style.outlineOffset = `${(6 / k).toFixed(1)}px`; if (!parseFloat(getComputedStyle(part).borderTopLeftRadius)) part.style.borderRadius = "4px"; }
  }, [reduced]);

  /* Time. Each scene is drawn from the clock and the window's size alone. */
  const draw = useCallback((what: Scene, t: number) => {
    const n = node.current, d = size.current, set = (key: string, style: Partial<CSSStyleDeclaration>) => { const it = n[key]; if (it) Object.assign(it.style, style); };
    const folder = (box: Box, squash = 1, veil = 1) => { for (const key of ["back", "front"]) set(key, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px`, transform: `scale(${2 - squash}, ${squash})`, opacity: String(veil) }); };
    const otto = (x: number, feet: number, behind: boolean, shown: boolean) => set("otto", { left: `${x - d.otto / 2}px`, top: `${feet - (d.otto * 173) / 160}px`, zIndex: behind ? "1" : "3", visibility: shown ? "visible" : "hidden",
      // Behind the folder he is only ever seen over its edge, never beside or under it.
      clipPath: behind ? `inset(-20% -20% ${Math.max(0, feet - d.folder.y - 118 * d.unit)}px)` : "none" });
    const sheet = (y: number, ink: number, big: number) => { const it = n.back?.querySelector<SVGElement>(".dp-print-sheet"), seal = n.back?.querySelector<SVGElement>(".dp-print-seal"); if (it) { it.style.transform = `translateY(${y}px)`; it.style.clipPath = y > 0 ? `inset(-20px -20px ${y}px)` : ""; } if (seal) { seal.style.transform = `scale(${big})`; seal.style.opacity = String(ink); } };
    const table = (box: Box | null, round = 0, warm = 0, veil = 1) => { set("floor", { clipPath: box ? `inset(${box.y}px ${d.w - box.x - box.w}px ${d.h - box.y - box.h}px ${box.x}px round ${round}px)` : "none", opacity: String(veil) }); set("warm", { opacity: String(warm) }); };
    const seen = boxes();
    if (what === "old" || what === "choice") {
      const s = filing(t, d), { page } = s;
      set("page", { visibility: page.gone ? "hidden" : "visible", transform: `translate(${page.x - d.w / 2}px, ${page.y - d.h / 2}px) rotate(${page.turn}deg) scale(${page.scale})` });
      set("grey", { filter: page.grey ? `grayscale(${page.grey * 0.75}) contrast(${1 - page.grey * 0.06})` : "" });
      n.page?.style.setProperty("--side", String(page.side)); n.page?.style.setProperty("--foot", String(page.foot)); n.page?.style.setProperty("--up", String(page.lifted));
      table(null); folder({ ...d.folder, y: d.folder.y + s.folder.y }, s.folder.squash); sheet(s.sheet, s.seal.ink, s.seal.size); otto(s.otto.x, s.otto.feet, s.otto.behind, s.otto.shown);
      set("team", { visibility: "hidden" }); set("app", { transform: "", visibility: t > 700 ? "hidden" : "" });
      return;
    }
    set("page", { visibility: "hidden" }); set("app", { visibility: "" });
    if (what === "opening" && seen) {
      const s = opening(t, d, seen.card, seen.print, seen.team); team(t >= OPENING.set);
      sheet(0, 1, 1); table(s.floor, s.round, s.warm, s.veil); folder(s.folder, 1, s.veil); otto(s.folder.x + (71 / PRINT.w) * s.folder.w, d.folder.y + d.unit * 118 + s.under * d.otto * 1.1, true, s.under < 1);
      set("team", { visibility: "visible", left: `${s.team.x}px`, top: `${s.team.y}px`, width: `${s.team.w}px`, height: `${s.team.h}px`, opacity: String(s.veil) }); set("app", { transform: "" });
      return;
    }
    set("team", { visibility: "hidden" }); table(null);
    const lay = (x: number, y: number, k: number) => set("app", { transform: `translate(${x}px, ${y}px) scale(${k})` });
    if (what === "laying" && seen) {
      const s = laying(t, d, seen.print); sheet(0, 1, 1); folder(s.folder, 1, s.veil); lay(s.page.x, s.page.y, s.page.k);
      otto(d.folder.x + 71 * d.unit, d.folder.y + d.unit * 118 + s.under * d.otto * 1.1, true, s.under < 1);
      return;
    }
    folder(d.folder, 1, 0); otto(0, 0, true, false);
    const s = what === "growing" ? growing(t, d) : placed(d); lay(s.x, s.y, s.k);
  }, []);

  const clock = useRef({ frame: 0, t: 0, end: 0, rate: 1, done: () => {} });
  const play = useCallback((what: Scene, end: number, done: () => void, beat?: (t: number) => void) => {
    const c = clock.current; cancelAnimationFrame(c.frame);
    Object.assign(c, { t: 0, end, rate: 1, done });
    let last = performance.now();
    const tick = (now: number) => {
      c.t = Math.min(end, c.t + Math.min(60, now - last) * c.rate); last = now;
      draw(what, c.t); beat?.(c.t);
      if (c.t < end) c.frame = requestAnimationFrame(tick); else { c.frame = 0; done(); }
    };
    draw(what, 0); c.frame = requestAnimationFrame(tick);
  }, [draw]);
  useEffect(() => () => cancelAnimationFrame(clock.current.frame), []);
  // At rest there is no clock, so a new size is drawn from where the scene stopped.
  useLayoutEffect(() => { if (scene !== "over" && !clock.current.frame) draw(scene, scene === "choice" ? BEATS.end : 0); }, [d, scene, draw, shut, kind, art]);

  /* The old page */
  useEffect(() => { if (scene !== "old") return; let gone = false; const image = oldPage(size.current.w, dark, "overview"); void image.decode().then(() => { if (!gone) setArt(image); }, () => { if (!gone) setScene("choice"); }); return () => { gone = true; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The new Overview loads behind it. The show waits for that, but not for long.
  useEffect(() => {
    if (ready || scene === "over") return;
    const slow = setTimeout(() => setLate(true), 5000), id = setInterval(() => {
      const print = inside()?.querySelector<SVGElement>(".dp-issue .dp-print[data-kind]");
      if (print) { setKind(print.dataset.kind as DecisionKind); setReady(true); }
    }, 60);
    return () => { clearTimeout(slow); clearInterval(id); };
  }, [ready, scene]);
  const arrive = useCallback(() => setScene((now) => (now === "old" ? "choice" : now)), []);
  useEffect(() => {
    if (!art || !loaded || at.current !== "old") return;
    if (reduced) { const id = setTimeout(() => setFading(true), 900); return () => clearTimeout(id); }
    const id = setTimeout(() => play("old", BEATS.end, arrive, (t) => { if (t >= BEATS.choose) arrive(); if (t >= BEATS.sheet - 200) setShut(true); }), 420);
    return () => clearTimeout(id);
  }, [art, loaded, reduced, play, arrive]);
  useEffect(() => { if (!fading) return; const id = setTimeout(() => { setShut(true); setFading(false); arrive(); }, 340); return () => clearTimeout(id); }, [fading, arrive]);
  const greeted = useRef(scene !== "old");
  useEffect(() => { if (scene === "choice" && !greeted.current) { greeted.current = true; root.current?.querySelector<HTMLElement>("[data-step-heading]")?.focus({ preventScroll: true }); } }, [scene, root]);

  /* Leaving the desk */
  const finish = useCallback(() => {
    cancelAnimationFrame(clock.current.frame); clock.current.frame = 0;
    show(null, true); team(true); node.current.app?.removeAttribute("style"); setScene("over"); if (j.step !== "myday") j.move("myday");
    setTimeout(() => frame.current?.focus(), 60);
  }, [j, show]);
  const done = useRef(finish); done.current = finish;
  const open = () => {
    if (!ready && scene === "choice") return setWanted("open");
    setShut(true); show(null, scene === "choice");
    if (reduced || !boxes()) return finish();
    if (scene === "moved") { setScene("growing"); return play("growing", GROWING.end, () => done.current()); }
    setScene("opening"); play("opening", OPENING.end, () => done.current());
    // The lines of the page print in as the desk clears them.
    inside()?.querySelectorAll<HTMLElement>(".dp-row").forEach((row, i) => row.animate([{ transform: "translateY(12px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 320, delay: 260 + (i % 6) * 45, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }));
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
  useEffect(() => { if (j.step === "ready" && at.current !== "moved") settle.current(); if (j.step === "myday" && at.current !== "over") done.current(); }, [j.step]);

  /* Anything that plays by itself gives way to a key or a click. */
  const playing = scene === "old" || scene === "opening" || scene === "laying" || scene === "growing";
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
  const quarter = (x: number, y: number) => <div className="dk-quarter" data-x={x}><i className="dk-face" style={face(x, y)} />{(x === 1 || y === 1) && <i className="dk-face is-back">{x === 0 && "Old Overview"}</i>}</div>;
  const clear = kind === "clear" && shut, spot = placed(d), query = new URLSearchParams({ "preview-admin": "", section: "overview", theme: dark ? "dark" : "light" }), state = new URLSearchParams(location.search).get("queue");
  if (state) query.set("state", state);
  const print = (which: string) => <div className={`dk-folder is-${which}`} ref={keep(which)} style={which === "front" ? { clipPath: FLAP_PATH } : undefined}>{clear ? which === "back" && <ClosedFolderPrint /> : <InboxPrint kind={kind === "clear" ? "other" : kind} position={1} />}</div>;

  return <div className="dk" ref={root} data-scene={scene} data-narrow={d.narrow || undefined} data-clear={kind === "clear" || undefined}>
    <div className="dk-app" ref={keep("app")}><iframe ref={frame} title="Overview, sample workspace" src={`../overview/?${query}`} tabIndex={scene === "over" ? 0 : -1} aria-hidden={scene !== "over"} /></div>
    {scene !== "over" && <>
      <div className="dk-floor" ref={keep("floor")} aria-hidden="true"><i ref={keep("warm")} /></div>
      <div className="dk-team" ref={keep("team")} aria-hidden="true" />
      <div className="dk-scene" aria-hidden="true">
        {print("back")}
        <div className="dk-page" ref={keep("page")} data-fading={fading || undefined}><div className="dk-grey" ref={keep("grey")}><div className="dk-half">{quarter(0, 0)}{quarter(1, 0)}</div><div className="dk-half is-foot">{quarter(0, 1)}{quarter(1, 1)}</div></div></div>
        <div className="dk-otto" ref={keep("otto")} style={{ width: d.otto }}><Otto pose={scene === "old" ? "celebrate" : "idle"} moment={scene === "choice" ? "greet" : null} watch={!reduced} /></div>
        {print("front")}
      </div>
      {(scene === "choice" || (scene === "old" && reduced)) && <main className="dk-choice" inert={scene !== "choice"}>
        <h1 data-step-heading tabIndex={-1}>Same team. <em>Clearer desk.</em></h1>
        <p>Administration has been redesigned. Overview now opens on the next decision, with who’s on shift beside it.</p>
        <div><button type="button" className="b-main" disabled={wanted !== ""} onClick={open}>{wanted && <i className="f-busy" aria-hidden="true" />}{wanted ? "Opening Overview" : "Open Overview"}</button><button type="button" className="b-quiet" disabled={wanted !== ""} onClick={compare}>See what moved</button></div>
      </main>}
      {(scene === "moved" || scene === "growing") && <main className="dk-moved" inert={scene !== "moved"} style={d.narrow ? { top: spot.y + h * spot.k + 24 } : { width: spot.x - 44 }}>
        <h1 data-step-heading tabIndex={-1}>What went where</h1>
        <ul>{MOVES.map((entry) => <li key={entry.id}><button type="button" aria-pressed={entry === move} onClick={() => setMove(entry)}><span>{entry.was}</span><b>{entry.now}</b></button>{entry === move && <p>{entry.how}</p>}</li>)}</ul>
        <button type="button" className="b-main" onClick={open}>Open Overview</button>
      </main>}
      {scene === "moved" && <Clipping key={move.id} move={move} dark={dark} k={spot.k} style={d.narrow ? { right: 14, top: spot.y + h * spot.k - move.from.h * spot.k + 6 } : { left: spot.x - 14, top: Math.min(h - 30 - move.from.h * spot.k, spot.y + h * spot.k - move.from.h * spot.k * 0.4) }} />}
      {playing && <button type="button" className="dk-skip" autoFocus onClick={() => skip.current()}>Skip</button>}
      {playing && <p className="sr-only" role="status">{scene === "old" ? "Administration has been redesigned" : scene === "laying" ? "Showing what moved" : "Opening Overview"}</p>}
    </>}
  </div>;
}

/** The piece cut out of the old page, at the scale of the new one beside it. */
function Clipping({ move, dark, k, style }: { move: Move; dark: boolean; k: number; style: CSSProperties }) {
  const { from } = move;
  return <figure className="dk-clipping" style={style}><i role="img" aria-label={`${move.was} on the old Overview`} style={{ width: from.w * k, height: from.h * k, backgroundImage: `url("../old-overview/${dark ? "dark" : "light"}-1280.webp")`, backgroundSize: `${1280 * k}px auto`, backgroundPosition: `${-from.x * k}px ${-from.y * k}px` }} /><figcaption>Before</figcaption></figure>;
}
