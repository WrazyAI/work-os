/**
 * The director. React says what is true (which step, what is placed); this moves
 * the board, the parts and Otto there with springs, so anything can be grabbed
 * or interrupted midway and simply carries on from where it is. It never holds
 * up an answer: the next form is live before a single part has landed.
 */
import type { MascotMoment, MascotPose } from "../../mascotTypes";
import type { AuthPhase, SetupStep, StepId } from "../setup";
import { DOCK, PART_IDS, clamp, ground, hole, lerp, middle, project, unproject, type PartId, type Plan, type Point, type Rect, type View } from "./geometry";
import type { Poster } from "../reveal/poster";
import { sound } from "./sound";

class Spring {
  v: number; to: number; d = 0;
  constructor(v = 0, public k = 170, public c = 20, public eps = 0.05) { this.v = v; this.to = v; }
  step(dt: number) { this.d += ((this.to - this.v) * this.k - this.d * this.c) * dt; this.v += this.d * dt; }
  put(v: number) { this.v = v; this.to = v; this.d = 0; }
  get still() { return Math.abs(this.to - this.v) < this.eps && Math.abs(this.d) < this.eps * 8; }
  rest() { this.v = this.to; this.d = 0; }
}
type Space = "board" | "screen";
type Mode = "away" | "pile" | "head" | "drag" | "hover" | "seat";
class Part {
  mode: Mode = "away"; space: Space = "board";
  sx = new Spring(0, 210, 21); sy = new Spring(0, 210, 21); ss = new Spring(1, 150, 21, 0.001); sr = new Spring(0, 120, 9);
  rot = new Spring(1, 130, 20, 0.002);
  x = new Spring(0, 120, 20); y = new Spring(0, 120, 20); z = new Spring(1, 260, 17); r = new Spring(0, 120, 17); s = new Spring(1, 130, 20, 0.001);
  all = [this.sx, this.sy, this.ss, this.sr, this.rot, this.x, this.y, this.z, this.r, this.s];
}
const DEPTH = 430;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const out = (t: number) => 1 - (1 - t) ** 3;
/** Left shoulder, left elbow, right shoulder, right elbow, in the rig's own degrees. */
const ARMS = {
  rest: [30, -14, -30, 14], balance: [104, 52, -104, -52], up: [124, 38, -124, -38], wide: [94, 6, -94, -6], tuck: [44, -96, -44, 96],
  wave: [30, -14, -112, -44], droop: [12, -6, -12, 6], draw: [40, -60, -62, -18], dangle: [70, 20, -70, -20], show: [104, 52, -70, -16],
} as const;
/** Where his boots and the top of his head sit, as a share of his width. */
const FEET = 173 / 160, CROWN = 168 / 160;
const POP: Record<PartId, number> = { you: 210, work: 120, week: 170, privacy: 260 };

export interface Cue { step: StepId; phase: AuthPhase; done: SetupStep[]; submitting: boolean; plan: Plan }
export interface Nodes {
  scene: HTMLElement; board: HTMLElement; otto: HTMLElement; ottoShadow: HTMLElement; bits: HTMLElement; tab: HTMLElement; light: HTMLElement; lamp: HTMLElement; ribbon: SVGSVGElement; day: HTMLElement;
  parts: Record<PartId, HTMLElement>; shadows: Record<PartId, HTMLElement>; strokes: SVGPathElement[];
}
export interface Hooks { land: (id: PartId) => void; mood: (pose: MascotPose | MascotMoment, ms?: number) => void; near: (id: PartId | null) => void; settle: (stage: "live" | "home" | "done" | "unveiled" | "built") => void; say?: (id: PartId) => void; /** The motion threw, and has stopped. */ broken: (error: unknown) => void }

export class Stage {
  cam = { cx: new Spring(0, 62, 15), cy: new Spring(0, 62, 15), k: new Spring(1, 62, 15, 0.0005), tilt: new Spring(54, 62, 15), spin: new Spring(45, 62, 15), dip: new Spring(0, 420, 15) };
  otto = { x: new Spring(0, 150, 20), y: new Spring(0, 150, 20), h: new Spring(0, 300, 22), size: new Spring(130, 110, 19), rot: new Spring(0, 190, 12), q: new Spring(1, 430, 15, 0.002), al: new Spring(30, 210, 13), ar: new Spring(-30, 210, 13), fl: new Spring(-14, 150, 9), fr: new Spring(14, 150, 9), hr: new Spring(0, 170, 9), hy: new Spring(0, 260, 12) };
  parts: Record<PartId, Part> = { you: new Part(), work: new Part(), week: new Part(), privacy: new Part() };
  sun = new Spring(0, 40, 12, 0.002); night = new Spring(0, 40, 12, 0.002); lift = new Spring(0, 130, 19, 0.001);
  /** Where the last thing landed: new light spreads from there. */
  origin: Point = [0, 0];
  pressed: PartId | null = null; dropped: PartId | null = null;
  private springs = [...Object.values(this.cam), ...Object.values(this.otto), this.sun, this.night, this.lift, ...PART_IDS.flatMap((id) => this.parts[id].all)];
  private nodes: Nodes | null = null; private now: Cue | null = null;
  private frame = 0; private last = 0; private run = 0; private busy = false; private fidget = 0; private fidgets = 0;
  private tweens: { t: number; ms: number; fn: (t: number) => void; end: () => void }[] = [];
  private hand: { id: PartId; x: number; y: number; dx: number; dy: number; near: number } | null = null;
  private held: { x: number; y: number } | null = null;
  private perch: (() => Point) | null = null;
  private trail: Point[] | null = null; private laid: number[] = []; private landedAt = 0;
  private lifting = false; private sketching = false;
  private poster: Poster | null = null; private pulling = false; private building = false;
  private fin: { match: boolean; live: Record<PartId, number>; open: number; zones: Record<PartId, Rect>; fade: number } | null = null;

  constructor(private hooks: Hooks, public reduced: boolean, private returning = false) {}

  attach(nodes: Nodes) { this.nodes = nodes; this.wake(); }
  detach() { cancelAnimationFrame(this.frame); clearTimeout(this.fidget); this.frame = 0; this.nodes = null; this.now = null; this.stop(); this.hand = null; this.held = null; this.fin = null; this.poster = null; this.pulling = false; this.building = false; }

