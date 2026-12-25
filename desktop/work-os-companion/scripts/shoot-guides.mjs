#!/usr/bin/env node
/**
 * Films the page guides at 60 frames a second, with the app's real motion.
 *
 *   npx vite build --config vite.guides.config.ts
 *   node scripts/shoot-guides.mjs day            # film a guide
 *   node scripts/shoot-guides.mjs day --clip=2   # one step of it
 *   node scripts/shoot-guides.mjs day --draft    # quick look: small, 10fps, nothing published
 *
 * The page's clock, timers and animations stand still between frames and move on
 * by exactly one frame each time, so a slow computer films the same thing as a
 * fast one. Clicks and typing are real input on the real app. Nothing reaches a
 * server. Shots live in `guides/shots.mjs`.
 *
 * Clips film one at a time; GUIDE_JOBS=3 uses a free computer better.
 * CHROMIUM_PATH picks a browser when Playwright's own is not installed.
 */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { GUIDES } from "./guides/shots.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, "..");
const BUILD = resolve(APP, "dist-guides");
const args = process.argv.slice(2);
const draft = args.includes("--draft");
const only = args.find((arg) => arg.startsWith("--clip="))?.slice(7);
const guide = args.find((arg) => !arg.startsWith("--")) ?? "day";
const OUT = draft ? resolve(process.env.GUIDE_DRAFTS ?? resolve(APP, "dist-guides/drafts")) : resolve(APP, "public/guides");
const FPS = draft ? 10 : 60;
const PICTURE = draft ? { width: 800, height: 450 } : { width: 1600, height: 900 };
const START = new Date("2026-11-04T10:12:00");

const smooth = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const mix = (from, to, t) => from + (to - from) * t;

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png", ".json": "application/json" };
if (!existsSync(join(BUILD, "index.html"))) throw new Error("Build first: npx vite build --config vite.guides.config.ts");
const server = createServer((request, response) => {
  const path = join(BUILD, decodeURIComponent(new URL(request.url, "http://localhost").pathname));
  const file = path.startsWith(BUILD) && existsSync(path) && statSync(path).isFile() ? path : join(BUILD, "index.html");
  response.setHeader("Content-Type", TYPES[extname(file)] ?? "application/octet-stream");
  createReadStream(file).pipe(response);
}).listen(0, "127.0.0.1");
await once(server, "listening");
const base = `http://127.0.0.1:${server.address().port}`;

