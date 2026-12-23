// Run against a running Work OS server:
// WORK_OS_SITE_URL=http://work-os.localhost:5369 node test/work-os-daylight.browser.mjs
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const base = process.env.WORK_OS_SITE_URL || "http://work-os.localhost:1451";
const evidence = process.env.WORK_OS_LANDING_EVIDENCE || "/tmp/opencode/daylight-browser";
const motion = process.env.WORK_OS_LANDING_MOTION !== "0";
mkdirSync(evidence, { recursive: true });

function chromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  const cache = path.join(process.env.HOME || "", ".cache", "ms-playwright");
  if (!existsSync(cache)) return undefined;
  const entries = readdirSync(cache);
  const chromiumDirs = entries.filter((name) => /^chromium-\d+$/.test(name)).sort().reverse();
  for (const dir of chromiumDirs) {
    const executable = path.join(cache, dir, "chrome-linux64", "chrome");
    if (existsSync(executable)) return executable;
  }
  const shellDirs = entries.filter((name) => /^chromium_headless_shell-\d+$/.test(name)).sort().reverse();
  for (const dir of shellDirs) {
    const executable = path.join(cache, dir, "chrome-headless-shell-linux64", "chrome-headless-shell");
    if (existsSync(executable)) return executable;
  }
  return undefined;
}

async function launchChromium() {
  try {
    return await chromium.launch();
  } catch (error) {
    const executablePath = chromiumExecutable();
    if (!executablePath) throw error;
    return chromium.launch({ executablePath });
  }
}

function landingMotionChunk() {
  const dir = path.join(process.cwd(), ".next", "static", "chunks");
  if (!existsSync(dir)) return null;
  for (const file of readdirSync(dir)) {
    if (!file.endsWith(".js")) continue;
    const content = readFileSync(path.join(dir, file), "utf8");
    // The lazy motion module is the only root chunk that contains both the
    // exported starter and the GSAP plugin registration; importer chunks only
    // reference the starter function name.
    if (content.includes("startLandingMotion") && content.includes("registerPlugin")) return file;
  }
  return null;
}

const browser = await launchChromium();

async function openLanding(context) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto(`${base}/`, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.getByRole("heading", { level: 1, name: /A day with Otto\./ }).waitFor({ timeout: 20000 });
  if (motion) await page.waitForFunction(() => document.querySelector("[data-landing]")?.getAttribute("data-motion-entered") === "true", null, { timeout: 15000 });
  await page.evaluate(async () => { await document.fonts.ready; });
  return { page, errors };
}