  /* Clock */
  wake() { if (!this.frame && this.nodes) { delete this.nodes.scene.dataset.still; this.last = performance.now(); this.frame = requestAnimationFrame(this.tick); } }
  private tick = (at: number) => { try { this.step(at); } catch (error) { this.fail(error); } };
  /** Nothing outside React may stop setup, so it is told instead. */
  fail(error: unknown) { this.detach(); this.hooks.broken(error); }
  private step(at: number) {
    const span = Math.min(90, Math.max(0, at - this.last)); this.last = at;
    for (const tween of [...this.tweens]) {
      tween.t = Math.min(1, tween.t + span / tween.ms); tween.fn(tween.t);
      if (tween.t >= 1) { this.tweens = this.tweens.filter((entry) => entry !== tween); tween.end(); }
    }
    this.couple();
    for (let left = span / 1000; left > 0.0001; left -= 1 / 240) { const dt = Math.min(left, 1 / 240); for (const spring of this.springs) spring.step(dt); }
    this.draw();
    const moving = this.tweens.length || this.hand || this.held || this.trail?.length || this.springs.some((spring) => !spring.still);
    this.frame = 0;
    if (moving && this.nodes) this.frame = requestAnimationFrame(this.tick);
    else { this.springs.forEach((spring) => spring.rest()); if (this.nodes) this.nodes.scene.dataset.still = ""; }
  }
  private tween(ms: number, fn: (t: number) => void) { return new Promise<void>((end) => { this.tweens.push({ t: 0, ms, fn, end }); this.wake(); }); }
  private sleep(ms: number) { return this.tween(ms, () => {}); }
  /** Abandons whatever was being performed. Its promises simply never resolve. */
  private stop() { this.run += 1; this.tweens = []; this.busy = false; this.perch = null; this.sketching = false; this.building = false; }
  private play(scene: () => Promise<void>) {
    this.stop();
    const id = this.run; this.busy = true;
    scene().then(() => { if (id === this.run) this.busy = false; }, (error) => this.fail(error));
    this.wake();
  }

  /* What is true now */
  cue(next: Cue) {
    const prev = this.now; this.now = next;
    if (this.fin || (this.lifting && next.step === "ready")) return;
    if (!prev || this.reduced) { this.settle(next, true); if (!this.reduced && !this.returning && next.step === "connect" && next.phase === "idle") this.sketch(); this.idle(); return; }
    const same = prev.step === next.step && prev.phase === next.phase && prev.submitting === next.submitting;
    if (same) {
      if (prev.plan === next.plan) return;
      if (this.poster) { this.poster.size(next.plan.w, next.plan.h); this.hurry(); return; }
      if (this.building) { this.building = false; this.stop(); this.settle(next, true); this.hooks.settle("built"); return; }
      const drawing = this.sketching; this.stop(); this.settle(next, prev.plan.w !== next.plan.w || prev.plan.h !== next.plan.h);
      if (drawing) this.sketch();
      return;
    }
    this.idle();
    if (next.step === "connect") return this.connect(next, prev);
    if (next.step === prev.step) return next.submitting ? this.press(next) : this.release(next);
    this.swap(prev, next);
  }
  private modeOf(id: PartId, cue: Cue): Mode {
    if (cue.step === "connect") return cue.phase === "connected" ? "pile" : "away";
    if (cue.step === "ready" || cue.step === "myday") return "seat";
    if (cue.step === id) return cue.submitting ? "hover" : "head";
    return cue.done.includes(id) ? "seat" : "pile";
  }
  private settle(cue: Cue, snap: boolean) {
    const { plan } = cue, at = plan.otto[cue.step === "connect" ? "connect" : cue.step === "ready" || cue.step === "myday" ? "ready" : cue.step];
    this.aimView(plan.view);
    PART_IDS.forEach((id) => { this.mode(id, this.modeOf(id, cue)); if (this.modeOf(id, cue) === "seat") this.hooks.land(id); });
    this.aimOtto(at.x, at.y, at.size); this.otto.h.to = 0; this.otto.rot.to = 0;
    this.arms(cue.step === "work" ? "show" : PART_IDS.includes(cue.step as PartId) ? "balance" : cue.step === "ready" ? "wave" : cue.phase === "failed" ? "droop" : "rest");
    this.strokes(1);
    if (snap) { this.springs.forEach((spring) => spring.rest()); this.couple(); this.springs.forEach((spring) => spring.rest()); }
    this.wake();
  }
  private aimView(view: View) { for (const key of ["cx", "cy", "k", "tilt", "spin"] as const) this.cam[key].to = view[key]; }
  private get view(): View { const { cx, cy, k, tilt, spin, dip } = this.cam; return { cx: cx.v, cy: cy.v + dip.v, k: k.v, tilt: tilt.v, spin: spin.v }; }
  private aimOtto(x: number, y: number, size: number) { this.otto.x.to = x; this.otto.y.to = y; this.otto.size.to = size; }
  private arms(name: keyof typeof ARMS) { [this.otto.al.to, this.otto.fl.to, this.otto.ar.to, this.otto.fr.to] = ARMS[name]; }

  /** Changes how a part is held without moving it: the same spot, in the other frame. */
  private frameOf(id: PartId, space: Space) {
    const part = this.parts[id], view = this.view;
    if (part.space === space) return;
    if (space === "screen") { const [x, y] = project(view, part.x.v, part.y.v, part.z.v); part.sx.put(x); part.sy.put(y); part.ss.v = part.s.v * view.k; part.sr.put(0); }
    else { const [x, y, z] = unproject(view, part.sx.v, part.sy.v, DEPTH); part.x.put(x); part.y.put(y); part.z.put(z); part.s.v = part.ss.v / view.k; part.r.put(0); }
    part.space = space;
  }
  private mode(id: PartId, mode: Mode) {
    const part = this.parts[id], { plan } = this.now!;
    part.mode = mode;
    if (mode === "head" || mode === "drag") { this.frameOf(id, "screen"); part.rot.to = 0; part.ss.to = plan.face[id] * (mode === "drag" ? 0.9 : 1); return; }
    this.frameOf(id, "board"); part.rot.to = 1;
    if (mode === "seat" || mode === "hover") { const [x, y] = middle(plan.rects, plan.rects.parts[id]); part.x.to = x; part.y.to = y; part.z.to = mode === "hover" ? 64 : 1; part.r.to = 0; part.s.to = DOCK[id]; }
    else { const pile = plan.pile[id]; part.x.to = pile.x; part.y.to = pile.y; part.r.to = pile.r; part.s.to = pile.s; if (mode === "away") part.z.put(2200); else part.z.to = 3; }
  }
  private holeAt(id: PartId, view = this.now!.plan.view): Point { const { rects } = this.now!.plan; return project(view, ...middle(rects, hole(rects, id))); }

