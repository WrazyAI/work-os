// Public Work OS site and the protected workspace are separate surfaces.
//
// These tests pin the host and route boundary: the public marketing site
// (landing, downloads and tutorials) lives on work-os.wrazyhq.com, while the
// signed-in workspace and APIs stay on app.wrazyhq.com. Legacy public paths on
// the app origin redirect permanently to the subdomain, and old /work-os/welcome
// links keep working. Workspace and adjacent account routes never become public.

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { NextRequest } from "next/server.js";
import { proxy } from "../src/proxy.ts";
import {
  isWorkOsSitePath,
  PUBLIC_SITE_LOST,
  publicSitePathForLegacyAppPath,
  publicSiteRewriteTarget,
  WORK_OS_APP_ORIGIN,
  WORK_OS_PUBLIC_ORIGIN,
  WORK_OS_SITE,
} from "../src/modules/work-os/marketing/site.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative: string) => readFileSync(path.join(root, relative), "utf8");
const exists = (relative: string) => existsSync(path.join(root, relative));

const PUBLIC_SITE_ORIGIN = "https://work-os.wrazyhq.com";
const APP_SITE_ORIGIN = "https://app.wrazyhq.com";

const CANONICAL_PUBLIC_ROUTES: readonly [string, string][] = [
  ["/", "/work-os"],
  ["/downloads", "/work-os/downloads"],
  ["/downloads/thank-you/windows", "/work-os/downloads/thank-you/windows"],
  ["/downloads/thank-you/macos", "/work-os/downloads/thank-you/macos"],
  ["/downloads/release-notes", "/work-os/downloads/release-notes"],
  ["/tutorials", "/work-os/tutorials"],
  ["/tutorials/eod-draft", "/work-os/tutorials/eod-draft"],
  ["/opengraph-image", "/work-os/opengraph-image"],
];

const LEGACY_APP_PUBLIC_ROUTES: readonly [string, string][] = [
  ["/work-os", "/"],
  ["/work-os/downloads", "/downloads"],
  ["/work-os/downloads?channel=nightly", "/downloads?channel=nightly"],
  ["/work-os/downloads/thank-you/windows", "/downloads/thank-you/windows"],
  ["/work-os/downloads/thank-you/macos?channel=nightly", "/downloads/thank-you/macos?channel=nightly"],
  ["/work-os/downloads/release-notes", "/downloads/release-notes"],
  ["/work-os/tutorials", "/tutorials"],
  ["/work-os/tutorials/eod-draft", "/tutorials/eod-draft"],
  ["/work-os/opengraph-image", "/opengraph-image"],
  ["/work-os/welcome", "/"],
  ["/work-os/welcome/downloads", "/downloads"],
  ["/work-os/welcome/tutorials", "/tutorials"],
  ["/work-os/welcome/tutorials/eod-draft", "/tutorials/eod-draft"],
];

test("the canonical public site lives on the work-os subdomain and rewrites to the site route group", async () => {
  assert.equal(WORK_OS_PUBLIC_ORIGIN, PUBLIC_SITE_ORIGIN);
  assert.equal(WORK_OS_APP_ORIGIN, APP_SITE_ORIGIN);
  assert.equal(WORK_OS_SITE.home, "/");
  assert.equal(WORK_OS_SITE.downloads, "/downloads");
  assert.equal(WORK_OS_SITE.tutorials, "/tutorials");
  assert.equal(WORK_OS_SITE.workspace, "https://app.wrazyhq.com/work-os/workspace");
  assert.equal(WORK_OS_SITE.privacy, "https://app.wrazyhq.com/privacy");
  assert.equal(WORK_OS_SITE.terms, "https://app.wrazyhq.com/terms");
  assert.equal(WORK_OS_SITE.wrazyhq.href, "https://app.wrazyhq.com/");
  assert.deepEqual(
    WORK_OS_SITE.nav.map((item) => item.href),
    ["/", "/tutorials", "/downloads"],
  );

  for (const [route, internal] of CANONICAL_PUBLIC_ROUTES) {
    assert.equal(publicSiteRewriteTarget(route), internal, `${route} maps to ${internal}`);
    assert.equal(isWorkOsSitePath(route), false, `${route} is handled on the public host, not the legacy app path`);
    const response = await proxy(new NextRequest(`${PUBLIC_SITE_ORIGIN}${route}`));
    assert.equal(response.status, 200, `${route} must be served on the public subdomain`);
    assert.equal(response.headers.get("location"), null);
    assert.match(response.headers.get("x-middleware-rewrite") ?? "", new RegExp(`${internal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\?|$)`));
  }
});

