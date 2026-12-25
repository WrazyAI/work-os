import { brushDrift, createDrift, crossing, DRIFT_MAX, DRIFT_STEP, driftSeed, growDrift, landOnDrift, resizeDrift, type SnowDrift } from "./snowDrift";

/** The panels snow settles on, by page. Only calm, wide surfaces: never rows,
 * fields, menus or dialogs. A page with no panels lists its header line. */
const LEDGES = [
  ".up-next", ".day-focus-strip",
  ".paper-ticket", ".task-agenda-strip",
  ".eod-letter-sheet", ".eod-letter-ticket", ".eod-guided-card",
  ".ip-ticket", ".ip-next-focus", ".insight-synthesis",
  ".evidence-ticket",
  ".settings-content-body",
  ".conversation-launcher",
] as const;
const HEADER_LINE = ":is(.masthead, .page-header)";
const MIN_LEDGE_WIDTH = 150;
/** Twenty redraws a second: enough for slow flakes, a third of the cost of 60. */
const FRAME_MS = 50;
/** One flurry and the quiet after it. */
const FLURRY_SECONDS = 100;
/** With no pointer or key for this long, nobody is watching. */
const IDLE_MS = 90_000;
const MELT_SECONDS = 1.2;
const SETTLE_MS = 2_000;
const HEADROOM = 5;

interface Ledge {
  key: string;
  seed: number;
  element: HTMLElement;
  /** What the drift is placed in: the page layer, or the panel's own sticky or
   * fixed box so it moves with it. */
  host: HTMLElement;
  canvas: HTMLCanvasElement;
  drift: SnowDrift;
  /** Panel edge relative to the host. */
  x: number;
  y: number;
  width: number;
  /** How far down the panel covers what is behind it; 0 for a header line. */
  depth: number;
  radius: number;
  /** The snow has changed since it was last painted. */
  stale: boolean;
}

interface Flake { x: number; y: number; size: number; fall: number; sway: number; phase: number; alpha: number; life: number }
interface Puff { x: number; y: number; vx: number; vy: number; life: number; size: number }
interface Origin { left: number; top: number }

/** Drifts outlive a page visit, so coming back shows the snow you left plus
 * what fell meanwhile. In memory only. */
const kept = new Map<string, { drift: SnowDrift; at: number }>();
export function forgetSnow(): void { kept.clear(); }

const PAINT = {
  light: { top: "#ffffff", bottom: "#bdd0e4", edge: "rgba(84,108,140,.42)", flake: "168,190,214" },
  dark: { top: "#f7faff", bottom: "#a9bdd6", edge: "rgba(255,255,255,.4)", flake: "228,237,249" },
} as const;
type Theme = keyof typeof PAINT;
const currentTheme = (): Theme => document.documentElement.dataset.theme === "dark" ? "dark" : "light";

/** One soft dot, drawn once and stamped for every flake. */
function flakeStamp(theme: Theme): HTMLCanvasElement {
  const stamp = document.createElement("canvas");
  stamp.width = stamp.height = 24;
  const context = stamp.getContext("2d");
  if (!context) return stamp;
  const dot = context.createRadialGradient(12, 12, 0, 12, 12, 11.5);
  dot.addColorStop(0, `rgba(${PAINT[theme].flake},1)`);
  dot.addColorStop(.45, `rgba(${PAINT[theme].flake},.95)`);
  dot.addColorStop(1, `rgba(${PAINT[theme].flake},0)`);
  context.fillStyle = dot;
  context.fillRect(0, 0, 24, 24);
  return stamp;
}

/** Nearest box between the panel and the page that does not scroll with it. */
function hostFor(element: HTMLElement, stage: HTMLElement, layer: HTMLElement): HTMLElement {
  for (let node: HTMLElement | null = element; node && node !== stage; node = node.parentElement) {
    const { position, overflowX } = getComputedStyle(node);
    if ((position === "sticky" || position === "fixed") && overflowX === "visible" && node.tagName !== "BUTTON") return node;
  }
  return layer;
}