  /** Whatever rides on something else follows it. The card on Otto's head trails
   *  him a little, and he leans to keep it up: that lag is the balancing act. */
  private couple() {
    if (!this.now) return;
    const { otto } = this, { plan } = this.now;
    if (this.held) { otto.x.to = this.held.x; otto.y.to = this.held.y; otto.rot.to = clamp(otto.x.d * 0.03, -34, 34); }
    else if (this.perch) { const [x, y] = this.perch(); otto.x.put(x); otto.y.put(y); }
    for (const id of PART_IDS) {
      const part = this.parts[id];
      if (part.mode === "head") {
        const tall = plan.rects.parts[id].h * part.ss.v;
        part.sx.to = otto.x.v; part.sy.to = otto.y.v - otto.h.v - otto.size.v * CROWN * otto.q.v - tall / 2 - 3;
        part.sr.to = clamp((otto.x.v - part.sx.v) * 0.09, -9, 9);
        otto.hr.to = clamp(part.sr.v * 0.7 + (part.sx.v - otto.x.v) * 0.05, -12, 12);
      } else if (part.mode === "drag" && this.hand) {
        const { hand } = this, [hx, hy] = this.holeAt(id);
        part.sx.to = hand.x - hand.dx * (1 - hand.near * 0.8); part.sy.to = hand.y - hand.dy * (1 - hand.near * 0.8);
        part.sr.to = clamp(part.sx.d * 0.012, -16, 16) * (1 - hand.near);
        const reach = plan.narrow ? 150 : 260;
        hand.near = clamp(1 - (Math.hypot(hand.x - hx, hand.y - hy) - 30) / reach);
        const flat = hand.near ** 1.4;
        part.rot.to = flat * 0.94; part.ss.to = lerp(plan.face[id] * 0.9, DOCK[id] * plan.view.k * 1.12, flat);
        otto.hr.to = clamp((part.sx.v - otto.x.v) * 0.05, -14, 14);
      }
    }
    if (this.lifting) this.raise(this.lift.v);
  }

  private draw() {
    const { nodes, view, otto } = this;
    if (!nodes || !this.now) return;
    const { plan } = this.now, { rects } = plan;
    nodes.board.style.transform = `translate3d(${view.cx}px, ${view.cy}px, 0) scale3d(${view.k}, ${view.k}, ${view.k}) rotateX(${view.tilt}deg) rotateZ(${-view.spin}deg)`;
    for (const id of PART_IDS) {
      const part = this.parts[id], node = nodes.parts[id], shade = nodes.shadows[id], flat = clamp(part.rot.v, -0.1, 1.06);
      const [hx, hy] = middle(rects, rects.parts[id]);
      const screen = part.space === "screen";
      const [x, y, z] = screen ? unproject(view, part.sx.v, part.sy.v, DEPTH) : [part.x.v, part.y.v, Math.max(1, part.z.v)];
      const scale = screen ? part.ss.v / view.k : part.s.v;
      node.style.transform = `translate3d(${x - hx}px, ${y - hy}px, ${z}px) rotateZ(${view.spin * (1 - flat) + (screen ? 0 : part.r.v) * flat}deg) rotateX(${-view.tilt * (1 - flat)}deg) rotateZ(${part.sr.v * (1 - flat)}deg) scale(${scale})`;
      node.style.visibility = part.mode === "away" ? "hidden" : "";
      // Once its place in the page is live, the card and its outline are gone.
      const left = this.fin?.match && this.fin.live[id] >= 1 ? 0 : 1;
      node.style.opacity = left ? "" : "0";
      // Its shadow is where it would land, so a carried part shows its target.
      const [gx, gy] = screen ? ground(view, part.sx.v, part.sy.v) : [x + z * 0.22, y + z * 0.1];
      const deep = part.mode === "away" ? 0 : part.mode === "drag" ? 0.12 + 0.22 * flat : screen ? 0 : z < 1.6 ? 0 : 0.3 * Math.exp(-z / 420);
      shade.style.opacity = (deep * left * (this.fin ? 0.5 : 1)).toFixed(3);
      if (deep) shade.style.transform = `translate3d(${gx - hx}px, ${gy - hy}px, 0.5px) rotateZ(${screen ? 0 : part.r.v}deg) scale(${screen ? lerp(0.5, 1, flat) * scale : scale})`;
    }
    const size = otto.size.v, q = clamp(otto.q.v, 0.45, 1.4);
    nodes.otto.style.width = `${size}px`;
    nodes.otto.style.transform = `translate3d(${otto.x.v - size / 2}px, ${otto.y.v - otto.h.v - size * FEET}px, 0) rotate(${otto.rot.v}deg) scale(${1 / Math.sqrt(q)}, ${q})`;
    const put = (name: string, value: number, unit: string) => nodes.otto.style.setProperty(name, `${value.toFixed(2)}${unit}`);
    put("--al", otto.al.v, "deg"); put("--fl", otto.fl.v, "deg"); put("--ar", otto.ar.v, "deg"); put("--fr", otto.fr.v, "deg"); put("--hr", otto.hr.v, "deg"); put("--hy", otto.hy.v, "px");
    const air = clamp(1 - otto.h.v / 260, 0.25, 1) * (this.held ? 0.35 : 1);
    nodes.ottoShadow.style.transform = `translate3d(${otto.x.v - size * 0.3}px, ${otto.y.v - size * 0.055}px, 0) scale(${air})`;
    nodes.ottoShadow.style.width = `${size * 0.6}px`; nodes.ottoShadow.style.height = `${size * 0.11}px`; nodes.ottoShadow.style.opacity = this.fin ? "0" : String(air * 0.26);
    nodes.light.style.transform = `translate3d(${this.sun.v * 26}%, 0, 0) skewX(${this.sun.v * -20 - 14}deg)`;
    nodes.light.style.opacity = String(clamp(1 - this.night.v * 1.3)); nodes.lamp.style.opacity = this.night.v.toFixed(3);
    const [tx, ty] = project(view, -rects.width / 2, rects.height / 2);
    nodes.tab.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
    if (this.trail) this.drawTrail(nodes.ribbon);
    if (this.fin) this.drawDay(nodes.day, view);
  }

