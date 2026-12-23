import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = dirname(fileURLToPath(import.meta.url));
const sheets = readdirSync(root, { recursive: true, encoding: "utf8" })
  .filter((name) => name.endsWith(".css"))
  .map((name) => join(root, name));

type Rule = { file: string; selectors: string[]; body: string };
const rules: Rule[] = sheets.flatMap((path) => {
  const css = readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  return [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)].map((match) => ({
    file: relative(root, path).replace(/\\/g, "/"),
    // Commas inside :is() and :has() do not separate selectors.
    selectors: match[1]!.split(/,(?![^()]*\))/).map((part) => part.trim().replace(/\s+/g, " ")),
    body: match[2]!.replace(/\s+/g, " ").replace(/\s*:\s*/g, ": "),
  }));
});

/** Classes on the element a selector styles: the last compound, without :has(). */
const subject = (selector: string) => {
  const compound = selector.replace(/:(?:has|not|is|where)\((?:[^()]|\([^()]*\))*\)/g, "").trim().split(/[\s>+~]+/).at(-1) ?? "";
  return /::(?:before|after)/.test(compound) ? [] : [...compound.matchAll(/\.([\w-]+)/g)].map((match) => match[1]!);
};

const coversWindow = (body: string) =>
  /position: fixed/.test(body) && /(?:^|[ ;])inset: (?:0|var\(--(?:app-frame-top|window-chrome-height)[^;]*\) 0 0(?: 0)?)(?: !important)?(?:;|$)/.test(body);
const layers = new Set(rules.filter((rule) => coversWindow(rule.body)).flatMap((rule) => rule.selectors.flatMap(subject)));
const isScrim = (selector: string) => selector.endsWith("::backdrop") || subject(selector).some((name) => layers.has(name));

// docs/design/patterns/paper-sheets.md, "Scrims": a blurred scrim filters the
// whole window again for every frame that anything scrolls or moves over it.
describe("scrims", () => {
  it("recognises the layers behind dialogs and side panels", () => {
    for (const name of ["task-modal-backdrop", "work-os-side-panel-layer", "ip-modal-layer", "dispatch-layer", "paper-evidence-layer", "admin-drawer-backdrop", "eod-shot-modal", "eod-shot-lightbox", "memory-modal", "suggestion-modal", "paper-sheet-backdrop"]) {
      expect([...layers], name).toContain(name);
    }
    expect(rules.filter((rule) => rule.selectors.some((selector) => selector.endsWith("::backdrop"))).length).toBeGreaterThan(5);
  });

  it("never blurs the window behind a dialog or side panel", () => {
    const blurred = rules
      .filter((rule) => /backdrop-filter: (?!none)/.test(rule.body))
      .flatMap((rule) => rule.selectors.filter(isScrim).map((selector) => `${rule.file}: ${selector}`));
    expect(blurred).toEqual([]);
  });

  // ::backdrop does not inherit custom properties in older WebKit, so the token
  // has to be declared on it as well as on :root.
  it("defines the shared tint where native dialogs can read it", () => {
    const token = rules.find((rule) => /--scrim: /.test(rule.body));
    expect(token?.file).toBe("styles/tokens-base.css");
    expect(token?.selectors).toEqual([":root", "::backdrop"]);
  });
});
