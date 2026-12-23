// Run against a running Next server: node test/work-os-download-flow.browser.mjs
// Set WORK_OS_SITE_URL for the same read/download-only checks after deployment.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { chromium, webkit } from "playwright";

const base = process.env.WORK_OS_SITE_URL || "http://work-os.localhost:1451";
const evidence = process.env.WORK_OS_DOWNLOAD_EVIDENCE || "/tmp/opencode/download-warning-clarity";
mkdirSync(evidence, { recursive: true });
const engine = process.env.WORK_OS_BROWSER === "webkit" ? webkit : chromium;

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

async function launchBrowser() {
  try {
    return await engine.launch();
  } catch (error) {
    if (engine !== chromium) throw error;
    const executablePath = chromiumExecutable();
    if (!executablePath) throw error;
    return await chromium.launch({ executablePath });
  }
}

const browser = await launchBrowser();
try {
  const cases = [
    ["windows", "macOS", "Windows NT 10.0; Win64; x64"],
    ["macos", "Windows", "Macintosh; Intel Mac OS X 10_15_7"],
  ].filter(([platform]) => engine !== webkit || platform === "macos");
  for (const [platform, alternate, os] of cases) {
    const label = platform === "windows" ? "Windows" : "macOS";
    const context = await browser.newContext({ acceptDownloads: true,
      userAgent: engine === webkit
        ? `Mozilla/5.0 (${os}) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15`
        : `Mozilla/5.0 (${os}) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36`,
      viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${base}/downloads`, { waitUntil: "domcontentloaded", timeout: 120000 });
    const logo = page.locator("header a img").first();
    await logo.waitFor({ timeout: 5000 });
    await logo.evaluate((image) => image.decode());
    assert.equal(await logo.evaluate((image) => image.complete && image.naturalWidth > 0), true);
    const imageResponse = await page.request.get(new URL(await logo.getAttribute("src"), base).href);
    assert.equal(imageResponse.ok(), true);
    assert.deepEqual(await imageResponse.body(), readFileSync(new URL("../desktop/work-os-companion/src/assets/work-os-mark.png", import.meta.url)), "the public logo uses the desktop app's actual artwork");
    await page.getByText(label === "Windows" ? "For your Windows PC." : "For your Mac.", { exact: false }).waitFor();
    const primary = page.getByRole("link", { name: `Download for ${label}`, exact: true });
    await primary.waitFor();
    const own = page.getByRole("button", { name: label, exact: true });
    const other = page.getByRole("button", { name: alternate, exact: true });
    assert.equal(await own.getAttribute("aria-pressed"), "true", "the ticket is made out to the visitor's own computer");
    assert.equal(await other.getAttribute("aria-pressed"), "false");
    // Each platform's own logo sits beside its name.
    assert.equal(await own.locator("svg").getAttribute("data-platform"), platform);
    assert.equal(await other.locator("svg").getAttribute("data-platform"), platform === "windows" ? "macos" : "windows");
    assert.doesNotMatch(await page.locator("main").innerText(), /Linux|Coming later/i);
    await page.screenshot({ path: `${evidence}/${platform}-downloads-wide.png` });

    // The other platform is one key press away and never changes on its own.
    const alternative = page.getByRole("link", { name: `Download for ${alternate}`, exact: true });
    await other.focus();
    await page.keyboard.press("Enter");
    await alternative.waitFor();
    assert.equal(await primary.count(), 0, "one ticket at a time");
    assert.equal(await other.evaluate((el) => document.activeElement === el), true);
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${evidence}/${platform}-downloads-narrow.png`, fullPage: true });
    const [alternateDownload] = await Promise.all([page.waitForEvent("download", { timeout: 120000 }), alternative.click()]);
    await page.waitForURL(`**/downloads/thank-you/${platform === "windows" ? "macos" : "windows"}`);
    assert.match(alternateDownload.suggestedFilename(), platform === "windows" ? /\.dmg$/ : /\.exe$/);
    await page.getByRole("link", { name: "All downloads", exact: true }).click();
    await primary.waitFor();
    await page.setViewportSize({ width: 1440, height: 900 });

    // Real attachment bytes, not a mocked response. The guide must open at start.
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 120000 }), primary.click()]);
    await page.waitForURL(`**/downloads/thank-you/${platform}`);
    assert.match(download.suggestedFilename(), platform === "windows" ? /\.exe$/ : /\.dmg$/);
    assert.equal(await download.failure(), null);
    const downloadResponse = await page.request.get(`${base}/downloads/work-os/${platform}`);
    assert.equal(downloadResponse.status(), 200);
    const checksumResponse = await page.request.get(`${base}/downloads/work-os/${platform}/checksums`);
    assert.equal(checksumResponse.status(), 200);
    const { createHash } = await import("node:crypto");
    const hash = createHash("sha256").update(await downloadResponse.body()).digest("hex");
    assert.ok((await checksumResponse.text()).includes(`${hash}  ${download.suggestedFilename()}`), "installer bytes match published checksums");
    const warnings = page.getByRole("region", { name: "Read this before installing" });
    await warnings.waitFor();
    assert.match(await warnings.innerText(), /antivirus/i);
    assert.match(await warnings.innerText(), /admin/i);
    const box = await warnings.boundingBox();
    assert.ok(box && box.y < 420, "warnings lead the page rather than following install steps");
    assert.equal(await page.locator("main ol > li").count(), 3);
    assert.equal(await page.locator("main details[open]").count(), 0, "extra help starts closed");

    // The file check reads the installer locally and tells the truth both ways.
    const installer = { name: download.suggestedFilename(), mimeType: "application/octet-stream", buffer: await downloadResponse.body() };
    const picker = page.locator("main input[type='file']");
    const sent = [];
    page.on("request", (request) => { if (request.method() !== "GET") sent.push(request.url()); });
    await picker.setInputFiles(installer);
    await page.getByText("It matches.", { exact: true }).waitFor();
    await picker.setInputFiles({ ...installer, buffer: installer.buffer.subarray(0, 4096) });
    await page.getByText("It doesn’t match. Don’t open it.", { exact: true }).waitFor();
    await picker.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
    await page.getByText(/That isn’t a Work OS installer/).waitFor();
    assert.deepEqual(sent, [], "nothing about the file leaves the browser");

    // Leaving the Nightly guide for the Stable one changes every instruction and drops the old verdict.
    await page.goto(`${base}/downloads/thank-you/${platform}?channel=nightly`);
    const command = page.locator("main details code").first();
    await page.waitForFunction(() => document.querySelector("main details code")?.textContent?.includes("Companion-Nightly-"));
    await picker.setInputFiles({ ...installer, buffer: installer.buffer.subarray(0, 4096) });
    await page.getByText("It doesn’t match. Don’t open it.", { exact: true }).waitFor();
    await page.locator("footer").getByRole("link", { name: `Install on ${label}` }).click();
    await page.waitForFunction(() => !document.querySelector("main details code")?.textContent?.includes("Companion-Nightly-"));
    assert.doesNotMatch(await command.textContent() ?? "", /Nightly/);
    assert.equal(await page.getByText("It doesn’t match. Don’t open it.", { exact: true }).count(), 0, "a Nightly verdict never carries over to Stable");
    await page.screenshot({ path: `${evidence}/${platform}-guide-wide.png`, fullPage: true });
    for (const width of [1024, 720, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${label} guide ${width}px overflow`);
      const narrow = await warnings.boundingBox();
      assert.ok(narrow && narrow.y < 420, "warning visible before scrolling on a phone");
      if (width === 390) await page.screenshot({ path: `${evidence}/${platform}-guide-narrow.png`, fullPage: true });
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    const help = page.getByText(platform === "windows" ? "Run anyway is missing" : "Open Anyway is not showing", { exact: true });
    await help.click();
    assert.equal(await help.evaluate((el) => el.closest("details").open), true);
    await page.getByText("Verify this download (SHA-256) yourself", { exact: true }).click();
    await page.locator("code").waitFor({ state: "visible" });
    assert.deepEqual(errors, []);
    await context.close();
  }
  // A checksum answer that never arrives ends the check and allows another try.
  const stalled = await browser.newContext();
  const waiting = await stalled.newPage();
  await waiting.addInitScript(() => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (ms) => timeout(ms >= 10_000 && ms <= 30_000 ? 400 : ms);
  });
  await waiting.route("**/downloads/work-os/windows/checksums", () => {});
  await waiting.goto(`${base}/downloads/thank-you/windows`);
  const slowPicker = waiting.locator("input[type='file']");
  await slowPicker.setInputFiles({ name: "Work-OS-Companion-Setup-UNSIGNED.exe", mimeType: "application/octet-stream", buffer: Buffer.from("sample") });
  await waiting.getByText(/The check couldn’t finish/).waitFor({ timeout: 10000 });
  assert.equal(await slowPicker.isEnabled(), true, "the visitor can try again");
  await stalled.close();
  const fallback = await browser.newContext({ userAgent: "Unknown device" });
  const page = await fallback.newPage();
  // Chromium fills in a "Windows" client hint for an unrecognised user agent,
  // so say plainly that this computer is unknown.
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "userAgentData", { configurable: true, get: () => undefined });
    Object.defineProperty(Navigator.prototype, "platform", { configurable: true, get: () => "" });
  });
  await page.goto(`${base}/downloads`);
  await page.getByText("Choose the computer you’ll use it on.", { exact: true }).waitFor();
  await page.getByRole("link", { name: "Download for Windows", exact: true }).waitFor();
  assert.doesNotMatch(await page.locator("main").innerText(), /Linux|Coming later/i);
  await fallback.close();
} finally {
  await browser.close();
}
console.log(`${engine.name()}: detected downloads, platform switch keyboard, real downloads, file check, warning-first guides and responsive checks passed.`);