  /* Otto's vocabulary */
  private hop(to: Point | (() => Point), ms: number, height: number, size?: number) {
    const { otto } = this, from: Point = [otto.x.v, otto.y.v], start = otto.size.v, goal = typeof to === "function" ? to : () => to;
    this.perch = null; sound.hop(); otto.h.put(0);
    return this.tween(ms, (t) => {
      const [x, y] = goal(), e = lerp(t, ease(t), 0.45);
      otto.x.put(lerp(from[0], x, e)); otto.y.put(lerp(from[1], y, e)); otto.h.put(4 * height * t * (1 - t));
      if (size) otto.size.put(lerp(start, size, e));
      otto.rot.to = clamp((x - from[0]) * 0.06, -16, 16) * Math.sin(Math.PI * t); otto.q.to = 1 + 0.16 * Math.sin(Math.PI * t);
    }).then(() => { otto.h.put(0); otto.rot.to = 0; otto.q.to = 1; otto.q.v = 0.7; if (typeof to === "function") this.perch = to; });
  }
  private thud(id: PartId | null, x: number, y: number, force = 1) {
    this.origin = [x, y];
    this.cam.dip.d += 190 * force;
    for (const other of PART_IDS) { const part = this.parts[other]; if (other !== id && (part.mode === "seat" || part.mode === "pile")) part.z.d += (230 + 60 * PART_IDS.indexOf(other)) * force; }
    sound.thud(); this.puff(x, y, force);
  }
  /** Paper scraps thrown up by a landing. */
  private puff(x: number, y: number, force = 1, tones = ["#fdfcf6", "#fdfcf6", "#191b16"]) {
    const { nodes } = this;
    if (!nodes || this.reduced) return;
    for (let i = 0; i < 11; i += 1) {
      const bit = document.createElement("i"), angle = (i / 11) * Math.PI * 2 + 0.3, far = (46 + ((i * 37) % 48)) * force, side = 5 + ((i * 7) % 8);
      bit.style.cssText = `left:${x}px;top:${y}px;width:${side}px;height:${side * 0.7}px;background:${tones[i % tones.length]}`;
      nodes.bits.append(bit);
      bit.animate([{ transform: "translate(-50%,-50%)" }, { transform: `translate(${Math.cos(angle) * far * 0.8}px, ${Math.sin(angle) * far * 0.4 - 34 * force}px) rotate(${i * 50}deg)`, offset: 0.4, easing: "ease-in" }, { transform: `translate(${Math.cos(angle) * far * 1.3}px, ${Math.sin(angle) * far * 0.65 + 18}px) rotate(${i * 110}deg)`, opacity: 0 }], { duration: 460 + i * 22, easing: "cubic-bezier(.1,.8,.4,1)" }).finished.then(() => bit.remove(), () => bit.remove());
    }
  }
  /** The part flies flat into its cut-out. */
  private slam(id: PartId, ms: number, arc: number) {
    const { rects } = this.now!.plan, part = this.parts[id];
    this.frameOf(id, "board"); part.mode = "seat";
    const [x, y] = middle(rects, rects.parts[id]), from = [part.x.v, part.y.v, part.z.v, part.rot.v, part.s.v, part.r.v] as const;
    return this.tween(ms, (t) => {
      const e = ease(t);
      part.x.put(lerp(from[0], x, e)); part.y.put(lerp(from[1], y, e)); part.z.put(lerp(from[2], 1, t * t * t) + 4 * arc * t * (1 - t));
      part.rot.put(lerp(from[3], 1, out(Math.min(1, t * 1.5)))); part.s.put(lerp(from[4], DOCK[id], e)); part.r.put(lerp(from[5], 0, e));
    });
  }

  /* Scenes */
  /** Otto draws the plan himself, line by line. */
  private sketch() {
    this.strokes(0); this.arms("rest");
    this.play(async () => {
      this.sketching = true;
      const { otto } = this, { plan } = this.now!, home = plan.otto.connect, strokes = this.nodes?.strokes ?? [], lengths = strokes.map((path) => path.getTotalLength()), total = lengths.reduce((a, b) => a + b, 0);
      otto.size.put(home.size * 0.72); this.arms("draw");
      await this.tween(3600, (t) => {
        const at = lerp(t, ease(t), 0.6) * total; let left = at, i = 0;
        while (i < lengths.length - 1 && left > lengths[i]!) { left -= lengths[i]!; i += 1; }
        strokes.forEach((path, n) => { path.style.strokeDashoffset = String(n < i ? 0 : n > i ? 1 : 1 - left / lengths[i]!); });
        const point = strokes[i]?.getPointAtLength(left); if (!point) return;
        const [x, y] = project(this.view, point.x - plan.rects.width / 2, point.y - plan.rects.height / 2);
        otto.x.to = x - otto.size.v * 0.52; otto.y.to = y - otto.size.v * 0.02; otto.h.to = Math.abs(Math.sin(at / 58)) * 7; otto.rot.to = clamp(otto.x.d * 0.012, -9, 9);
      });
      this.sketching = false; otto.h.to = 0; otto.rot.to = 0; this.strokes(1);
      await this.hop([home.x, home.y], 520, 60, home.size);
      this.arms("rest"); this.hooks.mood("celebrate", 900);
    });
  }
  private strokes(p: number) { this.nodes?.strokes.forEach((path) => { path.style.strokeDashoffset = String(1 - p); }); }
  private connect(next: Cue, prev: Cue) {
    const { plan } = next, home = plan.otto.connect, { otto } = this;
    this.strokes(1); this.aimView(plan.view);
    if (next.phase !== "connected") PART_IDS.forEach((id) => this.mode(id, "away"));
    if (prev.step !== "connect") { this.play(async () => { this.arms("rest"); await this.hop([home.x, home.y], 480, 80, home.size); }); return; }
    this.play(async () => {
      this.aimOtto(home.x, home.y, home.size); otto.h.to = 0; otto.rot.to = 0;
      if (next.phase === "waiting") { this.arms("rest"); for (;;) { await this.sleep(2300); this.arms("wide"); await this.hop([home.x, home.y], 330, 26); this.arms("rest"); } }
      if (next.phase === "finishing") { this.arms("up"); for (;;) { otto.q.v = 0.86; await this.sleep(260); } }
      if (next.phase === "failed") { this.arms("droop"); otto.hr.to = -9; otto.hy.to = 5; return; }
      otto.hr.to = 0; otto.hy.to = 0;
      if (next.phase !== "connected") { this.arms("rest"); return; }
      // The kit arrives from above, a part at a time.
      this.arms("up"); otto.hr.to = -5;
      await Promise.all(PART_IDS.map(async (id, i) => {
        const part = this.parts[id];
        await this.sleep(1 + i * 120);
        this.mode(id, "pile"); part.x.rest(); part.y.rest(); part.r.put(plan.pile[id].r + 60); part.r.to = plan.pile[id].r; part.s.rest(); part.rot.put(1);
        await this.tween(430, (t) => part.z.put(lerp(1500, 3, t * t)));
        part.z.d = 330; const [x, y] = project(this.view, part.x.v, part.y.v); this.thud(null, x, y, 0.7); sound.note(i); otto.q.v = 0.86;
      }));
      this.hooks.mood("celebrate", 800); this.arms("wide"); await this.hop([home.x, home.y], 360, 46);
    });
  }
  private swap(prev: Cue, next: Cue) {
    const placed = this.pressed === prev.step && next.done.includes(prev.step as SetupStep) ? (prev.step as PartId) : null, dropped = this.dropped === placed;
    this.pressed = null; this.dropped = null; this.hand = null; this.hooks.near(null);
    for (const id of PART_IDS) { const mode = this.modeOf(id, next); if (id === placed) continue; if (mode === "seat") this.hooks.land(id); if (id !== next.step) this.mode(id, mode); }
    const { otto } = this;
    otto.hy.to = 0;
    this.play(async () => {
      if (placed) {
        // It lands where the board is now; the camera only moves afterwards.
        const at = this.holeAt(placed, this.view), stomp: Point = [at[0], at[1] + otto.size.v * 0.06];
        if (dropped || this.parts[placed].space === "board") {
          await this.slam(placed, 110, 0); this.land(placed, at, 0.75);
          this.arms("up"); await this.hop(stomp, 250, 70);
        } else {
          otto.q.to = 0.76; this.arms("tuck"); await this.sleep(80);
          this.arms("up"); await Promise.all([this.slam(placed, 340, 150), this.hop(stomp, 350, 96)]);
          this.land(placed, at, 1);
        }
        otto.q.v = 0.6; this.cam.dip.d += 90;
        await this.sleep(150);
      }
      this.aimView(next.plan.view);
      if (next.step === "ready" || next.step === "myday") {
        const at = next.plan.otto.ready; this.hooks.mood("celebrate", 2600);
        await this.hop([at.x, at.y], 620, 170, at.size); this.arms("wave"); return;
      }
      const id = next.step as PartId, at = next.plan.otto[id];
      this.mode(id, "head"); sound.lift(); this.arms(id === "work" ? "show" : "balance");
      await this.hop([at.x, at.y], 400, 64, at.size);
      this.parts[id].sr.d += 60; otto.q.v = 0.78;
    });
  }
  private land(id: PartId, at: Point, force: number) { this.thud(id, at[0], at[1], force); this.parts[id].z.put(1); sound.note(PART_IDS.indexOf(id)); this.hooks.land(id); }
  /** While setup saves, Otto jumps on the last part to get it in. */
  private press(next: Cue) {
    const id = next.step as PartId, at = this.holeAt(id), { otto } = this; this.hand = null; this.hooks.near(null);
    this.play(async () => {
      this.mode(id, "hover"); this.arms("up");
      await this.hop([at[0], at[1] - 64 * this.cam.k.v * 0.8], 380, 90);
      for (;;) { this.parts[id].z.d -= 420; otto.q.v = 0.7; this.cam.dip.d += 50; sound.tick(); await this.hop([at[0], at[1] - 40 * this.cam.k.v], 340, 44); }
    });
  }
  private release(next: Cue) {
    const id = next.step as PartId, at = next.plan.otto[id];
    this.pressed = null; this.dropped = null;
    this.play(async () => { sound.no(); this.mode(id, "head"); this.arms(id === "work" ? "show" : "balance"); this.hooks.mood("recover", 1500); await this.hop([at.x, at.y], 420, 60, at.size); });
  }

