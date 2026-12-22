import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server.js";
import { proxy } from "../src/proxy.ts";

const PUBLIC_ORIGIN = "https://work-os.wrazyhq.com";
const APP_ORIGIN = "https://app.wrazyhq.com";

test("public Work OS site routes are reachable anonymously on the public subdomain", async () => {
  for (const route of [
    "/",
    "/downloads",
    "/downloads/thank-you/windows",
    "/downloads/thank-you/macos",
    "/tutorials",
    "/tutorials/eod-draft",
    "/opengraph-image",
  ]) {
    const response = await proxy(new NextRequest(`${PUBLIC_ORIGIN}${route}`));
    assert.equal(response.status, 200, `${route} must be public`);
    assert.equal(response.headers.get("location"), null, `${route} must not redirect`);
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
    assert.equal(response.status, 308, `${route} must permanently redirect`);
    assert.equal(response.headers.get("location"), `${PUBLIC_ORIGIN}${destination}`);
  }
});

test("the public site does not open the employee workspace", async () => {
  for (const route of [
    "/work-os/workspace",
    "/work-os/today",
    "/work-os/review",
    "/api/work-os/me/day",
    "/work-os/downloads/internal",
    "/work-os/tutorials/eod-draft/private",
    "/work-os/welcome/internal",
  ]) {
    const response = await proxy(new NextRequest(`${APP_ORIGIN}${route}`));
    assert.equal(response.status, 307, `${route} must require sign-in`);
    assert.equal(new URL(response.headers.get("location")!).pathname, "/login");
  }
  for (const route of ["/work-os/workspace", "/work-os/today", "/api/work-os/me/day"]) {
    const response = await proxy(new NextRequest(`${PUBLIC_ORIGIN}${route}`));
    assert.equal(response.status, 308, `${route} must redirect to the app origin`);
    assert.equal(response.headers.get("location"), `${APP_ORIGIN}${route}`);
  }
});