test("legacy app-origin public URLs redirect permanently to the public subdomain", async () => {
  for (const [route, destination] of LEGACY_APP_PUBLIC_ROUTES) {
    const clean = publicSitePathForLegacyAppPath(route.split("?")[0]);
    assert.equal(clean, destination.split("?")[0]);
    assert.equal(isWorkOsSitePath(route.split("?")[0]), true);
    const response = await proxy(new NextRequest(`${APP_SITE_ORIGIN}${route}`));
    assert.equal(response.status, 308, `${route} must permanently redirect`);
    assert.equal(response.headers.get("location"), `${PUBLIC_SITE_ORIGIN}${destination}`);
  }
});

test("the public host redirects legacy paths to clean paths and keeps workspace on the app origin", async () => {
  for (const [legacy, clean] of [
    ["/work-os", "/"],
    ["/work-os/downloads", "/downloads"],
    ["/work-os/tutorials/eod-draft", "/tutorials/eod-draft"],
    ["/work-os/welcome/downloads", "/downloads"],
  ]) {
    const response = await proxy(new NextRequest(`${PUBLIC_SITE_ORIGIN}${legacy}`));
    assert.equal(response.status, 308);
    assert.equal(response.headers.get("location"), `${PUBLIC_SITE_ORIGIN}${clean}`);
  }
  for (const [legacy, clean] of [
    ["/work-os/workspace", "/work-os/workspace"],
    ["/work-os/today", "/work-os/today"],
    ["/login", "/login"],
    ["/api/work-os/me/day", "/api/work-os/me/day"],
    ["/privacy", "/privacy"],
  ]) {
    const response = await proxy(new NextRequest(`${PUBLIC_SITE_ORIGIN}${legacy}`));
    assert.equal(response.status, 308);
    assert.equal(response.headers.get("location"), `${APP_SITE_ORIGIN}${clean}`);
  }
});

test("canonical public routes with trailing slashes normalize on the public host", async () => {
  for (const [route, clean] of [
    ["/downloads/", "/downloads"],
    ["/downloads/thank-you/windows/", "/downloads/thank-you/windows"],
    ["/tutorials/", "/tutorials"],
    ["/tutorials/eod-draft/", "/tutorials/eod-draft"],
    ["/opengraph-image/", "/opengraph-image"],
  ]) {
    const response = await proxy(new NextRequest(`${PUBLIC_SITE_ORIGIN}${route}`));
    assert.equal(response.status, 308, `${route} must normalize`);
    assert.equal(response.headers.get("location"), `${PUBLIC_SITE_ORIGIN}${clean}`);
  }
});

test("the public site never opens the protected workspace or an adjacent path", async () => {
  for (const route of [
    "/work-os/workspace",
    "/work-os/today",
    "/work-os/review",
    "/work-os/admin",
    "/work-os/downloads/internal",
    "/work-os/downloads/thank-you/linux",
    "/work-os/downloads/thank-you/windows/private",
    "/work-os/tutorials/eod-draft/private",
    "/work-os/welcome/internal",
    "/work-os/lost",
    "/api/work-os/me/day",
  ]) {
    assert.equal(isWorkOsSitePath(route), false, `${route} must not be a legacy public site path`);
    const response = await proxy(new NextRequest(`${APP_SITE_ORIGIN}${route}`));
    assert.equal(response.status, 307, `${route} must still require sign-in on the app origin`);
    assert.equal(new URL(response.headers.get("location")!).pathname, "/login");
  }
  for (const route of [
    "/downloads/thank-you/windows/private",
    "/tutorials/eod-draft/private",
    "/tutorials/not a slug",
    "/downloads/thank-you/linux",
    "/pricing",
  ]) {
    const response = await proxy(new NextRequest(`${PUBLIC_SITE_ORIGIN}${route}`));
    assert.equal(response.status, 404, `${route} must not resolve on the public host`);
    assert.equal(new URL(response.headers.get("x-middleware-rewrite")!).pathname, PUBLIC_SITE_LOST, `${route} shows the site's own not-found page`);
  }
  // Files, framework paths and writes get a plain answer, never a page.
  for (const [route, method] of [["/missing.png", "GET"], ["/_next/nope", "GET"], ["/pricing", "POST"]] as const) {
    const response = await proxy(new NextRequest(`${PUBLIC_SITE_ORIGIN}${route}`, { method }));
    assert.equal(response.status, 404);
    assert.equal(response.headers.get("x-middleware-rewrite"), null, `${method} ${route} is not rewritten to a page`);
  }
});