  /** After an interruption, everything not in hand carries on to where it belongs. */
  private tidy(except: PartId | null) {
    if (!this.now) return;
    this.aimView(this.now.plan.view);
    for (const id of PART_IDS) { if (id === except) continue; const mode = this.modeOf(id, this.now); this.mode(id, mode); if (mode === "seat") this.hooks.land(id); }
  }

  /* Hands on */
  grab(id: PartId, x: number, y: number) {
    if (this.now?.submitting || this.fin) return false;
    const part = this.parts[id];
    this.stop(); this.tidy(id); this.mode(id, "drag");
    const at = this.now!.plan.otto[id]; this.aimOtto(at.x, at.y, at.size); this.otto.h.to = 0; this.otto.rot.to = 0; this.arms("up"); this.otto.q.to = 1; this.otto.q.v = 1.12;
    this.hand = { id, x, y, dx: x - part.sx.v, dy: y - part.sy.v, near: 0 };
    sound.lift(); this.wake(); return true;
  }
  /** Returns the cut-out under the pointer, if any. */
  drag(x: number, y: number): PartId | null {
    if (!this.hand) return null;
    this.hand.x = x; this.hand.y = y;
    const over = this.over(x, y, this.hand.id); this.hooks.near(over === this.hand.id ? over : null); this.wake(); return over;
  }
  private over(x: number, y: number, mine: PartId): PartId | null {
    const { plan } = this.now!, [gx, gy] = ground(this.view, x, y), slack = (id: PartId) => (id === mine ? (plan.narrow ? 26 : 40) : 0) / this.cam.k.v;
    return [mine, ...PART_IDS].find((id) => { const r = hole(plan.rects, id), [mx, my] = middle(plan.rects, r); return Math.abs(gx - mx) < r.w / 2 + slack(id) && Math.abs(gy - my) < r.h / 2 + slack(id); }) ?? null;
  }
  /** Lets go. "fits" leaves the part over its cut-out for the answer to decide. */
  drop(): "fits" | "wrong" | "away" {
    const { hand } = this;
    if (!hand) return "away";
    const over = this.over(hand.x, hand.y, hand.id); this.hand = null; this.hooks.near(null);
    if (over === hand.id) return "fits";
    this.putBack(hand.id, over !== null); return over ? "wrong" : "away";
  }
  /** The system took the pointer away. That is not a choice, so nothing is placed. */
  letGo() { if (!this.hand) return; const { id } = this.hand; this.hand = null; this.hooks.near(null); this.putBack(id, false); }
  /** Back onto Otto's head, with a shake of it when the part did not belong. */
  putBack(id: PartId, no: boolean) {
    this.pressed = null; this.dropped = null; this.mode(id, "head"); this.arms(id === "work" ? "show" : "balance");
    if (no) { sound.no(); this.hooks.mood("recover", 900); this.play(async () => { for (const turn of [15, -15, 11, -7]) { this.otto.hr.v += turn; await this.sleep(110); } }); }
    this.wake();
  }
  /** An answer changed: the card jolts and Otto catches the balance. */
  nudge(way: number) {
    if (this.reduced || !this.now) return;
    const id = this.now.step as PartId, part = this.parts[id];
    if (part?.mode !== "head") return;
    part.sr.d += 70 * way; part.sy.d -= 120; this.otto.q.v = Math.min(this.otto.q.v, 0.92); this.wake();
  }
  /** A new tool drops into his hand. */
  catchTool() {
    if (this.reduced || !this.now || this.parts.work.mode !== "head") return;
    this.otto.ar.d -= 620; this.hooks.mood("celebrate", 900); window.setTimeout(() => { this.otto.ar.d += 420; this.otto.q.v = Math.min(this.otto.q.v, 0.86); this.parts.work.sy.d += 120; sound.tick(); this.wake(); }, 300); this.wake();
  }
  /** Tips the card toward the hour being dragged. */
  tip(amount: number) { const part = this.parts.week; if (this.reduced || part.mode !== "head") return; part.sr.d += clamp(amount, -40, 40); this.wake(); }
  /** Where the sun is for an hour of the day, and whether the lamp is on. */
  daylight(hour: number) {
    const at = ((hour % 24) + 24) % 24;
    this.sun.to = clamp((at - 13) / 7, -1.2, 1.2); this.night.to = at < 5 || at > 21 ? 1 : at < 7 ? (7 - at) / 2 : at > 18 ? (at - 18) / 3 : 0;
    if (this.reduced) { this.sun.rest(); this.night.rest(); } this.wake();
  }
  pickUp(x: number, y: number) { if (this.reduced || this.fin || this.lifting || this.now?.submitting) return; this.stop(); this.tidy(null); this.strokes(1); this.held = { x, y: y + this.otto.size.v * 0.75 }; this.otto.h.to = 0; this.arms("dangle"); this.hooks.mood("lift", 60_000); this.wake(); }
  carry(x: number, y: number) { if (this.held) { this.held.x = x; this.held.y = y + this.otto.size.v * 0.75; this.wake(); } }
  putDown(moved: boolean) {
    if (!this.held || !this.now) return;
    this.held = null; const { step, plan } = this.now, at = plan.otto[step === "myday" ? "ready" : step];
    this.arms(step === "work" ? "show" : PART_IDS.includes(step as PartId) ? "balance" : "rest"); this.otto.rot.to = 0;
    this.play(async () => {
      if (moved) { this.hooks.mood("alert", 500); await this.hop([at.x, at.y], 420, 20, at.size); this.thud(null, at.x, at.y, 0.45); this.otto.hr.d += 420; this.hooks.mood("idle", 10); }
      else { this.hooks.mood("celebrate", 900); await this.hop([at.x, at.y], 340, 52); }
    });
  }
  private idle() {
    clearTimeout(this.fidget);
    if (this.reduced) return;
    const next = () => {
      this.fidget = window.setTimeout(() => {
        if (!this.busy && !this.hand && !this.held && !this.fin && !document.hidden) {
          this.fidgets += 1; const way = this.fidgets % 2 ? 1 : -1;
          if (this.now && PART_IDS.includes(this.now.step as PartId)) this.nudge(way * 0.7); else this.otto.hr.d += way * 150;
          this.wake();
        }
        next();
      }, 4200 + (this.fidgets % 3) * 1400);
    };
    next();
  }

