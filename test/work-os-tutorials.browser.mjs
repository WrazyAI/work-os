// Library filtering, real playback, parts, Lights down and lesson-to-lesson flow.
// Run against a running Next server: WORK_OS_SITE_URL=http://work-os.localhost:<port>
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const base = process.env.WORK_OS_SITE_URL || "http://work-os.localhost:1453";
const evidence = process.env.WORK_OS_TUTORIAL_EVIDENCE || "/tmp/opencode/daylight-tutorials";
mkdirSync(evidence, { recursive: true });

function chromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  const cache = path.join(process.env.HOME || "", ".cache", "ms-playwright");
  if (!existsSync(cache)) return undefined;
  const entries = readdirSync(cache);
  for (const dir of entries.filter((name) => /^chromium-\d+$/.test(name)).sort().reverse()) {
    const executable = path.join(cache, dir, "chrome-linux64", "chrome");
    if (existsSync(executable)) return executable;
  }
  for (const dir of entries.filter((name) => /^chromium_headless_shell-\d+$/.test(name)).sort().reverse()) {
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

const browser = await launchChromium();
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 650 } });
  page.setDefaultNavigationTimeout(120000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // Library: search reads the steps, filters combine, and nothing is a dead end.
  await page.goto(`${base}/tutorials`);
  const lessons = page.locator("main section[aria-label='All lessons'] li > a");
  const find = page.getByRole("searchbox", { name: "Find a lesson" });
  assert.equal(await lessons.count(), 11);
  await find.fill("clock out");
  await page.getByRole("status").filter({ hasText: "1 lesson" }).waitFor();
  assert.equal(await lessons.first().getAttribute("href"), "/tutorials/clock-in-out");
  await page.getByRole("button", { name: "Set up", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "No lessons found" }).waitFor();
  await page.getByRole("button", { name: "Show all lessons" }).click();
  assert.equal(await lessons.count(), 11);
  assert.equal(await find.evaluate((node) => node === document.activeElement), true, "focus returns to the search");
  await page.evaluate(() => window.scrollTo(0, 2600));
  await page.getByRole("button", { name: "Morning", exact: true }).click();
  assert.equal(await lessons.count(), 3);
  assert.ok(await lessons.first().evaluate((node) => node.getBoundingClientRect().top >= 0 && node.getBoundingClientRect().top < innerHeight), "a shorter list starts in view");
  await page.screenshot({ path: `${evidence}/library-filtered.png` });

  // Lesson: the whole film and its controls fit a short laptop; nothing autoplays.
  await page.goto(`${base}/tutorials/plan-your-day`);
  const state = () => page.locator("video").evaluate((video) => ({
    time: video.currentTime, paused: video.paused, preload: video.getAttribute("preload"), autoplay: video.autoplay, bottom: video.getBoundingClientRect().bottom,
  }));
  const first = await state();
  assert.deepEqual([first.time, first.paused, first.preload, first.autoplay], [0, true, "none", false]);
  assert.ok(first.bottom <= 650, `film fits 1366x650: ${first.bottom}`);
  const parts = page.getByRole("navigation", { name: "Parts of this film" }).locator("ol button");
  assert.equal(await parts.count(), 5);
  await page.waitForLoadState("networkidle");
  await parts.nth(2).focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("video").currentTime > 16);
  assert.equal((await state()).paused, true, "choosing a part never starts playback");
  assert.equal(await parts.nth(2).evaluate((node) => node === document.activeElement), true, "focus stays on the part");
  await page.locator("nav[aria-label='Parts of this film'] li:nth-child(3) button[aria-current='step']").waitFor();

  // Lights down keeps the same video, hides the rest and gives everything back.
  await page.locator("video").evaluate((video) => { video.muted = true; video.dataset.same = "yes"; return video.play(); });
  await page.getByRole("button", { name: "Lights down" }).press("Enter");
  assert.ok(await page.locator("[inert]").count() > 0);
  assert.equal((await state()).paused, false, "playback continues");
  assert.equal(await page.locator("video").getAttribute("data-same"), "yes", "the player is not remounted");
  await page.screenshot({ path: `${evidence}/lights-down.png` });
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("[inert]").count(), 0);
  assert.equal(await page.getByRole("button", { name: "Lights down" }).evaluate((node) => node === document.activeElement), true);

  // The end offers the next lesson and waits.
  await page.locator("video").evaluate((video) => { video.currentTime = video.duration - 0.4; });
  await page.getByText("That’s the lesson. Up next: Add and complete work.").waitFor({ state: "attached" });
  assert.equal(new URL(page.url()).pathname, "/tutorials/plan-your-day", "the next lesson never opens itself");
  await page.screenshot({ path: `${evidence}/lesson-ended.png` });
  const upNext = page.getByRole("link", { name: /^Up next/ });
  assert.equal(await upNext.getAttribute("data-ready"), "true");
  await page.locator("video").evaluate((video) => { video.pause(); video.currentTime = 5; });
  await page.waitForFunction(() => !document.querySelector("video").seeking && document.querySelector("a[href='/tutorials/tasks'][data-ready]") === null);
  await page.getByRole("link", { name: /^Up next/ }).click();
  await page.waitForURL("**/tutorials/tasks");
  await page.getByRole("heading", { level: 1, name: "Add and complete work" }).waitFor();
  assert.equal((await state()).time, 0, "the next lesson starts fresh");
  await page.getByRole("link", { name: "Previous tutorial: Plan your day" }).click();
  await page.waitForURL("**/tutorials/plan-your-day");
  assert.deepEqual(errors, []);

  // An unknown lesson is a real 404 on the site's own page.
  const lost = await page.goto(`${base}/tutorials/not-a-lesson`);
  assert.equal(lost.status(), 404);
  await page.getByRole("link", { name: /Tutorials/ }).first().waitFor();

  // Without JavaScript, the written lesson and every link still work.
  const plain = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const still = await plain.newPage();
  await still.goto(`${base}/tutorials/eod-submit`);
  assert.equal(await still.locator("ol li").filter({ hasText: "Choose Submit for review, take one more look, then choose Send report." }).count(), 1);
  assert.ok(await still.getByRole("heading", { level: 1 }).isVisible());
  await still.goto(`${base}/tutorials`);
  assert.equal(await still.locator("main section[aria-label='All lessons'] li > a").count(), 11);
  await still.goto(`${base}/downloads`);
  assert.equal(await still.getByRole("link", { name: "Download for Windows" }).getAttribute("href"), "/downloads/work-os/windows");
  await still.screenshot({ path: `${evidence}/downloads-no-js.png` });
  await plain.close();
  console.log("PASS: library, real playback, parts, Lights down, next lesson, 404 and no-JS.");
} finally { await browser.close(); }
