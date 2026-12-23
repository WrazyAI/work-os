import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const base = process.env.WORK_OS_SITE_URL || "http://work-os.localhost:1453";
const evidence = process.env.WORK_OS_PALETTE_EVIDENCE || "/tmp/opencode/green-controls";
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
async function colors(locator) {
  return locator.evaluate((node) => {
    const style = getComputedStyle(node);
    const luminance = (color) => color.match(/\d+/g).slice(0, 3).map(Number).map((value) => {
      const channel = value / 255;
      return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
    }).reduce((sum, channel, i) => sum + channel * [.2126, .7152, .0722][i], 0);
    const a = luminance(style.color), b = luminance(style.backgroundColor);
    return { foreground: style.color, background: style.backgroundColor, contrast: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) };
  });
}
const LIME = "rgb(210, 252, 100)";
const INK = "rgb(25, 27, 22)";
const PAPER = "rgb(243, 241, 233)";
const PATHS = ["/", "/downloads", "/downloads/release-notes", "/downloads/thank-you/windows", "/downloads/thank-you/macos", "/tutorials", "/tutorials/eod-draft"];

try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    page.setDefaultNavigationTimeout(120000);

    // One site: every public page shares the landing's paper, header and type.
    let header = null;
    for (const path of PATHS) {
      await page.goto(`${base}${path}`, { waitUntil: "domcontentloaded" });
      const ground = page.locator("[data-landing]");
      await ground.waitFor();
      const shared = await ground.evaluate((node) => ({ background: getComputedStyle(node).backgroundColor, color: getComputedStyle(node).color }));
      assert.equal(shared.background, PAPER, `${path} uses the landing's warm stationery`);
      const bar = await page.locator("header nav a").first().evaluate((node) => {
        const style = getComputedStyle(node);
        return [style.fontFamily, style.fontSize, style.fontWeight, style.color].join("|");
      });
      header ??= bar;
      assert.equal(bar, header, `${path} has the same navigation as the landing`);
      assert.equal(await page.locator("h1").count(), 1, `${path} has one h1`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${path} does not scroll sideways at ${width}`);
    }

    await page.goto(`${base}/downloads`);
    const download = page.getByRole("link", { name: /^Download for (Windows|macOS)$/ }).first();
    const stub = await colors(download);
    assert.equal(stub.background, "rgb(23, 25, 20)", "the ticket stub is ink");
    assert.ok(stub.contrast >= 7);
    assert.equal(await download.evaluate((node) => getComputedStyle(node.parentElement.firstElementChild).backgroundColor), LIME, "the ticket is the landing's lime");
    await download.focus();
    assert.notEqual(await download.evaluate((node) => getComputedStyle(node).outlineStyle), "none", "keyboard focus is visible");
    await page.screenshot({ path: `${evidence}/downloads-${width}.png`, fullPage: true });

    await page.goto(`${base}/tutorials`);
    assert.equal(await page.locator("main section[aria-label='All lessons'] li > a").count(), 11, "every published lesson is in the library");
    const lesson = page.locator("main li > a[href='/tutorials/eod-draft']");
    await lesson.focus();
    assert.notEqual(await lesson.evaluate((node) => getComputedStyle(node).outlineStyle), "none");
    assert.equal(await page.locator('header nav a[aria-current="page"]').evaluate((node) => getComputedStyle(node).color), INK, "the current page stays readable ink");
    await page.screenshot({ path: `${evidence}/tutorials-${width}.png`, fullPage: true });
    await lesson.press("Enter");
    await page.waitForURL("**/tutorials/eod-draft");
    assert.equal(await page.locator("video").count(), 1, "library links open the film player");
    assert.equal(await page.locator("video").getAttribute("autoplay"), null);

    await page.goto(`${base}/downloads/thank-you/windows`);
    const warning = page.getByRole("region", { name: "Read this before installing" });
    assert.equal(await warning.locator("header").evaluate((node) => getComputedStyle(node).backgroundColor), "rgb(179, 36, 11)", "security warnings stay red");
    assert.ok((await colors(warning.locator("header"))).contrast >= 4.5);
    await page.close();
  }
  console.log("PASS: one palette, header and type across every public page; lime ticket, visible focus, red warnings, desktop/mobile.");
} finally { await browser.close(); }