  /* The reveal, for people who already know the old page */
  /** Otto is behind the page. He lifts a corner, says hello, then takes it down. */
  unveil(poster: Poster) {
    if (!this.now) return;
    const { otto } = this, { plan } = this.now, size = clamp(Math.min(plan.h * 0.17, plan.w * 0.2), 74, 150);
    this.poster = poster;
    const spot: Point = [plan.w - size * 0.68, size * 1.3], peek = poster.along(spot[0] - size * 0.5, spot[1]) + poster.roll;
    otto.x.put(spot[0]); otto.y.put(spot[1]); otto.size.put(size); otto.h.put(0); otto.rot.put(0); this.arms("rest");
    if (this.nodes) this.nodes.otto.style.zIndex = "";
    this.play(async () => {
      await this.sleep(500);
      void this.tween(900, (t) => { poster.faded = ease(t); });
      await this.sleep(300); this.arms("up"); otto.q.v = 0.8;
      // The corner gives a little, then comes up with him under it.
      await this.tween(260, (t) => poster.draw(peek * 0.36 * out(t))); await this.tween(140, (t) => poster.draw(peek * lerp(0.36, 0.3, t)));
      sound.lift(); this.hooks.mood("greet", 1500);
      const wave = this.tween(1500, () => poster.draw(poster.at));
      await this.tween(520, (t) => { const c = 1.5, u = t - 1; poster.draw(peek * lerp(0.3, 1, 1 + (c + 1) * u ** 3 + c * u ** 2)); }); otto.q.v = 0.84;
      await wave;
      await this.haul(true);
    });
  }
  /** Down across the window with the corner over his head, then one good tug. */
  private async haul(crouch: boolean) {
    const { poster, otto } = this; if (!poster || !this.now) return;
    const { plan } = this.now, home = plan.otto.connect, held = (): Point => { const [x, y] = poster.corner(); return [x, y + otto.size.v * 1.02]; };
    if (crouch) {
      const from = poster.at; this.hooks.mood("focus", 1400); this.arms("tuck"); otto.q.to = 0.8;
      await this.tween(190, (t) => poster.draw(from * (1 - 0.1 * out(t)))); otto.q.to = 1; this.arms("up");
    }
    if (this.nodes) this.nodes.otto.style.zIndex = "11";
    if (!this.pulling) await this.hop(held, 230, 26); else this.perch = held;
    this.pulling = false; this.arms("up"); sound.lift();
    const from = poster.at, far = Math.max(from, poster.reach * 0.47);
    await this.tween(lerp(200, 900, (far - from) / far), (t) => { poster.draw(lerp(from, far, ease(t))); otto.rot.to = -9 * Math.sin(Math.PI * t); });
    otto.rot.to = 0; otto.q.v = 0.72; await this.sleep(70);
    this.rip(); this.hooks.mood("celebrate", 1300); this.arms("wide");
    await this.hop([home.x, home.y], 640, plan.h * 0.16, home.size); this.arms("rest"); this.puff(home.x, home.y, 0.7);
  }
  private rip() {
    const { poster } = this; if (!poster) return;
    const from = poster.at, far = poster.reach + poster.roll * 1.2; sound.thud();
    void this.tween(400, (t) => poster.draw(lerp(from, far, t * t * (1.6 - 0.6 * t)))).then(() => { this.poster = null; if (this.nodes) this.nodes.otto.style.zIndex = ""; this.hooks.settle("unveiled"); });
  }
  /** Someone knows what this is, or wants to get on. */
  hurry() {
    if (!this.poster || !this.now) return false;
    const { otto } = this, home = this.now.plan.otto.connect; this.pulling = false;
    if (this.nodes) this.nodes.otto.style.zIndex = "11";
    this.play(async () => { this.rip(); this.hooks.mood("celebrate", 900); this.arms("wide"); otto.rot.to = 0; otto.q.to = 1; await this.hop([home.x, home.y], 440, 90, home.size); this.arms("rest"); });
    return true;
  }
  /** The corner can be pulled by hand once it is up. Otto hangs on. */
  pull(x: number, y: number) {
    const { poster, otto } = this; if (!poster || (!this.pulling && poster.at < poster.roll * 2)) return false;
    if (!this.pulling) { this.stop(); this.pulling = true; this.arms("up"); otto.q.to = 1; this.hooks.mood("lift", 60_000); if (this.nodes) this.nodes.otto.style.zIndex = "11"; this.perch = () => { const [cx, cy] = poster.corner(); return [cx, cy + otto.size.v * 1.02]; }; }
    poster.draw(Math.min(poster.under(x, y), poster.reach * 0.8)); this.wake(); return true;
  }
  letCorner() { if (!this.pulling) return; this.play(() => this.haul(false)); }