/** How far a rounded corner has dropped `x` pixels in from the side. */
function cornerDrop(x: number, width: number, radius: number): number {
  const inset = Math.min(x, width - x);
  if (inset >= radius) return 0;
  return radius - Math.sqrt(Math.max(0, radius * radius - (radius - inset) ** 2));
}

function paintDrift(ledge: Ledge, theme: Theme): void {
  const { canvas, drift, radius } = ledge;
  const start = radius * .3;
  const context = canvas.getContext("2d");
  if (!context) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const height = DRIFT_MAX + HEADROOM + Math.ceil(radius * .32);
  const pixelWidth = Math.round(ledge.width * ratio);
  const pixelHeight = Math.round(height * ratio);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    canvas.style.width = `${ledge.width}px`;
    canvas.style.height = `${height}px`;
  }
  ledge.stale = false;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, ledge.width, height);
  const base = DRIFT_MAX + HEADROOM;
  const colors = PAINT[theme];
  const fill = context.createLinearGradient(0, base - DRIFT_MAX * .9, 0, base + 1);
  fill.addColorStop(0, colors.top);
  fill.addColorStop(.4, colors.top);
  fill.addColorStop(1, colors.bottom);
  const floor = (index: number) => base + .5 + cornerDrop(start + index * DRIFT_STEP, ledge.width, radius);
  const last = drift.height.length - 1;
  // Every unbroken stretch is its own shape, so a brushed gap shows bare panel.
  let from = 0;
  while (from <= last) {
    while (from <= last && drift.height[from] < .25) from += 1;
    if (from > last) break;
    let to = from;
    while (to < last && drift.height[to + 1] >= .25) to += 1;
    const left = Math.max(0, from - 1);
    const right = Math.min(last, to + 1);
    const surface = new Path2D();
    surface.moveTo(start + left * DRIFT_STEP, floor(left));
    for (let index = from; index <= to; index += 1) {
      const x = start + index * DRIFT_STEP;
      const y = floor(index) - drift.height[index];
      const nextY = index < to ? floor(index + 1) - drift.height[index + 1] : floor(right);
      surface.quadraticCurveTo(x, y, x + DRIFT_STEP / 2, (y + nextY) / 2);
    }
    surface.lineTo(start + right * DRIFT_STEP, floor(right));
    const body = new Path2D(surface);
    for (let index = right; index >= left; index -= 1) body.lineTo(start + index * DRIFT_STEP, floor(index));
    body.closePath();
    context.fillStyle = fill;
    context.fill(body);
    context.strokeStyle = colors.edge;
    context.lineWidth = .8;
    context.stroke(surface);
    from = to + 1;
  }
}

export interface SnowOptions {
  stage: HTMLElement;
  /** Zero-size box at the top left of the page; scrolls with it. */
  layer: HTMLElement;
  view: string;
  /** Settled snow only: nothing falls and nothing puffs. */
  still: boolean;
}

