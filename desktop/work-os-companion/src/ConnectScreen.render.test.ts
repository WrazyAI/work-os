import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ConnectScreen } from "./App";
import { SetupUnavailable } from "./app/views/SetupUnavailable";

function screen(overrides: Partial<Parameters<typeof ConnectScreen>[0]> = {}) {
  return renderToStaticMarkup(createElement(ConnectScreen, {
    apiBase: "https://app.wrazyhq.com",
    setApiBase: () => undefined,
    connecting: false,
    onConnect: () => undefined,
    onSave: async () => undefined,
    ...overrides,
  }));
}

describe("connect screen", () => {
  it("is one plain paper sheet with one action and nothing that moves", () => {
    const markup = screen();
    expect(markup).toContain('class="connect-sheet"');
    expect(markup).toContain("<h1>Connect your workspace</h1>");
    expect(markup).toContain("Connect workspace");
    expect(markup).toContain("About a minute.");
    // This is the fallback for a scene that failed, so it can't depend on one.
    for (const old of ["guided-onboarding", "onboarding-story", "mascot-stage", "otto-bubble"]) expect(markup).not.toContain(old);
    const css = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "styles/connect-sheet.css"), "utf8");
    expect(css).not.toMatch(/animation|@keyframes/);
  });

  it("says why this device was signed out", () => {
    expect(screen({ notice: "Your session ended." })).toMatch(/role="status">Your session ended\.</);
  });

  it("keeps the connect state honest in the one action", () => {
    const markup = screen({ connecting: true });
    expect(markup).toContain("Opening browser…");
    expect(markup).toContain("disabled");
    expect(markup).not.toContain("Connect workspace");
  });

  it("keeps waiting after the browser opens, and reopens the same request", () => {
    const markup = screen({ awaiting: true });
    expect(markup).toContain("Approve this device there");
    expect(markup).toContain("Waiting for approval in your browser.");
    expect(markup).toContain("Reopen browser");
    expect(markup).not.toContain("Connect workspace");
    expect(markup).not.toContain("About a minute.");
  });

  it("keeps the advanced server override reachable from the sheet", () => {
    const markup = screen();
    expect(markup).toContain("Advanced settings");
    expect(markup).toContain('id="workspace-server-url"');
    expect(markup).toContain("Save</button>");
  });
});

describe("setup that did not load", () => {
  it("says so, and offers another try and a way out", () => {
    const markup = renderToStaticMarkup(createElement(SetupUnavailable, { onRetry: () => undefined, onLogout: () => undefined }));
    expect(markup).toContain('role="alert"');
    expect(markup).toContain("Try again");
    expect(markup).toContain("Sign out");
  });
});