  /** All four parts at once, for someone whose answers are already in. */
  build() {
    if (!this.now) return;
    const { otto } = this, size = otto.size.v * 0.82;
    this.play(async () => {
      this.building = true;
      for (const id of PART_IDS) {
        const at = this.holeAt(id, this.view); this.hooks.say?.(id); this.arms("up");
        await Promise.all([this.slam(id, 350, 190), this.hop([at[0], at[1] + size * 0.06], 360, 120, size)]);
        this.land(id, at, 1); otto.q.v = 0.6; this.cam.dip.d += 90; this.hooks.mood("celebrate", 500);
        await this.sleep(250);
      }
      this.building = false; this.hooks.settle("built");
    });
  }

  /* The ending */
  /** 0 is flat on the table, 1 is standing. Works by hand and by itself. */
  private raise(p: number) {
    if (!this.now || !this.nodes) return;
    const { view, upright } = this.now.plan, t = clamp(p, 0, 1.08);
    for (const key of ["cx", "cy", "k", "tilt", "spin"] as const) this.cam[key].put(lerp(view[key], upright[key], key === "k" ? t * t : t));
    this.nodes.scene.style.perspective = t < 0.004 ? "" : `${Math.round(lerp(9000, 1700, clamp(t)))}px`;
    if (!this.fin) for (const id of PART_IDS) this.parts[id].z.to = 1 + POP[id] * clamp(t);
  }
  startLift() { if (this.fin || this.now?.step !== "ready") return; this.stop(); this.lifting = true; this.arms("up"); this.hooks.mood("focus", 60_000); sound.lift(); this.wake(); }
  liftTo(p: number) { if (!this.lifting) return; this.lift.to = clamp(p); this.wake(); }
  /** True when it was lifted far enough to stay up. */
  endLift(cancelled = false): boolean {
    if (!this.lifting) return false;
    if (this.lift.to > 0.42 && !cancelled) return true;
    this.lift.to = 0; PART_IDS.forEach((id) => { this.parts[id].z.to = 1; }); this.arms("wave"); this.hooks.mood("idle", 10);
    this.play(async () => { while (this.lift.v > 0.003) await this.sleep(60); this.lift.put(0); this.raise(0); this.lifting = false; this.thud(null, this.now!.plan.w * 0.56, this.now!.plan.h * 0.65, 0.6); });
    return false;
  }

