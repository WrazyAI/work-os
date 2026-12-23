import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DOWNLOAD_GUIDES,
  checksumsHref,
  downloadGuide,
  downloadGuidePath,
  downloadHref,
  publishedChecksum,
} from "../src/modules/work-os/marketing/download-guides.ts";
import { adjacentTutorials, TUTORIALS } from "../src/modules/work-os/tutorials.ts";

const read = (relative: string) => readFileSync(new URL(`../${relative}`, import.meta.url), "utf8");

test("the Windows and macOS guides name the real files and their own recovery steps", () => {
  assert.equal(DOWNLOAD_GUIDES.length, 2);
  const windows = downloadGuide("windows");
  const macos = downloadGuide("macos");
  assert.ok(windows);
  assert.ok(macos);
  assert.equal(windows.fileName, "Work-OS-Companion-Setup-UNSIGNED.exe");
  assert.equal(macos.fileName, "Work-OS-Companion-macOS-Universal-UNSIGNED.dmg");
  assert.equal(windows.steps.length, 3);
  assert.equal(macos.steps.length, 3);
  assert.match(windows.checksumCommand, /Get-FileHash/);
  assert.match(windows.checksumCommand, /Setup-UNSIGNED\.exe/);
  assert.match(macos.checksumCommand, /shasum -a 256/);
  assert.match(macos.checksumCommand, /Universal-UNSIGNED\.dmg/);

  const windowsPrompts = JSON.stringify(windows);
  const macPrompts = JSON.stringify(macos);
  assert.match(windowsPrompts, /Windows protected your PC/);
  assert.match(windowsPrompts, /More info/);
  assert.match(windowsPrompts, /Run anyway/);
  assert.match(windowsPrompts, /isn’t commonly downloaded/);
  assert.match(windowsPrompts, /Do not turn off antivirus protection/);

  assert.match(macPrompts, /Apple could not verify/);
  assert.match(macPrompts, /Privacy & Security/);
  assert.match(macPrompts, /Open Anyway/);
  assert.match(macPrompts, /Move to Bin/);
  assert.match(macPrompts, /Do not disable Gatekeeper/);
  assert.doesNotMatch(macPrompts, /Run anyway/);

  assert.equal(downloadGuide("linux"), null);
  const nightlyWindows = downloadGuide("windows", "nightly");
  const nightlyMacos = downloadGuide("macos", "nightly");
  assert.ok(nightlyWindows);
  assert.ok(nightlyMacos);
  assert.equal(nightlyWindows.fileName, "Work-OS-Companion-Nightly-Setup-UNSIGNED.exe");
  assert.equal(nightlyMacos.fileName, "Work-OS-Companion-Nightly-macOS-Universal-UNSIGNED.dmg");
  assert.match(nightlyWindows.checksumCommand, /Nightly-Setup-UNSIGNED\.exe/);
  assert.match(nightlyMacos.checksumCommand, /Nightly-macOS-Universal-UNSIGNED\.dmg/);
  assert.equal(downloadGuidePath("windows"), "/downloads/thank-you/windows");
  assert.equal(downloadGuidePath("windows", "nightly"), "/downloads/thank-you/windows?channel=nightly");
  assert.equal(downloadHref("macos"), "/downloads/work-os/macos");
  assert.equal(downloadHref("windows", "nightly"), "/downloads/work-os/windows?channel=nightly");
  assert.equal(checksumsHref("windows", "nightly"), "/downloads/work-os/windows/checksums?channel=nightly");

  const allPrompts = `${windowsPrompts} ${macPrompts}`;
  assert.doesNotMatch(allPrompts, /spctl --master-disable|--master-disable/);
  assert.doesNotMatch(allPrompts, /(?<!not\s)(?:turn off|disable)\s+(?:your\s+)?(?:antivirus|gatekeeper)/i);
});

