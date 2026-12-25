import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { colours, contrast } from "./colorValues";

const src = fileURLToPath(new URL("..", import.meta.url));
const files = (dir: string, kind: RegExp): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name);
  return entry.isDirectory() ? files(path, kind) : kind.test(entry.name) ? [path] : [];
});
const name = (path: string) => relative(src, path).replaceAll("\\", "/");
const plain = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const styles = files(src, /\.css$/).map((path) => [name(path), plain(readFileSync(path, "utf8"))] as const);

const WRITTEN = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab)\(|(?<![\w-])(?:white|black)(?![\w-])/i;
/** Otto's own paint. In his two sheets only the named parts of the drawing may
 * hold a colour; the glowing face is a drawing from end to end. */
const DRAWINGS = new Set(["otto.css", "studio-otto.css"]);
const DRAWN = "signal-spirit.css";

/** Every declaration that writes a colour instead of using one from colors.css. */
export function writtenColours(file: string, css: string) {
  return [...css.matchAll(/([\w-]+)\s*:\s*([^;{}]+)(?=[;}])/g)].filter(([, property, value]) => {
    if (/mask/.test(property)) return false; // black in a mask is a shape, not a colour
    if (DRAWINGS.has(file) && /^--(otto|studio)-/.test(property)) return false;
    return WRITTEN.test(value.replace(/url\([^)]*\)/g, ""));
  }).map(([line]) => `${file}: ${line.replace(/\s+/g, " ")}`);
}

