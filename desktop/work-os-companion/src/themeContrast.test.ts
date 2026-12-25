import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { colours, contrast } from "./styles/colorValues";

const root = resolve(dirname(fileURLToPath(import.meta.url)));
const css = readFileSync(resolve(root, "theme.css"), "utf8").replace(/\r\n/g, "\n");

function block(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
}

const darkBlock = block(':root[data-theme="dark"]');
const darkNames = new Set([...darkBlock.matchAll(/--([\w-]+):/g)].map((match) => match[1]));

describe("the dark theme block", () => {
  it("sets the inherited foreground for dark surfaces", () => {
    expect(darkBlock).toContain("color: var(--ui-text);");
  });

  it("never scales text or mascot art from the theme block", () => {
    expect(darkNames.has("text-scale")).toBe(false);
    expect(darkNames.has("mascot-scale")).toBe(false);
  });
});

describe("screenshots panel and suggestion review", () => {
  const read = (file: string) => readFileSync(resolve(root, file), "utf8").replace(/\r\n/g, "\n");
  const surfaces = read("styles/workspace-surfaces.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const paper = read("styles/paper-tasks.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const sheets = read("styles/paper-sheets.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const panels = [".suggestion-modal-panel", ".eod-shot-modal-panel"];

  const rules = [...surfaces.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selectors: match[1]!.split(",").map((selector) => selector.trim()),
    body: match[2]!,
  }));

  /** The token a rule paints with, so a fixed colour fails before any maths. */
  function token(selector: string, property: "background" | "color"): string {
    const values = rules
      .filter((rule) => rule.selectors.includes(selector))
      .flatMap((rule) => [...rule.body.matchAll(new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`, "g"))].map((match) => match[1]!.trim()));
    const name = values.at(-1)?.match(/^var\(--ui-([\w-]+)\)$/)?.[1];
    expect(name, `${selector} ${property} is ${values.at(-1) ?? "missing"}, not a theme token`).toBeDefined();
    return name!;
  }

  // [text, the surface it sits on]. The panel heading inherits the page ink.
  const text: [string | null, string][] = [
    [null, ".eod-shot-modal-panel"],
    [".eod-shot-grid-item", ".eod-shot-modal-panel"],
    [".suggestion-modal-head h2", ".suggestion-modal-panel"],
    [".suggestion-modal-head p", ".suggestion-modal-panel"],
    [".suggestion-modal-error", ".suggestion-modal-panel"],
    [".suggestion-group-head h3", ".suggestion-modal-panel"],
    [".suggestion-group-head span", ".suggestion-group-head span"],
    [".suggestion-card h4", ".suggestion-card"],
    [".suggestion-card-icon", ".suggestion-card-icon"],
    [".suggestion-card-kind", ".suggestion-card"],
    [".suggestion-fields dt", ".suggestion-card"],
    [".suggestion-fields dd", ".suggestion-card"],
    [".suggestion-card-foot small", ".suggestion-card"],
    [".suggestion-quote", ".suggestion-quote"],
    [".suggestion-reason", ".suggestion-reason"],
    [".suggestion-status.waiting", ".suggestion-status.waiting"],
    [".suggestion-status.failed", ".suggestion-status.failed"],
    [".suggestion-status.stale", ".suggestion-status.stale"],
  ];

  it("wears the shared sheet wherever it opens", () => {
    for (const panel of panels) expect(token(panel, "background")).toBe("sheet");
    // The EOD evidence drawer opens this panel too, and must not recolour it.
    const letter = read("styles/eod-letter.css").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const [, selector, body] of letter.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (/eod-shot-(?:modal-panel|grid)/.test(selector!)) expect(body, selector!.trim()).not.toMatch(/(?:background|color|border)[\w-]*:/);
    }
  });

  it("gives Memory the same sheet, and lets Settings add only size and layout", () => {
    for (const source of [paper, sheets]) {
      const lists = [...source.matchAll(/([^{}]+)\{/g)].map((rule) => rule[1]!).filter((list) => panels.every((panel) => list.includes(panel)));
      expect(lists.length).toBeGreaterThan(0);
      for (const list of lists) expect(list).toContain(".memory-modal-panel");
    }
    const folio = read("styles/folio-settings.css").replace(/\/\*[\s\S]*?\*\//g, "");
    const owned = [...folio.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((rule) => !rule[1]!.includes("folio-settings-open") && /\.(?:memory|suggestion)-modal/.test(rule[1]!));
    expect(owned.length).toBeGreaterThan(20);
    for (const [, selector, body] of owned) expect(body, selector!.trim()).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    expect(folio).not.toContain("whats-new-modal");
  });

  it.each(["light", "dark"] as const)("keeps every label at 4.5:1 or better in %s", (theme) => {
    const shades = colours(theme);
    for (const [label, surface] of text) {
      const foreground = label ? token(label, "color") : "text";
      const background = token(surface, "background");
      expect(shades.get(foreground), `--ui-${foreground} has no value`).toBeDefined();
      expect(shades.get(background), `--ui-${background} has no value`).toBeDefined();
      expect(contrast(shades.get(foreground)!, shades.get(background)!), `${label ?? "heading"} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("paints no fixed colour outside the shade behind the dialog", () => {
    const owned = /^\.(?:suggestion-(?!modal$)|eod-shot-(?:modal-panel|grid))/;
    const offenders = rules
      .filter((rule) => rule.selectors.some((selector) => owned.test(selector)))
      .flatMap((rule) => [...rule.body.matchAll(/(?:^|;)\s*((?:background|color|border)[\w-]*:[^;]*(?:#[0-9a-f]{3,8}\b|rgba?\()[^;]*)/gi)].map((match) => `${rule.selectors.join(", ")} { ${match[1]!.trim()} }`));
    expect(offenders).toEqual([]);
  });
});

describe("administration status labels", () => {
  const admin = readFileSync(resolve(root, "admin/admin.css"), "utf8").replace(/\r\n/g, "\n");
  const rule = (selector: string) => admin.split(`\n${selector} {`)[1]?.split("}")[0] ?? "";

  it.each([".admin-pill.info", ".admin-pill.observed"])("%s follows the theme and stays readable", (selector) => {
    expect(rule(selector)).toContain("color: var(--ui-observed);");
    expect(rule(selector)).toContain("background: var(--ui-observed-soft);");
  });

  it("keeps green for the clear Concerns button's icon, never its words", () => {
    expect(rule(".admin-concerns-button.is-clear")).toBe("");
    expect(rule(".admin-concerns-button.is-clear > svg")).toContain("color: var(--ui-ok);");
  });
});