async function film(browser, id, clip) {
  const WINDOW = clip.window ?? { width: 1280, height: 720 };
  const context = await browser.newContext({ viewport: WINDOW, deviceScaleFactor: 1, colorScheme: "light" });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await page.route("**/*", (route) => (route.request().url().startsWith(base) || route.request().url().startsWith("data:") ? route.continue() : route.abort()));
  await page.clock.install({ time: clip.at ? new Date(clip.at) : START });
  await page.addInitScript({ path: resolve(HERE, "guides/stage.js") });
  await page.goto(`${base}/${clip.url}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(clip.ready);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);
  await clip.before?.(page);
  await page.mouse.move(clip.pointer?.x ?? 900, clip.pointer?.y ?? 760);
  await page.waitForTimeout(400);
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 1000));

  const name = `${guide}-${id}`;
  const file = join(OUT, `${name}.mp4`);
  const encoder = spawn("ffmpeg", ["-y", "-v", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "pipe:0",
    "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", draft ? "veryfast" : "slow", "-crf", process.env.GUIDE_CRF ?? "25", "-tune", "animation",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-g", String(FPS), "-movflags", "+faststart", file], { stdio: ["pipe", "ignore", "inherit"] });
  const encoded = once(encoder, "exit");
  encoder.stdin.on("error", () => undefined);
  const cdp = await context.newCDPSession(page);

  let frames = 0;
  let clock = 0;
  let pointer = { x: clip.pointer?.x ?? 900, y: clip.pointer?.y ?? 760 };
  let pressed = null;
  let last = null;
  const whole = { x: 0, y: 0, width: WINDOW.width };
  let camera = { from: whole, to: whole, start: 0, ms: 1 };

  const box = async (selector) => {
    const target = page.locator(`${selector} >> visible=true`).first();
    const found = await target.count() ? await target.boundingBox() : null;
    if (!found) throw new Error(`${name}: nothing on screen matches ${selector}`);
    return found;
  };
  const view = () => {
    const t = smooth(Math.min(1, Math.max(0, (frames * 1000 / FPS - camera.start) / camera.ms)));
    const width = 1 / mix(1 / camera.from.width, 1 / camera.to.width, t);
    return { width, x: mix(camera.from.x, camera.to.x, t), y: mix(camera.from.y, camera.to.y, t) };
  };
  async function shoot() {
    const now = view();
    const zoom = WINDOW.width / now.width;
    const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 96, optimizeForSpeed: true,
      clip: { x: now.x, y: now.y, width: now.width, height: now.width * 9 / 16, scale: PICTURE.width / now.width } });
    last = Buffer.from(data, "base64");
    if (frames === 0) writeFileSync(join(OUT, `${name}.jpg`), last);
    if (!encoder.stdin.write(last)) await once(encoder.stdin, "drain");
    return zoom;
  }
  /** One frame: the pointer, the app's timers, the app's motion, then the picture. */
  async function frame(at = pointer) {
    pointer = at;
    await page.mouse.move(pointer.x, pointer.y);
    const due = Math.round((frames + 1) * 1000 / FPS);
    await page.clock.runFor(due - clock);
    clock = due;
    if (pressed !== null) pressed += 1000 / FPS;
    await page.evaluate(async ({ step, ...state }) => {
      await window.__stage.settle();
      window.__stage.advance(step);
      window.__stage.draw(state);
    }, { step: 1000 / FPS, ...pointer, zoom: WINDOW.width / view().width, press: pressed, visible: 1 });
    await shoot();
    frames += 1;
  }
  const act = {
    page,
    async hold(ms) { for (let left = Math.round(ms * FPS / 1000); left > 0; left -= 1) await frame(); },
    /** Aims low and right of centre, so the pointer never hides a label. */
    async move(target, ms = 420) {
      const area = typeof target === "string" ? await box(target) : null;
      const to = area ? { x: area.x + area.width * (area.width > 60 ? 0.78 : 0.55), y: area.y + area.height * (area.width > 60 ? 0.66 : 0.6) } : target;
      const from = pointer;
      const count = Math.max(1, Math.round(ms * FPS / 1000));
      const bow = Math.min(36, Math.hypot(to.x - from.x, to.y - from.y) * 0.08);
      for (let n = 1; n <= count; n += 1) {
        const t = smooth(n / count);
        const lift = Math.sin(Math.PI * t) * bow;
        await frame({ x: mix(from.x, to.x, t), y: mix(from.y, to.y, t) - lift });
      }
    },
    async click(target, { ms = 420, after = 0 } = {}) {
      await act.move(target, ms);
      await page.mouse.down();
      pressed = 0;
      await act.hold(70);
      await page.mouse.up();
      await act.hold(after);
    },
    async type(text, each = 42) { for (const letter of text) { await page.keyboard.type(letter); await act.hold(each); } },
    /** Starts a camera move and lets the next actions happen during it. */
    async look(target, { zoom = 1.35, ms = 700, dx = 0, dy = 0 } = {}) {
      const from = view();
      let to = whole;
      if (target) {
        const area = typeof target === "string" ? await box(target) : target;
        const width = WINDOW.width / zoom;
        const height = width * 9 / 16;
        to = { width, x: Math.min(WINDOW.width - width, Math.max(0, area.x + area.width / 2 - width / 2 + dx)), // Something taller than the picture keeps its heading in view.
          y: Math.min(WINDOW.height - height, Math.max(0, (area.height > height ? area.y - 10 : area.y + area.height / 2 - height / 2) + dy)) };
      }
      camera = { from, to, start: frames * 1000 / FPS, ms };
    },
    async cut(target, options) { await act.look(target, { ...options, ms: 1 }); camera.from = camera.to; },
    see: (selector) => box(selector),
  };
  try {
    await clip.shots(act);
  } catch (error) {
    // Name the clip, keep what was on screen, and leave no encoder waiting.
    encoder.kill("SIGKILL");
    if (last) writeFileSync(join(OUT, `${name}-failed.jpg`), last);
    throw new Error(`${name}: ${error.message.replace(`${name}: `, "").split("\n")[0]}`);
  }
  encoder.stdin.end();
  const [code] = await encoded;
  if (code !== 0) throw new Error(`${name}: the encoder failed`);
  writeFileSync(join(OUT, `${name}-still.jpg`), last);
  await context.close();
  if (problems.length) throw new Error(`${name}: ${problems[0]}`);
  return { id, name, title: clip.title, seconds: Number((frames / FPS).toFixed(2)), frames, bytes: statSync(file).size };
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const started = performance.now();
if (!GUIDES[guide]) throw new Error(`No shots for ${guide}. Guides: ${Object.keys(GUIDES).join(", ")}`);
const clips = Object.entries(GUIDES[guide]).filter(([id]) => !only || id === only);
const results = [];
const waiting = [...clips];
await Promise.all(Array.from({ length: Number(process.env.GUIDE_JOBS ?? 1) }, async () => {
  for (let next = waiting.shift(); next; next = waiting.shift()) {
    results.push(await film(browser, ...next).then((value) => ({ status: "fulfilled", value }), (reason) => ({ status: "rejected", reason })));
  }
}));
await browser.close();
server.close();
const failed = results.filter((result) => result.status === "rejected");
for (const { reason } of failed) console.error(reason.message);
const shot = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
for (const { name, seconds, frames, bytes } of shot) console.log(`${name}  ${seconds}s  ${frames} frames  ${Math.round(bytes / 1024)} KB`);
console.log(`${Math.round((performance.now() - started) / 1000)}s to film`);

// Stills become WebP, and the film list takes its lengths from the takes.
if (!draft && !failed.length) {
  for (const { name } of shot) for (const suffix of ["", "-still"]) {
    const jpg = join(OUT, `${name}${suffix}.jpg`);
    const [code] = await once(spawn("ffmpeg", ["-y", "-v", "error", "-i", jpg, "-c:v", "libwebp", "-quality", "70", join(OUT, `${name}${suffix}.webp`)], { stdio: ["ignore", "ignore", "inherit"] }), "exit");
    if (code !== 0) throw new Error(`${name}: the still failed`);
    rmSync(jpg);
  }
  const list = resolve(APP, "src/guideFilms.ts");
  let source = readFileSync(list, "utf8");
  for (const { name, title, seconds } of shot) {
    const line = new RegExp(`    \\{ file: "guides/${name}\\.mp4".*\\},\\n`);
    if (!line.test(source)) throw new Error(`${name} has no entry in guideFilms.ts`);
    source = source.replace(line, `    { file: "guides/${name}.mp4", poster: "guides/${name}.webp", still: "guides/${name}-still.webp", chapter: ${JSON.stringify(title)}, seconds: ${seconds} },\n`);
  }
  writeFileSync(list, source);
}
process.exitCode = failed.length ? 1 : 0;
