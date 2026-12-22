import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BOOT_STAGE_COPY, BootOverlay } from "./BootHandoff";

describe("boot handoff overlay", () => {
  // While loading: the overlay IS the Paper Trail surface; children are absent.
  it("loading renders the Paper Trail surface without children", () => {
    const markup = renderToStaticMarkup(createElement(BootOverlay, { surface: "data_loading" }, createElement("div", { id: "content" })));
    expect(markup).toContain('class="boot-overlay trail-screen"');
    expect(markup).toContain("Wrazy HQ");
    expect(markup).toContain('role="status"'); // stage line announces
    expect(markup).toContain(BOOT_STAGE_COPY.data_loading);
    expect(markup.match(/class="trail-sheet"/g)).toHaveLength(3);
    expect(markup).not.toContain('id="content"');
  });

  // The vault phase states its own truthful line.
  it("the vault phase reads the saved-session stage line", () => {
    const markup = renderToStaticMarkup(createElement(BootOverlay, { surface: "vault_loading" }, createElement("div", { id: "content" })));
    expect(markup).toContain(BOOT_STAGE_COPY.vault_loading);
  });

  // A workspace switch deals administration's own cards and leaves the title bar up.
  it("opening administration renders its own deck under the title bar", () => {
    const markup = renderToStaticMarkup(createElement(BootOverlay, { surface: "admin_loading" }, createElement("div", { id: "content" })));
    expect(markup).toContain('class="trail-screen trail-admin"');
    expect(markup).not.toContain("boot-overlay");
    expect(markup).toContain("<h1>Administration</h1>");
    for (const card of ["People", "Payroll", "Insights"]) expect(markup).toContain(card);
    expect(markup).toContain(BOOT_STAGE_COPY.admin_loading);
    expect(markup).not.toContain('id="content"');
  });

  // Content on first render (no prior loading — e.g. the admin fixture): children only.
  it("content-first renders children with no exit machinery", () => {
    const markup = renderToStaticMarkup(createElement(BootOverlay, { surface: "workspace" }, createElement("div", { id: "content" })));
    expect(markup).toContain('id="content"');
    expect(markup).not.toContain("boot-overlay");
  });
});
