import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server.js";
import { proxy } from "../src/proxy.ts";

const PUBLIC_ORIGIN = "https://work-os.wrazyhq.com";
const APP_ORIGIN = "https://app.wrazyhq.com";

test("anonymous visitors can follow legal and Agent API docs links without signing in", async () => {
  for (const route of [
    "/", "/privacy", "/terms",
    "/docs/agent-api", "/docs/agent-api/llms.txt",
    "/docs/agent-api/user", "/docs/agent-api/user/llms.txt",
    "/docs/agent-api/admin", "/docs/agent-api/admin/llms.txt",
    "/landing/task-workflow.mp4", "/landing/task-workflow.vtt",
  ]) {
    const response = await proxy(new NextRequest(`${APP_ORIGIN}${route}`));
    assert.equal(response.status, 200, `${route} must remain public on the app origin`);
    assert.equal(response.headers.get("location"), null);
  }
});

test("making legal pages public does not open the dashboard or task APIs", async () => {
  for (const route of ["/kanban", "/seo-os", "/api/work-os/tasks", "/landing/private.mp4", "/privacy/internal"]) {
    const response = await proxy(new NextRequest(`${APP_ORIGIN}${route}`));
    assert.equal(response.status, 307, `${route} must still require sign-in`);
    assert.equal(new URL(response.headers.get("location")!).pathname, "/login");
  }
});

test("the Work OS public site is served on the public subdomain without opening the workspace", async () => {
  for (const route of [
    "/",
    "/downloads",
    "/downloads/thank-you/windows",
    "/tutorials",
    "/tutorials/eod-draft",
    "/opengraph-image",
    "/downloads/work-os/windows",
    "/downloads/work-os/macos/checksums",
    "/site/work-os/tutorials/eod-draft.mp4",
    "/fonts/InterVariable.woff2",
    "/fonts/InstrumentSerif-Italic.woff2",
  ]) {
    const response = await proxy(new NextRequest(`${PUBLIC_ORIGIN}${route}`));
    assert.equal(response.status, 200, `${route} must be public on work-os.wrazyhq.com`);
  }
  for (const [route, destination] of [
    ["/work-os", "/"],
    ["/work-os/downloads", "/downloads"],
    ["/work-os/tutorials", "/tutorials"],
    ["/work-os/tutorials/eod-draft", "/tutorials/eod-draft"],
    ["/work-os/welcome", "/"],
    ["/work-os/welcome/downloads", "/downloads"],
    ["/work-os/welcome/tutorials", "/tutorials"],
    ["/work-os/welcome/tutorials/eod-draft", "/tutorials/eod-draft"],
  ] as const) {
    const response = await proxy(new NextRequest(`${APP_ORIGIN}${route}`));
    assert.equal(response.status, 308, `${route} must permanently redirect to the public site`);
    assert.equal(response.headers.get("location"), `${PUBLIC_ORIGIN}${destination}`);
  }
  for (const route of [
    "/work-os/workspace",
    "/work-os/today",
    "/work-os/review",
    "/api/work-os/desktop/updates/windows/x86_64/1.0.0",
    "/work-os/welcome/internal",
    "/fonts/InstrumentSerif-OFL.txt",
  ]) {
    const response = await proxy(new NextRequest(`${APP_ORIGIN}${route}`));
    assert.equal(response.status, 307, `${route} must require sign-in on the app origin`);
  }
});

test("the site navigation links to the public Work OS landing", () => {
  const source = readFileSync(new URL("../src/modules/work-os/marketing/site.ts", import.meta.url), "utf8");
  assert.match(source, /home: "\/"/);
  assert.match(source, /label: "Overview", href: "\/"/);
  assert.match(source, /label: "Tutorials", href: "\/tutorials"/);
  assert.match(source, /label: "Downloads", href: "\/downloads"/);
  assert.doesNotMatch(source, /href: "\/work-os\/welcome"/);
});