test("the landing, downloads and tutorials are real standalone site routes", () => {
  for (const relative of [
    "src/app/work-os/(site)/page.tsx",
    "src/app/work-os/(site)/downloads/page.tsx",
    "src/app/work-os/(site)/downloads/thank-you/[platform]/page.tsx",
    "src/app/work-os/(site)/downloads/release-notes/page.tsx",
    "src/app/work-os/(site)/tutorials/page.tsx",
    "src/app/work-os/(site)/tutorials/[slug]/page.tsx",
    "src/app/work-os/(site)/not-found.tsx",
    "src/app/work-os/(site)/layout.tsx",
    "src/app/work-os/opengraph-image.tsx",
  ]) {
    assert.equal(exists(relative), true, `${relative} must exist`);
  }
  assert.match(read("src/app/work-os/(site)/page.tsx"), /<LandingPage\s*\/>/);
  assert.doesNotMatch(read("src/app/work-os/(site)/page.tsx"), /resolveWorkOsPageAccess/);
});

test("the protected workspace keeps the old dispatcher behind an explicit route", () => {
  assert.equal(exists("src/app/work-os/workspace/page.tsx"), true);
  const dispatcher = read("src/app/work-os/workspace/page.tsx");
  assert.match(dispatcher, /resolveWorkOsPageAccess/);
  assert.match(dispatcher, /role === "employee"\) redirect\(employeeDestinationForLegacyTab\(tab\)\)/);
  assert.match(dispatcher, /redirect\(tab \? LEGACY_ADMIN_TAB_ROUTES\[tab\] \?\? "\/work-os\/admin" : "\/work-os\/admin"\)/);
  assert.equal(exists("src/app/work-os/page.tsx"), false, "the internal site page lives in the (site) route group; the workspace dispatcher needs its own URL");
});

test("former welcome pages redirect to the public subdomain landing, downloads and tutorials", () => {
  const redirects = [
    ["src/app/work-os/welcome/page.tsx", "/"],
    ["src/app/work-os/welcome/downloads/page.tsx", "/downloads"],
    ["src/app/work-os/welcome/tutorials/page.tsx", "/tutorials"],
  ] as const;
  for (const [relative, destination] of redirects) {
    const source = read(relative);
    assert.match(source, /redirect\(/, `${relative} must redirect`);
    assert.match(source, /WORK_OS_PUBLIC_ORIGIN/, `${relative} must use the public origin`);
    assert.ok(source.includes(`\${WORK_OS_PUBLIC_ORIGIN}${destination}`), `${relative} must redirect to ${destination}`);
  }
  const lesson = read("src/app/work-os/welcome/tutorials/[slug]/page.tsx");
  assert.match(lesson, /WORK_OS_PUBLIC_ORIGIN/);
  assert.match(lesson, /\/tutorials\/\$\{encodeURIComponent\(slug\)\}/);
  assert.equal(exists("src/app/work-os/welcome/layout.tsx"), false, "the old marketing shell must not wrap redirects");
});

test("the site never links back to its former /welcome paths", () => {
  const files = [
    "src/modules/work-os/marketing/SiteChrome.tsx",
    "src/modules/work-os/marketing/LandingPage.tsx",
    "src/modules/work-os/marketing/TutorialLibrary.tsx",
    "src/modules/work-os/marketing/DownloadChooser.tsx",
    "src/app/work-os/(site)/downloads/page.tsx",
    "src/app/work-os/(site)/tutorials/page.tsx",
    "src/app/work-os/(site)/tutorials/[slug]/page.tsx",
  ];
  for (const relative of files) {
    assert.doesNotMatch(read(relative), /\/work-os\/welcome/, `${relative} must use the canonical site links`);
  }
  const site = read("src/modules/work-os/marketing/site.ts");
  assert.match(site, /WORK_OS_LEGACY_SITE/, "legacy paths stay centralized for redirects only");
});

test("the workspace CTA stays on the app origin and the public site returns to Wrazy HQ there", () => {
  const chrome = read("src/modules/work-os/marketing/SiteChrome.tsx");
  assert.match(chrome, /WORK_OS_SITE\.workspace/);
  assert.doesNotMatch(chrome, /href="\/work-os\/workspace"/);

  const workspace = read("src/modules/work-os/workspace.ts");
  assert.match(workspace, /WORK_OS_WORKSPACE_HOME = "\/work-os\/workspace"/);
  assert.equal(WORK_OS_SITE.wrazyhq.href, "https://app.wrazyhq.com/");
});