describe("one set of colours", () => {
  it("notices a colour written into a page rule", () => {
    expect(writtenColours("page.css", ".a { color: #123456; }")).toHaveLength(1);
    expect(writtenColours("page.css", ".a { box-shadow: 0 1px 2px rgba(0, 0, 0, .2) }")).toHaveLength(1);
    expect(writtenColours("page.css", ".a { color: var(--ui-text); mask-image: linear-gradient(#000, transparent); }")).toHaveLength(0);
  });

  it("keeps every colour in colors.css", () => {
    const found = styles.filter(([file]) => file !== "styles/colors.css" && file !== DRAWN).flatMap(([file, css]) => writtenColours(file, css));
    expect(found, "Use a --ui-* colour from src/styles/colors.css").toEqual([]);
  });

  it("only asks for shared colours that exist", () => {
    const known = new Set(styles.flatMap(([, css]) => [...css.matchAll(/(--ui-[\w-]+)\s*:/g)].map((match) => match[1])));
    const code = files(src, /\.tsx?$/).filter((path) => !/\.test\./.test(path)).map((path) => [name(path), readFileSync(path, "utf8")] as const);
    const missing = [...styles, ...code].flatMap(([file, text]) => [...text.matchAll(/var\((--ui-[\w-]+)(?=\s*[,)])/g)]
      .filter((match) => !known.has(match[1])).map((match) => `${file}: ${match[1]}`));
    expect(missing).toEqual([]);
  });

  it("keeps the old names for the same colours gone", () => {
    const old = /--(?:pt|dash|press|pe|pd|dk|relay|conversation|tool|fs|nc|avatar)-(?:ink|paper|sheet|line|rule|muted|ground|surface|lime|cobalt|card|raised|soft|faint|inset)[\w-]*/g;
    // The guide window's own sheet is the one place left; paper-sheets.css maps its names.
    const found = styles.filter(([file]) => !["styles/guides.css", "styles/paper-sheets.css"].includes(file))
      .flatMap(([file, css]) => [...css.matchAll(old)].map((match) => `${file}: ${match[0]}`));
    expect(found).toEqual([]);
  });

  it("keeps the Mac window colours on the window buttons", () => {
    const found = styles.filter(([file, css]) => !["styles/colors.css", "window-chrome.css", "debug.css"].includes(file) && css.includes("--ui-mac-")).map(([file]) => file);
    expect(found, "Use --ui-live or --ui-amber for a status dot").toEqual([]);
  });

  it("shows each theme's real page colour in the theme choice", () => {
    expect(colours("light").get("theme-light")!).toBe(colours("light").get("ground")!);
    expect(colours("light").get("theme-light")).toBeDefined();
    expect(colours("dark").get("theme-dark")!).toBe(colours("dark").get("ground")!);
    expect(colours("dark").get("theme-dark")).toBeDefined();
  });

  it("gives every colour that changes in the dark a light value too", () => {
    const css = plain(readFileSync(join(src, "styles/colors.css"), "utf8"));
    const names = (block: string) => [...block.matchAll(/(--ui-[\w-]+)\s*:/g)].map((match) => match[1]);
    const [light, dark] = [css.split('[data-theme="dark"]')[0], css.split('[data-theme="dark"]')[1].split("}")[0]];
    expect(names(dark).filter((entry) => !names(light).includes(entry))).toEqual([]);
  });

  it("mixes colours with amounts a browser accepts", () => {
    const over = styles.flatMap(([file, css]) => [...css.matchAll(/color-mix\([^;{}]*?\s(\d+(?:\.\d+)?)%/g)].filter((match) => Number(match[1]) > 100).map((match) => `${file}: ${match[0]}`));
    expect(over).toEqual([]);
  });
});

describe.each(["light", "dark"] as const)("words on their backgrounds in %s", (theme) => {
  const plainPage = colours(theme);
  const at = (from: Map<string, string>, words: string, on: string) => contrast(from.get(words)!, from.get(on)!);

  it.each(["ground", "sheet", "raised", "soft", "inset"])("reads on %s", (paper) => {
    expect(at(plainPage, "text", paper)).toBeGreaterThanOrEqual(7);
    for (const words of ["text-soft", "muted", "accent", "ok", "warning", "danger", "observed"]) expect(at(plainPage, words, paper), words).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ["on-fill", "fill"], ["on-confirm", "confirm"], ["on-off", "off"], ["on-lime", "lime"], ["on-lime-muted", "lime"], ["on-cobalt", "cobalt"], ["on-cobalt-muted", "cobalt"],
    ["on-accent-soft", "accent-soft"], ["ok", "ok-soft"], ["on-done-soft", "done-soft"], ["warning", "warning-soft"], ["on-late-soft", "late-soft"], ["danger", "danger-soft"], ["observed", "observed-soft"],
    ["on-lilac", "lilac"], ["on-sky", "sky"], ["on-butter", "butter"], ["on-peach", "peach"],
    ["on-level-1", "level-1"], ["on-level-2", "level-2"], ["on-level-3", "level-3"], ["on-level-4", "level-4"], ["on-level-5", "level-5"],
  ])("reads %s on %s", (words, on) => {
    expect(at(plainPage, words, on)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([["lime", "lime"], ["tint", "lilac"], ["tint", "sky"], ["tint", "peach"], ["cobalt", "cobalt"]] as const)("reads on a %s card printed in %s", (sheet, ink) => {
    const card = colours(theme, sheet);
    for (const words of ["text", "text-soft", "muted"]) expect(contrast(card.get(words)!, plainPage.get(ink)!), words).toBeGreaterThanOrEqual(4.5);
    expect(at(card, "on-fill", "fill")).toBeGreaterThanOrEqual(7);
    expect(at(card, "on-off", "off")).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the eight chart colours apart", () => {
    const rgb = (hex: string) => [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16));
    const hues = Array.from({ length: 8 }, (_, index) => rgb(plainPage.get(`chart-${index + 1}`)!));
    hues.forEach((hue, left) => hues.slice(left + 1).forEach((other, right) => {
      expect(Math.hypot(...hue.map((value, index) => value - other[index]!)), `chart-${left + 1} and chart-${left + right + 2}`).toBeGreaterThan(20);
    }));
  });
});