/** Runs the snow on one page until the returned function is called. */
export function startSnow({ stage, layer, view, still }: SnowOptions): () => void {
  let ledges: Ledge[] = [];
  let theme = currentTheme();
  let stamp = flakeStamp(theme);
  let flakes: Flake[] = [];
  let puffs: Puff[] = [];
  let timer = 0;
  let request = 0;
  let running = false;
  let lastFrame = 0;
  let settledAt = performance.now();
  let scrollTop: number | null = null;
  let pointer: { x: number; y: number } | null = null;
  let measureSoon = 0;
  let width = 0;
  let height = 0;
  let activeAt = performance.now();
  const startedAt = activeAt;

  const sky = document.createElement("canvas");
  sky.className = "winter-sky";
  const skyContext = sky.getContext("2d");
  if (!still) layer.append(sky);

  const awake = () => !document.hidden && document.hasFocus() && performance.now() - activeAt < IDLE_MS && !document.documentElement.classList.contains("modal-open");
  const origins = () => {
    const seen = new Map<HTMLElement, Origin>();
    for (const { host } of ledges) if (!seen.has(host)) seen.set(host, host.getBoundingClientRect());
    return seen;
  };

  /** Match drifts to the panels on the page right now. */
  const measure = () => {
    window.clearTimeout(measureSoon);
    measureSoon = 0;
    const found: HTMLElement[] = [...stage.querySelectorAll<HTMLElement>(LEDGES.join(","))]
      .filter((element) => element.offsetWidth >= MIN_LEDGE_WIDTH);
    const line = found.some((element) => !element.matches(".conversation-launcher")) ? null : stage.querySelector<HTMLElement>(HEADER_LINE);
    if (line && parseFloat(getComputedStyle(line).borderBottomWidth) > 0) found.push(line);
    const names = new Map<string, number>();
    const before = new Map(ledges.map((ledge) => [ledge.element, ledge]));
    const next: Ledge[] = [];
    for (const element of found) {
      const isLine = element === line;
      const rect = element.getBoundingClientRect();
      const existing = before.get(element);
      const host = existing?.host ?? hostFor(element, stage, layer);
      const origin = host.getBoundingClientRect();
      const name = LEDGES.find((selector) => element.matches(selector)) ?? HEADER_LINE;
      const count = names.get(name) ?? 0;
      names.set(name, count + 1);
      const key = existing?.key ?? `${view}|${name}|${count}`;
      const seed = existing?.seed ?? driftSeed(key);
      const radius = isLine ? 0 : Math.min(24, parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0);
      const span = rect.width - radius * .6;
      let drift = existing?.drift;
      if (!drift) {
        const stored = kept.get(key);
        drift = stored?.drift ?? createDrift(span, seed);
        if (stored) growDrift(drift, (performance.now() - stored.at) / 1000);
      }
      drift = resizeDrift(drift, span, seed);
      const canvas = existing?.canvas ?? document.createElement("canvas");
      const ledge: Ledge = {
        key, seed, element, host, canvas, drift, radius, width: rect.width,
        x: rect.left - origin.left, y: (isLine ? rect.bottom : rect.top) - origin.top, depth: isLine ? 0 : rect.height,
        stale: existing?.stale ?? true,
      };
      if (!existing) {
        canvas.className = "winter-drift";
        canvas.setAttribute("aria-hidden", "true");
        host.append(canvas);
      }
      const shift = `translate(${ledge.x - host.clientLeft}px, ${ledge.y - host.clientTop - DRIFT_MAX - HEADROOM}px)`;
      if (canvas.style.transform !== shift) canvas.style.transform = shift;
      if (!existing || existing.drift !== drift || existing.width !== ledge.width || existing.radius !== radius) paintDrift(ledge, theme);
      before.delete(element);
      next.push(ledge);
    }
    for (const gone of before.values()) { kept.set(gone.key, { drift: gone.drift, at: performance.now() }); gone.canvas.remove(); }
    ledges = next;
  };
  const queueMeasure = () => { if (!measureSoon) measureSoon = window.setTimeout(measure, 120); };

  const fitSky = () => {
    width = document.documentElement.clientWidth;
    height = window.innerHeight;
    if (sky.width !== width) sky.width = width;
    if (sky.height !== height) sky.height = height;
  };

  /** Snow comes in flurries with real quiet between them, when nothing is
   * drawn at all. Each page opens in the middle of one. */
  const wanted = (now: number) => {
    const most = Math.min(34, Math.max(10, width * height / 34_000));
    const swell = Math.cos((now - startedAt) / 1000 / FLURRY_SECONDS * Math.PI * 2);
    return Math.round(most * Math.max(0, Math.min(1, swell + .2)));
  };

  const spawn = (left: number, anywhere: boolean): Flake => {
    const size = .9 + Math.random() ** 2 * 1.9;
    return {
      x: left + Math.random() * (width - left), y: anywhere ? Math.random() * height * .6 : -6,
      size, fall: 13 + size * 9 + Math.random() * 6, sway: 5 + Math.random() * 9, phase: Math.random() * 6.3, alpha: .55 + Math.random() * .4, life: 13 + Math.random() * 9,
    };
  };

  const frame = (now: number) => {
    request = 0;
    if (!skyContext) return;
    const seconds = Math.min(.12, (now - lastFrame) / 1000);
    lastFrame = now;
    const page = layer.getBoundingClientRect();
    const places = origins();
    // Flakes belong to the page, so scrolling carries them with it.
    const scrolled = scrollTop === null ? 0 : page.top - scrollTop;
    scrollTop = page.top;
    const left = stage.getBoundingClientRect().left;
    const watched = awake();
    const target = watched ? wanted(now) : 0;
    if (flakes.length < target && Math.random() < .24) flakes.push(spawn(left, false));

    skyContext.clearRect(0, 0, width, height);
    flakes = flakes.filter((flake) => {
      const before = flake.y + scrolled;
      flake.y = before + flake.fall * seconds;
      flake.phase += seconds;
      // Flakes melt before the bottom of a tall page, and at once when nobody
      // is watching, so the drawing can stop.
      flake.life = Math.min(flake.life, watched ? Infinity : MELT_SECONDS) - seconds;
      const x = flake.x + Math.sin(flake.phase * .8) * flake.sway;
      if (flake.life <= 0 || flake.y > height + 8 || flake.y < -60 || x < left) return false;
      for (const ledge of ledges) {
        const origin = places.get(ledge.host);
        if (!origin) continue;
        const along = x - origin.left - ledge.x;
        if (along < 0 || along > ledge.width) continue;
        const edge = origin.top + ledge.y;
        if (flake.y < edge - 2 || (before > edge + 6 && flake.y > edge + ledge.depth)) continue;
        if (before <= edge + 6) { landOnDrift(ledge.drift, along - ledge.radius * .3, flake.size); ledge.stale = true; }
        else if (ledge.depth === 0) continue;
        return false;
      }
      skyContext.globalAlpha = flake.alpha * Math.min(1, flake.life / MELT_SECONDS);
      const box = flake.size * 3;
      skyContext.drawImage(stamp, x - box / 2, flake.y - box / 2, box, box);
      return true;
    });
    if (!watched) puffs = [];
    puffs = puffs.filter((puff) => {
      puff.life -= seconds * 1.7;
      if (puff.life <= 0) return false;
      puff.vy += 90 * seconds;
      puff.x += puff.vx * seconds;
      puff.y += puff.vy * seconds + scrolled;
      skyContext.globalAlpha = Math.min(1, puff.life * 1.4);
      const box = puff.size * 3;
      skyContext.drawImage(stamp, puff.x - box / 2, puff.y - box / 2, box, box);
      return true;
    });
    skyContext.globalAlpha = 1;
    // Nothing left in the air and nothing coming: stop drawing altogether.
    if (!target && !flakes.length && !puffs.length) { running = false; return; }
    queueFrame();
  };
  function queueFrame() {
    timer = window.setTimeout(() => { request = requestAnimationFrame(frame); }, FRAME_MS - 8);
  }
  const wake = () => {
    if (still || running || document.hidden) return;
    running = true;
    lastFrame = performance.now();
    scrollTop = null;
    fitSky();
    queueFrame();
  };
  const sleep = () => {
    running = false;
    window.clearTimeout(timer);
    cancelAnimationFrame(request);
    flakes = [];
    puffs = [];
    skyContext?.clearRect(0, 0, width, height);
  };

  const settle = () => {
    const now = performance.now();
    const seconds = (now - settledAt) / 1000;
    settledAt = now;
    for (const ledge of ledges) if (growDrift(ledge.drift, seconds)) ledge.stale = true;
    // Unwatched snow still gathers; it is painted when someone is back.
    if (!awake()) return;
    measure();
    height = window.innerHeight;
    const places = origins();
    for (const ledge of ledges) {
      if (!ledge.stale) continue;
      const y = (places.get(ledge.host)?.top ?? 0) + ledge.y;
      if (y > -40 && y < height + 40) paintDrift(ledge, theme);
    }
    if (wanted(now)) wake();
  };
  const onActive = () => { activeAt = performance.now(); };

  const onPointer = (event: PointerEvent) => {
    onActive();
    if (event.pointerType === "touch") return;
    const from = pointer ?? { x: event.clientX, y: event.clientY };
    pointer = { x: event.clientX, y: event.clientY };
    // Under a dialog, or in a window in the background, nothing is brushed.
    if (!awake()) return;
    for (const ledge of ledges) {
      const origin = ledge.host.getBoundingClientRect();
      const edge = origin.top + ledge.y;
      const left = origin.left + ledge.x;
      const swept = crossing(from, pointer, edge - DRIFT_MAX - 7, edge + 7);
      if (!swept || Math.max(...swept) < left - 10 || Math.min(...swept) > left + ledge.width + 10) continue;
      const inset = left + ledge.radius * .3;
      const removed = brushDrift(ledge.drift, swept[0] - inset, swept[1] - inset);
      if (removed < .4) continue;
      paintDrift(ledge, theme);
      if (still) continue;
      const push = Math.max(-60, Math.min(60, (pointer.x - from.x) * 2.4));
      for (let count = Math.min(5, Math.ceil(removed / 5)); count > 0 && puffs.length < 40; count -= 1) {
        puffs.push({
          x: swept[1] + (Math.random() - .5) * 22, y: edge - 2 - Math.random() * 4,
          vx: push * (.4 + Math.random() * .6) + (Math.random() - .5) * 34, vy: -18 - Math.random() * 34,
          life: .7 + Math.random() * .3, size: .8 + Math.random() * 1.2,
        });
      }
      wake();
    }
  };
  const onFocus = () => { onActive(); settle(); wake(); };
  const onLeave = () => { pointer = null; };
  const onVisible = () => { if (document.hidden) sleep(); else { onActive(); settle(); wake(); } };
  const onResize = () => { fitSky(); measure(); };

  const watchSize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(queueMeasure);
  watchSize?.observe(stage);
  const watchPage = new MutationObserver((changes) => {
    if (changes.some((change) => !(change.target instanceof HTMLElement && layer.contains(change.target)))) queueMeasure();
  });
  watchPage.observe(stage, { childList: true, subtree: true });
  const watchTheme = new MutationObserver(() => {
    if (currentTheme() === theme) return;
    theme = currentTheme();
    stamp = flakeStamp(theme);
    for (const ledge of ledges) paintDrift(ledge, theme);
  });
  watchTheme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  window.addEventListener("pointermove", onPointer, { passive: true });
  document.documentElement.addEventListener("pointerleave", onLeave);
  window.addEventListener("keydown", onActive, { passive: true });
  window.addEventListener("wheel", onActive, { passive: true });
  window.addEventListener("resize", onResize);
  window.addEventListener("focus", onFocus);
  document.addEventListener("visibilitychange", onVisible);
  const settling = window.setInterval(settle, SETTLE_MS);
  measure();
  if (!still && awake()) {
    fitSky();
    const left = stage.getBoundingClientRect().left;
    flakes = Array.from({ length: Math.round(wanted(performance.now()) * .5) }, () => spawn(left, true));
    wake();
  }

  return () => {
    sleep();
    window.clearInterval(settling);
    window.clearTimeout(measureSoon);
    watchSize?.disconnect();
    watchPage.disconnect();
    watchTheme.disconnect();
    window.removeEventListener("pointermove", onPointer);
    document.documentElement.removeEventListener("pointerleave", onLeave);
    window.removeEventListener("keydown", onActive);
    window.removeEventListener("wheel", onActive);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("focus", onFocus);
    document.removeEventListener("visibilitychange", onVisible);
    for (const ledge of ledges) { kept.set(ledge.key, { drift: ledge.drift, at: performance.now() }); ledge.canvas.remove(); }
    ledges = [];
    sky.remove();
  };
}
