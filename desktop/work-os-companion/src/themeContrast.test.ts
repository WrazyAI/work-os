import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)));
const css = readFileSync(resolve(root, "theme.css"), "utf8").replace(/\r\n/g, "\n");

function block(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
}

function tokens(source: string): Map<string, string> {
  return new Map(
    [...source.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((match) => [match[1], match[2].toLowerCase()]),
  );
}

function channel(value: number): number {
  const normalized = value / 255;
  return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const value = Number.parseInt(hex.slice(1), 16);
  return 0.2126 * channel((value >> 16) & 255) + 0.7152 * channel((value >> 8) & 255) + 0.0722 * channel(value & 255);
}

function contrast(a: string, b: string): number {
  const first = luminance(a);
  const second = luminance(b);
  const light = Math.max(first, second);
  const dark = Math.min(first, second);
  return (light + 0.05) / (dark + 0.05);
}

const darkBlock = block(':root[data-theme="dark"]');
const dark = tokens(darkBlock);
const darkNames = new Set([...darkBlock.matchAll(/--([\w-]+):/g)].map((match) => match[1]));

const pairs: [string, string, number][] = [
  ["ink", "canvas", 4.5], ["ink", "surface", 4.5], ["ink", "raised", 4.5],
  ["ink-soft", "surface", 4.5], ["muted", "canvas", 4.5], ["muted", "surface", 4.5],
  ["muted", "raised", 4.5], ["danger", "surface", 4.5], ["warning", "surface", 4.5],
  ["observed", "surface", 4.5], ["signal", "surface", 4.5], ["ink-on-signal", "signal", 4.5],
  ["wc-ink", "wc-bar", 4.5], ["wc-muted", "wc-bar", 4.5], ["wc-ink", "wc-raised", 4.5], ["wc-muted", "wc-raised", 4.5],
  ["focus", "surface", 3.0], ["warning-ink", "warning-soft", 4.5], ["ink", "canvas", 4.5],
];

describe("soft ash theme tokens", () => {
  it("meets every text and focus contrast floor", () => {
    for (const [foreground, background, floor] of pairs) {
      const fg = dark.get(foreground);
      const bg = dark.get(background);
      expect(fg, `--${foreground} missing from the dark block`).toBeDefined();
      expect(bg, `--${background} missing from the dark block`).toBeDefined();
      expect(contrast(fg!, bg!), `${foreground} on ${background}`).toBeGreaterThanOrEqual(floor);
    }
  });

  it("overrides every surface group so no group keeps a light-only palette", () => {
    for (const token of ["dash-ink", "sidebar-ink", "conversation-ink", "tool-ink", "ob-line", "avatar-ink", "wc-bar"]) {
      expect(darkNames.has(token), `--${token} missing from the dark block`).toBe(true);
    }
  });

  it("re-materializes every onboarding surface that carries a light literal", () => {
    for (const selector of [
      ".guided-onboarding",
      ".onboarding-workspace > header",
      ".profile-board section > header",
      ".phase-actions",
      ".day-selector button[aria-pressed=\"true\"]",
      ".archetype-grid button[aria-pressed=\"true\"]",
      ".provider-line .ok",
      ".suggestion-note",
      ".consent-box",
      ".consent-box small",
    ]) {
      expect(darkBlock).toContain(selector);
    }
    expect(darkBlock).toContain("background: var(--canvas)");
  });

  it("defines all eight chart hues in both materials", () => {
    for (let index = 1; index <= 8; index += 1) {
      expect(css.match(new RegExp(`--chart-${index}:`, "g"))?.length ?? 0).toBeGreaterThanOrEqual(2);
    }
  });

  it("keeps chart hues distinct from each other and from semantic roles", () => {
    const rgb = (hex: string) => [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16));
    const distance = (left: string, right: string) => Math.sqrt(rgb(left).reduce((sum, value, index) => sum + (value - rgb(right)[index]!) ** 2, 0));
    const hues = [...Array(8)].map((_, index) => dark.get(`chart-${index + 1}`));
    for (const hue of hues) expect(hue).toBeDefined();
    for (const semantic of ["signal", "danger", "warning", "observed"]) {
      for (const hue of hues) expect(distance(hue!, dark.get(semantic)!), `${hue} vs ${semantic}`).toBeGreaterThan(40);
    }
    for (let left = 0; left < hues.length; left += 1) {
      for (let right = left + 1; right < hues.length; right += 1) {
        expect(distance(hues[left]!, hues[right]!), `chart-${left + 1} vs chart-${right + 1}`).toBeGreaterThan(20);
      }
    }
    expect(dark.get("chart-ink")).not.toBe(dark.get("chart-4"));
  });

  it("sets the inherited foreground for dark surfaces", () => {
    expect(darkBlock).toContain("color: var(--ink);");
  });

  it("defines line-strong and the graphite foreground in both materials", () => {
    const lightNames = new Set([...block(":root").matchAll(/--([\w-]+):/g)].map((match) => match[1]));
    expect(lightNames.has("line-strong")).toBe(true);
    expect(lightNames.has("conversation-on-graphite")).toBe(true);
    expect(darkNames.has("conversation-on-graphite")).toBe(true);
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
  const darkRoot = ':root[data-theme="dark"] ';

  /** Every declaration from rules whose selector list names both panels. */
  function shared(source: string, prefix = ""): string {
    return [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((rule) => panels.every((panel) => rule[1]!.split(",").some((selector) => selector.trim() === `${prefix}${panel}`)))
      .map((rule) => rule[2]!).join("\n");
  }
  /** The overhaul's tint: each token the panels use, resolved to its paper colour. */
  function palette(theme: "light" | "dark"): Map<string, string> {
    const colours = new Map([...tokens(shared(paper)), ...(theme === "dark" ? tokens(shared(paper, darkRoot)) : [])]);
    for (const [, name, target] of (shared(paper) + shared(sheets)).matchAll(/--([\w-]+):\s*var\(--(pt-[\w-]+)\)/g)) {
      if (colours.has(target!)) colours.set(name!, colours.get(target!)!);
    }
    return colours;
  }
  const rules = [...surfaces.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selectors: match[1]!.split(",").map((selector) => selector.trim()),
    body: match[2]!,
  }));

  /** The token a rule paints with, so a fixed colour fails before any maths. */
  function token(selector: string, property: "background" | "color"): string {
    const values = rules
      .filter((rule) => rule.selectors.includes(selector))
      .flatMap((rule) => [...rule.body.matchAll(new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`, "g"))].map((match) => match[1]!.trim()));
    const name = values.at(-1)?.match(/^var\(--([\w-]+)\)$/)?.[1];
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
    [".suggestion-card-actions button", ".suggestion-card-actions button"],
    [".suggestion-card-actions button.primary", ".suggestion-card-actions button.primary"],
  ];

  it("wears the overhaul's sheet in both themes, wherever it opens", () => {
    expect(palette("light").get("paper")).toBe("#f3f1e9");
    expect(palette("dark").get("paper")).toBe("#232422");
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
    for (const [, selector, body] of owned) expect(body, selector!.trim()).not.toMatch(/--fs-|#[0-9a-f]{3,8}\b|rgba?\(/i);
    expect(folio).not.toContain("whats-new-modal");
  });

  it.each(["light", "dark"] as const)("keeps every label at 4.5:1 or better in %s", (theme) => {
    const colours = palette(theme);
    for (const [label, surface] of text) {
      const foreground = label ? token(label, "color") : "ink";
      const background = token(surface, "background");
      expect(colours.get(foreground), `--${foreground} has no value`).toBeDefined();
      expect(colours.get(background), `--${background} has no value`).toBeDefined();
      expect(contrast(colours.get(foreground)!, colours.get(background)!), `${label ?? "heading"} on ${surface}`).toBeGreaterThanOrEqual(4.5);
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
  const light = tokens(block(":root"));

  it.each([".admin-pill.info", ".admin-pill.observed"])("%s follows the theme and stays readable", (selector) => {
    expect(rule(selector)).toContain("color: var(--observed);");
    expect(rule(selector)).toContain("background: var(--observed-soft);");
    for (const theme of [light, dark]) expect(contrast(theme.get("observed")!, theme.get("observed-soft")!)).toBeGreaterThanOrEqual(4.5);
  });

  it("prints the clear Concerns button in ink and keeps green for its icon", () => {
    expect(rule(".admin-concerns-button.is-clear")).toMatch(/\n\s*color: var\(--ink\);/);
    expect(rule(".admin-concerns-button.is-clear svg")).toContain("color: var(--signal-deep);");
  });
});
