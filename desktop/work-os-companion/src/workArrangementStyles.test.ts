import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WorkArrangementFields } from "@wrazy/work-os-shared/ui/WorkArrangementFields";

/* The form is drawn by the shared package, so searching this app's source for
   its class names finds nothing and its styles look unused. They are not. */
const css = readFileSync(new URL("./styles/folio-settings.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const markup = renderToStaticMarkup(createElement(WorkArrangementFields, {
  value: { arrangement: "scheduled", daysOfWeek: [1], shiftStart: "09:00", shiftEnd: "17:00", breaks: [{ start: "12:00", end: "12:30" }] },
  onChange: () => undefined,
}));
/** Everything Settings declares for a selector that ends in this name. */
const declared = (name: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter(([, selector]) => new RegExp(`${name}(?:, [^)]*\\))?\\s*$`).test(selector!.trim()))
  .map(([, , body]) => body).join(";");

describe("the Workday form in Settings", () => {
  it("draws its groups without the browser's own fieldset box", () => {
    expect(markup).toContain('<fieldset class="work-arrangement-group">');
    const group = declared("\\.work-arrangement-group");
    for (const rule of ["display: grid", "min-width: 0", "margin: 0", "border: 0", "padding: 0"]) expect(group).toContain(rule);
    expect(declared("\\.work-arrangement-fields")).toMatch(/display: grid;[^}]*gap: 22px/);
  });

  it("gives both arrangement choices their full 40px height, side by side", () => {
    expect(markup).toContain('<label class="work-arrangement-choice">');
    expect(declared("\\.work-arrangement-choice")).toMatch(/display: inline-flex;[^}]*min-height: 40px/);
    expect(declared("\\.work-arrangement-group:first-child")).toMatch(/display: flex;[^}]*gap: 8px/);
  });

  it("rounds Add break and Remove like every other button", () => {
    expect(markup).toMatch(/<button[^>]*>Remove<\/button>/);
    expect(declared("\\.work-arrangement-fields button")).toMatch(/min-height: 40px !important;[^}]*border-radius: 40px !important/);
  });
});