try {
  const viewports = [
    [1366, 768], [1366, 650], [1440, 900], [1920, 1080],
    [1024, 768], [720, 900], [390, 844], [320, 740],
  ];

  for (const [width, height] of viewports) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "no-preference" });
    const { page, errors } = await openLanding(context);
    await page.locator("[data-hero-print]").waitFor();
    const print = await page.locator("[data-hero-print]").boundingBox();
    const controls = await page.locator("[data-hero-control]").boundingBox();
    assert.ok(print && controls, `hero print and controls render at ${width}×${height}`);
    if (width === 1366 && height <= 768) {
      assert.ok(print.y + print.height <= height, `hero illustration fits ${width}×${height}: ${JSON.stringify(print)}`);
      assert.ok(controls.y + controls.height <= height, `hero time controls fit ${width}×${height}: ${JSON.stringify(controls)}`);
      const cta = await page.locator("#top a[href='/downloads']").boundingBox();
      assert.ok(cta && cta.y + cta.height <= height, "primary download action is visible in the first viewport");
      const skip = page.getByRole("link", { name: "Skip to content" });
      await skip.focus();
      const contrast = await skip.evaluate((node) => {
        const style = getComputedStyle(node);
        const luminance = (color) => color.match(/\d+/g).slice(0, 3).map(Number).map((value) => {
          const channel = value / 255;
          return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
        }).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
        const a = luminance(style.color), b = luminance(style.backgroundColor);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });
      assert.ok(contrast >= 4.5, `skip link contrast: ${contrast}`);
      await skip.blur();
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, `no horizontal overflow at ${width}×${height}`);
    assert.equal(await page.locator("h1").count(), 1, "exactly one h1");
    assert.equal(await page.evaluate(() => document.fonts.check('italic 40px "Instrument Serif"')), true, "self-hosted Instrument Serif loads");
    assert.deepEqual(errors, [], `no browser errors at ${width}×${height}`);
    await page.screenshot({ path: `${evidence}/${width}x${height}-hero.png` });
    await context.close();
  }

  // Primary interactions, at the primary desktop size.
  {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: "no-preference" });
    const { page, errors } = await openLanding(context);

    // Clean public routes navigate client-side through the host rewrite.
    await page.getByRole("link", { name: "Tutorials", exact: true }).first().click();
    await page.waitForURL(`${base}/tutorials`);
    await page.getByRole("heading", { level: 1, name: /See it\./ }).waitFor();
    await page.locator("header").getByRole("link", { name: /Work OS by Wrazy/ }).click();
    await page.waitForURL(`${base}/`);
    await page.getByRole("heading", { level: 1, name: /A day with Otto\./ }).waitFor();
    await page.getByRole("link", { name: "Downloads", exact: true }).first().click();
    await page.waitForURL(`${base}/downloads`);
    await page.getByRole("heading", { level: 1, name: /Get\s+Work OS\./ }).waitFor();
    assert.match(await page.getByRole("link", { name: /^Download for (Windows|macOS)$/ }).first().getAttribute("href"), /^\/downloads\/work-os\/(windows|macos)/);
    await page.locator("header").getByRole("link", { name: /Work OS by Wrazy/ }).click();
    await page.waitForURL(`${base}/`);
    await page.getByRole("heading", { level: 1, name: /A day with Otto\./ }).waitFor();

    // Time of day: buttons and scrubber share state.
    const print = page.locator("[data-hero-print]");
    await page.getByRole("button", { name: "Afternoon", exact: true }).click();
    await page.waitForFunction(() => document.querySelector("[data-hero-print]")?.getAttribute("data-time") === "afternoon");
    assert.match(await print.locator("time").innerText(), /14:00/);
    assert.match(await print.locator("[data-hero-caption]").innerText(), /Check your recap/);
    await page.waitForTimeout(1400);
    await page.screenshot({ path: `${evidence}/hero-afternoon.png` });
    await page.getByRole("button", { name: "Evening", exact: true }).click();
    await page.waitForFunction(() => document.querySelector("[data-hero-print]")?.getAttribute("data-time") === "evening");
    assert.match(await print.locator("time").innerText(), /17:30/);
    assert.match(await print.locator("[data-hero-caption]").innerText(), /Make the report yours/);
    await page.waitForTimeout(1400);
    await page.screenshot({ path: `${evidence}/hero-evening.png` });
    const slider = page.getByRole("slider", { name: "Scrub through the day" });
    await slider.focus();
    await slider.press("Home");
    await page.waitForFunction(() => document.querySelector("[data-hero-print]")?.getAttribute("data-time") === "morning");
    await page.waitForTimeout(1400);
    await slider.blur();
    await page.screenshot({ path: `${evidence}/hero-morning.png` });
    await slider.press("ArrowRight");
    await page.waitForFunction(() => document.querySelector("[data-hero-print]")?.getAttribute("data-time") === "afternoon");
    assert.equal(await slider.getAttribute("aria-valuetext"), "Afternoon");

    // Otto greets, celebrates and respects Pause.
    const heroOtto = page.locator("#top button[aria-label^='Say hello to Otto']");
    await heroOtto.click();
    await page.locator("#top [data-mood][data-state='celebrate'] .site-ready-face").waitFor({ state: "visible" });
    assert.match(await page.locator("#top [data-mood] [aria-live]").innerText(), /Still with you/);
    await page.waitForFunction(() => document.querySelector("#top [data-mood]")?.getAttribute("data-state") === "idle", null, { timeout: 4500 });
    await page.getByRole("button", { name: "Pause motion", exact: true }).click();
    assert.equal(await page.locator("[data-landing]").getAttribute("data-motion-paused"), "true");
    assert.equal(await page.locator("#top [data-mood] .studio-rig").evaluate((node) => getComputedStyle(node).animationName), "none");
    await heroOtto.click();
    await page.locator("#top [data-mood][data-state='celebrate'] .site-ready-face").waitFor({ state: "visible" });
    assert.equal(await page.locator("#top [data-mood] .studio-rig").evaluate((node) => getComputedStyle(node).animationName), "none");
    await page.getByRole("button", { name: "Resume motion", exact: true }).click();
    assert.equal(await page.locator("[data-landing]").getAttribute("data-motion-paused"), "false");
    await page.waitForFunction(() => document.querySelector("#top [data-mood]")?.getAttribute("data-state") === "idle", null, { timeout: 4500 });

    // Planning, recap, report and reset share one local sample day.
    const plan = page.locator("#start-with-a-plan");
    await plan.scrollIntoViewIfNeeded();
    await page.getByRole("checkbox", { name: "Mark complete: Review the cover with Priya" }).check({ force: true });
    await page.waitForFunction(() => document.querySelector("[data-task-count]")?.textContent === "2 / 3 done");
    assert.match(await plan.locator("button[aria-label*='Up next']").getAttribute("aria-label"), /Send the final copy/);
    assert.match(await page.locator("#finish-with-a-report").innerText(), /Review the cover with Priya/);

    const thread = page.locator("#keep-the-thread");
    await thread.scrollIntoViewIfNeeded();
    await thread.getByRole("button", { name: /Looks right/ }).click();
    assert.match(await thread.locator("[data-decision]").innerText(), /confirmed by you/i);
    await thread.locator("#daylight-context").fill("Waiting for Priya's notes on the cover.");
    await thread.getByRole("button", { name: /Add to recap/ }).click();
    assert.match(await thread.locator("[data-decision]").innerText(), /amended by you/i);
    assert.match(await thread.innerText(), /From you: Waiting for Priya's notes on the cover\./);

    const report = page.locator("#finish-with-a-report");
    await report.scrollIntoViewIfNeeded();
    const summary = report.locator("#daylight-summary");
    assert.match(await summary.inputValue(), /Review the cover with Priya/);
    assert.match(await summary.inputValue(), /Waiting for Priya's notes on the cover/);
    await summary.fill("A custom summary from the visitor.");
    await report.getByRole("button", { name: /Preview the letter/ }).click();
    const reportDialog = report.locator("dialog");
    await reportDialog.waitFor({ state: "visible" });
    assert.equal(await reportDialog.evaluate((node) => node.open), true);
    assert.match(await reportDialog.innerText(), /A custom summary from the visitor\./);
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Close report preview");
    await page.screenshot({ path: `${evidence}/report-dialog.png` });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#finish-with-a-report dialog")?.open);
    assert.match(await page.evaluate(() => document.activeElement?.textContent || ""), /Preview the letter/);
    // Let any celebration earned by the steps above finish, so the check below is only about reset.
    await page.waitForFunction(() => ["#start-with-a-plan", "#keep-the-thread"].every((id) => document.querySelector(`${id} [data-mood]`)?.getAttribute("data-state") === "idle"));
    await report.getByRole("button", { name: /Reset sample day/ }).click();
    await page.waitForFunction(() => document.querySelector("[data-task-count]")?.textContent === "1 / 3 done");
    assert.match(await summary.inputValue(), /Finished Outline the launch guide\./);
    assert.match(await thread.locator("[data-decision]").innerText(), /suggested by otto/i);
    assert.doesNotMatch(await report.innerText(), /A custom summary from the visitor\./);
    assert.equal(await page.locator("#start-with-a-plan [data-mood]").getAttribute("data-state"), "idle", "reset does not celebrate Otto");
    assert.equal(await page.locator("#keep-the-thread [data-mood]").getAttribute("data-state"), "idle", "reset does not celebrate thread Otto");
    await page.screenshot({ path: `${evidence}/demo-desktop.png` });

    // Product tour: chapters, keyboard arrows, enlargement and focus restore.
    const tour = page.locator("#inside-work-os");
    await tour.scrollIntoViewIfNeeded();
    await tour.getByRole("button", { name: "Tasks", exact: true }).click();
    assert.equal(await tour.locator("output").innerText(), "02 / 05");
    assert.match(await tour.locator("[data-tour] img").first().getAttribute("src"), /tasks/);
    await tour.getByRole("button", { name: "Tasks", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(await tour.locator("output").innerText(), "03 / 05");
    await tour.getByRole("button", { name: /Enlarge screenshot/ }).click();
    const lightbox = tour.locator("dialog");
    await lightbox.waitFor({ state: "visible" });
    assert.equal(await lightbox.evaluate((node) => node.open), true);
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Close enlarged screenshot");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#inside-work-os dialog")?.open);
    assert.match(await page.evaluate(() => document.activeElement?.getAttribute("aria-label") || ""), /Enlarge screenshot/);
    await page.screenshot({ path: `${evidence}/tour-desktop.png` });

    // Tutorial films: real media, captions, chapters, no autoplay and destinations.
    const films = page.locator("#learn-the-product");
    await films.scrollIntoViewIfNeeded();
    const video = films.locator("video");
    assert.equal(await video.getAttribute("autoplay"), null);
    assert.equal(await video.getAttribute("preload"), "none");
    assert.equal(await video.locator("track[kind='captions']").count(), 1);
    assert.match(await films.locator("ol button[aria-pressed='true']").innerText(), /A workday with Otto/);
    await films.getByRole("button", { name: /Find what is still unfinished/ }).click();
    assert.match(await films.locator("[aria-live='polite']").last().innerText(), /Starting part 02, Find what is still unfinished/);
    assert.equal(await films.getByRole("button", { name: /Find what is still unfinished/ }).getAttribute("aria-current"), "true");
    await films.getByRole("button", { name: /Plan your day/ }).click();
    await page.waitForFunction(() => document.querySelector("#learn-the-product video source")?.getAttribute("src")?.includes("plan-your-day.mp4"));
    assert.equal(await video.getAttribute("poster"), "/site/work-os/tutorials/posters/plan-your-day.jpg");
    assert.equal(await films.getByRole("link", { name: /Open the lesson/ }).getAttribute("href"), "/tutorials/plan-your-day");
    assert.equal(await films.getByRole("link", { name: /Browse all lessons/ }).getAttribute("href"), "/tutorials");
    await page.screenshot({ path: `${evidence}/films-desktop.png` });

    // Every public destination stays present in the landing chrome.
    const hrefs = await page.locator("a").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href")));
    for (const href of ["/downloads", "/tutorials", "https://app.wrazyhq.com/work-os/workspace", "https://app.wrazyhq.com/privacy", "https://app.wrazyhq.com/terms", "/#top", "#inside-work-os"]) {
      assert.ok(hrefs.includes(href), `landing links to ${href}`);
    }
    // The rooted footer link still returns to the top without reloading the landing.
    await page.evaluate(() => { window.stayed = true; });
    await page.locator("footer").getByRole("link", { name: "A day with Otto" }).click();
    await page.waitForFunction(() => window.scrollY < 40);
    assert.equal(await page.evaluate(() => window.stayed), true, "the top link does not reload the page");
    assert.deepEqual(errors, [], "no browser errors during landing interactions");

    await page.evaluate(async () => {
      for (let y = 0; y <= document.documentElement.scrollHeight; y += 600) {
        window.scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 40));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${evidence}/full-desktop.png`, fullPage: true });
    await context.close();
  }

  // Mobile full page capture and touch-sized layout.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, mobile: true, hasTouch: true });
    const { page, errors } = await openLanding(context);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, "no mobile horizontal overflow");
    await page.locator("#start-with-a-plan").scrollIntoViewIfNeeded();
    await page.getByRole("checkbox", { name: "Mark complete: Review the cover with Priya" }).check({ force: true });
    await page.waitForFunction(() => document.querySelector("[data-task-count]")?.textContent === "2 / 3 done");
    await page.evaluate(async () => {
      for (let y = 0; y <= document.documentElement.scrollHeight; y += 500) {
        window.scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 35));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${evidence}/full-mobile.png`, fullPage: true });
    assert.deepEqual(errors, [], "no browser errors on mobile");
    await context.close();
  }

  // Reduced motion keeps all content and the canonical success face, without loops.
  {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" });
    const { page, errors } = await openLanding(context);
    await page.waitForFunction(() => document.querySelector("[data-landing]")?.getAttribute("data-motion-reduced") === "true");
    assert.equal(await page.getByRole("button", { name: "Reduced motion is on", exact: true }).isDisabled(), true);
    const otto = page.locator("#top button[aria-label^='Say hello to Otto']");
    await otto.click();
    await page.locator("#top [data-mood][data-state='celebrate'] .site-ready-face").waitFor({ state: "visible" });
    assert.equal(await page.locator("#top [data-mood] .studio-rig").evaluate((node) => getComputedStyle(node).animationName), "none");
    await page.screenshot({ path: `${evidence}/hero-reduced.png` });
    assert.deepEqual(errors, []);
    await context.close();
  }

  // Without JavaScript, the story and all essential actions remain readable.
  {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1366, height: 768 } });
    const page = await context.newPage();
    await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { level: 1, name: /A day with Otto\./ }).waitFor();
    await page.locator("#top a[href='/downloads']").waitFor();
    assert.ok(await page.getByRole("button", { name: "Morning", exact: true }).isVisible());
    assert.ok(await page.locator("[data-hero-print]").isVisible());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
    await context.close();
  }

  // Missing motion chunk and unavailable Otto rig: server content and static art stay usable.
  {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await context.newPage();
    let blockedMotion = 0;
    const motionChunk = process.env.WORK_OS_LANDING_MOTION_CHUNK || landingMotionChunk();
    const motionRoute = motionChunk ? `**/static/chunks/${motionChunk}` : "**/*landing-motion*";
    await page.route(motionRoute, (route) => { blockedMotion += 1; return route.abort(); });
    await page.route("**/studio-otto.svg", (route) => route.request().resourceType() === "fetch"
      ? route.fulfill({ status: 503, body: "unavailable" })
      : route.continue());
    await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelector("[data-landing]")?.getAttribute("data-motion-entered") === "true");
    await page.getByRole("heading", { level: 1, name: /A day with Otto\./ }).waitFor();
    await page.locator("#top a[href='/downloads']").waitFor();
    const fallback = page.locator("#top button[aria-label^='Say hello to Otto'] img");
    await fallback.waitFor();
    assert.equal(await fallback.evaluate((image) => image.complete && image.naturalWidth > 0), true);
    assert.ok(blockedMotion > 0, "the failure probe blocked the motion chunk");
    await context.close();
  }

  // Downloads and tutorials share the landing's paper and keep their playback contracts.
  {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    for (const route of ["/downloads", "/tutorials", "/tutorials/eod-draft", "/downloads/thank-you/windows"]) {
      const response = await page.goto(`${base}${route}`, { waitUntil: "domcontentloaded" });
      assert.equal(response?.status(), 200, `${route} remains reachable`);
      const background = await page.locator("[data-work-os-site]").evaluate((node) => getComputedStyle(node).backgroundColor);
      assert.equal(background, "rgb(243, 241, 233)", `${route} shares the landing's paper`);
    }
    await page.getByRole("region", { name: "Read this before installing" }).waitFor();
    await page.goto(`${base}/tutorials/eod-draft`);
    assert.ok(await page.getByRole("link", { name: /Next tutorial/ }).count());
    assert.equal(await page.locator("video").getAttribute("autoplay"), null);
    await context.close();
  }

  console.log("PASS: Daylight landing responsive, accessible, interactive, resilient and tutorial/download sibling contracts.");
} finally {
  await browser.close();
}