  /** Clears the ending away, whether it finished or was skipped. */
  end() {
    this.stop(); this.fin = null; this.lifting = false; this.trail = null; this.lift.put(0); this.now = null;
    PART_IDS.forEach((id) => { this.parts[id].z.k = 260; this.parts[id].z.c = 17; });
    if (!this.nodes) return;
    this.nodes.scene.style.perspective = ""; this.nodes.day.removeAttribute("style"); this.nodes.bits.replaceChildren(); [...this.nodes.ribbon.children].forEach((path) => path.setAttribute("d", ""));
  }
  finale(zones: Record<PartId, Rect>, match: boolean, home: Rect) {
    const { plan } = this.now!, { otto, parts } = this, { rects } = plan, from = this.lifting ? this.lift.v : 0;
    this.stop(); clearTimeout(this.fidget);
    this.fin = { match, live: { you: 0, work: 0, week: 0, privacy: 0 }, open: 0, zones, fade: 0 };
    this.lifting = true; this.lift.put(from);
    const size = clamp(plan.h * 0.115, 58, 112);
    const top = (x: number) => (): Point => project(this.view, x - rects.width / 2, -rects.height / 2);
    const center = (r: Rect) => r.x + r.w / 2;
    this.play(async () => {
      // Lift
      if (from < 0.5) {
        const [bx, by] = project(this.view, -rects.width / 2, rects.height / 2);
        await this.hop([bx, Math.min(by + size * 0.5, plan.h + size * 0.2)], 330, 90, size);
        this.hooks.mood("focus", 1200); otto.q.to = 0.62; this.arms("tuck"); await this.sleep(150); otto.q.to = 1; otto.q.v = 1.3; this.arms("up");
      }
      sound.lift();
      for (const id of PART_IDS) { parts[id].z.k = 120; parts[id].z.c = 15; parts[id].z.to = POP[id]; }
      const lifted = this.tween(lerp(760, 260, from), (t) => { const c = 1.4, u = t - 1; this.lift.put(from + (1 - from) * (1 + (c + 1) * u ** 3 + c * u ** 2)); });
      await this.sleep(from < 0.5 ? 380 : 40);
      this.hooks.mood("celebrate", 9000); this.arms("up");
      const first = this.hop(top(center(zones.work) * 0.8), 420, 130, size);
      await lifted; await first;
      // Each part becomes the real thing as Otto lands above it.
      const order: PartId[] = ["work", "week", "you"];
      for (const [i, id] of order.entries()) {
        if (i) await this.hop(top(id === "you" ? rects.width - 70 : center(zones[id]) - 70), 235, 62);
        this.snap(id, i);
      }
      await this.sleep(90); this.snap("privacy", 3); await this.sleep(110);
      // The page opens to the window while he leaps for his corner. He lands with
      // his head exactly on the launcher's: its crop is 162 units wide, centred on 80, 60.
      this.trail = [[otto.x.v, otto.y.v - size * 0.3]]; this.laid = [performance.now()]; this.landedAt = 0; this.hooks.settle("live"); otto.q.v = 0.7;
      const { upright } = plan, start: Point = [otto.x.v, otto.y.v], unit = home.w / 162, goal: Point = [home.x + home.w / 2, home.y + home.h / 2 + 113 * unit];
      this.lifting = false; this.perch = null;
      const zoom = this.tween(820, (t) => {
        const e = ease(t); this.fin!.open = clamp(e * 1.15); this.fin!.fade = e;
        this.cam.cx.put(lerp(upright.cx, plan.w / 2, e)); this.cam.cy.put(lerp(upright.cy, plan.h / 2, e)); this.cam.k.put(lerp(upright.k, match ? 1 : plan.w / rects.width, e)); this.cam.tilt.put(0); this.cam.spin.put(0);
      });
      const swing = plan.w * 0.34;
      await this.tween(980, (t) => {
        const e = lerp(t, ease(t), 0.5), u = 1 - e;
        const c1: Point = [start[0] + plan.w * 0.04, start[1] - plan.h * 0.14], c2: Point = [goal[0] - swing, plan.h * 0.42];
        const at = (n: 0 | 1) => u ** 3 * start[n] + 3 * u * u * e * c1[n] + 3 * u * e * e * c2[n] + e ** 3 * goal[n];
        otto.x.put(at(0)); otto.y.put(at(1)); otto.rot.put(-360 * ease(e)); otto.size.put(lerp(size, 160 * unit, e * e));
      });
      otto.rot.put(0); otto.q.v = 0.55; this.arms("rest");
      await zoom;
      this.puff(goal[0], goal[1] - 14, 0.9, ["#ff643a", "#344fe4", "#d2fc64"]); sound.thud(); PART_IDS.forEach((_, i) => sound.note(i, i * 0.05));
      this.landedAt = performance.now(); this.hooks.settle("home");
      // He stays in front of the streamers until they are in, then becomes the mark.
      await this.sleep(200);
      await this.tween(120, (t) => { if (this.nodes) this.nodes.otto.style.opacity = String(1 - t); });
      await this.sleep(110);
      this.hooks.settle("done");
    });
  }
  private snap(id: PartId, index: number) {
    const { nodes, fin } = this; if (!nodes || !fin) return;
    this.parts[id].z.k = 520; this.parts[id].z.c = 30; this.parts[id].z.to = 1; this.cam.dip.d += 130; sound.note(index); sound.tick();
    void this.sleep(60).then(() => this.tween(210, (t) => { fin.live[id] = out(t); }));
    const r = fin.zones[id], v = this.view, ring = document.createElement("i"); ring.className = "is-ring";
    const { rects } = this.now!.plan, [x, y] = project(v, r.x - rects.width / 2, r.y - rects.height / 2);
    ring.style.cssText = `left:${x}px;top:${y}px;width:${r.w * v.k}px;height:${r.h * v.k}px${id === "privacy" ? ";border-radius:99px" : ""}`; nodes.bits.append(ring);
    ring.animate([{ transform: "scale(1)", opacity: 1 }, { transform: `scale(${1 + 60 / (r.w * v.k)}, ${1 + 60 / (r.h * v.k)})`, opacity: 0 }], { duration: 420, easing: "cubic-bezier(.1,.8,.3,1)" }).finished.then(() => ring.remove(), () => ring.remove());
  }
  private drawDay(day: HTMLElement, view: View) {
    const { fin } = this, { plan } = this.now!; if (!fin) return;
    const scale = fin.match ? view.k : view.k * (plan.rects.width / plan.w);
    day.style.transform = `translate3d(${view.cx - (scale * plan.w) / 2}px, ${view.cy - (scale * plan.h) / 2}px, 0) scale(${scale})`;
    if (!fin.match) { day.style.opacity = String(clamp(fin.fade * 1.6 - 0.3)); day.style.clipPath = "none"; return; }
    day.style.opacity = "1";
    const box = PART_IDS.filter((id) => fin.live[id] > 0).map((id) => {
      // Printed downward from where he lands, and a little past the card it replaces
      // on every side, so none of that card is left showing.
      const r = fin.zones[id], g = fin.live[id], o = fin.open, past = id === "privacy" ? 60 : 11, y = Math.max(0, r.y - past);
      const x0 = lerp(Math.max(0, r.x - past), 0, o), y0 = lerp(y, 0, o), x1 = lerp(Math.min(plan.w, r.x + r.w + past), plan.w, o), y1 = lerp(lerp(y, Math.min(plan.h, r.y + r.h + past), g), plan.h, o);
      return `M${x0} ${y0}H${x1}V${y1}H${x0}Z`;
    }).join("");
    day.style.clipPath = fin.open >= 1 ? "none" : box ? `path("${box}")` : "inset(50%)";
  }
  /** Three paper streamers follow the last jump, then reel themselves in. */
  private drawTrail(svg: SVGSVGElement) {
    const { trail, otto } = this; if (!trail) return;
    const size = otto.size.v, here: Point = [otto.x.v, otto.y.v - size * 0.5], last = trail[trail.length - 1] ?? here;
    // By the clock, not by the frame, so a slow machine reels in just as fast.
    const now = performance.now(), life = this.landedAt ? Math.max(0, 420 - (now - this.landedAt) * 2) : 560;
    if (!this.landedAt && Math.hypot(here[0] - last[0], here[1] - last[1]) > 2) { trail.push(here); this.laid.push(now); }
    while (trail.length && now - this.laid[0]! > life) { trail.shift(); this.laid.shift(); }
    [...svg.children].forEach((path, i) => {
      const side = trail.map(([x, y], n): Point => { const a = trail[Math.max(0, n - 1)]!, b = trail[Math.min(trail.length - 1, n + 1)]!, dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, off = (i - 1) * size * 0.17 * (0.55 + 0.45 * Math.cos((trail.length - n) * 0.3)); return [x - (dy / len) * off, y + (dx / len) * off]; });
      // Through the midpoints, so the paper curls instead of folding.
      const line = side.map(([x, y], n) => { const next = side[n + 1]; return !n ? `M${x} ${y}` : next ? `Q${x} ${y} ${(x + next[0]) / 2} ${(y + next[1]) / 2}` : `L${x} ${y}`; }).join("");
      path.setAttribute("d", trail.length > 1 ? line : ""); path.setAttribute("stroke-width", String(Math.max(3, size * 0.13)));
    });
    if (trail.length < 2 && this.landedAt) { this.trail = null; [...svg.children].forEach((path) => path.setAttribute("d", "")); }
  }
}

/** The stage, for calling from clicks and drags, where React can't catch what goes wrong. */
export const guarded = (stage: Stage) => new Proxy(stage, {
  get(target, key) {
    const it = Reflect.get(target, key, target) as unknown;
    return typeof it !== "function" ? it : (...args: unknown[]) => { try { return it.apply(target, args); } catch (error) { target.fail(error); } };
  },
  set: (target, key, value) => Reflect.set(target, key, value, target),
});