test("every download button goes through the guided download rather than a bare link", () => {
  const chooser = read("src/modules/work-os/marketing/DownloadChooser.tsx");
  const link = read("src/modules/work-os/marketing/DownloadLink.tsx");
  const page = read("src/app/work-os/(site)/downloads/page.tsx");
  assert.match(chooser, /<DownloadLink/);
  assert.match(chooser, /platform=\{platform\}/, "the ticket downloads the platform it is made out to");
  assert.match(chooser, /aria-pressed=\{entry\.id === platform\}/, "either platform can be chosen");
  assert.doesNotMatch(chooser, /channel="nightly"/, "the main ticket is always Stable");
  assert.doesNotMatch(chooser, /<a[^>]+download/);
  assert.match(page, /Developer builds \(Nightly\)/);
  assert.match(page, /channel="nightly"/);
  assert.match(link, /downloadHref\(platform, channel\)/);
  assert.match(link, /const link = document\.createElement\("a"\)/);
  assert.match(link, /link\.href = downloadHref\(platform, channel\)/);
  assert.match(link, /link\.download = ""/);
  assert.match(link, /link\.click\(\)/);
  assert.match(link, /router\.push\(downloadGuidePath\(platform, channel\)\)/);
  assert.match(link, /event\.preventDefault\(\)/);
  assert.match(link, /event\.metaKey/);
});

test("the file check only trusts the checksum published for that exact installer", () => {
  const a = "a".repeat(64);
  const b = "B".repeat(64);
  const sums = [
    `${a}  Work-OS-Companion-Setup-UNSIGNED.exe`,
    `${b} *Work-OS-Companion-macOS-Universal-UNSIGNED.dmg`,
    "not a checksum line",
  ].join("\r\n");
  assert.equal(publishedChecksum(sums, "Work-OS-Companion-Setup-UNSIGNED.exe"), a);
  assert.equal(publishedChecksum(sums, "Work-OS-Companion-macOS-Universal-UNSIGNED.dmg"), b.toLowerCase());
  // A Mac Nightly can resolve to the newest Stable build and its file name.
  assert.equal(publishedChecksum(sums, "Work-OS-Companion-Nightly-macOS-Universal-UNSIGNED.dmg"), b.toLowerCase());
  assert.equal(publishedChecksum(sums, "Setup-UNSIGNED.exe"), null, "a partial name is not a match");
  assert.equal(publishedChecksum("", "Work-OS-Companion-Setup-UNSIGNED.exe"), null);

  const check = read("src/modules/work-os/marketing/FileCheck.tsx");
  assert.match(check, /It doesn’t match\. Don’t open it\./);
  assert.match(check, /still unverified/, "a failed check never reads as a pass");
  assert.doesNotMatch(check, /method:\s*"POST"|body:/, "the file never leaves the computer");
});

test("the install guide is static for the two real platforms and fails closed for anything else", () => {
  const page = read("src/app/work-os/(site)/downloads/thank-you/[platform]/page.tsx");
  assert.match(page, /export const dynamicParams = false/);
  assert.match(page, /generateStaticParams/);
  assert.match(page, /if \(!guide\) notFound\(\)/);
  assert.match(page, /downloadHref\(guide\.platform\)/);
  assert.match(page, /ChannelFileVerification/);
  assert.match(page, /Verify this download \(SHA-256\)/);
  assert.match(page, /Then install in three steps/);
  assert.match(page, /Read this before installing/);
  const routes = read("test/work-os-landing-routes.test.mts");
  assert.match(routes, /\/downloads\/thank-you\/windows/);
  assert.match(routes, /\/downloads\/thank-you\/macos/);
  assert.match(routes, /\/downloads\/thank-you\/linux/);
});

test("previous and next follow the tutorial library order and stop at its edges", () => {
  const first = TUTORIALS[0];
  const second = TUTORIALS[1];
  const last = TUTORIALS.at(-1)!;
  assert.deepEqual(adjacentTutorials(first.slug), { previous: null, next: second });
  assert.deepEqual(adjacentTutorials(second.slug), { previous: first, next: TUTORIALS[2] });
  assert.deepEqual(adjacentTutorials(last.slug), { previous: TUTORIALS.at(-2), next: null });
  assert.deepEqual(adjacentTutorials("not-real"), { previous: null, next: null });

  const page = read("src/app/work-os/(site)/tutorials/[slug]/page.tsx");
  assert.match(page, /adjacentTutorials\(tutorial\.slug\)/);
  assert.match(page, /aria-label="More tutorials"/);
  assert.match(page, /Previous tutorial: \$\{previous\.title\}/);
  assert.match(page, /Next tutorial: \$\{next\.title\}/);
  assert.match(page, /<span>Previous<\/span>/);
  assert.match(page, /<span>Next<\/span>/);
});
